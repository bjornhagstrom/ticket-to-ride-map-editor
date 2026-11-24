"use client";

// Everything that draws the map itself: the SVG layer stack, the route and stop renderers, and the
// editing handles. It renders whatever MapData it is handed and reports interactions upwards.

import { cn } from "@/lib/utils";
import { DEFAULT_END_GAP_MM, wagonOf, stopRadiusUnits, nameScale, routeColorOf, defaultLabelAngle, labelPush, REFERENCE_BOARD_MM, type BackgroundImage, type BackgroundShape, type BackgroundType,  type MapData, type NoteBox, type Point, routeColors, type Stop, fallbackStopTypeStyle, W } from "./map-data";
import { boardOf } from "./board";
import { versionLabel, versionStatus } from "./map-version";
import { automaticLabelPoint, canvasPointRaw, isCurved, parallelOffset, stopById, curvedPath, curvedSamples, parallelPoints, pathFromPoints, pointAlong, pointsFor, polylineLength } from "./map-geometry";

// Editing handles sit this far to the side of the line, with this grab radius. The gap between
// them (offset - hit) must stay wider than half a wagon space, or a handle swallows the click
// that toggles a locomotive on the space beneath it.
const HANDLE_OFFSET = 22, HANDLE_HIT = 12;

// Wagon-space outlines for the shapes a style can ask for. All of them are cut into the space
// rather than added around it, so a styled space occupies exactly the same room as a plain one and
// the spacing analysis is unaffected. Teeth and notches are sized to stay visible in print: at
// roughly 1.8 mm on a board they survive the shrink to an A4 proof, where 0.9 mm did not.
const TOOTH_MM = 1.8, NOTCH_MM = 2.4;

// A boat: the wagon space rounded off at both ends, as the ship spaces on Rails & Sails are drawn.
// A boat's space: a hull pointed at both ends, two arcs meeting at the tips, so it is told from a
// wagon's rounded rectangle at a glance. (It was a pill shape, which looked almost like a wagon.)
// The id stays "oval" so maps saved before keep their boats.
export function ovalSlotPath(w: number, h: number): string {
  const r = (w * w / 4 + h * h / 4) / h;
  return `M${-w / 2},0 A${r},${r} 0 0 1 ${w / 2},0 A${r},${r} 0 0 1 ${-w / 2},0 Z`;
}

export function tunnelSlotPath(w: number, h: number, tooth: number, teeth = 3) {
  // Points stick out from an inset body rather than being bitten into a full-size one, so the teeth
  // read as teeth while the outer envelope still matches a plain space exactly — a tunnel takes no
  // more room than any other wagon, which keeps the spacing analysis honest.
  const x = -w / 2, edgeY = h / 2, baseY = edgeY - tooth;
  const edge = (from: number, to: number, sign: number) =>
    Array.from({ length: teeth }, (_, i) => {
      const a = from + (to - from) * (i + .5) / teeth;
      const b = from + (to - from) * (i + 1) / teeth;
      return `L${a},${edgeY * sign} L${b},${baseY * sign}`;
    }).join(" ");
  return `M${x},${-baseY} ${edge(x, x + w, -1)} L${x + w},${baseY} ${edge(x + w, x, 1)} Z`;
}

export function notchedSlotPath(w: number, h: number, notch: number) {
  const x = -w / 2, y = -h / 2, r = Math.min(notch, w / 3, h / 3);
  return `M${x + r},${y} L${x + w - r},${y} L${x + w},${y + r} L${x + w},${y + h - r} `
    + `L${x + w - r},${y + h} L${x + r},${y + h} L${x},${y + h - r} L${x},${y + r} Z`;
}

export type Tool = "select" | "stop" | "route" | "background" | "note" | "measure" | "ticket";

