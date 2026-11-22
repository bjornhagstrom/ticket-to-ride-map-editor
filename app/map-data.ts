export type StopType = string;
// `junction` marks a type whose stops are only there to join routes: paths run through them, but no
// ticket ever ends at one and they do not count as stops when a deck is judged.
export type StopTypeStyle = { id: string; label: string; fill: string; stroke: string; square?: boolean; junction?: boolean };
export type StopSize = "small" | "medium" | "large";
export type StopSymbol = "none" | "dot" | "dash" | "cross" | "letter";
export type RouteType = string;
export type BackgroundType = "area" | "line" | "label";
// The shape of the board, and nothing else. How it is printed — paper, how it is split, whether it
// adds up to a standard or an Anniversary board — is chosen per print run; see app/print-plan.ts.
//
// A board is named by its fold panels, rows then columns: `board-2x3` is two rows of three, `board-3x4` three rows of four,
// from 1 to MAX_PANELS each way, never more rows than columns (a board taller than wide is the wide one standing, which
// is the map's orientation) and never one panel alone (a square board could not be told to lie or stand). Anything else is not a board; see formatOf.
export type MapFormat = `board-${number}x${number}`;
export const MAX_PANELS = 6;
export type Point = { x: number; y: number };
export type Stop = Point & { id: string; name: string; type: StopType; /** A hub on purpose: many tickets may name it. */ hub?: boolean; size?: StopSize; symbol?: StopSymbol; letter?: string; labelAngle?: number; endGapMm?: number; locked?: boolean; labelLocked?: boolean };

// Where a stop's name sits, as a compass bearing around the stop in degrees (0 = right, 90 = below).
// Undefined keeps the original behaviour: up and to the right, flipping left near the right edge.
export const defaultLabelAngle = (stop: Point, boardWidth = W) => (stop.x > boardWidth - 200 ? 215 : 325);
export type Route = { id: string; a: string; b: string; length: number; type: RouteType; color: string; /** Contested on purpose: tickets may crowd it. */ contested?: boolean; points?: Point[]; locomotiveSlots?: number[]; lineStyle?: string; curved?: boolean; wagonStyle?: string };
export type LineStyle = { id: string; label: string; strokeWidth: number; dash: string };

// How a route's wagon spaces are drawn, to signal that it plays by a rule of its own. Shape is
// deliberately a short list: a space prints at 20 x 9 mm on a board and about 7.5 x 3.4 mm on an A4
// proof, so anything subtler than these disappears. `glyph` is what survives that shrink, and what
// still reads in black and white.
export type WagonShape = "plain" | "serrated" | "notched" | "heavy" | "oval";
export type WagonStyle = { id: string; label: string; shape: WagonShape; glyph?: string };

export const wagonShapeMeta: Record<WagonShape, { label: string }> = {
  plain: { label: "Plain" },
  serrated: { label: "Serrated (tunnel)" },
  oval: { label: "Pointed (boat)" },
  notched: { label: "Notched corners" },
  heavy: { label: "Heavy outline" },
};

// Ships with every map so a tunnel is there from the start, but it is an ordinary style: rename it,
// restyle it, or delete it like any other.
export const defaultWagonStyles: WagonStyle[] = [
  { id: "tunnel", label: "Tunnel", shape: "serrated" },
];
// A route type describes the whole route: the line it is drawn with and the wagon spaces along it.
// `shape` and `glyph` used to live in a separate wagon-style list, which meant defining two things
// and remembering to apply both. A tunnel is a kind of route, not a line that happens to carry
// tunnel wagons.
export type RouteTypeStyle = { id: string; label: string; stroke: string; dash: string; strokeWidth: number; infrastructure: boolean; shape?: WagonShape; glyph?: string };
export type BackgroundShape = {
  id: string;
  type: BackgroundType;
  label: string;
  labelPoint?: Point;
  points: Point[];
  fill: string;
  stroke: string;
  opacity: number;
  strokeWidth: number;
  locked?: boolean;
};
export type ImageCrop = { top: number; right: number; bottom: number; left: number };
export type BackgroundImage = {
  dataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  crop: ImageCrop;
  locked?: boolean;
};
// A destination ticket: reach one stop from the other to score its points. `long` marks the ones
// drawn from a separate, longer deck.
// `adjust` is the designer's own correction to the computed value, kept separate so that suggesting
// a new deck never silently overwrites it.
export type Ticket = { id: string; a: string; b: string; points: number; long?: boolean; set?: string; adjust?: number };

// Tickets live in named sets so several decks can sit in one map and be compared. A ticket without
// a set belongs to the first one, which is how a map written before sets still opens.
export type TicketSet = { id: string; label: string };
export const defaultTicketSet: TicketSet = { id: "main", label: "Main deck" };

export function ticketsInSet(data: MapData, setId: string): Ticket[] {
  const first = data.ticketSets[0]?.id;
  return data.tickets.filter((ticket) => (ticket.set ?? first) === setId);
}

export type NoteBox = {
  id: string;
  /** A note the editor draws itself: "playtest" is the box for the version, the date played and who
   *  played. An older build shows it as an ordinary note with its text. */
  kind?: "playtest";
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  locked?: boolean;
  collapsed?: boolean;
};
// The terms a deck is suggested on: how many tickets, how long, how they spread. Our four sets live
// in TICKET_SUGGESTER and cannot be changed; a map may carry sets of its own, made from one of ours,
// and choose which one the suggester follows. Shares are fractions (0.18), as in TICKET_SUGGESTER.
export type DeckRuleValues = {
  ticketsPerStop: number;
  longPerStop: number;
  /** Five shares of the regular deck, by length as a fraction of reach: <.30, .30–.45, .45–.60, .60–.75, ≥.75. */
  bins: number[];
  longRange: [number, number] | null;
  bonusFrom: number | null;
  lengthCap: number;
  maxPerStop: number;
  dupRate: number;
  periphery: "relative" | "point";
  /** Own sets only: how much further out than the map's average stop long tickets should end, and
   *  short ones (negative is further in), on a scale from the middle (0) to the edge (1). null means no
   *  preference: only a deck on the wrong side of the average stop is marked down. When both are
   *  absent, `periphery` decides, as it does for ours. */
  longEnds?: number | null;
  shortEnds?: number | null;
};
export type DeckRuleSet = DeckRuleValues & { id: string; label: string; basedOn: string };
/** Our sets, by the id a map chooses them with. Their values are in TICKET_SUGGESTER.styles. */
export const BUILT_IN_DECK_RULES = ["generic", "classic", "europe", "small"] as const;

/** One number handed out: when, and how the map left the editor (print, export, image). */
export type MapVersionEntry = { number: number; date: string; by: string; [key: string]: unknown };
/** The map's version: one series for every print and export. `fingerprint` is of the content when the
 *  number was handed out, so a print or export of an unchanged map keeps it. Fields a later build adds
 *  are kept. See docs/FILE-FORMAT.md. */
export type MapVersion = { number: number; fingerprint: string; issued: MapVersionEntry[]; [key: string]: unknown };

