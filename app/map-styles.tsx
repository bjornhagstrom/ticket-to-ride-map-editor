"use client";

// The style library: one place to create and edit every kind of reusable appearance the map has.
// Applying a style stays in the Properties panel, where the object is; defining one lives here, so
// the panel is about the thing you clicked rather than about the map's vocabulary.
import { useMemo, useState } from "react";
import { boardOf, orientationLabels, orientationOf, type Orientation } from "./board";
import { BoardPreview } from "./board-preview";
import type { BoardChoice } from "./map-storage";
import { Download, Plus, RotateCcw, Trash2 } from "lucide-react";
import { bandCuts, mapDiameter } from "./map-analysis";
import { DeckRulesPanel } from "./deck-rules-panel";
import { MapArtwork, notchedSlotPath, ovalSlotPath, tunnelSlotPath } from "./map-artwork";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { cn } from "@/lib/utils";
import { DEFAULT_PLAYERS, PANEL_MM, applyWagonSizes, laneGapMmOf, realWagon, wagonOf, type WagonSizes, BOARD_PRESETS, hasPanelProfile, boardDefinition, LANES_OPEN_FROM, LANES_OPEN_FROM_RANGE, laneRuleOpeningFrom, lanesOpenFrom, DEFAULT_TICKET_BANDS, DEFAULT_TICKET_MIX, TICKET_MIX_PRESETS, colorLabels, DEFAULT_WAGONS_PER_PLAYER, DEFAULT_STARTING_TICKETS, DEFAULT_KEPT_TICKETS, type MapData, formatId, PRESET_FORMATS, MAX_PANELS, routeColors, stopSizeMeta, type RouteTypeStyle, type StopTypeStyle, type WagonShape, wagonShapeMetaOf, wagonShapeMeta } from "./map-data";

export type StyleKind = "map" | "ticket" | "stop" | "route" | "defaults";
export type StyleTarget = { kind: StyleKind; id?: string };

const kindMeta: Record<StyleKind, { label: string; blurb: string }> = {
  map: { label: "Map", blurb: "Basic map settings." },
  ticket: { label: "Deck rules", blurb: "The rules the editor follows when it builds a full deck of tickets on this map — ours, which are fixed, or a set of your own made from one of them — and where a ticket stops being short and starts being long, with how much of the deck belongs in each band." },
  stop: { label: "Stop types", blurb: "What each kind of stop looks like on the map." },
  route: { label: "Route types", blurb: "Line thickness and dash pattern per type. Colour comes from each route, so types are told apart by shape; only a route that is on the board from the start takes the colour of its type." },
  defaults: { label: "Default object style", blurb: "The style the next stop or route you draw will get. These are settings for your pen, not for the map: changing them leaves everything already drawn exactly as it is." },
};
const styleKinds: StyleKind[] = ["stop", "route"];

const dashPresets = [
  { value: "", label: "Solid" },
  { value: "4 4", label: "Fine dashes" },
  { value: "10 6", label: "Dashes" },
  { value: "2 5", label: "Dotted" },
  { value: "14 4 2 4", label: "Dash-dot" },
];
const dashOptions = (current: string) => dashPresets.some((preset) => preset.value === current)
  ? dashPresets
  : [...dashPresets, { value: current, label: `Custom (${current})` }];

export type EditorDefaults = {
  stopType: string; setStopType: (value: string) => void;
  stopSize: string; setStopSize: (value: string) => void;
  routeType: string; setRouteType: (value: string) => void;
  routeColor: string; setRouteColor: (value: string) => void;
  routeCurved: boolean; setRouteCurved: (value: boolean) => void;
  routeLineStyle: string | undefined; setRouteLineStyle: (value: string | undefined) => void;
  linkParallel: boolean; setLinkParallel: (value: boolean) => void;
};

const clampCount = (raw: string, fallback: number): number => {
  const number = Math.round(Number(raw));
  return Number.isFinite(number) && number >= 1 ? number : fallback;
};

