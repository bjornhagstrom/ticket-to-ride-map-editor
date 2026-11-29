// Loading, saving and reshaping map files: local-storage keys, the normalizers that let older
// files open, board-format rescaling, and image reading.
import { APP_VERSION } from "./version";
import { boardOf, rotateMap, turnBetween, turnContents, type Board } from "./board";
import { isCssColour, W, formatOrStandard, boardDefinition, validPanelFor, normalizeWagonMm, normalizeMm, BOARD_PRESETS, DEFAULT_PLAYERS, hasPanelProfile, type PanelMm, type WagonMm, isMapFormat, normalizeTension, normalizeLaneRule, BUILT_IN_DECK_RULES, type DeckRuleSet, type PlayerRange, DEFAULT_WAGONS_PER_PLAYER, DEFAULT_STARTING_TICKETS, DEFAULT_KEPT_TICKETS, defaultTicketSet, type Ticket, type TicketSet, defaultStopTypeStyles, fallbackStopTypeStyle, type StopTypeStyle, defaultWagonStyles, type WagonStyle, defaultRouteTypeStyles, type LineStyle, type RouteTypeStyle, type BackgroundImage, type BackgroundShape, type ImageCrop, type MapData, type MapFormat, type MapVersion, type MapVersionEntry, type NoteBox, type Point, type Route, type Stop, STORAGE_KEY, LEGACY_STORAGE_KEY } from "./map-data";

export const GUIDE_SEEN_KEY = "ttr-guide-seen";
export const MAX_IMAGE_WARN_BYTES = 2 * 1024 * 1024;
export const HISTORY_LIMIT = 200;
// The stored strings keep their original names so an existing browser does not lose the setting.
export const MAP_HINT_KEY = "ttr-route-hint";
export const MAP_HINT_X_KEY = "ttr-route-hint-x";

// The map and the settings beside it were kept under names starting with LEGACY_STORAGE_KEY up to
// 0.4.0. Each is copied to its neutral name the first time this build runs in a browser, when the new
// name holds nothing yet. The old copy is left where it was, so an older build still finds the map.
const LEGACY_KEYS: [string, string][] = [
  [LEGACY_STORAGE_KEY, STORAGE_KEY],
  [`${LEGACY_STORAGE_KEY}-guide-seen`, GUIDE_SEEN_KEY],
  [`${LEGACY_STORAGE_KEY}-route-hint`, MAP_HINT_KEY],
  [`${LEGACY_STORAGE_KEY}-route-hint-x`, MAP_HINT_X_KEY],
];
export function moveLegacyStorage(storage: Pick<Storage, "getItem" | "setItem">): void {
  for (const [from, to] of LEGACY_KEYS) {
    const kept = storage.getItem(from);
    if (kept !== null && storage.getItem(to) === null) storage.setItem(to, kept);
  }
}
export const cloneMap = (data: MapData): MapData => JSON.parse(JSON.stringify(data));
// History snapshots deep-clone everything except the background image's base64 payload, which is
// re-attached by reference. Strings are immutable, so every snapshot shares one copy of the image
// instead of carrying its own — without this a single 2 MB image would cost 2 MB per undo step.
export const cloneForHistory = (data: MapData): MapData => {
  const image = data.backgroundImage;
  if (!image) return cloneMap(data);
  const clone = cloneMap({ ...data, backgroundImage: { ...image, dataUrl: "" } });
  if (clone.backgroundImage) clone.backgroundImage.dataUrl = image.dataUrl;
  return clone;
};

// Formats a map could have before the board's shape and how it is printed were separated. Test
// sheets and boards measured in sheets of paper are print choices now; a map that names one opens
// on the nearest board. The heights are what those formats were, in map units, so a map can be
// moved from where it was drawn.
const legacyFormats: Record<string, { height: number; to: MapFormat }> = {
  a4: { height: Math.round(W * 210 / 297), to: "board-2x3" },
  a3: { height: Math.round(W * 297 / 420), to: "board-2x3" },
  "us-letter": { height: Math.round(W * 215.9 / 279.4), to: "board-2x3" },
  "board-2x3-large": { height: Math.round(W * 648 / 972), to: "board-2x3" },
  "a4-3x2": { height: Math.round(W * 420 / 891), to: "board-2x4" },
  "a4-4x2": { height: Math.round(W * 420 / 1188), to: "board-2x4" },
  "letter-3x2": { height: Math.round(W * 432 / 838), to: "board-2x4" },
  "letter-4x2": { height: Math.round(W * 432 / 1118), to: "board-2x4" },
};

// Moves a map drawn on an old format onto its board: scaled evenly so nothing changes shape, never
// enlarged, and centred on the board.
function migrateLegacyFormat(value: Partial<MapData>): Partial<MapData> {
  const legacy = typeof value.format === "string" && Object.hasOwn(legacyFormats, value.format) ? legacyFormats[value.format] : undefined;
  if (!legacy) return value;
  const toHeight = formatOrStandard(legacy.to).height;
  const scale = Math.min(1, toHeight / legacy.height);
  const dx = (W - W * scale) / 2, dy = (toHeight - legacy.height * scale) / 2;
  const point = <T extends Point>(p: T): T => ({ ...p, x: dx + p.x * scale, y: dy + p.y * scale });
  const box = <T extends { x: number; y: number; width: number; height: number }>(b: T): T => ({ ...point(b), width: b.width * scale, height: b.height * scale });
  return {
    ...value,
    format: legacy.to,
    stops: Array.isArray(value.stops) ? value.stops.map(point) : value.stops,
    routes: Array.isArray(value.routes) ? value.routes.map((route) => (route.points ? { ...route, points: route.points.map(point) } : route)) : value.routes,
    background: Array.isArray(value.background) ? value.background.map((shape) => ({ ...shape, points: shape.points.map(point), labelPoint: shape.labelPoint ? point(shape.labelPoint) : shape.labelPoint })) : value.background,
    notes: Array.isArray(value.notes) ? value.notes.map(box) : value.notes,
    backgroundImage: value.backgroundImage && typeof value.backgroundImage === "object" ? box(value.backgroundImage) : value.backgroundImage,
  };
}
const clamp01 = (value: unknown): number => typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
// The first bytes of the pictures a browser may draw. A data URL whose type is not listed (avif, an icon) is taken as it says; one whose type is
// listed is kept when its bytes are any of these, since the browser decodes by the bytes (fable, 2026-11-22: an AVIF named .jpg was drawn on import
// and dropped at the next load).
const PICTURE_STARTS: Record<string, (bytes: string, whole: boolean) => boolean> = {
  png: (b) => b.startsWith("\x89PNG"),
  jpeg: (b) => b.startsWith("\xff\xd8\xff"), jpg: (b) => b.startsWith("\xff\xd8\xff"),
  gif: (b) => b.startsWith("GIF8"),
  webp: (b) => b.startsWith("RIFF") && b.slice(8, 12) === "WEBP",
  bmp: (b) => b.startsWith("BM"),
  // AVIF, HEIC and the like: a box of type ftyp; an icon or cursor; TIFF either way round; JPEG XL bare or in its box.
  avif: (b) => b.slice(4, 8) === "ftyp",
  "x-icon": (b) => b.startsWith("\x00\x00\x01\x00") || b.startsWith("\x00\x00\x02\x00"),
  tiff: (b) => b.startsWith("II*\x00") || b.startsWith("MM\x00*"),
  jxl: (b) => b.startsWith("\xff\x0a") || b.startsWith("\x00\x00\x00\x0cJXL "),
  // Markup that names an svg element (with a prefix too), or so long that the element may come after what is read here.
  "svg+xml": (b, whole) => b.startsWith("<") && (/<([\w.-]+:)?svg[\s>/]/i.test(b) || !whole),
};
const LISTED_TYPES = new Set(["png", "jpeg", "jpg", "gif", "webp", "bmp", "svg+xml"]);
const HEAD_CHARS = 4096;
/** Whether the bytes of a data URL are a picture (Codex, 2026-11-22: a "PNG" of four zero bytes was kept, and drew nothing). The browser picks
 * the decoder from the bytes, not from the type a file name gave, so a JPEG saved as .png is a picture (fable, 2026-11-22). Read generously: what
 * cannot be told from its head is kept, since leaving a picture out is saved over the map (Codex: an SVG after 50 spaces was dropped). */