export type MapData = { name: string; mapVersion?: MapVersion; deckTension?: number; format: MapFormat; panelMm?: PanelMm; wagonMm?: WagonMm; stopMm?: number; nameMm?: number; orientation?: "landscape" | "portrait"; rules?: string; endGapMm?: number; laneGapMm?: number; background: BackgroundShape[]; stops: Stop[]; routes: Route[]; backgroundImage?: BackgroundImage; notes: NoteBox[]; lineStyles: LineStyle[]; routeTypeStyles: RouteTypeStyle[]; wagonStyles: WagonStyle[]; stopTypeStyles: StopTypeStyle[]; tickets: Ticket[]; ticketSets: TicketSet[]; wagonsPerPlayer?: number; startingTickets?: number; keptTickets?: number; players?: PlayerRange; laneRule?: LaneRule; ticketBands?: TicketBands; ticketMix?: TicketMix; ticketValuation?: { longBonus?: boolean; ferryPremium?: number }; deckRules?: DeckRuleSet[]; deckRule?: string;
  // Fields from a file this build does not know about. Kept so that opening and re-exporting a map
  // written by a newer version never quietly throws its work away.
  unknown?: Record<string, unknown> };

/** Points for claiming a route, by its length, as the standard rules list them (lengths 1 to 8). */
export const ROUTE_POINTS: Record<number, number> = { 1: 1, 2: 2, 3: 4, 4: 7, 5: 10, 6: 15, 7: 18, 8: 21 };
export const routePointsTable = () => `| Route length | Points |\n| ---: | ---: |\n${Object.entries(ROUTE_POINTS).map(([length, points]) => `| ${length} | ${points} |`).join("\n")}`;
export const W = 1100;
/** Where the map is kept in this browser. 0.4.0 and earlier used LEGACY_STORAGE_KEY; see
 *  moveLegacyStorage in map-storage.ts. */
export const STORAGE_KEY = "ttr-map";
export const LEGACY_STORAGE_KEY = "orebro-map-editor-public-v2";

export type MapFormatDefinition = {
  label: string;
  shortLabel: string;
  note: string;
  width: number;
  height: number;
  widthMm: number;
  heightMm: number;
  columns: number;
  rows: number;
  custom?: boolean;
};

// The two boards the editor began with keep the sizes it measured; every other board is panels of about 263 mm.
const PRESET_DEFINITIONS: Record<string, MapFormatDefinition> = {
  "board-2x3": { label: "Standard board 2×3", shortLabel: "Standard board 2×3", note: "Verified standard Ticket to Ride size", width: W, height: Math.round(W * 525 / 790), widthMm: 790, heightMm: 525, columns: 3, rows: 2 },
  "board-2x4": { label: "Extended board 2×4", shortLabel: "Extended board 2×4", note: "Custom size using standard-size square panels", width: W, height: Math.round(W * 526 / 1053), widthMm: 1053, heightMm: 526, columns: 4, rows: 2, custom: true },
};
/** The two boards the editor began with, by name; every other board is made by formatOf. */
export const mapFormats: Record<string, MapFormatDefinition> = PRESET_DEFINITIONS;
/** The boards offered first in Settings; any other is chosen by its panels. */
export const PRESET_FORMATS: MapFormat[] = ["board-2x3", "board-2x4"];
export const PANEL_MM = { width: 263.3, height: 262.5 };
export const formatId = (rows: number, columns: number): MapFormat => `board-${rows}x${columns}`;

/** What a board name means, or null when it is not one: `board-RxC` with R and C from 1 to MAX_PANELS, R not above C and C at least 2. */
export function formatOf(value: unknown): MapFormatDefinition | null {
  if (typeof value !== "string") return null;
  if (Object.hasOwn(PRESET_DEFINITIONS, value)) return PRESET_DEFINITIONS[value];
  const m = /^board-([1-9])x([1-9])$/.exec(value);
  if (!m) return null;
  const rows = Number(m[1]), columns = Number(m[2]);
  if (rows > MAX_PANELS || columns > MAX_PANELS || rows > columns || columns < 2) return null;
  const widthMm = Math.round(columns * PANEL_MM.width), heightMm = Math.round(rows * PANEL_MM.height);
  const label = `Custom board ${rows}×${columns}`;
  return { label, shortLabel: label, note: `${columns} panels across, ${rows} down`, width: W, height: Math.round(W * heightMm / widthMm), widthMm, heightMm, columns, rows, custom: true };
}
/** One key for a pair of stops, the same whichever way round, and never the same for two different pairs (a joined text is not: the
 *  ids "a~b" + "c" and "a" + "b~c" join alike). The first id's length goes in front, so where it ends is known. */
export const pairKeyOf = (a: string, b: string): string => { const [x, y] = a <= b ? [a, b] : [b, a]; return `${x.length}:${x}${y}`; };
export const isMapFormat = (value: unknown): value is MapFormat => formatOf(value) !== null;
/** The board a name means; the standard board when it is none. */
export const formatOrStandard = (value: unknown): MapFormatDefinition => formatOf(value) ?? PRESET_DEFINITIONS["board-2x3"];

// ---------------------------------------------------------------------------------------------------------------------------
// The board profile (docs/PROPOSAL-SMALL-BOARDS.md): four optional fields of a map that say how big its panel, wagons, stops and the
// capitals of its names really are, so that a small board (New York, Amsterdam, London) can be drawn to scale. With none of them a map is
// what it always was: 263.3 × 262.5 mm panels (or the two measured boards), wagons of 20 × 9 mm, stops 9 mm across, capitals of 6 mm.
export type PanelMm = { width: number; height: number };
/** A wagon in millimetres: the length is needed; width, gap and end margin follow the standard proportions of the 20 mm wagon when left out. */
export type WagonMm = { length: number; width?: number; gap?: number; endMargin?: number };