// Any number of fold panels, from 1 to MAX_PANELS along each side (not one panel alone), the long side first: a board taller than wide is the wide one standing, and
// whether it stands is the Orientation beside it. For the odd board, so it is one button. Under "Real sizes" a board that is not of standard panels is described in
// millimetres: a panel (as the board lies, long side first), a wagon, a stop across and the capitals of the names; what is left empty is the standard.
type RealSizes = { panelLong: string; panelShort: string; wagon: string; stop: string; name: string };
const sizesOf = (data: Pick<MapData, "panelMm" | "wagonMm" | "stopMm" | "nameMm">): RealSizes => ({ panelLong: data.panelMm ? String(data.panelMm.width) : "", panelShort: data.panelMm ? String(data.panelMm.height) : "", wagon: data.wagonMm && hasPanelProfile(data) ? String(data.wagonMm.length) : "", stop: data.stopMm !== undefined ? String(data.stopMm) : "", name: data.nameMm !== undefined ? String(data.nameMm) : "" });
function CustomBoardSize({ data, onApply }: { data: MapData; onApply: (choice: BoardChoice) => void }) {
  const current = boardDefinition(data);
  const custom = !PRESET_FORMATS.includes(data.format) || hasPanelProfile(data);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(String(custom ? current.columns : 4));
  const [short, setShort] = useState(String(custom ? current.rows : 3));
  const [real, setReal] = useState<RealSizes>(sizesOf(data));
  const asked = { long: Number(long), short: Number(short) };
  const valid = (n: number) => Number.isInteger(n) && n >= 1 && n <= MAX_PANELS;
  const filled = (value: string) => value.trim() !== "";
  const within = (value: string, low: number, high: number) => Number.isFinite(Number(value)) && Number(value) >= low && Number(value) <= high;
  const panelGiven = filled(real.panelLong) || filled(real.panelShort);
  const panel = panelGiven && within(real.panelLong, 40, 1500) && within(real.panelShort, 40, 1500) ? { width: Number(real.panelLong), height: Number(real.panelShort) } : undefined;
  const problem = !valid(asked.short) ? `The short side needs a whole number of panels, from 1 to ${MAX_PANELS}.` : !valid(asked.long) || asked.long < 2 ? `The long side needs a whole number of panels, from 2 to ${MAX_PANELS}.` : asked.short > asked.long ? "The short side cannot have more panels than the long side. To stand the board up, use Orientation."
    : panelGiven && !panel ? "A panel is 40 to 1500 mm on each side: give both, long side first."
    : panel && Number(real.panelShort) > Number(real.panelLong) ? "The panel's short side cannot be longer than its long side: give the long side first, and use Orientation to stand the board up."
    : panel && asked.short * panel.height > asked.long * panel.width ? "That makes a board taller than wide: give the panels the other way round, and use Orientation to stand it."
    : filled(real.wagon) && !within(real.wagon, 5, 60) ? "A wagon is 5 to 60 mm long."
    : filled(real.stop) && !within(real.stop, 3, 40) ? "A stop is 3 to 40 mm across."
    : filled(real.name) && !within(real.name, 1.5, 20) ? "The capitals of a name are 1.5 to 20 mm high." : "";
  const size = problem ? null : boardDefinition({ format: formatId(asked.short, asked.long), panelMm: panel });
  const open_ = () => { setLong(String(custom ? current.columns : 4)); setShort(String(custom ? current.rows : 3)); setReal(sizesOf(data)); setOpen(true); };
  const field = (id: string, label: string, key: keyof RealSizes, hint: string) => <div><Label htmlFor={id}>{label}</Label><Input id={id} type="number" inputMode="decimal" min={0} step="any" placeholder={hint} value={real[key]} onChange={(event) => setReal({ ...real, [key]: event.target.value })} /></div>;
  return <>
    <Button type="button" variant="outline" size="sm" id="settings-custom-board" className="settings-custom-board" onClick={open_}>{custom ? "Change custom size…" : "Custom size…"}</Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Custom board size</DialogTitle>
          <DialogDescription>Count the fold panels along each side. A panel is about 263 mm square, as on the standard board, unless you give its real size below.</DialogDescription>
        </DialogHeader>
        <div className="custom-board-fields">
          <div><Label htmlFor="custom-board-long">Long side, in panels</Label><Input id="custom-board-long" type="number" inputMode="numeric" min={1} max={MAX_PANELS} value={long} onChange={(event) => setLong(event.target.value)} /></div>
          <div><Label htmlFor="custom-board-short">Short side, in panels</Label><Input id="custom-board-short" type="number" inputMode="numeric" min={1} max={MAX_PANELS} value={short} onChange={(event) => setShort(event.target.value)} /></div>
        </div>
        <details className="custom-board-real" open={Object.values(sizesOf(data)).some(Boolean)}>
          <summary>Real sizes, in millimetres (for a small board)</summary>
          <p className="helper">Measure the real board and say what it is: the panel as the board lies (the long side first), a wagon, across a stop, and the capital letters of the stop names. Empty is the standard. The width and gap of the wagon set under Wagon spaces are kept; without them they follow its length.</p>
          <div className="custom-board-fields">
            {field("custom-board-panel-long", "Panel, long side", "panelLong", "263.3")}
            {field("custom-board-panel-short", "Panel, short side", "panelShort", "262.5")}
            {field("custom-board-wagon", "Wagon length", "wagon", "20")}
            {field("custom-board-stop", "Across a stop", "stop", "9")}
            {field("custom-board-name", "Capital letters", "name", "6")}
          </div>
        </details>
        <p className="helper custom-board-result" role="status">{problem || (size ? `${asked.long} panels along the long side and ${asked.short} along the short: ${size.widthMm.toLocaleString("en-GB")} × ${size.heightMm.toLocaleString("en-GB")} mm. Everything on the map keeps its place on the board, stretched to fit.` : "")}</p>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button type="button" id="custom-board-apply" disabled={Boolean(problem)} onClick={() => {
            // A size given with no panel is on the standard panels of the board. A wagon given here keeps the width, gap and margin the map has (from Wagon spaces
            // or a file); one left empty is no real size, so a map with spaces of its own on standard panels stays on standard panels and keeps them.
            const anySize = filled(real.wagon) || filled(real.stop) || filled(real.name);
            const wagonLength = Number(real.wagon);
            const wagonMm = !filled(real.wagon) ? undefined : { ...(data.wagonMm ?? {}), length: wagonLength };
            const profile = panel || anySize ? { panelMm: panel ?? { ...PANEL_MM }, ...(wagonMm ? { wagonMm } : {}), ...(filled(real.stop) ? { stopMm: Number(real.stop) } : {}), ...(filled(real.name) ? { nameMm: Number(real.name) } : {}) } : undefined;
            onApply({ format: formatId(asked.short, asked.long), profile });
            setOpen(false);
          }}>Use this size</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}