function pictureBytesFit(dataUrl: string): boolean {
  const head = /^data:image\/([\w.+-]+)(;[^,]*)?,/i.exec(dataUrl);
  if (!head) return false;
  const kind = head[1].toLowerCase(), base64 = /;base64/i.test(head[2] || "");
  if (!LISTED_TYPES.has(kind)) return true;
  const rest = dataUrl.slice(head[0].length);
  let bytes: string;
  if (base64) {
    const clean = rest.slice(0, HEAD_CHARS * 2).replace(/[^A-Za-z0-9+/]/g, "").slice(0, HEAD_CHARS);
    try { bytes = atob(clean.slice(0, clean.length - (clean.length % 4))); } catch { return true; }
  } else {
    // Byte by byte, so a %-sequence cut at the end of what is read cannot throw.
    bytes = rest.slice(0, HEAD_CHARS).replace(/%([0-9a-f]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
  }
  const whole = base64 ? rest.replace(/[^A-Za-z0-9+/]/g, "").length <= HEAD_CHARS : rest.length <= HEAD_CHARS;
  bytes = bytes.replace(/^(\xef\xbb\xbf|\ufeff)/, "").replace(/^\s+/, "");
  return Object.values(PICTURE_STARTS).some((test) => test(bytes, whole));
}
const normalizeBackgroundImage = (value: unknown): BackgroundImage | undefined => {
  if (!value || typeof value !== "object") return undefined;
  const v = value as Partial<BackgroundImage> & { crop?: Partial<ImageCrop> };
  if (typeof v.dataUrl !== "string" || !v.dataUrl.startsWith("data:image/") || !pictureBytesFit(v.dataUrl)) return undefined;
  const naturalWidth = typeof v.naturalWidth === "number" && v.naturalWidth > 0 ? v.naturalWidth : 0;
  const naturalHeight = typeof v.naturalHeight === "number" && v.naturalHeight > 0 ? v.naturalHeight : 0;
  if (!naturalWidth || !naturalHeight) return undefined;
  // Fields this build does not know are kept beside the ones it reads (file rule 3; Codex, 2026-11-22: a credit or a crop unit was dropped).
  const own: Partial<ImageCrop> = v.crop && typeof v.crop === "object" && !Array.isArray(v.crop) ? v.crop : {};
  return {
    ...(v as object),
    dataUrl: v.dataUrl,
    naturalWidth,
    naturalHeight,
    x: typeof v.x === "number" ? v.x : 0,
    y: typeof v.y === "number" ? v.y : 0,
    width: typeof v.width === "number" && v.width > 0 ? v.width : naturalWidth,
    height: typeof v.height === "number" && v.height > 0 ? v.height : naturalHeight,
    rotation: typeof v.rotation === "number" ? v.rotation : 0,
    opacity: typeof v.opacity === "number" ? v.opacity : 1,
    crop: { ...own, top: clamp01(own.top), right: clamp01(own.right), bottom: clamp01(own.bottom), left: clamp01(own.left) },
    locked: Boolean(v.locked),
  };
};
// A route used to carry `tunnel: true`; it is a wagon style now. Older files keep working, and the
// style they point at is added below if the file predates the list entirely.
const migrateRoute = (route: Route & { tunnel?: boolean }): Route => {
  if (!route.tunnel) return route;
  const rest = { ...route };
  delete rest.tunnel;
  return { ...rest, wagonStyle: rest.wagonStyle ?? "tunnel" };
};
const normalizeWagonStyles = (value: Partial<MapData> & { routes?: unknown }): WagonStyle[] => {
  if (Array.isArray(value.wagonStyles) && value.wagonStyles.length) return value.wagonStyles;
  const styles = defaultWagonStyles.map((style) => ({ ...style }));
  const used = new Set((Array.isArray(value.routes) ? value.routes : []).map((route: Route) => route.wagonStyle).filter(Boolean));
  for (const id of used) if (id && !styles.some((style) => style.id === id)) styles.push({ id, label: id, shape: "plain" });
  return styles;
};
const normalizeStopTypeStyles = (value: Partial<MapData>): StopTypeStyle[] => {
  if (Array.isArray(value.stopTypeStyles) && value.stopTypeStyles.length) return value.stopTypeStyles;
  const styles = defaultStopTypeStyles.map((style) => ({ ...style }));
  const used = new Set((Array.isArray(value.stops) ? value.stops : []).map((stop: Stop) => stop.type));
  for (const id of used) if (id && !styles.some((style) => style.id === id)) styles.push({ ...fallbackStopTypeStyle, id, label: id });
  return styles;
};
// ---------------------------------------------------------------------------- the file envelope
//
// Every file the editor writes carries the same wrapper, so a reader can tell what it is holding
// before it tries to understand it. docs/FILE-FORMAT.md is the contract; the rules that matter:
//
//  - the payload sits under its own key, so file metadata and map data never share a namespace,
//  - a file written before the envelope existed is read as version 1 and still opens,
//  - a file from a newer build is refused with a message, never quietly stripped,
//  - anything a reader does not understand in a map file's payload is carried along and written back out untouched (the envelope is
//    written anew by each build; network, background and ticket files keep what the editor knows).
export const FILE_FORMAT = "ticket-to-ride-map";
// The newest version this build reads and writes. A lying map is still written as version 3, which
// every version 3 reader opens unchanged; only a standing map needs 4, so that a reader that cannot
// stand a board refuses it instead of laying it down wrong.
export const FILE_VERSION = 4;
export const LYING_FILE_VERSION = 3;
export const APP_NAME = "Map prototypes";
// The version, and the notes on what changed in it, live in version.ts.
export { APP_VERSION };

export type FileKind = "map" | "background" | "network" | "tickets";

// A word to whoever reads a file, a person or an AI assistant asked to look at it (the owner, 2026-11-27): what the file is, where the editor is, and
// where to read more. The same in every file and every kind, written anew by every build that writes the file, and never read: a file keeps no about
// from the file it was read from (the envelope is written fresh, docs/FILE-FORMAT.md). Plain words, no markup: it is read as it stands in the JSON.
export const FILE_ABOUT = {
  text: "A map file made with Ticket to Ride Map Editor, a free tool that runs in the browser for designing your own boards. It is an unofficial tool, not affiliated with the game's publisher. The editor never uploads a map: it is kept in the browser, and it belongs to whoever made it. To open this file, go to the web address below and choose Import → Open files…. The editor's Help shows how to build a map with an AI assistant.",
  web: "https://www.hagstrom.nu/ttr/",
  format: "https://github.com/bjornhagstrom/ticket-to-ride-map-editor/blob/main/docs/FILE-FORMAT.md",
  source: "https://github.com/bjornhagstrom/ticket-to-ride-map-editor",
  forAI: "https://www.hagstrom.nu/ttr/llms.txt",
} as const;

export type MapFileEnvelope<T = unknown> = {
  format: typeof FILE_FORMAT;
  version: number;
  kind: FileKind;
  written: string;
  app: { name: string; version: string };
  about: typeof FILE_ABOUT;
  board: { width: number; height: number };
  payload: T;
};

export function writeMapFile<T>(kind: FileKind, payload: T, data: Pick<MapData, "format" | "orientation">): MapFileEnvelope<T> {
  const board = boardOf(data);
  return {
    format: FILE_FORMAT,
    version: board.orientation === "portrait" ? FILE_VERSION : LYING_FILE_VERSION,
    kind,
    written: new Date().toISOString(),
    app: { name: APP_NAME, version: APP_VERSION },
    about: FILE_ABOUT,
    board: { width: board.width, height: board.height },
    payload,
  };
}

// What a file must hold at least one of to be a map, a network, a background or tickets. A JSON file with
// none of them (a package.json, another tool's graph) is not ours, and is refused rather than opened as an
// empty map that would take the place of the one being edited.
const CONTENT_KEYS = ["stops", "routes", "tickets", "ticketSets", "background", "backgroundImage", "notes", "rules", "lineStyles", "routeTypeStyles", "wagonStyles", "stopTypeStyles"];
const NOT_A_MAP = "This is not a map file: it holds no map, network, background or tickets.";
const holdsContent = (payload: Record<string, unknown>) => CONTENT_KEYS.some((key) => payload[key] !== undefined);

// Reads either an enveloped file or one of the flat files written before the envelope existed.
export function readMapFile(raw: unknown): { kind: FileKind; version: number; payload: Record<string, unknown>; board?: { width: number; height: number }; app?: { version: string } } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error(NOT_A_MAP);
  const value = raw as Record<string, unknown>;
  if (value.format === FILE_FORMAT) {
    const version = Number(value.version);
    if (!Number.isFinite(version) || version < 1) throw new Error("This file says it is a map file but does not say which version. It may be damaged.");
    if (version > FILE_VERSION) {
      throw new Error(`This file was written by a newer version of the editor (file version ${version}). This one reads up to version ${FILE_VERSION}. Update the editor, or export the file again from the version that wrote it.`);
    }
    if (value.payload !== undefined && (!value.payload || typeof value.payload !== "object" || Array.isArray(value.payload))) throw new Error("This file says it is a map file, but what it holds is not a map. It may be damaged.");
    if (!holdsContent((value.payload ?? {}) as Record<string, unknown>)) throw new Error(NOT_A_MAP);
    return {
      kind: isFileKind(value.kind) ? value.kind : "map",
      version,
      payload: (value.payload ?? {}) as Record<string, unknown>,
      board: value.board as { width: number; height: number } | undefined,
      // Which editor wrote the file, when it says: only a note (newerEditor in version.ts).
      ...(value.app && typeof value.app === "object" && typeof (value.app as { version?: unknown }).version === "string" ? { app: { version: (value.app as { version: string }).version } } : {}),
    };
  }
  // Version 1: the payload was the file, with `kind` mixed in beside the data.
  const { kind, ...payload } = value;
  if (!holdsContent(payload)) throw new Error(NOT_A_MAP);
  return { kind: isFileKind(kind) ? kind : "map", version: 1, payload: payload as Record<string, unknown> };
}

const isFileKind = (value: unknown): value is FileKind => value === "map" || value === "background" || value === "network" || value === "tickets";

// Everything a map file holds. Anything outside this list is a field some other version knows about
// and this one does not, so it is kept aside rather than thrown away.
const MAP_KEYS = new Set([
  "name", "format", "orientation", "background", "backgroundImage", "stops", "routes", "notes",
  "lineStyles", "routeTypeStyles", "wagonStyles", "stopTypeStyles", "tickets", "ticketSets",
  "wagonsPerPlayer", "startingTickets", "keptTickets", "players", "ticketBands", "ticketMix",
  "ticketValuation", "laneRule", "panelMm", "wagonMm", "stopMm", "nameMm", "endGapMm", "laneGapMm", "deckRules", "deckRule", "deckTension", "rules", "mapVersion", "unknown",
]);

const unknownKeys = (value: Record<string, unknown>): Record<string, unknown> | undefined => {
  // Built from entries, so a key such as __proto__ in a file is kept as data, never as a prototype.
  // `unknown` itself is a field the map keeps (so a map held in the browser comes back with what it carried): its entries are
  // folded in beside the new ones, so nothing is nested in itself and a field is kept after any number of reloads.
  // What an older build kept under `unknown` and this one knows is the map's own field again (see liftKnown), so it is not kept here too.
  const before = isRecord(value.unknown) ? Object.entries(value.unknown).filter(([key]) => !MAP_KEYS.has(key)) : [];
  const kept = Object.fromEntries([...before, ...Object.entries(value).filter(([key]) => !MAP_KEYS.has(key))]);
  return Object.keys(kept).length ? kept : undefined;
};

// A field an older build did not know was kept under `unknown`, in the map it stored in its browser; this build may know it (the lane
// rule, for one). Read here, it is the map's own field again, unless the map already has one: the one on the map wins.
const liftKnown = <T extends object>(value: T): T => {
  const kept = (value as { unknown?: unknown }).unknown;
  if (!isRecord(kept)) return value;
  const lifted: Record<string, unknown> = { ...(value as Record<string, unknown>) };
  for (const [key, field] of Object.entries(kept)) if (key !== "unknown" && MAP_KEYS.has(key) && lifted[key] === undefined) lifted[key] = field;
  return lifted as T;
};

// A map as it goes into a file: its own fields, with anything a newer build left behind put back where it was found. What the map
// holds now wins over what was kept: a field changed here is not written over by the old value.
export function mapPayload(data: MapData): Record<string, unknown> {
  const { unknown, ...rest } = data;
  return { ...(unknown ?? {}), ...rest };
}

// A network file carries the styles its own objects point at, so it can be read into any map.
export function networkPayload(data: MapData): Record<string, unknown> {
  const stopTypes = new Set(data.stops.map((stop) => stop.type));
  const wagonStyles = new Set(data.routes.map((route) => route.wagonStyle).filter(Boolean) as string[]);
  const lineStyles = new Set(data.routes.map((route) => route.lineStyle).filter(Boolean) as string[]);
  const routeTypes = new Set(data.routes.map((route) => route.type));
  return {
    format: data.format,
    // The panel of a small board, so a reader knows the height the positions were drawn for.
    ...(data.panelMm ? { panelMm: data.panelMm } : {}),
    ...(data.orientation === "portrait" ? { orientation: "portrait" } : {}),
    stops: data.stops,
    routes: data.routes,
    tickets: data.tickets,
    stopTypeStyles: data.stopTypeStyles.filter((style) => stopTypes.has(style.id)),
    routeTypeStyles: data.routeTypeStyles.filter((style) => routeTypes.has(style.id)),
    wagonStyles: (data.wagonStyles ?? []).filter((style) => wagonStyles.has(style.id)),
    lineStyles: data.lineStyles.filter((style) => lineStyles.has(style.id)),
  };
}

// File version 3 folded wagon styles and line styles into route types: a type now describes the
// whole route. A map written before that keeps its look by getting one route type per combination
// it actually used, cloned from the base type and carrying the shape and line it had.
function mergeStylesIntoRouteTypes(value: Partial<MapData> & { wagonStyles?: WagonStyle[]; lineStyles?: LineStyle[] }): Partial<MapData> {
  const routes = Array.isArray(value.routes) ? value.routes : [];
  if (!routes.some((route) => route.wagonStyle || route.lineStyle)) return value;

  const types = [...(Array.isArray(value.routeTypeStyles) ? value.routeTypeStyles : [])];
  const wagons = Array.isArray(value.wagonStyles) ? value.wagonStyles : [];
  const lines = Array.isArray(value.lineStyles) ? value.lineStyles : [];
  const made = new Map<string, string>();

  const migrated = routes.map((route) => {
    if (!route.wagonStyle && !route.lineStyle) return route;
    const key = `${route.type}|${route.wagonStyle ?? ""}|${route.lineStyle ?? ""}`;
    let id = made.get(key);
    if (!id) {
      const base = types.find((type) => type.id === route.type);
      const wagon = wagons.find((style) => style.id === route.wagonStyle);
      const line = lines.find((style) => style.id === route.lineStyle);
      const parts = [wagon?.label, line?.label].filter(Boolean).join(", ");
      id = `${route.type}-${[route.wagonStyle, route.lineStyle].filter(Boolean).join("-")}`;
      types.push({
        id,
        label: base ? `${base.label}${parts ? ` (${parts})` : ""}` : id,
        stroke: base?.stroke ?? "#736d64",
        dash: line?.dash ?? base?.dash ?? "",
        strokeWidth: line?.strokeWidth ?? base?.strokeWidth ?? 3,
        infrastructure: base?.infrastructure ?? false,
        shape: wagon?.shape ?? base?.shape ?? "plain",
        glyph: wagon?.glyph ?? base?.glyph,
      });
      made.set(key, id);
    }
    const { wagonStyle, lineStyle, ...rest } = route;
    void wagonStyle; void lineStyle;
    return { ...rest, type: id };
  });

  return { ...value, routes: migrated, routeTypeStyles: types };
}

// A map's own deck rules, each checked value by value: a set with anything the suggester cannot use
// is dropped whole rather than half-applied, and a choice that names no set falls back to ours.
const share = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
const validRuleSet = (value: unknown): value is DeckRuleSet => {
  if (!value || typeof value !== "object") return false;
  const v = value as Partial<DeckRuleSet>;
  return typeof v.id === "string" && v.id.length > 0 && typeof v.label === "string"
    && typeof v.ticketsPerStop === "number" && v.ticketsPerStop > 0 && v.ticketsPerStop <= 5
    && typeof v.longPerStop === "number" && v.longPerStop >= 0 && v.longPerStop <= 2
    && Array.isArray(v.bins) && v.bins.length === 5 && v.bins.every(share)
    && (v.longRange === null || (Array.isArray(v.longRange) && v.longRange.length === 2 && v.longRange.every(share) && v.longRange[0] <= v.longRange[1]))
    && (v.bonusFrom === null || share(v.bonusFrom))
    && typeof v.lengthCap === "number" && v.lengthCap > 0 && v.lengthCap <= 1
    && Number.isInteger(v.maxPerStop) && (v.maxPerStop as number) >= 1
    && share(v.dupRate)
    && (v.periphery === "relative" || v.periphery === "point")
    && [v.longEnds, v.shortEnds].every((end) => end === undefined || end === null || (typeof end === "number" && end >= -0.5 && end <= 0.5));
};
const normalizeDeckRules = (value: Partial<MapData>): Pick<MapData, "deckRules" | "deckRule"> => {
  const rules = (Array.isArray(value.deckRules) ? value.deckRules : []).filter(validRuleSet)
    .map((rule) => ({ ...rule, basedOn: typeof rule.basedOn === "string" ? rule.basedOn : "generic" }));
  const known = new Set<string>([...BUILT_IN_DECK_RULES, ...rules.map((rule) => rule.id)]);
  return {
    deckRules: rules.length ? rules : undefined,
    deckRule: typeof value.deckRule === "string" && known.has(value.deckRule) ? value.deckRule : undefined,
  };
};

export const normalizeMap = (raw: Partial<MapData>): MapData => repairMap(raw).map;

// A map read from a file or from the browser, with what cannot be used left out and said. Nothing that
// is sound is changed, and fields a later build added to a sound stop, route or ticket stay where they
// are. tests/corrupt-files.cjs holds the rules.
// No map is nested more than a few levels; data nested deeper than this (a file made to break the reader) is cut there, since copying it for Undo and
// working out the version recurse and ran out of stack (Codex, 2026-11-22). Measured without recursion, cut with recursion no deeper than the limit.
const MAX_DEPTH = 64;
function nestedDeeper(value: unknown, limit: number): boolean {
  const stack: [unknown, number][] = [[value, 0]];
  while (stack.length) {
    const [v, depth] = stack.pop()!;
    if (!v || typeof v !== "object") continue;
    if (depth >= limit) return true;
    for (const child of Object.values(v as object)) if (child && typeof child === "object") stack.push([child, depth + 1]);
  }
  return false;
}
const cutDeeper = (value: unknown, left: number): unknown => {
  if (!value || typeof value !== "object") return value;
  if (left <= 0) return undefined;
  if (Array.isArray(value)) return value.map((item) => cutDeeper(item, left - 1)).filter((item) => item !== undefined);
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cutDeeper(item, left - 1)]).filter(([, item]) => item !== undefined));
};