const inRange = (value: unknown, low: number, high: number): value is number => typeof value === "number" && Number.isFinite(value) && value >= low && value <= high;
/** A number a profile may hold, or nothing. */
export const normalizeMm = (value: unknown, low: number, high: number): number | undefined => (inRange(value, low, high) ? value : undefined);
/** A panel as the board lies, each side 40 to 1500 mm, or nothing. (Whether the board of such panels is wider than tall is for `boardDefinition`.) */
export function normalizePanelMm(value: unknown): PanelMm | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const { width, height } = value as Record<string, unknown>;
  return inRange(width, 40, 1500) && inRange(height, 40, 1500) ? { width, height } : undefined;
}
/** A wagon: the length 5 to 60 mm is needed; a width (2–30), gap (0–30) or end margin (0–60) that is not a number in range is left to the proportion. */
export function normalizeWagonMm(value: unknown): WagonMm | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const v = value as Record<string, unknown>;
  if (!inRange(v.length, 5, 60)) return undefined;
  const wagon: WagonMm = { length: v.length };
  const width = normalizeMm(v.width, 2, 30), gap = normalizeMm(v.gap, 0, 30), endMargin = normalizeMm(v.endMargin, 0, 60);
  if (width !== undefined) wagon.width = width;
  if (gap !== undefined) wagon.gap = gap;
  if (endMargin !== undefined) wagon.endMargin = endMargin;
  return wagon;
}
/** The profile of a map's board is one panel; the board is the panels times it, and a board taller than wide is none (the editor keeps boards lying and turns them to stand). */
export function validPanelFor(format: unknown, panel: unknown): PanelMm | undefined {
  const p = normalizePanelMm(panel);
  const base = formatOf(format);
  if (!p || !base) return undefined;
  return base.rows * p.height > base.columns * p.width ? undefined : p;
}
/** The board a map has: the panels its format says, of the size its profile says or the standard. */
export function boardDefinition(source: { format?: unknown; panelMm?: unknown }): MapFormatDefinition {
  const base = formatOrStandard(source.format);
  const panel = validPanelFor(source.format, source.panelMm);
  if (!panel) return base;
  const widthMm = base.columns * panel.width, heightMm = base.rows * panel.height;
  // A board with exactly the panels of one of the small boards is called by its name; any other size of panel is a custom board.
  const named = BOARD_PRESETS.find((preset) => preset.profile && preset.format === source.format && preset.profile.panelMm.width === panel.width && preset.profile.panelMm.height === panel.height);
  const label = named ? named.label : `Custom board ${base.rows}×${base.columns}`;
  return { label, shortLabel: label, note: `${base.columns} panels across, ${base.rows} down, panels of ${panel.width} × ${panel.height} mm`, width: W, height: Math.round(W * heightMm / widthMm), widthMm, heightMm, columns: base.columns, rows: base.rows, custom: true };
}
/** The wagon a map is measured with: its own, with the standard proportions where a part is left out, or the editor's own 20 × 9 mm. */
export function wagonOf(source: { wagonMm?: unknown }): { length: number; width: number; gap: number; endMargin: number } {
  const w = normalizeWagonMm(source.wagonMm);
  if (!w) return { ...realWagon };
  const k = w.length / realWagon.length;
  return { length: w.length, width: w.width ?? realWagon.width * k, gap: w.gap ?? realWagon.gap * k, endMargin: w.endMargin ?? realWagon.endMargin * k };
}
/** Across a medium stop, its ring included: the profile's, or 9 mm. */
export const STANDARD_STOP_MM = 9;
export const stopMmOf = (source: { stopMm?: unknown }): number => normalizeMm(source.stopMm, 3, 40) ?? STANDARD_STOP_MM;
/** Across a stop of this size; an unknown size is a medium one. Small and large keep the ratios of the standard sizes (4.5 and 9 against 6.3). */
export const stopSizeMm = (source: { stopMm?: unknown }, size: unknown): number => stopMmOf(source) * (size === "small" ? 4.5 / 6.3 : size === "large" ? 9 / 6.3 : 1);
/** The height of a capital letter in a city's name: the profile's, or 6 mm (12 units of type on the standard board). */
export const STANDARD_NAME_MM = 6;
export const nameMmOf = (source: { nameMm?: unknown }): number => normalizeMm(source.nameMm, 1.5, 20) ?? STANDARD_NAME_MM;
/** The type size of a name: a capital is 0.7 of it. */
export const nameTypeMm = (source: { nameMm?: unknown }): number => nameMmOf(source) / 0.7;
/** What one map unit is on this map's board: the board's width in millimetres over the 1100 units across it. */
export const unitMmOf = (source: { format?: unknown; panelMm?: unknown }): number => boardDefinition(source).widthMm / W;
/** A board whose long side is under this many millimetres is a small one: the small official maps are 428 mm, the standard board 790. */
export const SMALL_BOARD_MM = 500;
export const isSmallBoard = (source: { format?: unknown; panelMm?: unknown }): boolean => boardDefinition(source).widthMm < SMALL_BOARD_MM;
export const hasPanelProfile = (source: { format?: unknown; panelMm?: unknown }): boolean => validPanelFor(source.format, source.panelMm) !== undefined;
/** The radius of a stop in map units. With a profile it is worked out from the millimetres (so a stop of 18.5 mm is that on any board); without one it is
 *  the size in units the editor has always drawn, so that the boards it has always had are drawn exactly as before. An unknown size is a medium one. */
export const stopRadiusUnits = (source: { format?: unknown; panelMm?: unknown; stopMm?: unknown }, size: unknown): number =>
  normalizeMm(source.stopMm, 3, 40) === undefined && !hasPanelProfile(source) ? stopSizeMetaOf(size).radius : stopSizeMm(source, size) / 2 / unitMmOf(source);
/** How much bigger (or smaller) a city's name is drawn than the 12 units of type of the standard board: 1 without a profile; with a panel profile the name size
 *  (6 mm for a capital when none is given) over the board's own unit. */
export const nameScale = (source: { format?: unknown; panelMm?: unknown; nameMm?: unknown }): number =>
  normalizeMm(source.nameMm, 1.5, 20) === undefined && !hasPanelProfile(source) ? 1 : nameTypeMm(source) / unitMmOf(source) / 12;
/** The room between the two lanes of a double route, edge to edge: the map's own (0–30 mm, `laneGapMm`), or 2.5. Lanes of a wagon style of their own get 3 more. */
export const DEFAULT_LANE_GAP_MM = 2.5;
const STYLED_LANE_EXTRA_MM = 3;
export const laneGapMmOf = (source: { laneGapMm?: unknown }): number => normalizeMm(source.laneGapMm, 0, 30) ?? DEFAULT_LANE_GAP_MM;
/** How far apart parallel lanes of a double route sit, middle to middle: the width of a wagon and the lane gap (more with a wagon style of their own). */
export const parallelSpacingMm = (source: { wagonMm?: unknown; laneGapMm?: unknown }, styled = false): number => wagonOf(source).width + laneGapMmOf(source) + (styled ? STYLED_LANE_EXTRA_MM : 0);
/** What Settings sets under Wagon spaces; a size left out is the standard (20 × 9 mm, 5.5 apart, lanes 2.5 apart). */
export type WagonSizes = { length?: number; width?: number; gap?: number; laneGap?: number };
/** The wagon spaces of a map as Settings sets them. A size out of range changes nothing (the field says so); with nothing given the map is the file it always was. */
export function applyWagonSizes(draft: MapData, sizes: WagonSizes): MapData {
  const { length, width, gap, laneGap } = sizes;
  const fits = (value: number | undefined, low: number, high: number) => value === undefined || inRange(value, low, high);
  if (!fits(length, 5, 60) || !fits(width, 2, 30) || !fits(gap, 0, 30) || !fits(laneGap, 0, 30)) return draft;
  const endMargin = normalizeWagonMm(draft.wagonMm)?.endMargin;
  // A length of 20 alone is the standard on standard panels: nothing of it is written, so the file is the one it always was. On a board with a panel profile
  // the wagon is part of the profile and is always written (Codex's review of 1.8.1: a New York map set to 20 lost it and was read as its own 24).
  if (!hasPanelProfile(draft) && (length === undefined || length === realWagon.length) && width === undefined && gap === undefined && endMargin === undefined) delete draft.wagonMm;
  else draft.wagonMm = { length: length ?? realWagon.length, ...(width !== undefined ? { width } : {}), ...(gap !== undefined ? { gap } : {}), ...(endMargin !== undefined ? { endMargin } : {}) };
  if (laneGap === undefined) delete draft.laneGapMm; else draft.laneGapMm = laneGap;
  return draft;
}