// The wagon spaces as they are drawn and printed, on any board (the BGG thread, 2026-11-17). A field is kept as typed while it is being typed; what the map
// holds is shown again when it changes from elsewhere (undo, another board).
type WagonFields = Record<keyof WagonSizes, string>;
const WAGON_KEYS: (keyof WagonSizes)[] = ["length", "width", "gap", "laneGap"];
const round1 = (value: number) => Math.round(value * 10) / 10;
// The sizes in use, as the fields show them (to a tenth of a millimetre).
const effectiveSizes = (data: MapData): Required<WagonSizes> => { const w = wagonOf(data); return { length: round1(w.length), width: round1(w.width), gap: round1(w.gap), laneGap: round1(laneGapMmOf(data)) }; };
// The same sizes, a field left empty counting as the size in use.
const sameEffective = (a: WagonSizes, b: Required<WagonSizes>) => WAGON_KEYS.every((key) => a[key] === undefined || Math.abs((a[key] as number) - b[key]) < 0.05);
// The board's own wagon length: a small board's, kept in its profile; on standard panels, or a profile of no known board, the one the map has there, else 20.
const standardLength = (data: MapData): number => {
  if (!hasPanelProfile(data)) return realWagon.length;
  const preset = BOARD_PRESETS.find((item) => item.profile && item.format === data.format && item.profile.panelMm.width === data.panelMm?.width && item.profile.panelMm.height === data.panelMm?.height);
  return preset?.profile?.wagonMm.length ?? wagonOf(data).length;
};
// What is written for the sizes asked: a size equal to the standard is left out (a length on a small board is part of its profile and always written).
const storedFor = (data: MapData, asked: WagonSizes): WagonSizes => {
  const length = asked.length ?? (hasPanelProfile(data) ? standardLength(data) : undefined);
  const base = length ?? realWagon.length, k = base / realWagon.length;
  const own = (value: number | undefined, standard: number) => (value === undefined || Math.abs(value - round1(standard)) < 0.05 ? undefined : value);
  return {
    length: !hasPanelProfile(data) && length !== undefined && Math.abs(length - realWagon.length) < 0.05 ? undefined : length,
    width: own(asked.width, realWagon.width * k),
    gap: own(asked.gap, realWagon.gap * k),
    laneGap: own(asked.laneGap, laneGapMmOf({})),
  };
};
// The board's standard sizes: its own wagon length, the width and gap in proportion, the standard gap between lanes; an end margin a file brought stays.
const withStandardSizes = (draft: MapData): MapData => applyWagonSizes(draft, { length: hasPanelProfile(draft) ? standardLength(draft) : undefined });
const fieldsOf = (sizes: Required<WagonSizes>): WagonFields => ({ length: String(sizes.length), width: String(sizes.width), gap: String(sizes.gap), laneGap: String(sizes.laneGap) });
const sizesOfFields = (fields: WagonFields): WagonSizes => Object.fromEntries(WAGON_KEYS.map((key) => [key, fields[key].trim() === "" ? undefined : Number(fields[key])])) as WagonSizes;
const WAGON_RANGES: Record<keyof WagonSizes, [number, number]> = { length: [5, 60], width: [2, 30], gap: [0, 30], laneGap: [0, 30] };
function WagonSpaces({ data, change }: { data: MapData; change: (fn: (draft: MapData) => MapData) => void }) {
  // The sizes in use stand in the fields as values to type over (the owner, 2026-11-21); a value equal to the board's standard is not written, so a map at the
  // standard sizes is the file it always was and follows the standard of whatever board it is moved to.
  const effective = effectiveSizes(data);
  const effectiveKey = JSON.stringify(effective);
  const [fields, setFields] = useState<WagonFields>(fieldsOf(effective));
  const [seenKey, setSeenKey] = useState(effectiveKey);
  if (seenKey !== effectiveKey) {
    // The map changed: the fields show it, unless they already say it (never while a person is typing what is already held).
    setSeenKey(effectiveKey);
    if (!sameEffective(sizesOfFields(fields), effective)) setFields(fieldsOf(effective));
  }
  const asked = sizesOfFields(fields);
  const out = WAGON_KEYS.filter((key) => { const value = asked[key]; return value !== undefined && !(Number.isFinite(value) && value >= WAGON_RANGES[key][0] && value <= WAGON_RANGES[key][1]); });
  const problem = out.includes("length") ? "A wagon space is 5 to 60 mm long." : out.includes("width") ? "A wagon space is 2 to 30 mm wide." : out.length ? "A gap is 0 to 30 mm." : "";
  const standardNow = sameEffective(effective, effectiveSizes(withStandardSizes(structuredClone(data))));
  const edit = (key: keyof WagonSizes, text: string) => {
    const next = { ...fields, [key]: text };
    setFields(next);
    const sizes = sizesOfFields(next);
    const bad = WAGON_KEYS.some((k) => { const value = sizes[k]; return value !== undefined && !(Number.isFinite(value) && value >= WAGON_RANGES[k][0] && value <= WAGON_RANGES[k][1]); });
    // Written only when what would be stored differs from what is (a field emptied is the standard for that size).
    if (!bad && JSON.stringify(storedFor(data, sizes)) !== JSON.stringify(storedFor(data, effective))) change((draft) => applyWagonSizes(draft, storedFor(draft, sizes)));
  };
  // A field left empty shows the size in use again: the standard, once the map has been told.
  const leave = () => setFields(fieldsOf(effectiveSizes(data)));
  const field = (key: keyof WagonSizes, id: string, label: string) => <div><Label htmlFor={id}>{label}</Label><Input id={id} type="number" inputMode="decimal" min={WAGON_RANGES[key][0]} max={WAGON_RANGES[key][1]} step="any" value={fields[key]} aria-invalid={out.includes(key) || undefined} aria-describedby={out.includes(key) ? "wagon-sizes-problem" : "wagon-sizes-status"} onChange={(event) => edit(key, event.target.value)} onBlur={() => { if (fields[key].trim() === "") leave(); }} /></div>;
  return <fieldset className="wagon-sizes"><legend>Wagon spaces, in millimetres</legend>
    <div className="settings-pair wagon-sizes-fields">
      {field("length", "settings-wagon-length", "Length")}
      {field("width", "settings-wagon-width", "Width")}
      {field("gap", "settings-wagon-gap", "Between spaces")}
      {field("laneGap", "settings-lane-gap", "Between lanes")}
    </div>
    {problem && <p id="wagon-sizes-problem" className="helper helper-warning wagon-sizes-problem" role="status">{problem}</p>}
    <div className="wagon-sizes-standard">
      <p id="wagon-sizes-status" className="helper" role="status">{standardNow ? "These are the standard sizes for this board." : "These are the map\u2019s own sizes."}</p>
      <Button type="button" variant="outline" size="sm" disabled={standardNow} onClick={() => { change((draft) => withStandardSizes(draft)); }}>Use the standard</Button>
    </div>
    <p className="helper">The wagon spaces as they are drawn and printed: type over a size to change it. A size equal to the board&apos;s standard follows the board (20 × 9 mm with 5.5 mm between spaces on standard panels, larger on a small board&apos;s), and 2.5 mm between the two lanes of a double route (3 mm more when they have a wagon style of their own). The length and the gap between spaces also decide how many spaces a new route gets and what Map balance calls short or long; the lanes of a double route follow the width.</p>
  </fieldset>;
}