export function MapArtwork({ handleScale = 1, data, tool = "select", highlightRoutes, scaleWidthMm = REFERENCE_BOARD_MM, selectedRoute, selectedStop, selectedBackground, imageSelected, selectedNote, bottleneckRoutes, pendingStop, pickTo, previewRoutes, previewStop, previewLabel, onStopHover, draft, onRoute, onRouteSlot, onRouteBendInsert, onRouteBendRemove, onStop, onWaypoint, onBackground, onBackgroundPoint, onBackgroundLabel, onBackgroundMove, activePoint, onBackgroundPointRemove, editingBackground, onBackgroundEdit, onImageSelect, onImageMove, onImageScale, onImageRotate, onNoteSelect, onNoteMove, onNoteResize, onNoteToggle, onStopLabel, suggestionPreview, crossingMarks, print = false, hidePlaytest = false }: { /** The handles' counter-scale at the zoom shown (1 / zoom on a computer, where they keep their size): their distance from what they belong to follows it. */ handleScale?: number; hidePlaytest?: boolean; data: MapData; tool?: Tool; highlightRoutes?: Set<string>; scaleWidthMm?: number; selectedRoute?: string | null; selectedStop?: string | null; selectedBackground?: string | null; imageSelected?: boolean; selectedNote?: string | null; bottleneckRoutes?: Set<string>; pendingStop?: string | null; pickTo?: Point | null; previewRoutes?: Set<string>; previewStop?: string | null; previewLabel?: string | null; onStopHover?: (id: string | null) => void; draft?: { type: BackgroundType; points: Point[]; fill: string; stroke: string; /** Without the dot at each point, for a shape that is being dragged out. */ dots?: boolean }; onRoute?: (id: string) => void; onRouteSlot?: (routeId: string, index: number) => void; onRouteBendInsert?: (routeId: string, index: number, point: Point) => void; onRouteBendRemove?: (routeId: string, index: number) => void; onStop?: (id: string, shiftHeld: boolean) => void; onWaypoint?: (routeId: string, index: number, grabOffset: Point) => void; onBackground?: (id: string) => void; onBackgroundPoint?: (shapeId: string, index: number) => void; onBackgroundLabel?: (shapeId: string) => void;
  /** The pointer went down on a shape that may be moved: its id, where the pointer is (screen), and whether Shift is held. */
  onBackgroundMove?: (shapeId: string, clientX: number, clientY: number, shift: boolean) => void;
  /** The point of the shape that is marked (the next point goes beside it), and the double click that takes a point away. */
  activePoint?: { shapeId: string; index: number } | null;
  /** The shape being edited in Draw background (drawn larger, with its points), and a click on a shape there, to start editing it (or with Shift to move it). */
  editingBackground?: string | null;
  onBackgroundEdit?: (shapeId: string, clientX: number, clientY: number, shift: boolean) => void;
  onBackgroundPointRemove?: (shapeId: string, index: number) => void; onImageSelect?: () => void; onImageMove?: (point: Point) => void; onImageScale?: () => void; onImageRotate?: () => void; onNoteSelect?: (id: string) => void; onNoteMove?: (id: string, point: Point) => void; onNoteResize?: (id: string) => void; onNoteToggle?: (id: string) => void; onStopLabel?: (id: string, shiftHeld: boolean) => void; suggestionPreview?: { a: Point; b: Point }; crossingMarks?: Point[]; print?: boolean }) {
  const format = boardOf(data);
  // The playtest box's first line: the version it was last printed or exported as. A print or export
  // after a change moves it on; until then it says what is on the paper.
  const playtestLine = data.notes.some((note) => note.kind === "playtest") ? (() => { const status = versionStatus(data); return status.number ? versionLabel(status) : "Not printed yet"; })() : undefined;
  return <>
    <defs><pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0L0 0 0 24" fill="none" stroke="#6b675f" strokeOpacity=".11" /></pattern><filter id="shadow" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="2" stdDeviation="2" floodOpacity=".18" /></filter></defs>
    <rect className="map-bg" width={format.width} height={format.height} fill="#f7f1e5" /><rect className="map-bg" width={format.width} height={format.height} fill="url(#grid)" />
    {data.backgroundImage && <BackgroundImageObject image={data.backgroundImage} height={format.height} width={format.width} selected={Boolean(imageSelected)} print={print} tool={tool} onSelect={onImageSelect} onMove={onImageMove} onScale={onImageScale} onRotate={onImageRotate} />}
    {data.background.map((shape) => <BackgroundObject key={shape.id} shape={shape} height={format.height} width={format.width} selected={shape.id === selectedBackground} print={print} tool={tool} onSelect={onBackground} onPoint={onBackgroundPoint} onLabel={onBackgroundLabel} onMove={onBackgroundMove} activePoint={activePoint && activePoint.shapeId === shape.id ? activePoint.index : undefined} onPointRemove={onBackgroundPointRemove} editing={shape.id === editingBackground} onEdit={onBackgroundEdit} />)}
    {!print && draft && draft.points.length > 0 && <g className="background-draft">{draft.type === "area" ? <polygon points={draft.points.map((p) => `${p.x},${p.y}`).join(" ")} fill={draft.fill} fillOpacity=".35" stroke={draft.stroke} /> : <polyline points={draft.points.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke={draft.stroke} />}{draft.dots !== false && draft.points.map((point, index) => <circle key={index} cx={point.x} cy={point.y} r="6" />)}</g>}
    {data.routes.map((route) => { const typeStyle = data.routeTypeStyles.find((item) => item.id === route.type) ?? { id: route.type, label: route.type, stroke: "#736d64", dash: "", strokeWidth: 3, infrastructure: false }; const style = route.lineStyle ? data.lineStyles.find((item) => item.id === route.lineStyle) : undefined; const geometry = parallelPoints(data, route); const curved = isCurved(route) && geometry.length > 2; const path = curved ? curvedPath(geometry) : pathFromPoints(geometry); const points = curved ? curvedSamples(geometry) : geometry; const infrastructure = typeStyle.infrastructure; const routeColor = infrastructure ? typeStyle.stroke : routeColorOf(route.color) ?? routeColors.neutral; const routeSelected = route.id === selectedRoute; const unitMm = scaleWidthMm / W; const wagonMm = wagonOf(data); const pitch = (wagonMm.length + wagonMm.gap) / unitMm; const slotW = wagonMm.length / unitMm, slotH = wagonMm.width / unitMm; const pathLength = polylineLength(points) || 1; const span = route.length * pitch; const endGap = (stopId: string) => { const stop = stopById(data, stopId); const r = stopRadiusUnits(data, stop?.size); const mm = stop?.endGapMm ?? data.endGapMm ?? DEFAULT_END_GAP_MM; return Math.min(r + Math.max(0, mm) / unitMm, pathLength * .3); }; const gapA = endGap(route.a), gapB = endGap(route.b); const usable = Math.max(1, pathLength - gapA - gapB); const wagon = route.wagonStyle ? data.wagonStyles?.find((item) => item.id === route.wagonStyle) : undefined; const wagonShape = wagon?.shape ?? typeStyle.shape ?? "plain"; const wagonGlyph = (wagon?.glyph ?? typeStyle.glyph)?.trim() || undefined; const slotPath = wagonShape === "notched" ? notchedSlotPath(slotW, slotH, NOTCH_MM / unitMm) : wagonShape === "serrated" ? tunnelSlotPath(slotW, slotH, TOOTH_MM / unitMm) : wagonShape === "oval" ? ovalSlotPath(slotW, slotH) : `M${-slotW / 2},${-slotH / 2} h${slotW} v${slotH} h${-slotW} Z`; const packed = span <= usable; const start = packed ? gapA + (usable - span) / 2 : gapA; return <g key={route.id} data-route-id={route.id} className={cn("route-group", bottleneckRoutes?.has(route.id) && "bottleneck", previewRoutes?.has(route.id) && "on-preview", routeSelected && "selected", highlightRoutes?.has(route.id) && "on-ticket", style && "custom-style")} onPointerDown={onRoute ? (event) => { event.stopPropagation(); onRoute(route.id); } : undefined}><path d={path} className="route-hit" /><path d={path} className={cn("route-guide", infrastructure && "infrastructure")} fill="none" stroke={routeColor} strokeWidth={style ? style.strokeWidth : typeStyle.strokeWidth} strokeDasharray={style ? style.dash : typeStyle.dash} strokeLinecap="round" strokeLinejoin="round" />{/* Under the wagons, over the guide line: a band that marks the route. */}{!print && (bottleneckRoutes?.has(route.id) || previewRoutes?.has(route.id) || highlightRoutes?.has(route.id)) && <><path d={path} className="route-halo-edge" fill="none" strokeWidth={slotH + 20} strokeLinecap="round" strokeLinejoin="round" /><path d={path} className="route-halo" fill="none" strokeWidth={slotH + 11} strokeLinecap="round" strokeLinejoin="round" /></>}{!infrastructure && Array.from({ length: route.length }, (_, index) => { const fraction = Math.min(1, Math.max(0, (packed ? start + pitch * (index + .5) : gapA + (index + .5) * usable / route.length) / pathLength)); const position = pointAlong(points, fraction); const isLocomotive = route.locomotiveSlots?.includes(index); const interactive = !print && routeSelected; return <g key={index} className={cn("wagon-slot", isLocomotive && "locomotive")} transform={`translate(${position.x},${position.y}) rotate(${position.angle})`} filter={print ? undefined : "url(#shadow)"} onPointerDown={interactive ? (event) => { event.stopPropagation(); onRouteSlot?.(route.id, index); } : undefined}>{wagonShape === "plain"
  ? <><rect className="wagon-slot-outline" x={-slotW / 2 - 1} y={-slotH / 2 - 1} width={slotW + 2} height={slotH + 2} rx="4" /><rect x={-slotW / 2} y={-slotH / 2} width={slotW} height={slotH} rx="3" fill="#fffaf0" stroke={routeColor} strokeWidth="3" /></>
  : <><path className={cn("wagon-slot-outline", wagonShape === "heavy" && "heavy")} d={slotPath} strokeLinejoin="round" /><path d={slotPath} fill="#fffaf0" stroke={routeColor} strokeWidth={wagonShape === "heavy" ? 5 : 3} strokeLinejoin="round" /></>}
{wagonGlyph && !isLocomotive && <text className="wagon-glyph" fontSize={slotH * .62}>{wagonGlyph}</text>}
{isLocomotive && <g className="locomotive-icon" transform={`scale(${slotW / 24})`}>
  {/* In a 24-wide space: boiler, cab with a window, chimney and three wheels, filling most of the
      space's length and staying inside its height. The old icon was 60 % of the length and its
      chimney stood out above the space. */}
  <rect x={-9.5} y={-2.4} width="12.5" height="4.6" rx="2" /><rect x={2} y={-4.4} width="7.2" height="6.6" rx="1" /><rect x={-7.6} y={-4.4} width="2.4" height="2.4" rx=".4" />
  <rect className="locomotive-window" x={4.2} y={-3.2} width="3" height="2.2" rx=".4" />
  <circle cx={-6.4} cy={3.1} r="1.5" /><circle cx={-1.8} cy={3.1} r="1.5" /><circle cx={5.6} cy={3.1} r="1.5" />
</g>}</g>; })}</g>; })}
    {!print && suggestionPreview && <line className="suggestion-preview" x1={suggestionPreview.a.x} y1={suggestionPreview.a.y} x2={suggestionPreview.b.x} y2={suggestionPreview.b.y} />}
    {!print && (() => {
      // The two-click tools draw a rubber band from the stop they are waiting on to the pointer, so
      // it is obvious that a pick is in progress and where it started.
      const from = pendingStop ? data.stops.find((stop) => stop.id === pendingStop) : undefined;
      if (!from || !pickTo) return null;
      return <line className="pick-band" x1={from.x} y1={from.y} x2={pickTo.x} y2={pickTo.y} />;
    })()}
    {data.stops.map((stop) => { const meta = data.stopTypeStyles?.find((style) => style.id === stop.type) ?? fallbackStopTypeStyle; const active = stop.id === selectedStop;
      const pending = stop.id === pendingStop; const radius = stopRadiusUnits(data, stop.size); return <g key={stop.id} className={cn("stop", active && "active", pending && "pending", stop.locked && "locked", !print && stop.id === previewStop && "previewed")} transform={`translate(${stop.x},${stop.y})`} onPointerDown={onStop ? (event) => { event.stopPropagation(); onStop(stop.id, event.shiftKey); } : undefined} onPointerEnter={onStopHover ? () => onStopHover(stop.id) : undefined} onPointerLeave={onStopHover ? () => onStopHover(null) : undefined}><circle className="stop-hit" r={Math.max(radius + 6, 12)} /><circle r={active ? radius + 3 : radius} fill={meta.fill} stroke={meta.stroke} strokeWidth={active ? 4 : 3} />{!print && stop.id === previewStop && <><circle className="balance-ring-halo" r={radius + 13} /><circle className="balance-ring" r={radius + 13} /></>}{pending && <><circle className="pending-ring" r={radius + 7} /><text className="pending-tag" y={-radius - 11}>From</text></>}{meta.square && <rect x={-radius * .45} y={-radius * .45} width={radius * .9} height={radius * .9} fill={meta.stroke} />}<StopSymbolGlyph stop={stop} radius={radius} color={meta.stroke} />{/* A junction only joins routes: its name is for the editor, never drawn on the board. Pointing at it on screen still says which one it is. */}{meta.junction ? !print && <title>{stop.name}</title> : <StopLabel stop={stop} boardWidth={format.width} radius={radius} scale={nameScale(data)} onGrab={!print && tool === "select" && onStopLabel ? (shiftHeld) => onStopLabel(stop.id, shiftHeld) : undefined} />}</g>; })}
    {!print && previewLabel && pickTo && (() => {
      // What the second click would produce, read out beside the pointer.
      const width = previewLabel.length * 7.2 + 18;
      const left = pickTo.x + 18 + width > format.width ? pickTo.x - 18 - width : pickTo.x + 18;
      return <g className="pick-preview" transform={`translate(${left},${pickTo.y - 26})`}>
        <rect width={width} height={24} rx="6" />
        <text x={width / 2} y={16}>{previewLabel}</text>
      </g>;
    })()}
    {data.notes.filter((note) => !(hidePlaytest && note.kind === "playtest")).map((note) => <NoteBoxObject key={note.id} note={note} versionLine={note.kind === "playtest" ? playtestLine : undefined} height={format.height} width={format.width} selected={note.id === selectedNote} print={print} tool={tool} onSelect={onNoteSelect} onMove={onNoteMove} onResize={onNoteResize} onToggle={onNoteToggle} />)}
    {!print && selectedRoute && (() => {
      const route = data.routes.find((item) => item.id === selectedRoute);
      if (!route) return null;
      const base = pointsFor(data, route);
      // Handles are measured from the line as drawn, which for a double route is offset sideways.
      const drawnOffset = parallelOffset(data, route);
      // How far out a handle sits: 22 units at the whole map, less as the map is zoomed (the handles keep their size on the screen), but never so near
      // that its hit area reaches the wagon spaces, or a press on a space adds a bend instead of marking a locomotive (the review of editor-fixes).
      const halfSpace = wagonOf(data).width / (scaleWidthMm / W) / 2 + 1;
      const handleReach = Math.max(HANDLE_OFFSET * handleScale, halfSpace + 2 + HANDLE_HIT * handleScale);
      return <>
        {base.slice(0, -1).map((from, index) => {
          const to = base[index + 1];
          const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
          const dx = to.x - from.x, dy = to.y - from.y;
          const length = Math.hypot(dx, dy) || 1;
          // Sit the + beside the line, far enough out that its hit area clears the wagon space that
          // shares the same midpoint. Offset minus hit radius has to stay above half a space's height.
          const handle = { x: mid.x - dy / length * (drawnOffset + handleReach), y: mid.y + dx / length * (drawnOffset + handleReach) };
          return <g key={`insert-${index}`} className="bend-insert-handle" transform={`translate(${handle.x},${handle.y})`} onPointerDown={(event) => { event.stopPropagation(); onRouteBendInsert?.(route.id, index, mid); }}><g className="handle-size"><circle className="point-hit" r={HANDLE_HIT} /><circle r="8" /><path d="M-4,0 H4 M0,-4 V4" /></g></g>;
        })}
        {route.points?.map((point, index) => {
          // The grab handle sits on the same side as the + that made it, so the mouse does not have to
          // cross the route to reach what it just created. Both stay clear of the line itself, so
          // neither covers a wagon space and swallows the click that toggles a locomotive.
          const before = base[index] ?? point, after = base[index + 2] ?? point;
          const dx = after.x - before.x, dy = after.y - before.y;
          const length = Math.hypot(dx, dy) || 1;
          const handle = { x: point.x - dy / length * (drawnOffset + handleReach), y: point.y + dx / length * (drawnOffset + handleReach) };
          return <g key={index} className="waypoint-handle" onPointerDown={(event) => { event.stopPropagation(); onWaypoint?.(selectedRoute, index, { x: handle.x - point.x, y: handle.y - point.y }); }} onDoubleClick={(event) => { event.stopPropagation(); onRouteBendRemove?.(route.id, index); }}>
            <line className="waypoint-leader" x1={point.x} y1={point.y} x2={handle.x} y2={handle.y} />
            <g transform={`translate(${handle.x},${handle.y})`}><g className="handle-size"><circle className="waypoint-hit" r={HANDLE_HIT} /><rect x="-8" y="-8" width="16" height="16" rx="3" transform="rotate(45)" /><circle r="3" /></g></g>
          </g>;
        })}
      </>;
    })()}
    {!print && crossingMarks?.map((at, index) => <g key={index} className="crossing-ring" pointerEvents="none"><circle className="crossing-mark-band" cx={at.x} cy={at.y} r={17} /><circle className="crossing-mark" cx={at.x} cy={at.y} r={17} /></g>)}
    {format.columns * format.rows > 1 && <g className="fold-guides">{Array.from({ length: format.columns - 1 }, (_, index) => <line key={`v-${index}`} x1={format.width * (index + 1) / format.columns} y1="0" x2={format.width * (index + 1) / format.columns} y2={format.height} />)}{Array.from({ length: format.rows - 1 }, (_, index) => <line key={`h-${index}`} x1="0" y1={format.height * (index + 1) / format.rows} x2={format.width} y2={format.height * (index + 1) / format.rows} />)}</g>}
  </>;
}

export function BackgroundImageObject({ image, height, width = W, selected, print, tool, onSelect, onMove, onScale, onRotate }: { image: BackgroundImage; height: number; /** The board's width in map units: 731 when it stands. */ width?: number; selected: boolean; print: boolean; tool: Tool; onSelect?: () => void; onMove?: (point: Point) => void; onScale?: () => void; onRotate?: () => void }) {
  const cx = image.x + image.width / 2;
  const cy = image.y + image.height / 2;
  const cropX = image.crop.left * image.naturalWidth;
  const cropY = image.crop.top * image.naturalHeight;
  const cropWidth = Math.max(1, image.naturalWidth * (1 - image.crop.left - image.crop.right));
  const cropHeight = Math.max(1, image.naturalHeight * (1 - image.crop.top - image.crop.bottom));
  return <g className={cn("background-image", selected && "selected", image.locked && "locked")} opacity={image.opacity} transform={`rotate(${image.rotation} ${cx} ${cy})`} onPointerDown={!print && tool === "select" ? (event) => { event.stopPropagation(); onSelect?.(); if (!image.locked) { const svg = event.currentTarget.ownerSVGElement; if (svg) onMove?.(canvasPointRaw(svg, event.clientX, event.clientY, height, width)); } } : undefined}>
    <svg x={image.x} y={image.y} width={image.width} height={image.height} viewBox={`${cropX} ${cropY} ${cropWidth} ${cropHeight}`} preserveAspectRatio="none"><image href={image.dataUrl} width={image.naturalWidth} height={image.naturalHeight} preserveAspectRatio="none" /></svg>
    {!print && selected && <rect className="image-bounds" x={image.x} y={image.y} width={image.width} height={image.height} fill="none" />}
    {!print && selected && !image.locked && <>
      <line className="image-rotate-guide" x1={cx} y1={image.y} x2={cx} y2={image.y - 30} />
      <g className="image-scale-handle" transform={`translate(${image.x + image.width},${image.y + image.height})`} onPointerDown={(event) => { event.stopPropagation(); onScale?.(); }}><g className="handle-size"><circle className="point-hit" r="18" /><rect x="-7" y="-7" width="14" height="14" rx="2" /></g></g>
      <g className="image-rotate-handle" transform={`translate(${cx},${image.y - 30})`} onPointerDown={(event) => { event.stopPropagation(); onRotate?.(); }}><g className="handle-size"><circle className="point-hit" r="18" /><circle r="7" /></g></g>
    </>}
  </g>;
}

export function NoteBoxObject({ note, height, width = W, selected, print, tool, onSelect, onMove, onResize, onToggle, versionLine }: { versionLine?: string; note: NoteBox; height: number; /** The board's width in map units: 731 when it stands. */ width?: number; selected: boolean; print: boolean; tool: Tool; onSelect?: (id: string) => void; onMove?: (id: string, point: Point) => void; onResize?: (id: string) => void; onToggle?: (id: string) => void }) {
  const collapsedHeight = note.collapsed ? 26 : note.height;
  return <g className={cn("note-box", note.kind === "playtest" && "playtest", selected && "selected", note.locked && "locked")} transform={`translate(${note.x},${note.y})`} onPointerDown={!print && tool === "select" ? (event) => { event.stopPropagation(); onSelect?.(note.id); if (!note.locked) { const svg = event.currentTarget.ownerSVGElement; if (svg) onMove?.(note.id, canvasPointRaw(svg, event.clientX, event.clientY, height, width)); } } : undefined}>
    <rect className="note-box-bg" width={note.width} height={collapsedHeight} rx="8" />
    <foreignObject x="0" y="0" width={Math.max(0, note.width - 20)} height={collapsedHeight}><div {...{ xmlns: "http://www.w3.org/1999/xhtml" }} className={cn("note-box-text", note.collapsed && "one-line")}>{note.kind === "playtest"
      // Drawn by the editor: the version, a line to write the date played on, and where the players go.
      ? <><strong className="playtest-version">{versionLine}</strong><span className="playtest-line">Played:<i /></span><span className="playtest-back">Players: write their names on the back</span></>
      : note.text}</div></foreignObject>
    {!print && <g className="note-fold" transform={`translate(${note.width - 11},11)`} onPointerDown={(event) => { event.stopPropagation(); onToggle?.(note.id); }}>
      <circle className="point-hit" r="11" />
      <path d={note.collapsed ? "M-4,-2 L0,2 L4,-2" : "M-4,2 L0,-2 L4,2"} fill="none" stroke="#7a6420" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </g>}
    {!print && selected && !note.locked && !note.collapsed && <g className="note-resize-handle" transform={`translate(${note.width},${note.height})`} onPointerDown={(event) => { event.stopPropagation(); onResize?.(note.id); }}><g className="handle-size"><circle className="point-hit" r="18" /><rect x="-7" y="-7" width="14" height="14" rx="2" /></g></g>}
  </g>;
}

export function BackgroundObject({ shape, height, width = W, selected, print, tool, onSelect, onPoint, onLabel, onMove, activePoint, onPointRemove, editing, onEdit }: { shape: BackgroundShape; height: number; width?: number; selected: boolean; print: boolean; tool: Tool; onSelect?: (id: string) => void; onPoint?: (id: string, index: number) => void; onLabel?: (id: string) => void; onMove?: (id: string, clientX: number, clientY: number, shift: boolean) => void; activePoint?: number; onPointRemove?: (id: string, index: number) => void; editing?: boolean; onEdit?: (id: string, clientX: number, clientY: number, shift: boolean) => void }) {
  const points = shape.points.map((point) => `${point.x},${point.y}`).join(" ");
  // One or two points are not yet an area (nor one point a line): nothing is drawn of it, not even its name, until it is.
  const incomplete = shape.type === "area" ? shape.points.length < 3 : shape.type === "line" ? shape.points.length < 2 : false;
  const anchor = shape.type === "label" ? shape.points[0] : (shape.labelPoint ?? automaticLabelPoint(shape, height, width));
  const labelAtRightEdge = Boolean(anchor && anchor.x > width - 140);
  const handleX = anchor ? Math.max(18, Math.min(width - 18, anchor.x)) : 0;
  const handleY = anchor ? Math.max(24, Math.min(height - 18, anchor.y)) : 0;
  const labelX = Math.max(18, Math.min(width - 18, handleX + (labelAtRightEdge ? -12 : 12)));
  const labelY = Math.max(24, Math.min(height - 18, handleY - 12));
  const labelAnchor = labelAtRightEdge ? "end" : "start";
  const pointRadius = editing ? 9 : 7;
  return <g className={cn("background-object", selected && "selected", shape.locked && "locked", editing && "editing")} onPointerDown={tool === "background" && onEdit ? (event) => {
    // In Draw background a click on a shape edits it (Shift and drag moves it); Alt lets the click through, to start a new shape on top of it.
    if (event.altKey) return;
    event.stopPropagation(); onEdit(shape.id, event.clientX, event.clientY, event.shiftKey);
  } : onSelect && tool === "select" ? (event) => { event.stopPropagation(); onSelect(shape.id); if (!shape.locked || event.shiftKey) onMove?.(shape.id, event.clientX, event.clientY, event.shiftKey); } : undefined}>
    {!print && editing && shape.type === "area" && <polygon className="edit-outline" points={points} fill="none" stroke="#f7a928" strokeOpacity=".6" strokeWidth={shape.strokeWidth + 5} strokeLinejoin="round" pointerEvents="none" />}
    {!print && editing && shape.type === "line" && <polyline className="edit-outline" points={points} fill="none" stroke="#f7a928" strokeOpacity=".6" strokeWidth={shape.strokeWidth + 5} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />}
    {shape.type === "area" && <polygon points={points} fill={shape.fill} fillOpacity={shape.opacity} stroke={shape.stroke} strokeOpacity={shape.opacity} strokeWidth={shape.strokeWidth} />}
    {shape.type === "line" && <polyline points={points} fill="none" stroke={shape.stroke} strokeOpacity={shape.opacity} strokeWidth={shape.strokeWidth} strokeLinecap="round" strokeLinejoin="round" />}
    {shape.type === "label" && anchor && <text x={labelX} y={labelY} textAnchor={labelAnchor} fill={shape.stroke} fillOpacity={shape.opacity}>{shape.label}</text>}
    {shape.type !== "label" && shape.label && anchor && !incomplete && <text x={labelX} y={labelY} textAnchor={labelAnchor} fill={shape.stroke} fillOpacity={Math.min(1, shape.opacity + .25)}>{shape.label}</text>}
    {!print && selected && !shape.locked && shape.points.map((point, index) => <g key={index} className={cn("background-point", activePoint === index && "active")} transform={`translate(${point.x},${point.y})`} onPointerDown={(event) => { event.stopPropagation(); onPoint?.(shape.id, index); }} onDoubleClick={(event) => { event.stopPropagation(); onPointRemove?.(shape.id, index); }}><g className="handle-size"><circle className="point-hit" r="18" /><circle r={pointRadius} /></g></g>)}
    {!print && selected && !shape.locked && shape.type !== "label" && anchor && <g className="background-label-handle" transform={`translate(${handleX},${handleY})`} onPointerDown={(event) => { event.stopPropagation(); onLabel?.(shape.id); }}><g className="handle-size"><circle className="point-hit" r="20" /><rect x="-7" y="-7" width="14" height="14" rx="2" transform="rotate(45)" /></g></g>}
  </g>;
}

export function StopSymbolGlyph({ stop, radius, color }: { stop: Stop; radius: number; color: string }) {
  const symbol = stop.symbol ?? "none";
  if (symbol === "dot") return <circle className="stop-symbol" r={radius * .38} fill={color} />;
  if (symbol === "dash") return <rect className="stop-symbol" x={-radius * .62} y={-1.4} width={radius * 1.24} height="2.8" rx="1.4" fill={color} />;
  if (symbol === "cross") return <g className="stop-symbol" stroke={color} strokeWidth="2.2" strokeLinecap="round"><line x1={-radius * .55} y1={-radius * .55} x2={radius * .55} y2={radius * .55} /><line x1={-radius * .55} y1={radius * .55} x2={radius * .55} y2={-radius * .55} /></g>;
  if (symbol === "letter") return <text className="stop-symbol stop-letter" textAnchor="middle" dominantBaseline="central" fontSize={radius * 1.15} fill={color}>{(stop.letter || "A").slice(0, 2).toUpperCase()}</text>;
  return null;
}


// The name hangs off the stop at a bearing the user can turn, so it can be moved clear of a route
// without detaching it from the stop it belongs to. It is centred on a point at that bearing and then
// pushed outwards by `labelPush` × half its own width and height (`transform-box: fill-box` makes the
// percentages refer to the text's own box). That slides it continuously round the stop. Snapping the
// text anchor between end, middle and start made it jump half its width near the top and bottom.
// `labelBox` in map-analysis.ts reproduces the same box.
// With `onGrab`, the name can be taken with the pointer and turned round the stop; the editor works
// out the angle as the pointer moves. Grabbing it never starts a drag of the stop itself.
// `scale` is how much bigger than the standard board's 12 units of type a name is drawn (a map's own name size, in millimetres, over its board's size): 1 draws what it always did.
export function StopLabel({ stop, radius, boardWidth, onGrab, scale = 1 }: { stop: Stop; radius: number; boardWidth?: number; onGrab?: (shiftHeld: boolean) => void; scale?: number }) {
  const angle = stop.labelAngle ?? defaultLabelAngle(stop, boardWidth);
  const rad = angle * Math.PI / 180, distance = radius + 9 * scale;
  const push = labelPush(angle);
  return <text x={Math.cos(rad) * distance} y={Math.sin(rad) * distance} dy="0.35em" textAnchor="middle"
    className={onGrab ? "stop-label-handle" : undefined} onPointerDown={onGrab ? (event) => { event.stopPropagation(); event.preventDefault(); onGrab(event.shiftKey); } : undefined}
    style={{ transformBox: "fill-box", transform: `translate(${(push.x * 50).toFixed(2)}%, ${(push.y * 50).toFixed(2)}%)`, ...(scale !== 1 ? { fontSize: 12 * scale, strokeWidth: 4 * scale } : {}) }}>{stop.name}</text>;
}