// The sizes Settings shows and writes (1.8.1, the owner, 2026-11-21: the fields hold the sizes in use; a size equal to the board's standard is not written).
/** The preset whose panels the map has, if any (a small board), found by its format and panel. */
export function boardPresetOf(data: { format?: unknown; panelMm?: unknown }): BoardPreset | undefined {
  if (!hasPanelProfile(data)) return undefined;
  const panel = data.panelMm as PanelMm;
  return BOARD_PRESETS.find((item) => item.profile && item.format === data.format && item.profile.panelMm.width === panel.width && item.profile.panelMm.height === panel.height);
}
/** The board's standard wagon length: a small board's own; 20 mm on standard panels and on a board of panels of one's own. */
export const standardWagonLength = (data: { format?: unknown; panelMm?: unknown }): number => boardPresetOf(data)?.profile?.wagonMm.length ?? realWagon.length;
/** The sizes the map holds of its own, exactly as stored (no rounding): what is left untouched when one field is typed in. */
export function storedWagonSizes(data: MapData): WagonSizes {
  const w = normalizeWagonMm(data.wagonMm);
  const ownLength = w && (hasPanelProfile(data) || w.length !== realWagon.length) ? w.length : undefined;
  return { length: ownLength, width: w?.width, gap: w?.gap, laneGap: data.laneGapMm === undefined ? undefined : laneGapMmOf(data) };
}
const tenth = (value: number) => Math.round(value * 10) / 10;
/** The sizes to write when one size is set, as its field is left: the others stay exactly as the map holds them; the one set is left out when it is the
 *  board's standard as the field shows it, to a tenth (11.3 for a width of 11.25), so it follows the length again; `undefined` is the standard. On a board
 *  with a panel profile the length is always written. */
export function withWagonSize(data: MapData, key: keyof WagonSizes, value: number | undefined): WagonSizes {
  const sizes = { ...storedWagonSizes(data) };
  const profile = hasPanelProfile(data);
  const same = (a: number, b: number) => tenth(a) === tenth(b);
  if (key === "length") {
    const standardLength = standardWagonLength(data);
    // A length shown as the board's standard is that standard, exactly (24.04 on New York is its 24).
    const length = value === undefined || same(value, standardLength) ? (profile ? standardLength : undefined) : value;
    sizes.length = profile ? length : length === undefined || same(length, realWagon.length) ? undefined : length;
    return sizes;
  }
  const k = wagonOf(data).length / realWagon.length;
  const standard = key === "width" ? realWagon.width * k : key === "gap" ? realWagon.gap * k : DEFAULT_LANE_GAP_MM;
  sizes[key] = value === undefined || same(value, standard) ? undefined : value;
  return sizes;
}
/** The board's standard sizes again; an end margin a file brought stays. */
export const withStandardWagonSizes = (draft: MapData): MapData => applyWagonSizes(draft, { length: hasPanelProfile(draft) ? standardWagonLength(draft) : undefined });
/** Whether the map is at its board's standard sizes: no size of its own is written (a width written as 9 is its own: it does not follow the length). */
export function atStandardWagonSizes(data: MapData): boolean {
  const sizes = storedWagonSizes(data);
  const lengthStandard = sizes.length === undefined ? standardWagonLength(data) === realWagon.length : sizes.length === standardWagonLength(data);
  return lengthStandard && sizes.width === undefined && sizes.gap === undefined && sizes.laneGap === undefined;
}

/** The boards Settings offers first. The small ones set the whole profile and which way the board stands, as measured on the real boards (2026-10-11):
 *  New York stands on 280 × 428 mm; Amsterdam, and London which has the same board, lie on 428 × 330 mm; the wagons are 24 mm on all three. */
export type BoardPreset = { id: string; label: string; note: string; format: MapFormat; orientation?: "landscape" | "portrait"; profile?: { panelMm: PanelMm; wagonMm: WagonMm; stopMm: number; nameMm: number }; game?: { wagonsPerPlayer: number; players: PlayerRange; startingTickets: number; keptTickets: number } };
export const BOARD_PRESETS: BoardPreset[] = [
  { id: "standard", label: "Standard board 2×3", note: "790 × 525 mm, 6 panels", format: "board-2x3" },
  { id: "extended", label: "Extended board 2×4", note: "1,053 × 526 mm, 8 panels", format: "board-2x4" },
  { id: "small-new-york", label: "Small board, New York", note: "280 × 428 mm standing, 4 panels of 140 × 214 mm, 24 mm wagons", format: "board-2x2", orientation: "portrait", profile: { panelMm: { width: 214, height: 140 }, wagonMm: { length: 24 }, stopMm: 18.5, nameMm: 5.8 }, game: { wagonsPerPlayer: 15, players: { min: 2, max: 4 }, startingTickets: 2, keptTickets: 1 } },
  { id: "small-amsterdam", label: "Small board, Amsterdam and London", note: "428 × 330 mm lying, 4 panels of 165 × 214 mm, 24 mm wagons", format: "board-2x2", orientation: "landscape", profile: { panelMm: { width: 214, height: 165 }, wagonMm: { length: 24 }, stopMm: 14, nameMm: 4.3 }, game: { wagonsPerPlayer: 16, players: { min: 2, max: 4 }, startingTickets: 2, keptTickets: 1 } },
];

// Footprint of a real plastic train and the spacing a real board gives it, in millimetres.
// `gap` and `endMargin` are not guesses: they come from a least-squares fit over all 101 routes of
// the published Ticket to Ride Europe map, where the distance between two city centres works out
// as 25.6 mm per wagon space plus 14.8 mm of margin at the ends. Scored against that model the
// real board lands between 97% and 106% at every route length, which is what makes it a usable
// reference for "is this route drawn about right". Change these if you measure your own set.
export const realWagon = { length: 20, width: 9, gap: 5.5, endMargin: 15 };

// The board width MapArtwork measures against when it is not told the board's own (its default prop); the editor, the print and the
// image all pass the map's own board.
export const REFERENCE_BOARD_MM = 790;

// How far a stop's name box is pushed out from the point at its bearing, as fractions of half its
// width and half its height. Following a square rather than a circle puts the box's nearest corner
// exactly on the point at the diagonals, so the name never slides onto the stop; it is still
// continuous all the way round. Shared by the drawing and the overlap analysis.
export const labelPush = (angleDegrees: number): { x: number; y: number } => {
  const rad = angleDegrees * Math.PI / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad), m = Math.max(Math.abs(cos), Math.abs(sin));
  return { x: cos / m, y: sin / m };
};

// Extra room, in millimetres on the reference board, added beyond a stop's own circle before the
// first wagon of every route into it. Two is the measured sweet spot on the imported Europe map:
// it keeps the median wagon spacing at the real board's 25.5 mm while leaving about 3 mm of clear
// paper around every stop. Past about four the wagons start being squeezed out of real spacing.
// `MapData.endGapMm` sets it for the whole map and `Stop.endGapMm` for one stop, which is what
// lets the two ends of the same route differ.
export const DEFAULT_END_GAP_MM = 2;
// How much of a background image must stay over the board, so it can hang over an edge without
// being dragged out of reach.
export const IMAGE_KEEP_ON_BOARD = 30;

// How a game on this map is set up. The defaults are the original Ticket to Ride's: 45 wagons each,
// three destination tickets dealt at the start.
export const DEFAULT_WAGONS_PER_PLAYER = 45;
export const DEFAULT_STARTING_TICKETS = 3;
export const DEFAULT_KEPT_TICKETS = 2;