export function SettingsDialog({ open, onOpenChange, target, onTarget, data, change, defaults, onChoosePreset, onApplyBoard, onChangeOrientation, exportReminder, onStartOver, onExport }: {
  onStartOver: () => void;
  onExport: () => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: StyleTarget;
  onTarget: (target: StyleTarget) => void;
  data: MapData;
  change: (fn: (draft: MapData) => MapData) => void;
  defaults: EditorDefaults;
  onChoosePreset: (id: string) => void;
  onApplyBoard: (choice: BoardChoice) => void;
  onChangeOrientation: (orientation: Orientation) => void;
  exportReminder: { on: boolean; onChange: (on: boolean) => void };
}) {
  const kind = target.kind;
  const lists: Record<string, { id: string; label: string }[]> = {
    stop: data.stopTypeStyles, route: data.routeTypeStyles, wagon: data.wagonStyles, line: data.lineStyles,
  };
  const list = lists[kind] ?? [];
  const selected = list.find((style) => style.id === target.id) ?? list[0];
  const totalSpaces = data.routes.reduce((sum, route) => sum + route.length, 0);
  const diameter = useMemo(() => mapDiameter(data), [data]);
  const players = data.players ?? DEFAULT_PLAYERS;
  const laneFrom = lanesOpenFrom(data.laneRule);
  // Which board of the list the map is on: a preset of the list, or its own ("custom").
  const boardId = hasPanelProfile(data)
    ? BOARD_PRESETS.find((p) => p.profile && p.format === data.format && p.profile.panelMm.width === data.panelMm?.width && p.profile.panelMm.height === data.panelMm?.height)?.id ?? "custom"
    : data.format === "board-2x3" ? "standard" : data.format === "board-2x4" ? "extended" : "custom";
  // A map with nothing on it yet: say what is worth doing now and what can wait.
  const fresh = data.stops.length === 0 && data.routes.length === 0;

  const usage = (styleId: string) => kind === "stop" ? data.stops.filter((stop) => stop.type === styleId).length
    : kind === "route" ? data.routes.filter((route) => route.type === styleId).length
    : data.routes.filter((route) => route.lineStyle === styleId).length;

  const update = (values: Record<string, unknown>) => change((draft) => {
    const found = (draft[listKey(kind)] as { id: string }[]).find((style) => style.id === selected.id);
    if (found) Object.assign(found, values);
    return draft;
  });

  const create = () => {
    const id = `${kind}-${Date.now()}`;
    change((draft) => { (draft[listKey(kind)] as unknown[]).push(blankStyle(kind, id)); return draft; });
    onTarget({ kind, id });
  };

  const remove = (styleId: string) => {
    change((draft) => {
      draft[listKey(kind)] = (draft[listKey(kind)] as { id: string }[]).filter((style) => style.id !== styleId) as never;
      return draft;
    });
    onTarget({ kind });
  };

  // A type that objects point at cannot be removed without orphaning them; a decorative style can,
  // because removing it just puts those routes back to their default appearance.
  const locked = (kind === "stop" || kind === "route") && (usage(selected?.id ?? "") > 0 || list.length <= 1);

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="style-dialog">
      <DialogHeader><DialogTitle>Settings</DialogTitle><DialogDescription>Everything that applies to the whole map. Settings for one stop or one route stay in the Properties panel.</DialogDescription></DialogHeader>
      <div className="settings-layout">
        <nav className="settings-nav">
          {(Object.keys(kindMeta) as StyleKind[]).map((key) => <button key={key} type="button" className={cn("settings-nav-item", key === kind && "active")} onClick={() => onTarget({ kind: key })}>
            {kindMeta[key].label}{lists[key] && <small>{lists[key].length}</small>}
          </button>)}
        </nav>
        <div className="settings-body">
          <p className="helper">{kindMeta[kind].blurb}</p>

          {kind === "ticket" && (() => {
            const bands = data.ticketBands ?? DEFAULT_TICKET_BANDS;
            const mix = data.ticketMix ?? DEFAULT_TICKET_MIX;
            const cuts = bandCuts(diameter, bands);
            const total = mix.short + mix.medium + mix.long;
            const setBands = (next: Partial<typeof bands>) => change((draft) => {
              const merged = { ...bands, ...next };
              // The two boundaries cannot cross each other.
              draft.ticketBands = { medium: Math.min(merged.medium, merged.long), long: Math.max(merged.medium, merged.long) };
              return draft;
            });
            const setMix = (next: Partial<typeof mix>) => change((draft) => { draft.ticketMix = { ...mix, ...next }; return draft; });
            // Typed in wagon spaces, which is what a designer counts, and kept as a share of the
            // map's longest journey, which is what carries between maps of different sizes.
            const edge = (id: string, label: string, value: number, key: "medium" | "long") => <div key={id}>
              <Label htmlFor={id}>{label}</Label>
              <Input id={id} type="number" min={1} max={Math.max(1, diameter)} step={1} disabled={diameter < 2}
                value={diameter ? Math.round(value * diameter) : ""}
                onChange={(event) => { if (!diameter) return; const spaces = Math.min(diameter, Math.max(1, Math.round(Number(event.target.value) || 1))); setBands({ [key]: spaces / diameter }); }} />
            </div>;
            const share = (id: string, label: string, value: number, key: "short" | "medium" | "long") => <div key={id}>
              <Label htmlFor={id}>{label}</Label>
              <Input id={id} type="number" min={0} max={100} value={value}
                onChange={(event) => setMix({ [key]: Math.min(100, Math.max(0, Math.round(Number(event.target.value) || 0))) })} />
            </div>;
            return <><DeckRulesPanel data={data} change={change} /><h4 className="deck-rules-subhead">Ticket lengths</h4><div className="ticket-mix">
              <div className="mix-fields">
                {edge("mix-medium-edge", "Short up to · spaces", bands.medium, "medium")}
                {edge("mix-long-edge", "Far from · spaces", bands.long, "long")}
              </div>
              <p className="helper">{diameter < 2
                ? "Draw some routes first: the boundaries are counted against the longest journey on the map, and there is not one yet."
                : `Counted in wagon spaces along the shortest route between two stops. The longest journey on this map is ${diameter} spaces, so a ticket of ${cuts.medium} spaces or fewer is short, one of ${cuts.long} or more is far, and the rest are medium. (A ticket marked long is another thing: it belongs to a separate long deck.)`}</p>
              <p className="helper">Kept as a share of that longest journey rather than as a fixed number, so the same mix means the same thing if you change the board size or follow another map. That is also how the official decks were measured.</p>

              <div className="mix-fields">
                {share("mix-short", "Short %", mix.short, "short")}
                {share("mix-medium", "Medium %", mix.medium, "medium")}
                {share("mix-long", "Long %", mix.long, "long")}
              </div>
              {total !== 100
                ? <p className="helper helper-warning">These add up to {total} %, not 100. When the editor builds a deck it reads them as proportions all the same, but the numbers are easier to judge when they add up.</p>
                : <p className="helper">The share of the deck that should sit in each band. A full deck of tickets is built to this, and its dialog shows the current deck and the proposed one against it.</p>}

              <div className="mix-presets">
                <p className="eyebrow">Follow an official map</p>
                {TICKET_MIX_PRESETS.map((preset) => <button type="button" key={preset.id} className={cn("mix-preset", mix.short === preset.mix.short && mix.medium === preset.mix.medium && mix.long === preset.mix.long && "chosen")}
                  onClick={() => change((draft) => { draft.ticketMix = { ...preset.mix }; draft.ticketBands = { ...DEFAULT_TICKET_BANDS }; return draft; })}>
                  <strong>{preset.label}</strong>
                  <span>{preset.mix.short} / {preset.mix.medium} / {preset.mix.long} %</span>
                  <em>{preset.note}</em>
                </button>)}
              </div>
            </div></>;
          })()}

          {kind === "map" && <div className="style-fields">
            {fresh && <p className="helper settings-start">A board format is all you need to begin. The rest — ticket lengths, stop and route types, what a new object looks like — is listed on the left and can wait until you want it.</p>}
            <div className="settings-board">
              <div className="settings-board-fields">
                <fieldset id="settings-format" className="settings-radios"><legend>Board format (# of panels)</legend>
                  {BOARD_PRESETS.map((preset) => { const shape = boardOf({ format: preset.format, orientation: preset.orientation ?? data.orientation, panelMm: preset.profile?.panelMm }); const value = preset.profile ? preset.id : preset.format; return <label key={preset.id} className="print-option">
                    <input type="radio" name="settings-format" value={value} checked={boardId === preset.id} onChange={() => onChoosePreset(preset.id)} />
                    <span><strong>{preset.label}</strong><small>{`${shape.widthMm.toLocaleString("en-GB")} × ${shape.heightMm.toLocaleString("en-GB")} mm${preset.profile ? " standing or lying as chosen" : ""}, ${shape.columns * shape.rows} panels`.replace(" standing or lying as chosen", preset.orientation === "portrait" ? ", standing" : preset.orientation === "landscape" ? ", lying" : "")}</small></span>
                  </label>; })}
                  {boardId === "custom" && <label className="print-option">
                    <input type="radio" name="settings-format" value="custom" checked onChange={() => undefined} />
                    <span><strong>{boardDefinition(data).label}</strong><small>{`${boardOf(data).widthMm.toLocaleString("en-GB")} × ${boardOf(data).heightMm.toLocaleString("en-GB")} mm, ${boardDefinition(data).columns * boardDefinition(data).rows} panels`}</small></span>
                  </label>}
                  <CustomBoardSize data={data} onApply={onApplyBoard} />
                  <p className="helper settings-format-help">The shape of the game board. <strong>You can change this whenever you like.</strong></p>
                </fieldset>
                <fieldset id="settings-orientation" className="settings-radios"><legend>Orientation</legend>
                  {(Object.keys(orientationLabels) as Orientation[]).map((key) => <label key={key} className="print-option">
                    <input type="radio" name="settings-orientation" value={key} checked={orientationOf(data) === key} onChange={() => onChangeOrientation(key)} />
                    <span><strong>{orientationLabels[key]}</strong></span>
                  </label>)}
                  <p className="helper settings-orientation-help">Whether the board lies or stands. Changing it turns everything on the map a quarter turn, and the ticket cards turn with it.</p>
                </fieldset>
              </div>
              <BoardPreview data={data} />
            </div>
            <WagonSpaces data={data} change={change} />
            <div className="settings-pair">
              <div><Label htmlFor="settings-players-min">Players, fewest</Label>
                <Input id="settings-players-min" type="number" min={1} max={8} value={players.min}
                  onChange={(event) => change((draft) => { const min = clampCount(event.target.value, DEFAULT_PLAYERS.min); draft.players = { min, max: Math.max(min, players.max) }; return draft; })} /></div>
              <div><Label htmlFor="settings-players-max">Players, most</Label>
                <Input id="settings-players-max" type="number" min={1} max={8} value={players.max}
                  onChange={(event) => change((draft) => { const max = clampCount(event.target.value, DEFAULT_PLAYERS.max); draft.players = { min: Math.min(players.min, max), max }; return draft; })} /></div>
              <div><Label htmlFor="settings-lanes-from">Second lane opens from</Label>
                <NativeSelect id="settings-lanes-from" value={laneFrom === null ? "own" : String(laneFrom)}
                  onChange={(event) => change((draft) => { const rule = laneRuleOpeningFrom(Number(event.target.value)); if (rule) draft.laneRule = rule; else delete draft.laneRule; return draft; })}>
                  {laneFrom === null && <NativeSelectOption value="own">The map&apos;s own rule</NativeSelectOption>}
                  {Array.from({ length: LANES_OPEN_FROM_RANGE.max - LANES_OPEN_FROM_RANGE.min + 1 }, (_, i) => LANES_OPEN_FROM_RANGE.min + i).map((n) => <NativeSelectOption key={n} value={String(n)}>{n} players{n === LANES_OPEN_FROM ? " (standard)" : ""}</NativeSelectOption>)}
                </NativeSelect></div>
            </div>
            <p className="helper">How many players the map is built for. It sets how big a deck has to be to deal from, and whether the second lane of a double route is ever in play: the standard rule opens it only from {LANES_OPEN_FROM} players up. The box beside them sets that for this map{laneFrom === null ? " (it now holds a rule of its own, from a file, which choosing a number replaces)" : ""}{laneFrom !== null && players.max < laneFrom ? "; as it is, a double route is always worth one lane on this map" : ""}.</p>
            <div className="settings-pair">
              <div><Label htmlFor="settings-wagons">Wagons each</Label>
                <Input id="settings-wagons" type="number" min={1} max={99} value={data.wagonsPerPlayer ?? DEFAULT_WAGONS_PER_PLAYER}
                  onChange={(event) => change((draft) => { draft.wagonsPerPlayer = clampCount(event.target.value, DEFAULT_WAGONS_PER_PLAYER); return draft; })} /></div>
              <div><Label htmlFor="settings-starting-tickets">Tickets dealt</Label>
                <Input id="settings-starting-tickets" type="number" min={1} max={20} value={data.startingTickets ?? DEFAULT_STARTING_TICKETS}
                  onChange={(event) => change((draft) => {
                    draft.startingTickets = clampCount(event.target.value, DEFAULT_STARTING_TICKETS);
                    // Nobody can be made to keep more tickets than they were dealt.
                    draft.keptTickets = Math.min(draft.keptTickets ?? DEFAULT_KEPT_TICKETS, draft.startingTickets);
                    return draft;
                  })} /></div>
              <div><Label htmlFor="settings-kept-tickets">Tickets kept</Label>
                <Input id="settings-kept-tickets" type="number" min={1} max={data.startingTickets ?? DEFAULT_STARTING_TICKETS} value={data.keptTickets ?? DEFAULT_KEPT_TICKETS}
                  onChange={(event) => change((draft) => { draft.keptTickets = Math.min(clampCount(event.target.value, DEFAULT_KEPT_TICKETS), draft.startingTickets ?? DEFAULT_STARTING_TICKETS); return draft; })} /></div>
            </div>
            <p className="helper">How a game on this map is set up. The original game gives each player {DEFAULT_WAGONS_PER_PLAYER} wagons and deals {DEFAULT_STARTING_TICKETS} tickets, of which {DEFAULT_KEPT_TICKETS} must be kept; a smaller map usually wants fewer wagons.{hasPanelProfile(data) ? " The small official games give 15 (New York) or 16 (Amsterdam) wagons and seat 2 to 4 players: about 18 % of the board's spaces." : ""} {totalSpaces > 0 ? `This map has ${totalSpaces} wagon spaces in all, so one player's supply could claim about ${Math.round((data.wagonsPerPlayer ?? DEFAULT_WAGONS_PER_PLAYER) / totalSpaces * 100)}% of it.` : ""}</p>
            {/* Last: it belongs to this browser, not to the map. */}
            <label className="checkbox-row export-reminder-setting"><input type="checkbox" checked={exportReminder.on} onChange={(event) => exportReminder.onChange(event.target.checked)} />Remind me to export a copy now and then</label>
            <p className="helper">Your map is saved only in this browser. The reminder comes after a while of work without an export; it can be made rarer from the reminder itself, or turned off here. Kept in this browser, not in the map.</p>
            {/* Starting over belongs to the whole map, so it sits here, last, behind a confirmation. */}
            <div className="start-over">
              <h4>Start over</h4>
              <p className="helper">Clear this map away and begin again with an empty map. The map is kept only in this browser, so export it first if you want a copy.</p>
              <div className="start-over-actions"><Button variant="outline" size="sm" onClick={onExport}><Download />Export the map first</Button><Button variant="destructive" size="sm" onClick={onStartOver}><RotateCcw />Start over…</Button></div>
            </div>
          </div>}

          {kind === "defaults" && <div className="style-fields">
            <div className="colour-row">
              <div><Label>Stop type</Label><NativeSelect value={defaults.stopType} onChange={(event) => defaults.setStopType(event.target.value)}>{data.stopTypeStyles.map((style) => <NativeSelectOption key={style.id} value={style.id}>{style.label}</NativeSelectOption>)}</NativeSelect></div>
              <div><Label>Stop size</Label><NativeSelect value={defaults.stopSize} onChange={(event) => defaults.setStopSize(event.target.value)}>{Object.entries(stopSizeMeta).map(([key, meta]) => <NativeSelectOption key={key} value={key}>{meta.label}</NativeSelectOption>)}</NativeSelect></div>
            </div>
            <div className="colour-row">
              <div><Label>Route type</Label><NativeSelect value={defaults.routeType} onChange={(event) => defaults.setRouteType(event.target.value)}>{data.routeTypeStyles.map((style) => <NativeSelectOption key={style.id} value={style.id}>{style.label}</NativeSelectOption>)}</NativeSelect></div>
              <div><Label>Route colour</Label><NativeSelect value={defaults.routeColor} onChange={(event) => defaults.setRouteColor(event.target.value)}>{Object.keys(routeColors).map((key) => <NativeSelectOption key={key} value={key}>{colorLabels[key]}</NativeSelectOption>)}</NativeSelect></div>
            </div>
            <label className="checkbox-row"><input type="checkbox" checked={defaults.routeCurved} onChange={(event) => defaults.setRouteCurved(event.target.checked)} />Draw new routes as smooth curves</label>
            <label className="checkbox-row"><input type="checkbox" checked={defaults.linkParallel} onChange={(event) => defaults.setLinkParallel(event.target.checked)} />Shape the parallel lines of a double route together</label>
          </div>}

          {styleKinds.includes(kind) && <div className="style-columns">
            <div className="style-list">
              {list.map((style) => <button key={style.id} type="button" className={cn("style-entry", style.id === selected?.id && "active")} onClick={() => onTarget({ kind, id: style.id })}>
                <span>{style.label}</span>{kind === "route" && <RoutePreview style={style as RouteTypeStyle} />}<small>{usage(style.id) || ""}</small>
              </button>)}
              {kind === "route" && <p className="helper list-note">Only the shape is set here. A route&apos;s colour is chosen when you draw it on the map, so the same type can carry a blue route and a red one.</p>}
              <Button size="sm" variant="outline" onClick={create}><Plus />New</Button>
            </div>
            {selected ? <div className="style-fields">
              <div><Label>Name</Label><Input value={selected.label} onChange={(event) => update({ label: event.target.value })} onBlur={(event) => { if (!event.target.value.trim()) update({ label: kind === "stop" ? "Stop type" : kind === "route" ? "Route type" : "Style" }); }} /></div>
              {kind === "stop" && <StopTypeFields style={selected as StopTypeStyle} update={update} data={data} />}
              {kind === "route" && <RouteTypeFields style={selected as RouteTypeStyle} update={update} />}
              <Button size="sm" variant="ghost" disabled={locked} onClick={() => remove(selected.id)}>
                <Trash2 />{locked ? (list.length <= 1 ? "The only one left" : `In use by ${usage(selected.id)}`) : "Delete"}
              </Button>
            </div> : <p className="helper">Nothing defined yet.</p>}
          </div>}
        </div>
      </div>
      <DialogFooter className="settings-foot">
        <p className="helper">Everything here is saved as you change it, and Settings is always a click away. Nothing is waiting for you to confirm it.</p>
        <Button onClick={() => onOpenChange(false)}>{fresh ? "Start drawing" : "Done"}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}

const listKey = (kind: StyleKind) => kind === "stop" ? "stopTypeStyles" : "routeTypeStyles";

const blankStyle = (kind: StyleKind, id: string) => kind === "stop" ? { id, label: "New stop type", fill: "#fffaf0", stroke: "#736d64" }
  : { id, label: "New route type", stroke: "#736d64", dash: "", strokeWidth: 3, infrastructure: false, shape: "plain" };

type Update = (values: Record<string, unknown>) => void;

// A stop of this type as the map draws it, named, at the size it has on the board: drawn by the map's
// own artwork from a map holding just that stop (away from the fold lines), so it cannot drift from
// the real thing.
function StopTypePreview({ style, data }: { style: StopTypeStyle; data: MapData }) {
  const sample = { ...data, stops: [{ id: "preview", name: style.label || "Stop", type: style.id, x: 520, y: 200 }], routes: [], notes: [], background: [], backgroundImage: undefined, tickets: [] };
  return <svg className="stop-type-preview" viewBox="470 160 160 70" role="img" aria-label={`A ${style.label} stop as the map draws it`}>
    <MapArtwork data={sample} print />
  </svg>;
}

function StopTypeFields({ style, update, data }: { style: StopTypeStyle; update: Update; data: MapData }) {
  return <>
    <StopTypePreview style={style} data={data} />
    <div className="colour-row">
      <label>Fill<input className="colour-input" type="color" value={style.fill} onChange={(event) => update({ fill: event.target.value })} /></label>
      <label>Outline<input className="colour-input" type="color" value={style.stroke} onChange={(event) => update({ stroke: event.target.value })} /></label>
    </div>
    <label className="checkbox-row"><input type="checkbox" checked={Boolean(style.square)} onChange={(event) => update({ square: event.target.checked || undefined })} />Draw a square inside the circle</label>
    <div className="style-aside">
      <label className="checkbox-row"><input type="checkbox" checked={Boolean(style.junction)} onChange={(event) => update({ junction: event.target.checked || undefined })} />No tickets end here</label>
      <p className="helper">This stop type only joins routes. Journeys run through it, but no ticket is ever drawn to one, and it does not count as a stop when a ticket deck is judged.</p>
    </div>
  </>;
}

// The shape drawn by the same functions the map uses, so what is shown here cannot drift from what
// is printed.
function RoutePreview({ style, className }: { style: RouteTypeStyle; className?: string }) {
  const shape = style.shape ?? "plain";
  const w = 26, h = 12;
  const slot = shape === "notched" ? notchedSlotPath(w, h, 3)
    : shape === "serrated" ? tunnelSlotPath(w, h, 2.2)
    : shape === "oval" ? ovalSlotPath(w, h)
    : `M${-w / 2},${-h / 2} h${w} v${h} h${-w} Z`;
  // A card route takes its colour from each route, so the sample uses a neutral one; an already
  // built route is drawn in the type's own colour, because that is where its colour comes from.
  const ink = style.infrastructure ? style.stroke : "#8a1c24";
  return <svg className={cn("route-preview", className)} viewBox="-46 -13 92 26" role="img"
    aria-label={`${style.label}: ${style.strokeWidth}px ${style.dash ? "dashed" : "solid"} line${style.infrastructure ? ", already built" : `, ${wagonShapeMetaOf(shape).label.toLowerCase()} spaces`}`}>
    <line x1="-44" y1="0" x2="44" y2="0" stroke={ink} strokeWidth={style.strokeWidth} strokeDasharray={style.dash || undefined} strokeLinecap="round" />
    {!style.infrastructure && [-15, 15].map((x) => <g key={x} transform={`translate(${x},0)`}>
      <path d={slot} fill="#fffaf0" stroke={ink} strokeWidth={shape === "heavy" ? 3 : 2} strokeLinejoin="round" />
      {style.glyph?.trim() && <text x="0" y="0" dominantBaseline="central" textAnchor="middle" fontSize="8" fill={ink} fontWeight="700">{style.glyph.trim()}</text>}
    </g>)}
  </svg>;
}

function RouteTypeFields({ style, update }: { style: RouteTypeStyle; update: Update }) {
  return <>
    {style.infrastructure
      ? <div><Label>Line colour</Label><input className="colour-input" type="color" value={style.stroke} onChange={(event) => update({ stroke: event.target.value })} /></div>
      : <p className="helper">Every route keeps its own wagon colour, so a type is told apart by thickness and dash pattern — not by colour.</p>}
    <div><Label>Thickness · {style.strokeWidth}px</Label><input className="range-input" type="range" min="2" max="14" value={style.strokeWidth} onChange={(event) => update({ strokeWidth: Number(event.target.value) })} /></div>
    <div><Label>Dash pattern</Label><NativeSelect value={style.dash} onChange={(event) => update({ dash: event.target.value })}>{dashOptions(style.dash).map((preset) => <NativeSelectOption key={preset.value} value={preset.value}>{preset.label}</NativeSelectOption>)}</NativeSelect></div>
    <RoutePreview style={style} className="route-preview-large" />
    {!style.infrastructure && <div><Label>Wagon spaces</Label>
      <div className="shape-row">
        <NativeSelect value={style.shape ?? "plain"} onChange={(event) => update({ shape: event.target.value as WagonShape })}>{Object.entries(wagonShapeMeta).map(([key, meta]) => <NativeSelectOption key={key} value={key}>{meta.label}</NativeSelectOption>)}</NativeSelect>
        
      </div>
      <p className="helper">The shape of every space along a route of this type, drawn here exactly as it will appear on the map. A shape says at a glance that a route plays by its own rule.</p></div>}
    <div><Label>Mark in the space</Label><Input maxLength={2} value={style.glyph ?? ""} onChange={(event) => update({ glyph: event.target.value || undefined })} />
      <p className="helper">One or two characters, drawn inside every space. A shape alone can get lost on a small print; a letter survives it. It is also the quickest way to mark a rule you are trying out — put a letter in the spaces and write down what it means beside the board.</p></div>
    <label className="checkbox-row"><input type="checkbox" checked={style.infrastructure} onChange={(event) => update({ infrastructure: event.target.checked })} />Already built — nobody claims it</label>
    <p className="helper">For something that is on the board from the start and free to travel along: a canal, a road, an existing railway. This is a rule, not a look — but the look follows from it. Nobody lays wagons on such a route, so it has no wagon spaces to draw, and it appears as a plain line in this type&apos;s colour. It is also left out of everything that counts what players compete over: the colour and length table, the crossing check, and how crowded a route is. Journeys still run along it.</p>
  </>;
}