export function repairMap(raw: unknown): { map: MapData; repairs: string[] } {
  const repairs: string[] = [];
  const say = (count: number, one: string, many: string) => { if (count) repairs.push(`${count} ${count === 1 ? one : many}`); };
  if (nestedDeeper(raw, MAX_DEPTH)) { raw = cutDeeper(raw, MAX_DEPTH); repairs.push(`Data nested more than ${MAX_DEPTH} levels deep, which no map holds, was cut off there.`); }
  // What an older build kept under `unknown` and this one knows is the map's own again, and is repaired like the rest: lifted first.
  const value: Record<string, unknown> = liftKnown(isRecord(raw) ? { ...raw } : {});
  const number = (v: unknown): number | null => { const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN; return Number.isFinite(n) ? n : null; };
  const point = (p: unknown): Point | null => { if (!isRecord(p)) return null; const x = number(p.x), y = number(p.y); return x === null || y === null ? null : { ...(p as object), x, y } as Point; };

  // Stops: a record with an id of its own and a place on the map.
  const stopIds = new Set<string>();
  let stopsLeft = 0;
  if (Array.isArray(value.stops)) value.stops = value.stops.flatMap((entry) => {
    const at = point(entry);
    const id = isRecord(entry) && typeof entry.id === "string" && entry.id ? entry.id : null;
    if (!at || !id || stopIds.has(id)) { stopsLeft++; return []; }
    stopIds.add(id);
    const stop = { ...(entry as object), ...at } as Stop;
    if (typeof stop.name !== "string") stop.name = id;
    if (typeof stop.type !== "string") stop.type = "city";
    if (stop.hub !== undefined && stop.hub !== true) delete stop.hub;
    return [stop];
  });
  say(stopsLeft, "stop left out: it was not a stop, had no place on the map, or used an id already taken.", "stops left out: they were not stops, had no place on the map, or used an id already taken.");

  // Routes: between two different stops the map has, at least one wagon space long.
  const routeIds = new Set<string>();
  let routesLeft = 0, lengthsMended = 0;
  if (Array.isArray(value.routes)) value.routes = value.routes.flatMap((entry) => {
    if (!isRecord(entry) || typeof entry.id !== "string" || routeIds.has(entry.id) || typeof entry.a !== "string" || typeof entry.b !== "string" || !stopIds.has(entry.a) || !stopIds.has(entry.b) || entry.a === entry.b) { routesLeft++; return []; }
    routeIds.add(entry.id);
    const route = { ...entry } as unknown as Route;
    const length = number(entry.length);
    const mended = length === null || length < 1 ? 1 : Math.round(length);
    if (mended !== entry.length) lengthsMended++;
    route.length = mended;
    if (typeof route.type !== "string") route.type = "city";
    if (typeof route.color !== "string") route.color = "neutral";
    if (route.contested !== undefined && route.contested !== true) delete route.contested;
    if (entry.points !== undefined) { const bends = Array.isArray(entry.points) ? entry.points.map(point).filter((p): p is Point => Boolean(p)) : []; if (bends.length) route.points = bends; else delete route.points; }
    if (entry.locomotiveSlots !== undefined) { const slots = Array.isArray(entry.locomotiveSlots) ? [...new Set(entry.locomotiveSlots.filter((slot): slot is number => Number.isInteger(slot) && (slot as number) >= 0 && (slot as number) < mended))] : []; if (slots.length) route.locomotiveSlots = slots; else delete route.locomotiveSlots; }
    return [route];
  });
  say(routesLeft, "route left out: it was not a route, named a stop the map does not have, or ran from a stop to itself.", "routes left out: they were not routes, named a stop the map does not have, or ran from a stop to itself.");
  say(lengthsMended, "route length was not a whole number of at least 1 and has been set.", "route lengths were not whole numbers of at least 1 and have been set.");

  // Decks, then tickets: a ticket between two different stops the map has, in a deck that exists.
  const setIds = new Set<string>();
  let setsLeft = 0;
  if (Array.isArray(value.ticketSets)) value.ticketSets = value.ticketSets.flatMap((entry) => {
    if (!isRecord(entry) || typeof entry.id !== "string" || !entry.id || setIds.has(entry.id)) { setsLeft++; return []; }
    setIds.add(entry.id);
    return [{ ...entry, label: typeof entry.label === "string" ? entry.label : entry.id } as TicketSet];
  });
  say(setsLeft, "deck left out: it had no id of its own.", "decks left out: they had no id of their own.");
  const ticketIds = new Set<string>();
  let ticketsLeft = 0, pointsMended = 0, moved = 0;
  if (Array.isArray(value.tickets)) value.tickets = value.tickets.flatMap((entry) => {
    if (!isRecord(entry) || typeof entry.id !== "string" || ticketIds.has(entry.id) || typeof entry.a !== "string" || typeof entry.b !== "string" || !stopIds.has(entry.a) || !stopIds.has(entry.b) || entry.a === entry.b) { ticketsLeft++; return []; }
    ticketIds.add(entry.id);
    const ticket = { ...entry } as unknown as Ticket;
    const points = number(entry.points);
    if (points === null) { ticket.points = 1; pointsMended++; } else ticket.points = points;
    if (ticket.set !== undefined && !setIds.has(ticket.set)) { delete ticket.set; moved++; }
    return [ticket];
  });
  say(ticketsLeft, "ticket left out: it was not a ticket, or named a stop the map does not have.", "tickets left out: they were not tickets, or named a stop the map does not have.");
  say(pointsMended, "ticket had points that were not a number; they are 1 until set again.", "tickets had points that were not a number; they are 1 until set again.");
  say(moved, "ticket was in a deck that does not exist and is now in the first deck.", "tickets were in a deck that does not exist and are now in the first deck.");

  // Notes: a place and a size; text that is not text is emptied.
  let notesLeft = 0, notesEmptied = 0;
  if (Array.isArray(value.notes)) value.notes = value.notes.flatMap((entry, index) => {
    const at = point(entry);
    const width = isRecord(entry) ? number(entry.width) : null, height = isRecord(entry) ? number(entry.height) : null;
    if (!at || width === null || height === null || width <= 0 || height <= 0) { notesLeft++; return []; }
    const note = { ...(entry as object), ...at, width, height } as NoteBox;
    if (typeof note.id !== "string" || !note.id) note.id = `note-${index}`;
    if (typeof note.text !== "string") { note.text = ""; notesEmptied++; }
    return [note];
  });
  say(notesLeft, "note left out: it had no place or size on the map.", "notes left out: they had no place or size on the map.");
  say(notesEmptied, "note's text was not text and has been emptied.", "notes' texts were not text and have been emptied.");

  // Background shapes: at least two usable points.
  let shapesLeft = 0, pointsDropped = 0;
  if (Array.isArray(value.background)) value.background = value.background.flatMap((entry) => {
    if (!isRecord(entry) || !Array.isArray(entry.points)) { shapesLeft++; return []; }
    const points = entry.points.map(point).filter((p): p is Point => Boolean(p));
    pointsDropped += entry.points.length - points.length;
    // A label stands on one point; a line or an area needs two at least.
    if (points.length < (entry.type === "label" ? 1 : 2)) { shapesLeft++; return []; }
    const shape = { ...entry, points } as unknown as BackgroundShape;
    if (shape.labelPoint !== undefined && !point(shape.labelPoint)) delete shape.labelPoint;
    return [shape];
  });
  say(shapesLeft, "background shape left out: it had too few points to draw.", "background shapes left out: they had too few points to draw.");
  say(pointsDropped, "point of a background shape was not a point and has been dropped.", "points of background shapes were not points and have been dropped.");

  const map = normalizeMapFields(mergeStylesIntoRouteTypes(migrateLegacyFormat(value as Partial<MapData>)));
  // The plain fields of the lists a person edits are what they should be: text where text is drawn, a number where one is counted with,
  // yes or no where it is a switch. Anything else (an object in a label, a number in a mark) would stop the drawing, so it is replaced by
  // a plain default or left out. (A value the editor does not know in a field of choices, such as a size, is kept and drawn as the default.)
  let mended = 0;
  const mend = (list: unknown, spec: Record<string, "string" | "colour" | "text" | "number" | "number?" | "boolean">) => {
    if (!Array.isArray(list)) return;
    const defaults: Record<string, string | number> = { stroke: "#736d64", fill: "#ffffff", dash: "", strokeWidth: 6, opacity: 1 };
    // A member that is no object at all (null, a number) is taken out: kept, it broke every export that reads the list (Codex, 2026-11-22).
    for (let i = list.length - 1; i >= 0; i -= 1) if (!isRecord(list[i])) { list.splice(i, 1); mended++; }
    for (const item of list) {
      for (const [key, kind] of Object.entries(spec)) {
        const v = item[key];
        if (v === undefined) continue;
        const fine = kind === "number" || kind === "number?" ? typeof v === "number" && Number.isFinite(v) : kind === "boolean" ? typeof v === "boolean" : kind === "colour" ? isCssColour(v) : typeof v === "string";
        if (fine) continue;
        mended++;
        if (kind === "string" || kind === "colour") item[key] = key === "label" ? String(item.id ?? "") : defaults[key] ?? "";
        else if (kind === "number") item[key] = defaults[key] ?? 0;
        else delete item[key];
      }
    }
  };
  mend(map.stops, { letter: "text", locked: "boolean", labelLocked: "boolean", hub: "boolean", labelAngle: "number?", endGapMm: "number?" });
  mend(map.tickets, { adjust: "number?", long: "boolean", set: "text" });
  mend(map.routes, { contested: "boolean", curved: "boolean", lineStyle: "text", wagonStyle: "text" });
  mend(map.routeTypeStyles, { label: "string", stroke: "colour", dash: "string", strokeWidth: "number", infrastructure: "boolean", shape: "text", glyph: "text" });
  mend(map.stopTypeStyles, { label: "string", fill: "colour", stroke: "colour", square: "boolean", junction: "boolean" });
  mend(map.wagonStyles, { label: "string", shape: "text", glyph: "text" });
  mend(map.lineStyles, { label: "string", dash: "string", strokeWidth: "number" });
  mend(map.ticketSets, { label: "string" });
  mend(map.background, { label: "string", fill: "colour", stroke: "colour", opacity: "number", strokeWidth: "number", locked: "boolean" });
  mend(map.notes, { text: "string", locked: "boolean", collapsed: "boolean" });
  if (map.endGapMm !== undefined && !(typeof map.endGapMm === "number" && Number.isFinite(map.endGapMm))) { delete map.endGapMm; mended++; }
  // The board profile is whole or not there: a part that cannot be used is left out, and said.
  const profileLeftOut = (["panelMm", "wagonMm", "stopMm", "nameMm", "laneGapMm"] as const).filter((key) => value[key] !== undefined && map[key] === undefined).length;
  say(profileLeftOut, "size of the board or its wagons (panel, wagon, stop, name or the gap between lanes) could not be used and has been left out.", "sizes of the board or its wagons (panel, wagon, stop, name or the gap between lanes) could not be used and have been left out.");
  if (isRecord(value.backgroundImage) && !map.backgroundImage) repairs.push("The background picture was left out: its data is not a picture the editor can show.");
  say(mended, "field of a stop, route, style, deck, note or background shape was not of the kind it should be and has been mended.", "fields of stops, routes, styles, decks, notes or background shapes were not of the kind they should be and have been mended.");
  return { map, repairs };
}
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value);