// How tense a full deck of tickets built for the map is, from 0 (calm: tickets spread out) through 50
// (like the official maps) to 100 (tense: tickets crowd the same corridors). A map that has not chosen
// is read as 50. The three words an earlier development build wrote ("calm", "official", "tense") still
// read, as 0, 50 and 100.
export const TENSION_CALM = 0;
export const DEFAULT_TENSION = 50;
export const TENSION_TENSE = 100;
export function normalizeTension(value: unknown): number | undefined {
  if (value === "calm") return TENSION_CALM;
  if (value === "official") return DEFAULT_TENSION;
  if (value === "tense") return TENSION_TENSE;
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  return Math.min(TENSION_TENSE, Math.max(TENSION_CALM, Math.round(value)));
}
/** The tension a map builds its decks with: its own choice, or like the official maps. */
export const tensionOf = (data: { deckTension?: number }): number => normalizeTension(data.deckTension) ?? DEFAULT_TENSION;

// How many players the map is built for. It decides how big a deck has to be to deal from, and
// whether the second lane of a double route is ever in play: the standard rule opens it only from
// four players up.
export type PlayerRange = { min: number; max: number };
export const DEFAULT_PLAYERS: PlayerRange = { min: 2, max: 5 };
export const LANES_OPEN_FROM = 4;

// How many lanes of a multi-lane route a player may use, by player count. Every official map sets
// its own threshold, and Northern Lights' triple routes open one lane at a time, which no single
// threshold catches — so the map carries the counts rather than a rule name. Keys are a player
// count or "N+"; values a number of lanes or "all".
export type LaneRule = Record<string, number | "all">;

export function lanesUsableAt(players: number, lanes: number, rule?: LaneRule): number {
  if (rule) {
    const exact = rule[String(players)];
    if (exact !== undefined) return exact === "all" ? lanes : Math.max(1, Math.min(lanes, exact));
    let best: number | "all" | undefined;
    let from = -1;
    for (const [key, value] of Object.entries(rule)) {
      if (!key.endsWith("+")) continue;
      const at = Number(key.slice(0, -1));
      if (Number.isFinite(at) && at <= players && at > from) { from = at; best = value; }
    }
    if (best !== undefined) return best === "all" ? lanes : Math.max(1, Math.min(lanes, best));
  }
  // The standard rule when a map says nothing: one lane below four players, all of them from four.
  return players >= LANES_OPEN_FROM ? lanes : 1;
}

/** The panel of choices in Settings: from how many players the second lane of a double route opens, 2 (always) to 6. */
export const LANES_OPEN_FROM_RANGE = { min: 2, max: 6 };
/** The rule that opens the second lane from `players` players: none for the standard four, so a file stays as it was. */
export function laneRuleOpeningFrom(players: number): LaneRule | undefined {
  const from = Math.min(LANES_OPEN_FROM_RANGE.max, Math.max(LANES_OPEN_FROM_RANGE.min, Math.round(players)));
  if (from === LANES_OPEN_FROM) return undefined;
  return from === 2 ? { "2+": "all" } : { "2+": 1, [`${from}+`]: "all" };
}
/** The number of players a rule opens the second lane from: 4 for no rule, null when it is a rule of the map's own that no number says. */
export function lanesOpenFrom(rule: LaneRule | undefined): number | null {
  const entries = Object.entries(rule ?? {});
  if (!entries.length) return LANES_OPEN_FROM;
  for (let from = LANES_OPEN_FROM_RANGE.min; from <= LANES_OPEN_FROM_RANGE.max; from++) {
    const same = laneRuleOpeningFrom(from) ?? { "2+": 1, "4+": "all" };
    const keys = Object.keys(same);
    if (entries.length === keys.length && keys.every((key) => rule![key] === same[key])) return from;
  }
  return null;
}
/** A lane rule read from a file: the entries that are a player count (or `N+`) and a number of lanes (or `all`); nothing when none is. */
export function normalizeLaneRule(value: unknown): LaneRule | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const kept = Object.entries(value as Record<string, unknown>).filter(([key, lanes]) => /^[1-9]\d?\+?$/.test(key) && (lanes === "all" || (typeof lanes === "number" && Number.isInteger(lanes) && lanes >= 1 && lanes <= 8)));
  return kept.length ? (Object.fromEntries(kept) as LaneRule) : undefined;
}

// Where a ticket stops being short and where it becomes long, as fractions of the map's own
// diameter — the same measure the official decks were read with, so a mix carries between maps of
// different sizes. The shares are what fraction of the deck should sit in each band.
export type TicketBands = { medium: number; long: number };
export type TicketMix = { short: number; medium: number; long: number };
export const DEFAULT_TICKET_BANDS: TicketBands = { medium: .35, long: .60 };
export const DEFAULT_TICKET_MIX: TicketMix = { short: 30, medium: 47, long: 23 };

// What the official decks actually do, to follow with one click. Measured from the full route and
// ticket data in ../ttr-reference-data/ttr-reference-maps.json.
export const TICKET_MIX_PRESETS: { id: string; label: string; note: string; mix: TicketMix }[] = [
  { id: "usa", label: "Ticket to Ride (USA)", note: "30 tickets in one deck, spread across the whole map", mix: { short: 30, medium: 47, long: 23 } },
  { id: "europe", label: "Ticket to Ride: Europe", note: "all 46 tickets: a short regular deck plus 6 long ones", mix: { short: 76, medium: 11, long: 13 } },
  { id: "europe-regular", label: "Europe, regular deck only", note: "the 40 regular tickets, without the long deck", mix: { short: 88, medium: 12, long: 0 } },
];

// Radii in canvas units, chosen to print at roughly the size a real board's city dots do on the
// reference board: about 3.2, 4.5 and 6.5 mm across the radius. Larger circles crowd the wagons and
// push the first wagon of every route further from the stop than a real board does.
export const stopSizeMeta: Record<StopSize, { label: string; radius: number }> = {
  small: { label: "Small", radius: 4.5 },
  medium: { label: "Medium", radius: 6.3 },
  large: { label: "Large", radius: 9 },
};

/** The size of a stop as the editor draws it. A size the editor does not know (one a newer version wrote, or a damaged file) is drawn as medium, and kept as it is in the file. */
export const stopSizeMetaOf = (size: unknown): { label: string; radius: number } => (typeof size === "string" && Object.hasOwn(stopSizeMeta, size) ? stopSizeMeta[size as StopSize] : stopSizeMeta.medium);
export const wagonShapeMetaOf = (shape: unknown): { label: string } => (typeof shape === "string" && Object.hasOwn(wagonShapeMeta, shape) ? wagonShapeMeta[shape as WagonShape] : wagonShapeMeta.plain);

export const stopSymbolMeta: Record<StopSymbol, { label: string }> = {
  none: { label: "None" },
  dot: { label: "Dot" },
  dash: { label: "Dash" },
  cross: { label: "Cross (X)" },
  letter: { label: "Letter" },
};

// Stop appearance is data, like route appearance. `square` draws the small centred square the
// railway station has always had, so that look survives as an option rather than a hard-coded type.
// Three to start with, not seven: a plain stop, a junction that no ticket goes to, and a ferry port.
// More are made in Settings when a map needs them, and a map that already has its own keeps them.
export const defaultStopTypeStyles: StopTypeStyle[] = [
  { id: "city", label: "Regular", fill: "#fffaf0", stroke: "#721c24" },
  { id: "ferry", label: "Ferry port", fill: "#dceff8", stroke: "#23749b" },
  // Last: a junction is the one you reach for least often.
  { id: "junction", label: "Junction", fill: "#e7e1d6", stroke: "#8a8277", junction: true },
];
export const fallbackStopTypeStyle: StopTypeStyle = { id: "city", label: "Stop", fill: "#fffaf0", stroke: "#721c24" };

export const defaultRouteTypeStyles: RouteTypeStyle[] = [
  // Three to start with. Card routes carry each route's own wagon colour, so these are told apart by
  // the shape of their spaces as much as by the line. `stroke` is only drawn for infrastructure.
  { id: "city", label: "Railway", stroke: "#721c24", dash: "", strokeWidth: 3, infrastructure: false, shape: "plain" },
  { id: "tunnel", label: "Tunnel", stroke: "#736d64", dash: "", strokeWidth: 3, infrastructure: false, shape: "serrated" },
  { id: "boat", label: "Boat", stroke: "#23749b", dash: "10 6", strokeWidth: 3, infrastructure: false, shape: "oval" },
];

// Wagon space colours. Grey and black sit inside the same dark outline, so they are set far apart:
// a light grey and a true black, at least 4.5:1 against each other, with grey still 3:1 on the paper.
// The regression suite measures both.
export const routeColors: Record<string, string> = {
  neutral: "#8c877d", red: "#cf3f3f", blue: "#3b72b9", green: "#4c8b58",
  yellow: "#e2b83b", black: "#1d1e21", white: "#fffdf5", orange: "#da7a31", purple: "#8a5aa5",
};

export const colorLabels: Record<string, string> = {
  neutral: "Grey", red: "Red", blue: "Blue", green: "Green", yellow: "Yellow",
  black: "Black", white: "White", orange: "Orange", purple: "Purple",
};
/** The label and the stroke of a route colour, only for a colour the editor has: a name from a file such as toString or constructor is none (a plain object has those too). */
export const colorLabelOf = (color: string): string | undefined => (Object.hasOwn(colorLabels, color) ? colorLabels[color] : undefined);
/** A colour and nothing else: a hex value, rgb()/hsl() of numbers, or a name. Never anything a browser would fetch (url(), image-set(), var() that
 *  could hide one): a colour a map file brings is used in CSS and SVG, and the reader's browser asked the map author's server for one (Codex's full
 *  review, part 4, 2026-11-22). */
export function isCssColour(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const v = value.trim();
  if (/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v)) return true;
  // rgb()/hsl() of numbers: digits, signs, points, percentages, the angle units and none, with spaces, commas or a slash between (Codex's look at 1.8.2:
  // rgb(banana) passed, rgb(+1 2 3) did not).
  const fn = /^(?:rgba?|hsla?)\((.*)\)$/i.exec(v);
  if (fn) { const body = fn[1].replace(/deg|grad|rad|turn|none/gi, " "); return /\d/.test(body) && /^[\s\d.,%/+-]*$/.test(body); }
  return CSS_COLOUR_NAMES.has(v.toLowerCase());
}
// The colour names CSS knows, and the keywords for none and the current colour.
const CSS_COLOUR_NAMES = new Set(("aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse " +
  "chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen " +
  "darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray " +
  "dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred " +
  "indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey " +
  "lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon " +
  "mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue " +
  "mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred " +
  "papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna " +
  "silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow " +
  "yellowgreen transparent currentcolor none").split(" "));
export const routeColorOf = (color: string): string | undefined => (Object.hasOwn(routeColors, color) ? routeColors[color] : undefined);

/** The playtest box: its size, its place in the top right corner of a lying 2×3 board, and what it
 *  says in a build that does not draw it itself. map-version.ts places it on other maps. */
export const PLAYTEST_SIZE = { width: 230, height: 96 };
export const PLAYTEST_MARGIN = 16;
export const PLAYTEST_TEXT = "Played: ______________\nPlayers: write their names on the back";

export const emptyMap: MapData = {
  name: "New map",
  format: "board-2x3",
  background: [],
  stops: [],
  routes: [],
  // A new map starts with the playtest box, in its top right corner, where the owner wants it.
  notes: [{ id: "playtest", kind: "playtest", x: W - PLAYTEST_SIZE.width - PLAYTEST_MARGIN, y: PLAYTEST_MARGIN, width: PLAYTEST_SIZE.width, height: PLAYTEST_SIZE.height, text: PLAYTEST_TEXT }],
  lineStyles: [],
  routeTypeStyles: defaultRouteTypeStyles.map((style) => ({ ...style })),
  wagonStyles: defaultWagonStyles.map((style) => ({ ...style })),
  stopTypeStyles: defaultStopTypeStyles.map((style) => ({ ...style })),
  tickets: [],
  ticketSets: [{ ...defaultTicketSet }],
  wagonsPerPlayer: DEFAULT_WAGONS_PER_PLAYER,
  startingTickets: DEFAULT_STARTING_TICKETS,
  keptTickets: DEFAULT_KEPT_TICKETS,
};