const normalizeMapFields = (raw: Partial<MapData>): MapData => { const value = liftKnown(raw); return {
  name: typeof value.name === "string" ? value.name : "Imported map",
  format: isMapFormat(value.format) ? value.format : "board-2x3",
  // Lying is the default and is not written, so a lying map is the same file it always was.
  ...(value.orientation === "portrait" ? { orientation: "portrait" as const } : {}),
  background: Array.isArray(value.background) ? value.background : [],
  stops: Array.isArray(value.stops) ? value.stops : [],
  routes: Array.isArray(value.routes) ? value.routes.map(migrateRoute) : [],
  notes: Array.isArray(value.notes) ? value.notes : [],
  // The rules text, as written. Nothing, rather than an empty text, when there is none.
  rules: typeof value.rules === "string" && value.rules.trim() ? value.rules : undefined,
  lineStyles: Array.isArray(value.lineStyles) ? value.lineStyles : [],
  routeTypeStyles: Array.isArray(value.routeTypeStyles) && value.routeTypeStyles.length ? value.routeTypeStyles : defaultRouteTypeStyles.map((style) => ({ ...style })),
  wagonStyles: normalizeWagonStyles(value),
  stopTypeStyles: normalizeStopTypeStyles(value),
  tickets: Array.isArray(value.tickets) ? value.tickets : [],
  ticketSets: Array.isArray(value.ticketSets) && value.ticketSets.length ? value.ticketSets : [{ ...defaultTicketSet }],
  backgroundImage: normalizeBackgroundImage(value.backgroundImage),
  // A map written before the setup settings existed opens on the real game's numbers.
  wagonsPerPlayer: countOr(value.wagonsPerPlayer, DEFAULT_WAGONS_PER_PLAYER),
  startingTickets: countOr(value.startingTickets, DEFAULT_STARTING_TICKETS),
  keptTickets: Math.min(countOr(value.keptTickets, DEFAULT_KEPT_TICKETS), countOr(value.startingTickets, DEFAULT_STARTING_TICKETS)),
  players: normalizePlayers(value.players),
  laneRule: normalizeLaneRule(value.laneRule),
  // The board profile: only what is usable, and nothing at all when there is none, so a map without one is the file it always was.
  ...(validPanelFor(value.format, value.panelMm) ? { panelMm: validPanelFor(value.format, value.panelMm) } : {}),
  ...(normalizeWagonMm(value.wagonMm) ? { wagonMm: normalizeWagonMm(value.wagonMm) } : {}),
  ...(normalizeMm(value.stopMm, 3, 40) !== undefined ? { stopMm: normalizeMm(value.stopMm, 3, 40) } : {}),
  ...(normalizeMm(value.nameMm, 1.5, 20) !== undefined ? { nameMm: normalizeMm(value.nameMm, 1.5, 20) } : {}),
  // The room between the lanes of a double route, beside the profile but on any board.
  ...(normalizeMm(value.laneGapMm, 0, 30) !== undefined ? { laneGapMm: normalizeMm(value.laneGapMm, 0, 30) } : {}),
  ticketBands: value.ticketBands,
  ticketMix: value.ticketMix,
  ...normalizeDeckRules(value),
  ticketValuation: value.ticketValuation,
  mapVersion: normalizeMapVersion(value.mapVersion),
  // How tense a full deck built for this map is, 0 to 100, or nothing (read as like the official maps).
  deckTension: normalizeTension(value.deckTension),
  unknown: unknownKeys(value as Record<string, unknown>),
}; };