export const initialMap: MapData = {
  // A small map that shows what the editor does, and is itself clean: every route as long as its
  // wagons need, no crossings, no name on a route, every stop reached by a ticket, and a setup that
  // fits. The regression suite checks both halves of that promise.
  name: "Example map",
  format: "board-2x3",
  // Rules for the example: the standard ones, except where they say otherwise. The exceptions are made
  // up, or left as XXX, to show what the rules box does, with a stop and routes named so the preview
  // draws them. Every name here is on this map; the regression suite checks that.
  rules: `# Rules of the example map

This map follows the standard *Ticket to Ride* rules, except where it says otherwise below. The exceptions are made up to show what this box can do: replace them with your own.

## Where this map differs

- **Start.** Every player puts a marker on [[Westport]] before the first turn. XXX
- **Boats.** The boat routes [[Lakeside–Gull Island]] and [[Gull Island–Harbour]] can only be claimed by a player who already holds a route into [[Harbour]]. XXX
- **Tunnel.** [[Central–Deepcut]] is a tunnel. XXX
- **Restricted route.** [[Harbour–Eastgate]] is marked R. XXX
- **Double route.** [[Westport–Millbrook]] has two lanes, but with two or three players only one of them is used, as in the standard rules.

## Points for routes

A claimed route scores by its length, as in the standard rules:

${routePointsTable()}

## Still to decide

- XXX
- XXX

*Tip: point at a name above and the map marks it. Write your own with \`[[Stop]]\` or \`[[Stop–Stop]]\`.*
`,
  notes: [
    { id: "example-note", x: 40, y: 24, width: 300, height: 134, text: "Print this map for a quick playtest: claim routes by colouring in their spaces, each player with a marker of their own colour. Notes like this one keep what you learn, on screen and in print." },
  ],
  lineStyles: [],
  routeTypeStyles: [
    ...defaultRouteTypeStyles.map((style) => ({ ...style })),
    // A type of the map's own: a heavy dotted line and an R in every space, for a route that plays
    // by a rule of its own.
    { id: "restricted", label: "Restricted", stroke: "#721c24", dash: "2 5", strokeWidth: 7, infrastructure: false, shape: "plain", glyph: "R" },
  ],
  wagonStyles: defaultWagonStyles.map((style) => ({ ...style })),
  stopTypeStyles: defaultStopTypeStyles.map((style) => ({ ...style })),
  // Made for two or three players, so that the wagons of a full table (3 × 28) fit the spaces it can claim: with
  // three players one lane of a double route is used. The rules say nothing of other tables.
  players: { min: 2, max: 3 },
  wagonsPerPlayer: 28,
  startingTickets: DEFAULT_STARTING_TICKETS,
  keptTickets: DEFAULT_KEPT_TICKETS,
  ticketSets: [{ id: "main", label: "Main deck" }, { id: "example-long", label: "Long journeys" }],
  // Worth their shortest path, as every ticket is. The main deck names every stop but the junction.
  tickets: [
    { id: "example-ticket-1", a: "example-millbrook", b: "example-fernside", points: 9, set: "main" },
    { id: "example-ticket-2", a: "example-deepcut", b: "example-brickworks", points: 9, set: "main" },
    { id: "example-ticket-3", a: "example-northfield", b: "example-gull-island", points: 9, set: "main" },
    { id: "example-ticket-4", a: "example-westport", b: "example-lakeside", points: 14, set: "main" },
    { id: "example-ticket-5", a: "example-central", b: "example-eastgate", points: 14, set: "main" },
    { id: "example-ticket-6", a: "example-pine-hill", b: "example-old-town", points: 11, set: "main" },
    { id: "example-ticket-7", a: "example-quarry", b: "example-deepcut", points: 13, set: "main" },
    { id: "example-ticket-8", a: "example-westport", b: "example-harbour", points: 24, long: true, set: "main" },
    { id: "example-ticket-9", a: "example-eastgate", b: "example-fernside", points: 25, long: true, set: "main" },
    { id: "example-ticket-10", a: "example-quarry", b: "example-millbrook", points: 22, long: true, set: "main" },
    { id: "example-ticket-11", a: "example-millbrook", b: "example-deepcut", points: 9, set: "example-long" },
    { id: "example-ticket-12", a: "example-westport", b: "example-central", points: 8, set: "example-long" },
    { id: "example-ticket-13", a: "example-pine-hill", b: "example-brickworks", points: 15, set: "example-long" },
    { id: "example-ticket-14", a: "example-old-town", b: "example-eastgate", points: 12, set: "example-long" },
    { id: "example-ticket-15", a: "example-quarry", b: "example-gull-island", points: 11, set: "example-long" },
    { id: "example-ticket-16", a: "example-harbour", b: "example-fernside", points: 22, long: true, set: "example-long" },
    { id: "example-ticket-17", a: "example-fernside", b: "example-northfield", points: 21, long: true, set: "example-long" },
    { id: "example-ticket-18", a: "example-lakeside", b: "example-brickworks", points: 20, long: true, set: "example-long" },
    { id: "example-ticket-19", a: "example-westport", b: "example-quarry", points: 26, long: true, set: "example-long" },
    { id: "example-ticket-20", a: "example-harbour", b: "example-brickworks", points: 10, set: "main" },
    { id: "example-ticket-21", a: "example-central", b: "example-northfield", points: 10, set: "main" },
    { id: "example-ticket-22", a: "example-old-town", b: "example-gull-island", points: 11, set: "main" },
    { id: "example-ticket-23", a: "example-pine-hill", b: "example-lakeside", points: 12, set: "main" },
    { id: "example-ticket-24", a: "example-pine-hill", b: "example-eastgate", points: 20, long: true, set: "main" },
    { id: "example-ticket-25", a: "example-harbour", b: "example-deepcut", points: 11, set: "example-long" },
    { id: "example-ticket-26", a: "example-lakeside", b: "example-millbrook", points: 10, set: "example-long" },
    { id: "example-ticket-27", a: "example-eastgate", b: "example-gull-island", points: 11, set: "example-long" },
    { id: "example-ticket-28", a: "example-central", b: "example-old-town", points: 10, set: "example-long" },
    { id: "example-ticket-29", a: "example-harbour", b: "example-millbrook", points: 20, long: true, set: "example-long" },
    { id: "example-ticket-30", a: "example-northfield", b: "example-brickworks", points: 20, long: true, set: "example-long" },
  ],
  background: [
    { id: "example-lake", type: "area", label: "Lake", labelPoint: { x: 745, y: 350 }, points: [{ x: 630, y: 222 }, { x: 668, y: 190 }, { x: 735, y: 205 }, { x: 812, y: 248 }, { x: 848, y: 300 }, { x: 878, y: 372 }, { x: 900, y: 452 }, { x: 868, y: 478 }, { x: 815, y: 462 }, { x: 760, y: 440 }, { x: 700, y: 415 }, { x: 655, y: 380 }, { x: 625, y: 325 }, { x: 618, y: 270 }], fill: "#b8ddea", stroke: "#4f8394", opacity: 0.65, strokeWidth: 3, locked: true },
    { id: "example-highlands", type: "area", label: "Highlands", labelPoint: { x: 160, y: 640 }, points: [{ x: 35, y: 445 }, { x: 205, y: 400 }, { x: 345, y: 500 }, { x: 300, y: 690 }, { x: 55, y: 690 }], fill: "#c9d9ad", stroke: "#718360", opacity: 0.55, strokeWidth: 3, locked: true },
    { id: "example-river", type: "line", label: "River", labelPoint: { x: 705, y: 508 }, points: [{ x: 30, y: 345 }, { x: 240, y: 330 }, { x: 420, y: 385 }, { x: 625, y: 465 }, { x: 830, y: 500 }, { x: 1070, y: 455 }], fill: "#000000", stroke: "#5b9db4", opacity: 0.75, strokeWidth: 10, locked: true },
    { id: "example-north-label", type: "label", label: "North District", points: [{ x: 500, y: 75 }], fill: "#000000", stroke: "#71685c", opacity: 0.8, strokeWidth: 0, locked: true },
  ],
  stops: [
    { id: "example-westport", name: "Westport", type: "city", x: 130, y: 205, symbol: "dot", labelAngle: 195 },
    { id: "example-pine-hill", name: "Pine Hill", type: "city", x: 280, y: 575, size: "small", labelAngle: 120 },
    { id: "example-central", name: "Central", type: "city", x: 420, y: 345, labelAngle: 180 },
    { id: "example-lakeside", name: "Lakeside", type: "city", x: 640, y: 185, labelAngle: 270 },
    { id: "example-old-town", name: "Old Town", type: "city", x: 690, y: 600, labelAngle: 90 },
    { id: "example-harbour", name: "Harbour", type: "ferry", x: 875, y: 455, symbol: "letter", letter: "F", labelAngle: 225, locked: true },
    { id: "example-eastgate", name: "Eastgate", type: "city", x: 980, y: 210, size: "large", labelAngle: 300 },
    { id: "example-quarry", name: "Quarry", type: "city", x: 1010, y: 625, size: "small", labelAngle: 210 },
    { id: "example-millbrook", name: "Millbrook", type: "city", x: 287, y: 248, labelAngle: 330 },
    { id: "example-fernside", name: "Fernside", type: "city", size: "small", x: 165, y: 407, labelAngle: 330 },
    { id: "example-deepcut", name: "Deepcut", type: "city", x: 544, y: 484, labelAngle: 330 },
    { id: "example-northfield", name: "Northfield", type: "city", x: 812, y: 165, labelAngle: 330 },
    { id: "example-gull-island", name: "Gull Island", type: "ferry", size: "small", x: 808, y: 277, labelAngle: 330 },
    { id: "example-brickworks", name: "Brickworks", type: "city", size: "small", x: 848, y: 644, labelAngle: 300 },
    { id: "example-ford", name: "Ford", type: "junction", x: 490, y: 650 },
  ],
  routes: [
    { id: "example-route-1", a: "example-westport", b: "example-millbrook", length: 4, type: "city", color: "red", points: [{ x: 211, y: 218 }] },
    { id: "example-route-2", a: "example-westport", b: "example-fernside", length: 5, type: "city", color: "orange", points: [{ x: 144, y: 307 }] },
    { id: "example-route-3", a: "example-pine-hill", b: "example-central", length: 6, type: "city", color: "neutral", points: [{ x: 352, y: 514 }, { x: 348, y: 406 }], locomotiveSlots: [2] },
    { id: "example-route-4", a: "example-central", b: "example-lakeside", length: 6, type: "city", color: "neutral", points: [{ x: 525, y: 225 }], locomotiveSlots: [0, 1] },
    { id: "example-route-5", a: "example-central", b: "example-deepcut", length: 5, type: "tunnel", color: "blue", points: [{ x: 480, y: 416 }] },
    { id: "example-route-6", a: "example-lakeside", b: "example-northfield", length: 4, type: "city", color: "neutral", points: [{ x: 726, y: 171 }], locomotiveSlots: [0] },
    { id: "example-route-7", a: "example-lakeside", b: "example-gull-island", length: 5, type: "boat", color: "neutral", points: [{ x: 727, y: 226 }] },
    { id: "example-route-8", a: "example-old-town", b: "example-harbour", length: 6, type: "city", color: "green", points: [{ x: 790, y: 585 }] },
    { id: "example-route-9", a: "example-harbour", b: "example-eastgate", length: 6, type: "restricted", color: "yellow", points: [{ x: 960, y: 420 }], curved: false },
    { id: "example-route-10", a: "example-old-town", b: "example-brickworks", length: 4, type: "city", color: "purple", points: [{ x: 769, y: 622 }], curved: false },
    { id: "example-route-11", a: "example-westport", b: "example-millbrook", length: 4, type: "city", color: "black", points: [{ x: 211, y: 218 }] },
    { id: "example-route-20", a: "example-millbrook", b: "example-central", length: 4, type: "city", color: "neutral", points: [{ x: 355, y: 295 }] },
    { id: "example-route-21", a: "example-fernside", b: "example-pine-hill", length: 5, type: "city", color: "red", points: [{ x: 215, y: 495 }] },
    { id: "example-route-22", a: "example-deepcut", b: "example-old-town", length: 5, type: "city", color: "orange", points: [{ x: 616, y: 544 }] },
    { id: "example-route-23", a: "example-northfield", b: "example-eastgate", length: 4, type: "city", color: "neutral", points: [{ x: 897, y: 183 }] },
    { id: "example-route-24", a: "example-gull-island", b: "example-harbour", length: 5, type: "boat", color: "neutral", points: [{ x: 852, y: 362 }] },
    { id: "example-route-25", a: "example-brickworks", b: "example-quarry", length: 4, type: "city", color: "green", points: [{ x: 929, y: 635 }], curved: false },
    { id: "example-route-30", a: "example-pine-hill", b: "example-ford", length: 6, type: "city", color: "white", points: [{ x: 380, y: 640 }] },
    { id: "example-route-31", a: "example-ford", b: "example-old-town", length: 5, type: "city", color: "yellow", points: [{ x: 590, y: 640 }] },
    { id: "example-route-32", a: "example-harbour", b: "example-quarry", length: 6, type: "city", color: "black", points: [{ x: 965, y: 525 }] },
  ],
};