// A version record is trusted only when it makes sense: a whole number above 0 and a fingerprint.
// Otherwise it is dropped, and the next print starts the series again at 1. Log entries that make no
// sense are left out; anything a later build added, in the record or in an entry, is kept.
const normalizeMapVersion = (value: unknown): MapVersion | undefined => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const record = value as Partial<MapVersion>;
  if (!Number.isInteger(record.number) || (record.number as number) < 1 || typeof record.fingerprint !== "string" || !record.fingerprint) return undefined;
  const issued = (Array.isArray(record.issued) ? record.issued : []).filter((entry): entry is MapVersionEntry => Boolean(entry) && typeof entry === "object" && Number.isInteger((entry as MapVersionEntry).number) && typeof (entry as MapVersionEntry).date === "string" && typeof (entry as MapVersionEntry).by === "string");
  return { ...(record as MapVersion), issued };
};

const normalizePlayers = (value: unknown): PlayerRange | undefined => {
  const range = value as Partial<PlayerRange> | undefined;
  if (!range || typeof range.min !== "number" || typeof range.max !== "number") return undefined;
  return { min: Math.max(1, Math.round(Math.min(range.min, range.max))), max: Math.max(1, Math.round(Math.max(range.min, range.max))) };
};
const countOr = (value: unknown, fallback: number): number => {
  const number = Math.round(Number(value));
  return Number.isFinite(number) && number >= 1 ? number : fallback;
};
const scalePointToHeight = (point: Point, fromHeight: number, toHeight: number): Point => ({ x: point.x, y: point.y * toHeight / fromHeight });
const scaleBackgroundToHeight = (shapes: BackgroundShape[], fromHeight: number, toHeight: number): BackgroundShape[] => shapes.map((shape) => ({ ...shape, points: shape.points.map((point) => scalePointToHeight(point, fromHeight, toHeight)), labelPoint: shape.labelPoint ? scalePointToHeight(shape.labelPoint, fromHeight, toHeight) : undefined }));
const scaleStopsToHeight = (stops: Stop[], fromHeight: number, toHeight: number): Stop[] => stops.map((stop) => ({ ...stop, ...scalePointToHeight(stop, fromHeight, toHeight) }));
const scaleRoutesToHeight = (routes: Route[], fromHeight: number, toHeight: number): Route[] => routes.map((route) => ({ ...route, points: route.points?.map((point) => scalePointToHeight(point, fromHeight, toHeight)) }));
const scaleImageToHeight = (image: BackgroundImage, fromHeight: number, toHeight: number): BackgroundImage => ({ ...image, y: image.y * toHeight / fromHeight, height: image.height * toHeight / fromHeight });
const scaleNotesToHeight = (notes: NoteBox[], fromHeight: number, toHeight: number): NoteBox[] => notes.map((note) => ({ ...note, y: note.y * toHeight / fromHeight, height: note.height * toHeight / fromHeight }));
const sourceHeight = (value: { format?: unknown; panelMm?: unknown }): number => isMapFormat(value.format) ? boardDefinition(value).height : typeof value.format === "string" && Object.hasOwn(legacyFormats, value.format) ? legacyFormats[value.format].height : formatOrStandard("board-2x3").height;
// Content from a file drawn on another board, brought onto this one: laid down if it stood, scaled
// from its board's height to this one's while lying, and stood up again if this board stands.
type BoardContents = Partial<Pick<MapData, "stops" | "routes" | "background" | "notes" | "backgroundImage">>;
function ontoBoard<T extends BoardContents>(value: T, source: { format?: unknown; panelMm?: unknown; orientation?: unknown }, to: Pick<Board, "width" | "height"> & { orientation?: Board["orientation"] }): T {
  const fromHeight = sourceHeight(source);
  let next = value;
  if (source.orientation === "portrait") { const lay = turnBetween({ width: fromHeight, height: W, orientation: "portrait" }, "landscape")!; next = turnContents(next, lay.turn, lay.degrees); }
  const toHeight = Math.min(to.width, to.height);
  next = { ...next,
    ...(next.stops ? { stops: scaleStopsToHeight(next.stops, fromHeight, toHeight) } : {}),
    ...(next.routes ? { routes: scaleRoutesToHeight(next.routes, fromHeight, toHeight) } : {}),
    ...(next.background ? { background: scaleBackgroundToHeight(next.background, fromHeight, toHeight) } : {}),
    ...(next.notes ? { notes: scaleNotesToHeight(next.notes, fromHeight, toHeight) } : {}),
    ...(next.backgroundImage ? { backgroundImage: scaleImageToHeight(next.backgroundImage, fromHeight, toHeight) } : {}) };
  if (to.orientation ? to.orientation === "portrait" : to.width < to.height) { const stand = turnBetween({ width: W, height: toHeight, orientation: "landscape" }, "portrait")!; next = turnContents(next, stand.turn, stand.degrees); }
  return next;
}
// Style lists and shapes from a network or background file, whose colours are colours (Codex's full review, part 4, 2026-11-22): what is not one
// takes the plain default, as repairMap does for a whole map.
function withSafeColours<T>(list: T[]): T[] {
  return list.map((item) => {
    if (!item || typeof item !== "object") return item;
    const next = { ...(item as Record<string, unknown>) };
    if ("fill" in next && !isCssColour(next.fill)) next.fill = "#ffffff";
    if ("stroke" in next && !isCssColour(next.stroke)) next.stroke = "#736d64";
    return next as T;
  });
}
export const normalizeBackgroundFile = (value: { format?: unknown; panelMm?: unknown; orientation?: unknown; background?: unknown; backgroundImage?: unknown }, to: Pick<Board, "width" | "height"> & { orientation?: Board["orientation"] }): { background: BackgroundShape[]; backgroundImage?: BackgroundImage; pictureLeftOut: boolean } => {
  const image = normalizeBackgroundImage(value.backgroundImage);
  const moved = ontoBoard({ background: Array.isArray(value.background) ? value.background as BackgroundShape[] : [], backgroundImage: image }, value, to);
  return { background: withSafeColours(moved.background ?? []), backgroundImage: moved.backgroundImage, pictureLeftOut: value.backgroundImage != null && !image };
};
// A network file may carry the tickets that belong to its stops, as the official reference maps do.
export const normalizeNetworkFile = (value: { format?: unknown; panelMm?: unknown; orientation?: unknown; stops?: unknown; routes?: unknown; lineStyles?: unknown; routeTypeStyles?: unknown; stopTypeStyles?: unknown; wagonStyles?: unknown; tickets?: unknown }, to: Pick<Board, "width" | "height"> & { orientation?: Board["orientation"] }): { stops: Stop[]; routes: Route[]; lineStyles: LineStyle[]; routeTypeStyles: RouteTypeStyle[]; stopTypeStyles: StopTypeStyle[]; wagonStyles: WagonStyle[]; tickets: Ticket[] } => { const moved = ontoBoard({ stops: Array.isArray(value.stops) ? value.stops as Stop[] : [], routes: Array.isArray(value.routes) ? value.routes as Route[] : [] }, value, to); return { stopTypeStyles: withSafeColours(Array.isArray(value.stopTypeStyles) ? value.stopTypeStyles : []), wagonStyles: Array.isArray(value.wagonStyles) ? value.wagonStyles : [], tickets: Array.isArray(value.tickets) ? (value.tickets as Ticket[]).map((ticket, index) => ({ ...ticket, id: ticket.id || `t-import-${index}`, set: undefined })) : [], stops: moved.stops ?? [], routes: moved.routes ?? [], lineStyles: Array.isArray(value.lineStyles) ? value.lineStyles : [], routeTypeStyles: withSafeColours(Array.isArray(value.routeTypeStyles) && value.routeTypeStyles.length ? value.routeTypeStyles as RouteTypeStyle[] : defaultRouteTypeStyles.map((style) => ({ ...style }))) }; };
// A ticket-only file. Endpoints travel as stop ids *and* stop names, so a deck can be moved to
// another copy of the map where the ids differ but the cities are the same.
export type TicketFile = { kind: "tickets"; map: string; sets: TicketSet[]; tickets: (Ticket & { aName: string; bName: string })[] };

export function buildTicketFile(data: MapData, setIds: string[]): TicketFile {
  const name = (id: string) => data.stops.find((stop) => stop.id === id)?.name ?? "";
  const first = data.ticketSets[0]?.id;
  const sets = data.ticketSets.filter((set) => setIds.includes(set.id));
  return {
    kind: "tickets",
    map: data.name,
    sets: sets.map((set) => ({ ...set })),
    tickets: data.tickets.filter((ticket) => setIds.includes(ticket.set ?? first ?? "")).map((ticket) => ({ ...ticket, set: ticket.set ?? first, aName: name(ticket.a), bName: name(ticket.b) })),
  };
}

// A human-readable stamp for a deck name: when the deck arrived, to the minute.
export function formatStampLabel(date: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** The name a deck gets when the person gives none: the map's name, the date and the time. */
export function defaultDeckName(mapName: string, date: Date = new Date()): string {
  return `${mapName.trim() || "Map"} ${formatStampLabel(date)}`;
}

// Imported sets always arrive as new sets with fresh ids, so an import can never quietly overwrite
// a deck that is being compared against it. A map always has at least one deck already, so every
// imported deck is stamped with the moment it arrived and can be told apart from the rest.
export function normalizeTicketFile(value: unknown, data: MapData): { sets: TicketSet[]; tickets: Ticket[]; dropped: number } {
  const raw = (value ?? {}) as Partial<TicketFile>;
  const incomingSets = Array.isArray(raw.sets) && raw.sets.length ? raw.sets : [{ ...defaultTicketSet }];
  const incomingTickets = Array.isArray(raw.tickets) ? raw.tickets : [];
  const byId = new Set(data.stops.map((stop) => stop.id));
  // A name two stops share points at neither: the ticket is left out and counted rather than attached to whichever came last (Codex, 2026-11-22).
  const byName = new Map<string, string | null>();
  for (const stop of data.stops) { const key = stop.name.trim().toLowerCase(); byName.set(key, byName.has(key) ? null : stop.id); }
  const resolve = (id: unknown, name: unknown): string | null => {
    if (typeof id === "string" && byId.has(id)) return id;
    if (typeof name === "string") return byName.get(name.trim().toLowerCase()) ?? null;
    return null;
  };
  const usedLabels = new Set(data.ticketSets.map((set) => set.label.toLowerCase()));
  const arrived = formatStampLabel();
  const stamp = Date.now();
  const setIdMap = new Map<string, string>();
  const sets = incomingSets.map((set, index) => {
    const named = typeof set.label === "string" ? set.label.trim() : "";
    let label = named ? `${named} · ${arrived}` : defaultDeckName(data.name);
    // Two decks in one file can share a name, and two imports can land in the same minute.
    if (usedLabels.has(label.toLowerCase())) { let attempt = 2; while (usedLabels.has(`${label} ${attempt}`.toLowerCase())) attempt += 1; label = `${label} ${attempt}`; }
    usedLabels.add(label.toLowerCase());
    const id = `ts-${stamp}-${index}`;
    setIdMap.set(String(set.id), id);
    return { id, label };
  });
  const fallbackSet = sets[0].id;
  let dropped = 0;
  const tickets: Ticket[] = [];
  incomingTickets.forEach((ticket, index) => {
    const a = resolve(ticket?.a, ticket?.aName);
    const b = resolve(ticket?.b, ticket?.bName);
    if (!a || !b || a === b) { dropped += 1; return; }
    // The designer's own correction travels with the ticket (Codex, 2026-11-22: it was lost on the way back).
    const adjust = typeof ticket?.adjust === "number" && Number.isFinite(ticket.adjust) && ticket.adjust !== 0 ? ticket.adjust : undefined;
    tickets.push({ id: `t-${stamp}-${index}`, a, b, points: Math.max(1, Math.round(Number(ticket?.points) || 1)), long: ticket?.long ? true : undefined, set: setIdMap.get(String(ticket?.set)) ?? fallbackSet, ...(adjust !== undefined ? { adjust } : {}) });
  });
  return { sets, tickets, dropped };
}

export const readBackgroundImage = (file: File): Promise<{ dataUrl: string; naturalWidth: number; naturalHeight: number }> => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onerror = () => reject(new Error("Could not read the file"));
  reader.onload = () => {
    const dataUrl = String(reader.result);
    const probe = new Image();
    probe.onload = () => resolve({ dataUrl, naturalWidth: probe.naturalWidth, naturalHeight: probe.naturalHeight });
    probe.onerror = () => reject(new Error("Could not decode the image"));
    probe.src = dataUrl;
  };
  reader.readAsDataURL(file);
});
// The start of a downloaded file's name: the map's name in plain lowercase letters and digits, with hyphens between the words. A letter with a mark on it (å, ä, ö, é, ñ) or a few that are not
// made of two (ø, æ, ß, ł) keeps its plain letter, rather than being taken for a hyphen as any other sign is.
const LETTER_MAP: Record<string, string> = { "ø": "o", "æ": "ae", "œ": "oe", "ß": "ss", "ł": "l", "đ": "d", "ð": "d", "þ": "th", "ı": "i" };
export function fileNameBase(name: string): string {
  const plain = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[øæœßłđðþı]/g, (letter) => LETTER_MAP[letter] ?? letter);
  return plain.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "map";
}
export function formatTimestamp(date: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

// A board for the map: a format and, for a small board, a profile and which way it stands, with what is on the map moved as it is for any change of board
// (x kept, y by the height). Without a profile the board is of standard panels and the profile of a small board goes. `orientation` left out keeps the way
// the board stands.
export type BoardChoice = { format: MapFormat; orientation?: "landscape" | "portrait"; profile?: { panelMm: PanelMm; wagonMm?: WagonMm; stopMm?: number; nameMm?: number } };
export function applyBoard(draft: MapData, choice: BoardChoice): MapData {
  const standing = draft.orientation === "portrait";
  const moved = rescaleMapToFormat(standing ? rotateMap(draft, "landscape") : draft, choice.format);
  if (choice.profile) {
    // The new board's height with the profile on; the rescale above went to the standard panels of the format.
    const target = boardDefinition({ format: choice.format, panelMm: choice.profile.panelMm });
    const standard = formatOrStandard(choice.format);
    moved.stops = scaleStopsToHeight(moved.stops, standard.height, target.height);
    moved.routes = scaleRoutesToHeight(moved.routes, standard.height, target.height);
    moved.background = scaleBackgroundToHeight(moved.background, standard.height, target.height);
    moved.backgroundImage = moved.backgroundImage ? scaleImageToHeight(moved.backgroundImage, standard.height, target.height) : moved.backgroundImage;
    moved.notes = scaleNotesToHeight(moved.notes, standard.height, target.height);
    moved.panelMm = { ...choice.profile.panelMm };
    if (choice.profile.wagonMm) moved.wagonMm = { ...choice.profile.wagonMm };
    if (choice.profile.stopMm !== undefined) moved.stopMm = choice.profile.stopMm;
    if (choice.profile.nameMm !== undefined) moved.nameMm = choice.profile.nameMm;
  }
  const wantStanding = choice.orientation ? choice.orientation === "portrait" : standing;
  return wantStanding ? rotateMap(moved, "portrait") : moved;
}

// The game a board brings (BOARD_PRESETS: wagons a player and the table), set only where the person has not chosen: the wagons are the standard 45 or some board's own,
// the table the standard one (or none) or some board's own. A board with no game of its own (the standard ones) brings the standard game back. Null when nothing would change.
const sameRange = (a: PlayerRange | undefined, b: PlayerRange) => !!a && a.min === b.min && a.max === b.max;
// The tickets follow the board the same way (New York, Amsterdam and London deal 2 and a player keeps at least 1; their rulebooks, read 2026-10-18).
export function gameForPreset(map: Pick<MapData, "wagonsPerPlayer" | "players" | "format" | "panelMm" | "startingTickets" | "keptTickets">, id: string): { wagonsPerPlayer: number; players: PlayerRange | undefined; startingTickets: number; keptTickets: number } | null {
  const preset = BOARD_PRESETS.find((item) => item.id === id);
  if (!preset) return null;
  // Going to a board with no game of its own (the standard ones) brings the standard game back only when the board left had one; on a standard board 15 wagons are a choice.
  if (!preset.game && !hasPanelProfile(map as MapData)) return null;
  // A number is the person's own unless it is the game of the board being left (the standard game on a board of standard panels or one of no known
  // preset): a number that only matches another board's game was chosen (Codex's review of 1.8.0).
  const leaving = hasPanelProfile(map as MapData) ? BOARD_PRESETS.find((item) => item.profile && item.format === map.format && item.profile.panelMm.width === map.panelMm?.width && item.profile.panelMm.height === map.panelMm?.height)?.game : undefined;
  const wagons = map.wagonsPerPlayer ?? DEFAULT_WAGONS_PER_PLAYER;
  const wagonsUntouched = wagons === (leaving?.wagonsPerPlayer ?? DEFAULT_WAGONS_PER_PLAYER);
  const playersUntouched = leaving ? !!map.players && sameRange(map.players, leaving.players) : !map.players || sameRange(map.players, DEFAULT_PLAYERS);
  const dealt = map.startingTickets ?? DEFAULT_STARTING_TICKETS, kept = map.keptTickets ?? DEFAULT_KEPT_TICKETS;
  const ticketsUntouched = dealt === (leaving?.startingTickets ?? DEFAULT_STARTING_TICKETS) && kept === (leaving?.keptTickets ?? DEFAULT_KEPT_TICKETS);
  const next = {
    wagonsPerPlayer: wagonsUntouched ? (preset.game?.wagonsPerPlayer ?? DEFAULT_WAGONS_PER_PLAYER) : wagons,
    players: playersUntouched ? (preset.game ? { ...preset.game.players } : undefined) : map.players,
    startingTickets: ticketsUntouched ? (preset.game?.startingTickets ?? DEFAULT_STARTING_TICKETS) : dealt,
    keptTickets: ticketsUntouched ? (preset.game?.keptTickets ?? DEFAULT_KEPT_TICKETS) : kept,
  };
  const unchanged = next.wagonsPerPlayer === wagons && next.startingTickets === dealt && next.keptTickets === kept && (next.players === map.players || (!next.players && (!map.players || sameRange(map.players, DEFAULT_PLAYERS))) || (!!next.players && sameRange(map.players, next.players)));
  return unchanged ? null : next;
}

// One of the boards Settings offers (BOARD_PRESETS), with the game it brings; an unknown id changes nothing.
export function applyBoardPreset(draft: MapData, id: string): MapData {
  const preset = BOARD_PRESETS.find((item) => item.id === id);
  if (!preset) return draft;
  const game = gameForPreset(draft, id);
  const moved = applyBoard(draft, preset);
  if (game) {
    moved.wagonsPerPlayer = game.wagonsPerPlayer;
    if (game.players) moved.players = game.players; else delete moved.players;
    moved.startingTickets = game.startingTickets; moved.keptTickets = game.keptTickets;
  }
  return moved;
}

// Moving a map to another board format keeps x as-is and scales y by the height ratio, so objects
// stay in the same relative positions.
export function rescaleMapToFormat(draft: MapData, nextFormat: MapFormat): MapData {
  // A standing map is laid down, moved to the other board, and stood up again.
  if (draft.orientation === "portrait") return rotateMap(rescaleMapToFormat(rotateMap(draft, "landscape"), nextFormat), "portrait");
  const fromHeight = boardDefinition(draft).height;
  const toHeight = formatOrStandard(nextFormat).height;
  // A board of a format is of standard panels: the profile of a small board goes with the move. A wagon set in Settings on a board of standard panels stays.
  if (hasPanelProfile(draft)) delete draft.wagonMm;
  delete draft.panelMm; delete draft.stopMm; delete draft.nameMm;
  draft.stops = scaleStopsToHeight(draft.stops, fromHeight, toHeight);
  draft.routes = scaleRoutesToHeight(draft.routes, fromHeight, toHeight);
  draft.background = scaleBackgroundToHeight(draft.background, fromHeight, toHeight);
  draft.backgroundImage = draft.backgroundImage ? scaleImageToHeight(draft.backgroundImage, fromHeight, toHeight) : draft.backgroundImage;
  draft.notes = scaleNotesToHeight(draft.notes, fromHeight, toHeight);
  draft.format = nextFormat;
  return draft;
}