// The example map with two things done wrong on purpose, so someone new can see how the editor's
// warnings look: a route that crosses another (the Crossings card turns to a warning, and the crossing
// is ringed on the map) and a stop reached by a single route (a dead end, under how the network holds
// together). Built from the clean example, which stays as it is: everything there is here, plus a stop
// and two routes. The regression suite checks both.
const problemStop: Stop = { id: "problem-outpost", name: "Outpost", type: "city", size: "small", x: 95, y: 565, labelAngle: 90 };
export const problemMap: MapData = {
  ...initialMap,
  name: "Example map with problems",
  rules: `# Rules of the example map with problems

This is the example map with two things done wrong on purpose, so that you can see what the editor says about them, and a third that follows from one of them. In every other way it follows the standard *Ticket to Ride* rules.

## What is wrong

- **A route that crosses another.** [[Fernside–Deepcut]] runs over a route it does not meet at a stop. Players cannot tell which one a wagon belongs to where they cross, so Map balance counts the crossing and rings it on the map.
- **A dead end.** [[Outpost]] is reached by [[Fernside–Outpost]] only: nothing runs on from it, so it is a corner of the map that a ticket can reach by one way alone. How the network holds together lists it.
- **A ticket worth more than its path.** [[Fernside–Deepcut]] is also a shortcut: the Long journeys ticket from [[Harbour]] to [[Fernside]] is worth 22 points, but its shortest path is now 19 spaces (8 + 5 + 6), where it was 22. The ticket is in the deck Long journeys (not the one shown first): open Tickets, choose that deck, and look at Points 22 against Suggested 19. Compare decks counts it under Points off the path rule. You can set the points there, to 19 to match the path, or take the shortcut away and the ticket is right again.

## What to do about it

Move a stop or bend the route so that it no longer crosses, or let it cross at a stop (the route is still a shortcut then: the ticket is not put right by that). Join [[Outpost]] to a second stop, or accept the dead end if a corner like it is what you want. The warnings are not faults: they say how the map differs.

*Tip: point at a card in Map balance and the map marks what it is about.*
`,
  notes: [{ id: "problem-note", x: 40, y: 24, width: 420, height: 150, text: "Two things are wrong on purpose here: Fernside–Deepcut crosses another route, and Outpost is a dead end, reached by one route only. A third follows: that route is a shortcut, so the ticket Harbour–Fernside is worth 22 but its path is 19. The first two show in Map balance; the third is in Tickets, in the deck Long journeys, where Points 22 stands against Suggested 19. Fix them or leave them." }],
  stops: [...initialMap.stops, problemStop],
  routes: [
    ...initialMap.routes,
    { id: "problem-route-1", a: "example-fernside", b: "problem-outpost", length: 4, type: "city", color: "white", curved: false },
    { id: "problem-route-2", a: "example-fernside", b: "example-deepcut", length: 8, type: "city", color: "blue", curved: false },
  ],
};
