// Reading spreadsheets back: stops, routes and tickets as CSV, from our own exports, from the
// reference data's exports, or from a list somebody typed. The kind of file is told from its header,
// names (or a stop file's ids) tie the files together, and positions are kept when they fit the
// board, fitted to it when they do not, and worked out from the routes when there are none.
// Anything that cannot be used is left out and said so in `warnings`.
import { colorLabels, routeColors, type MapData, type Point, type Route, type Stop, type Ticket, type TicketSet } from "./map-data";
import { normalizeTicketFile, type TicketFile } from "./map-storage";
import { boardOf } from "./board";
import { APP_VERSION, newerEditor } from "./version";

export type CsvFileKind = "stops" | "routes" | "tickets" | "distances" | "unknown";
export type CsvImport = {
  stops: Stop[]; routes: Route[]; sets: TicketSet[]; tickets: Ticket[];
  // True when the files held stops or routes, so the network is to be replaced; false for tickets alone.
  network: boolean;
  // Names of the stops whose position was worked out rather than read.
  placed: string[];
  // True when the positions read were fitted to the board rather than kept as they were.
  scaled: boolean;
  dropped: number;
  warnings: string[];
  // What the files replace (the owner, 2026-11-24: the order of the files must not matter): "both" the network; "stops" the stops, keeping the
  // map's routes between stops the files have; "routes" the routes, keeping the map's stops; "none" for tickets alone.
  part: "both" | "stops" | "routes" | "none";
  // With stops alone: the map's routes kept, and those left out because a stop of theirs is not in the files.
  keptRoutes: number;
  droppedRoutes: number;
};

// The bytes of a file as text. UTF-8 when they are UTF-8; otherwise a single-byte encoding, which is
// what Excel's plain "CSV" saves: Windows-1252 on Windows, Mac Roman on older Macs. The two are told
// apart by where their letters sit: Windows-1252 keeps å, ä, ö and the like at 0xC0–0xFF, Mac Roman
// at 0x80–0x9F, where Windows-1252 has symbols and letters no place name uses (Œ, Š, š, ‰).
// Neither can be told for certain: Š in Šibenik is the byte of ä in Mac Roman (Codex, 2026-11-22). So the encoding a file was read in is said, and
// the import warns when it was a guess.
export function decodeCsvFile(bytes: Uint8Array): { text: string; encoding: "utf-8" | "windows-1252" | "macintosh" } {
  try { return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes), encoding: "utf-8" }; } catch { /* not UTF-8 */ }
  let low = 0, high = 0;
  for (const byte of bytes) { if (byte >= 0x80 && byte <= 0x9f) low += 1; else if (byte >= 0xc0) high += 1; }
  const encoding = low > high ? "macintosh" : "windows-1252";
  return { text: new TextDecoder(encoding).decode(bytes), encoding };
}
export const decodeCsvBytes = (bytes: Uint8Array): string => decodeCsvFile(bytes).text;

// RFC 4180, with whichever of comma, semicolon and tab the first line uses most (Swedish Excel saves
// with semicolons). A leading apostrophe that our export put before formula-like text is taken off.
export function parseCsv(text: string): string[][] {
  // NFC: an å typed as one character and an å made of a and a ring are the same name.
  const body = text.replace(/^\uFEFF/, "").normalize("NFC");
  const firstLine = body.split(/\r?\n/, 1)[0].replace(/"[^"]*"/g, "");
  const delimiter = [",", ";", "\t"].map((d) => [d, firstLine.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  const endCell = () => { row.push(/^''*[=+\-@\t\r]/.test(cell) ? cell.slice(1) : cell); cell = ""; };
  const endRow = () => { endCell(); rows.push(row); row = []; };
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (quoted) {
      if (c === '"' && body[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) endCell();
    else if (c === "\n") endRow();
    else if (c === "\r" && body[i + 1] === "\n") { endRow(); i++; }
    else cell += c;
  }
  if (cell || row.length) endRow();
  while (rows.length && rows[rows.length - 1].every((value) => !value.trim())) rows.pop();
  return rows;
}

const headerOf = (rows: string[][]) => (rows[0] ?? []).map((name) => name.trim().toLowerCase());
const column = (header: string[], ...names: string[]) => { for (const name of names) { const index = header.indexOf(name); if (index >= 0) return index; } return -1; };
const FROM = ["from", "a"], TO = ["to", "b"];

export function csvFileKind(rows: string[][]): CsvFileKind {
  const header = headerOf(rows);
  if (!header.length) return "unknown";
  // Our distance table: an empty corner, then the same names across the top as down the side.
  if (header[0] === "" && header.length > 2 && rows.length === header.length && rows.slice(1).every((row, i) => row[0]?.trim().toLowerCase() === header[i + 1])) return "distances";
  const ends = column(header, ...FROM) >= 0 && column(header, ...TO) >= 0;
  if (ends && column(header, "points") >= 0) return "tickets";
  if (ends && column(header, "length") >= 0) return "routes";
  if (!ends && column(header, "name") >= 0) return "stops";
  return "unknown";
}

const number = (value: string | undefined) => { const text = (value ?? "").trim().replace(",", "."); if (!text) return null; const parsed = Number(text); return Number.isFinite(parsed) ? parsed : null; };
const yes = (value: string | undefined) => /^(yes|true|1|ja|y)$/i.test((value ?? "").trim());
const listed = (names: string[]) => { const unique = [...new Set(names)]; return `${unique.slice(0, 5).join(", ")}${unique.length > 5 ? ` and ${unique.length - 5} more` : ""}`; };
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export function readCsvImport(files: { name: string; text: string; encoding?: string }[], data: MapData): CsvImport {
  const warnings: string[] = [];
  for (const file of files) if (file.encoding && file.encoding !== "utf-8") warnings.push(`${file.name} was not saved as UTF-8, so it was read as ${file.encoding === "macintosh" ? "Mac Roman" : "Windows-1252"}. If a name with Š, ä or another letter of its own reads wrong, save the file as "CSV UTF-8" and import it again.`);
  const sorted: Record<CsvFileKind, { name: string; rows: string[][] }[]> = { stops: [], routes: [], tickets: [], distances: [], unknown: [] };
  for (const file of files) { const rows = parseCsv(file.text); sorted[csvFileKind(rows)].push({ name: file.name, rows }); }
  for (const file of sorted.distances) warnings.push(`${file.name} is a table of distances, which cannot be read back: import the stops and routes instead.`);
  for (const file of sorted.unknown) warnings.push(`${file.name} is not a stop, route or ticket file, so it was left out.`);
  // The Editor column, on every row of a file this editor wrote: one note when any row comes from a newer editor than this one.
  let newest = APP_VERSION;
  for (const file of [...sorted.stops, ...sorted.routes, ...sorted.tickets]) {
    const at = headerOf(file.rows).indexOf("editor");
    if (at >= 0) for (const row of file.rows.slice(1)) if (newerEditor(row[at]?.trim(), newest)) newest = row[at].trim();
  }
  if (newest !== APP_VERSION) warnings.push(`These files were written by a newer version of the editor (${newest}; this one is ${APP_VERSION}). Some of what they hold may be missing or changed here. Reload the page to get the newest version.`);

  const stamp = Date.now();
  let network = sorted.stops.length > 0 || sorted.routes.length > 0;
  const stops: Stop[] = [];
  const read = new Map<Stop, { x: number; y: number; geo: boolean }>();
  // A stop is found by its id when a row has one that a stop of the file has, otherwise by name. Ids are what
  // ties the files together by machine; names are there to be read, and are the way when there is no id.
  const byName = new Map<string, Stop>();
  const byId = new Map<string, Stop>();
  const ambiguous = new Set<string>();
  const nameKey = (name: string) => name.trim().normalize("NFC").toLowerCase();
  const junction = data.stopTypeStyles.find((style) => style.junction)?.id;
  const plainStop = data.stopTypeStyles.some((style) => style.id === "city") ? "city" : data.stopTypeStyles.find((style) => !style.junction)?.id ?? "city";
  // An id from a file is used when it is plain text of a sensible length and no stop has it yet.
  const usableId = (text: string | undefined) => { const id = (text ?? "").trim(); return id && id.length <= 100 && !/[\u0000-\u001f]/.test(id) ? id : ""; };
  let made = 0;
  const freshId = () => { let id = `s-${stamp}-${made++}`; while (byId.has(id)) id = `s-${stamp}-${made++}`; return id; };
  const addStop = (name: string, type = plainStop, wanted = "") => {
    const id = wanted && !byId.has(wanted) ? wanted : freshId();
    const stop: Stop = { id, name, type, x: 0, y: 0 };
    stops.push(stop); byId.set(id, stop);
    if (byName.has(nameKey(name))) ambiguous.add(nameKey(name)); else byName.set(nameKey(name), stop);
    return stop;
  };
  // What the id and the name in one row say, which may differ: the id wins, and the row is remembered.
  const disagreements: string[] = [], ambiguousUsed: string[] = [];

  // ---- stops
  const twice: string[] = [], unknownTypes: string[] = [], idsTaken: string[] = [], idsUnusable: string[] = [];
  for (const file of sorted.stops) {
    const header = headerOf(file.rows);
    const at = { id: column(header, "id"), name: column(header, "name"), type: column(header, "type"), kind: column(header, "kind"), x: column(header, "x"), y: column(header, "y"),
      lat: column(header, "lat", "latitude"), lon: column(header, "lon", "lng", "long", "longitude") };
    for (const row of file.rows.slice(1)) {
      const name = (row[at.name] ?? "").trim() || (row[at.id] ?? "").trim();
      if (!name) continue;
      const wanted = usableId(row[at.id]);
      if ((row[at.id] ?? "").trim() && !wanted) idsUnusable.push(name);
      const taken = wanted && byId.has(wanted);
      // The same name again is the same stop, unless the row has an id of its own that tells them apart.
      if (byName.has(nameKey(name)) && (!wanted || taken)) { twice.push(name); continue; }
      if (taken) idsTaken.push(name);
      const kind = (row[at.kind] ?? "").trim().toLowerCase();
      const typeText = (row[at.type] ?? "").trim().toLowerCase();
      let type = plainStop;
      if (kind === "waypoint" && junction) type = junction;
      if (typeText) {
        const style = data.stopTypeStyles.find((item) => item.id.toLowerCase() === typeText || item.label.toLowerCase() === typeText);
        if (style) type = style.id; else unknownTypes.push(row[at.type].trim());
      }
      const stop = addStop(name, type, wanted);
      const x = number(row[at.x]), y = number(row[at.y]);
      if (x !== null && y !== null) read.set(stop, { x, y, geo: false });
      else { const lat = number(row[at.lat]), lon = number(row[at.lon]); if (lat !== null && lon !== null) read.set(stop, { x: lon, y: lat, geo: true }); }
    }
  }
  if (twice.length) warnings.push(`${listed(twice)} ${twice.length === 1 ? "is" : "are"} named more than once in the stop file; the first was kept.`);
  if (idsUnusable.length) warnings.push(`${listed(idsUnusable)} had an id that is over 100 characters long or has control characters in it, so ${idsUnusable.length === 1 ? "it was" : "they were"} given an id of ${idsUnusable.length === 1 ? "its" : "their"} own.`);
  if (idsTaken.length) warnings.push(`${listed(idsTaken)} had an id that another stop of the file already has, so ${idsTaken.length === 1 ? "it was" : "they were"} given an id of ${idsTaken.length === 1 ? "its" : "their"} own.`);
  if (unknownTypes.length) warnings.push(`Stop types this map does not have became regular stops: ${listed(unknownTypes)}.`);
  // How a row finds its stop: by id when the file's stops have it, else by name; the older way, an id typed
  // where the name goes, still works.
  const findIn = (names: Map<string, Stop>, ids: Map<string, Stop>, dupes: Set<string>, idIsFinal = false) => (idText: string | undefined, nameText: string | undefined): Stop | null => {
    const id = (idText ?? "").trim(), name = (nameText ?? "").trim();
    const byTheId = id ? ids.get(id) : undefined;
    // With no stop file the routes make the stops, and a usable id that no stop has yet is a new stop, not a
    // reason to take another stop that happens to have the name.
    if (idIsFinal && id && !byTheId && usableId(id)) return null;
    if (byTheId) { if (name && nameKey(name) !== nameKey(byTheId.name)) disagreements.push(`${name} was written where the id says ${byTheId.name}`); return byTheId; }
    const byTheName = name ? names.get(nameKey(name)) : undefined;
    if (byTheName) { if (dupes.has(nameKey(name))) ambiguousUsed.push(name); return byTheName; }
    return name ? ids.get(name) ?? null : null;
  };
  const find = findIn(byName, byId, ambiguous, sorted.stops.length === 0);

  // Routes read without a stop file make their stops from the ids and names. A stop the open map already has
  // (by id; with no id, by name) is that stop as it is, every field of it, so that reading routes on their own
  // does not scramble a map: a layout made from routes alone knows nothing of north, and turned Europe half way
  // round. A stop the map does not have is made new, and laid out from the routes.
  // The map's stops a routes file has taken in, by their ids: the rest are kept as they are when the files hold routes alone.
  const fromMap = new Set<string>();
  const addKnownOrNew = (name: string, wanted: string) => {
    const sameId = wanted ? data.stops.find((stop) => stop.id === wanted) : undefined;
    const sameName = wanted ? [] : data.stops.filter((stop) => nameKey(stop.name) === nameKey(name));
    const known = sameId ?? sameName[0];
    if (!known) return addStop(name, plainStop, wanted);
    fromMap.add(known.id);
    if (sameId && name && nameKey(name) !== nameKey(known.name)) disagreements.push(`${name} was written where the id says ${known.name}`);
    if (sameName.length > 1) ambiguousUsed.push(name);
    const { id: _id, name: _name, type: _type, x, y, ...rest } = known;
    void _id; void _name; void _type;
    const stop = addStop(known.name, known.type, wanted || known.id);
    Object.assign(stop, rest);
    read.set(stop, { x, y, geo: false });
    return stop;
  };

  // ---- routes
  const routes: Route[] = [];
  const missing: string[] = [], colours: string[] = [], routeTypes: string[] = [];
  let unusable = 0, missingRoutes = 0, badBends = 0;
  const idsUnusableInRoutes: string[] = [];
  const colourKey = (text: string) => {
    const value = text.trim().toLowerCase();
    if (!value || value === "grey" || value === "gray" || value === "neutral" || value === "any") return "neutral";
    const key = Object.keys(routeColors).find((item) => item === value || colorLabels[item]?.toLowerCase() === value);
    if (key) return key;
    colours.push(text.trim());
    return "neutral";
  };
  const plainRoute = data.routeTypeStyles.some((style) => style.id === "city") ? "city" : data.routeTypeStyles[0]?.id ?? "city";
  for (const file of sorted.routes) {
    const header = headerOf(file.rows);
    const at = { a: column(header, ...FROM), b: column(header, ...TO), aId: column(header, "from id", "a id"), bId: column(header, "to id", "b id"), bends: column(header, "bends"), curved: column(header, "curved"), length: column(header, "length"), colour: column(header, "colour", "color"), type: column(header, "type"), kind: column(header, "kind"),
      wagon: column(header, "wagon style"), tunnel: column(header, "tunnel"), locos: column(header, "locomotives", "ferrylocomotives") };
    for (const row of file.rows.slice(1)) {
      const ends = [row[at.a], row[at.b]].map((text) => (text ?? "").trim());
      const idCells = [row[at.aId], row[at.bId]].map((text) => (text ?? "").trim());
      idCells.forEach((id, i) => { if (id && !usableId(id) && sorted.stops.length === 0) idsUnusableInRoutes.push(ends[i] || id.slice(0, 20)); });
      if (!ends[0] && !ends[1] && !idCells[0] && !idCells[1]) continue;
      const found = ends.map((name, i) => find(idCells[i], name) ?? (sorted.stops.length || !name ? null : addKnownOrNew(name, usableId(idCells[i]))));
      if (!found[0] || !found[1]) { missingRoutes += 1; ends.forEach((name, i) => { if (!found[i] && (name || idCells[i])) missing.push(name || idCells[i]); }); continue; }
      const length = number(row[at.length]);
      if (length === null || length < 1 || !Number.isInteger(length) || found[0] === found[1]) { unusable += 1; continue; }
      const kind = (row[at.kind] ?? "").trim().toLowerCase();
      const typeText = (row[at.type] ?? "").trim().toLowerCase();
      let type = kind === "ship" && data.routeTypeStyles.some((style) => style.id === "boat") ? "boat" : plainRoute;
      if (typeText) {
        const style = data.routeTypeStyles.find((item) => item.id.toLowerCase() === typeText || item.label.toLowerCase() === typeText);
        if (style) type = style.id; else routeTypes.push(row[at.type].trim());
      }
      const wagonText = (row[at.wagon] ?? "").trim().toLowerCase();
      const wagonStyle = wagonText ? (data.wagonStyles ?? []).find((item) => item.id.toLowerCase() === wagonText || item.label.toLowerCase() === wagonText)?.id
        : yes(row[at.tunnel]) ? (data.wagonStyles ?? []).find((item) => item.id === "tunnel")?.id : undefined;
      const locos = Math.max(0, Math.min(length, Math.round(number(row[at.locos]) ?? 0)));
      const route: Route = { id: `r-${stamp}-${routes.length}`, a: found[0].id, b: found[1].id, length, type, color: colourKey(row[at.colour] ?? "") };
      // Bends and straightening, kept only when the stops stay where the file put them (checked below).
      const bendsText = (row[at.bends] ?? "").trim();
      if (bendsText) { const bends = readBends(bendsText); if (bends) route.points = bends; else badBends += 1; }
      if (/^(no|false|0|straight)$/i.test((row[at.curved] ?? "").trim())) route.curved = false;
      if (wagonStyle) route.wagonStyle = wagonStyle;
      if (locos) route.locomotiveSlots = Array.from({ length: locos }, (_, index) => index);
      routes.push(route);
    }
  }
  if (idsUnusableInRoutes.length) warnings.push(`${listed(idsUnusableInRoutes)} had an id that is over 100 characters long or has control characters in it, so ${idsUnusableInRoutes.length === 1 ? "it was" : "they were"} read by name.`);
  if (missingRoutes) warnings.push(`${plural(missingRoutes, "route names a stop", "routes name stops")} the stop file does not have (${listed(missing)}), and ${missingRoutes === 1 ? "was" : "were"} left out.`);
  if (unusable) warnings.push(`${plural(unusable, "route", "routes")} had no usable length, or joined a stop to itself, and ${unusable === 1 ? "was" : "were"} left out.`);
  if (colours.length) warnings.push(`Colours the editor does not have became grey: ${listed(colours)}.`);
  if (routeTypes.length) warnings.push(`Route types this map does not have became railways: ${listed(routeTypes)}.`);

  // ---- the part of the network the files do not hold, kept from the map
  // A route file that reads no route, beside a stop file, is taken as no route file at all: the map's routes are kept, and it is said (Codex on
  // 1.9.0: an empty route file chosen with a stop file cleared every route).
  const emptyRoutesFile = sorted.stops.length > 0 && sorted.routes.length > 0 && routes.length === 0;
  // With no stop file, a route file that reads no route is no route file either: the network is left as it is, and tickets with it go into this map's
  // own stops (Codex's third look at 1.9.0: an empty route file chosen with a ticket file cleared every route).
  const emptyRoutesAlone = !sorted.stops.length && sorted.routes.length > 0 && routes.length === 0;
  if (emptyRoutesFile || emptyRoutesAlone) warnings.push("The route file has no route in it, so the map's routes were kept.");
  if (emptyRoutesAlone) { network = false; stops.length = 0; }
  const part: CsvImport["part"] = emptyRoutesAlone ? "none" : sorted.stops.length && sorted.routes.length && !emptyRoutesFile ? "both" : sorted.stops.length ? "stops" : sorted.routes.length ? "routes" : "none";
  let keptRoutes = 0, droppedRoutes = 0;
  // Where the ends of each route kept from the map stood before: its bends stay when both ends stand there still (Codex on 1.9.0: a bend was lost
  // from a route whose stops did not move, because another stop of the file was laid out).
  const keptEnds = new Map<Route, [Point, Point]>();
  if (part === "stops") {
    // Each route of the map finds its stops among the file's: by the stop's id when a stop of the file has it, else by its name.
    const oldStops = new Map(data.stops.map((stop) => [stop.id, stop]));
    // The id decides, as everywhere in the import (docs/CSV.md, Ids and names): a stop of the file with the map stop's id is that stop, renamed or not.
    const counterpart = (id: string) => { const old = oldStops.get(id); if (!old) return null; const same = byId.get(old.id); if (same) return same; return ambiguous.has(nameKey(old.name)) ? null : byName.get(nameKey(old.name)) ?? null; };
    let joined = 0;
    for (const route of data.routes) {
      const a = counterpart(route.a), b = counterpart(route.b);
      if (a && b && a === b) { joined += 1; droppedRoutes += 1; continue; }
      if (!a || !b) { droppedRoutes += 1; continue; }
      const kept = { ...route, a: a.id, b: b.id };
      routes.push(kept);
      const oldA = oldStops.get(route.a)!, oldB = oldStops.get(route.b)!;
      keptEnds.set(kept, [{ x: oldA.x, y: oldA.y }, { x: oldB.x, y: oldB.y }]);
      keptRoutes += 1;
    }
    const missingEnd = droppedRoutes - joined;
    if (missingEnd) warnings.push(`${plural(missingEnd, "route of the map ends", "routes of the map end")} at a stop the stop file does not have, and ${missingEnd === 1 ? "was" : "were"} left out.`);
    if (joined) warnings.push(`${plural(joined, "route of the map joins", "routes of the map join")} two stops that are one in the stop file, and ${joined === 1 ? "was" : "were"} left out.`);
  }
  if (part === "routes") {
    // The map's stops no route of the file names stay as they are, where they are.
    // By id, not by name: two stops of the map may share a name (the review of 1.9.0: the second one was lost).
    for (const stop of data.stops) if (!fromMap.has(stop.id)) addKnownOrNew(stop.name, stop.id);
  }

  // ---- positions
  const board = boardOf(data);
  const { placed, scaled } = position(stops, routes, read, board);
  // A bend is a place on the board, in the same units as the stops': when the stops were fitted to the board or laid
  // out from the routes it would not be where it was meant, so the bends are left out and it is said.
  // A route kept from the map keeps its bends when both its stops stand exactly where they stood, and loses them, said, when one moved at all.
  const byStopId = new Map(stops.map((stop) => [stop.id, stop]));
  const still = (route: Route) => { const was = keptEnds.get(route); if (!was) return false; const a = byStopId.get(route.a), b = byStopId.get(route.b); return Boolean(a && b) && a!.x === was[0].x && a!.y === was[0].y && b!.x === was[1].x && b!.y === was[1].y; };
  const keptMoved = routes.filter((route) => route.points && keptEnds.has(route) && !still(route));
  for (const route of keptMoved) delete route.points;
  if (keptMoved.length) warnings.push(`${plural(keptMoved.length, "route of the map lost its bends", "routes of the map lost their bends")}, because a stop at ${keptMoved.length === 1 ? "its" : "their"} end moved.`);
  const withBends = routes.filter((route) => route.points && !keptEnds.has(route)).length;
  if ((scaled || placed.length) && withBends) { for (const route of routes) if (!keptEnds.has(route)) delete route.points; warnings.push(`${plural(withBends, "route had bends", "routes had bends")} that ${withBends === 1 ? "was" : "were"} left out, because the stops were fitted to the board or laid out from the routes and the bends would not fit them.`); }
  if (badBends) warnings.push(`${plural(badBends, "route has", "routes have")} a Bends cell that could not be read, and ${badBends === 1 ? "was" : "were"} read without bends.`);
  if (placed.length) warnings.push(`${plural(placed.length, "stop", "stops")} had no position and ${placed.length === 1 ? "was" : "were"} laid out from the routes: drag ${placed.length === 1 ? "it" : "them"} into place (${listed(placed)}).`);

  // ---- tickets, through the same reader as a ticket file, so decks arrive the same way
  let sets: TicketSet[] = [], tickets: Ticket[] = [], dropped = 0;
  if (sorted.tickets.length) {
    // Into this map's own stops when the files have none: by id when a row has one this map has, else by name.
    let findTicketStop = findIn(byName, byId, ambiguous);
    if (!network) {
      const ownNames = new Map<string, Stop>(), ownIds = new Map<string, Stop>(), ownDupes = new Set<string>();
      for (const stop of data.stops) { ownIds.set(stop.id, stop); if (ownNames.has(nameKey(stop.name))) ownDupes.add(nameKey(stop.name)); else ownNames.set(nameKey(stop.name), stop); }
      findTicketStop = findIn(ownNames, ownIds, ownDupes);
    }
    const raw: TicketFile = { kind: "tickets", map: data.name, sets: [], tickets: [] };
    const decks = new Map<string, string>();
    for (const file of sorted.tickets) {
      const header = headerOf(file.rows);
      const at = { deck: column(header, "deck"), a: column(header, ...FROM), b: column(header, ...TO), aId: column(header, "from id", "a id"), bId: column(header, "to id", "b id"), points: column(header, "points"), long: column(header, "long deck", "long") };
      for (const row of file.rows.slice(1)) {
        const label = (row[at.deck] ?? "").trim() || "Imported deck";
        if (!decks.has(label)) { decks.set(label, `deck-${decks.size}`); raw.sets.push({ id: decks.get(label)!, label }); }
        const ends = [row[at.a], row[at.b]].map((text) => (text ?? "").trim());
        const found = [findTicketStop(row[at.aId], ends[0]), findTicketStop(row[at.bId], ends[1])];
        raw.tickets.push({ id: "", a: found[0]?.id ?? "", b: found[1]?.id ?? "", aName: found[0]?.name ?? "", bName: found[1]?.name ?? "", points: number(row[at.points]) ?? 1, long: yes(row[at.long]) || undefined, set: decks.get(label) });
      }
    }
    ({ sets, tickets, dropped } = normalizeTicketFile(raw, { ...data, stops: network ? stops : data.stops }));
    if (dropped) warnings.push(`${plural(dropped, "ticket names a stop", "tickets name stops")} ${network ? "the stop file" : "this map"} does not have, and ${dropped === 1 ? "was" : "were"} left out.`);
  }
  if (disagreements.length) warnings.push(`${plural(disagreements.length, "row", "rows")} named a stop differently from its id (${listed(disagreements)}): the id was used.`);
  if (ambiguousUsed.length) warnings.push(`${listed(ambiguousUsed)} ${new Set(ambiguousUsed).size === 1 ? "is" : "are"} the name of more than one stop, and a row names ${new Set(ambiguousUsed).size === 1 ? "it" : "them"} without an id: the first stop of that name was used.`);
  return { stops, routes, sets, tickets, network, placed, scaled, dropped, warnings, part, keptRoutes, droppedRoutes };
}

// The bends of a route: x|y pairs in board units, separated by spaces (x:y, which the first draft wrote, is read too). A cell with anything else in it, a number that is
// not a number or lies far off the board, or more than 100 bends, is not read at all.
function readBends(text: string): Point[] | null {
  const parts = text.split(/\s+/);
  if (parts.length > 100) return null;
  const points: Point[] = [];
  for (const part of parts) {
    const m = /^(-?\d+(?:\.\d+)?)[|:](-?\d+(?:\.\d+)?)$/.exec(part);
    if (!m) return null;
    const x = Number(m[1]), y = Number(m[2]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 100000 || Math.abs(y) > 100000) return null;
    points.push({ x, y });
  }
  return points;
}

// Positions: read ones are kept when they all fit the board, and fitted to it, shape kept, when they
// do not (pixels from a scan, or latitude and longitude). Missing ones are worked out from the routes:
// between the neighbours that have a place, or, when nothing has a place, by a spring layout.
function position(stops: Stop[], routes: Route[], read: Map<Stop, { x: number; y: number; geo: boolean }>, board: { width: number; height: number }): { placed: string[]; scaled: boolean } {
  const margin = 50;
  let scaled = false;
  const known = stops.filter((stop) => read.has(stop));
  const geo = known.length > 0 && known.every((stop) => read.get(stop)!.geo);
  if (geo) {
    const midLat = known.reduce((sum, stop) => sum + read.get(stop)!.y, 0) / known.length;
    for (const stop of known) { const { x, y } = read.get(stop)!; stop.x = x * Math.cos((midLat * Math.PI) / 180); stop.y = -y; }
  } else for (const stop of known) { const { x, y } = read.get(stop)!; stop.x = x; stop.y = y; }
  const fits = known.every((stop) => stop.x >= 0 && stop.x <= board.width && stop.y >= 0 && stop.y <= board.height);
  if (known.length && (geo || !fits)) { fit(known, board, margin); scaled = true; }

  const near = new Map(stops.map((stop) => [stop, [] as Stop[]]));
  const byId = new Map(stops.map((stop) => [stop.id, stop]));
  for (const route of routes) { const a = byId.get(route.a)!, b = byId.get(route.b)!; near.get(a)!.push(b); near.get(b)!.push(a); }
  const unknown = stops.filter((stop) => !read.has(stop));
  if (!unknown.length) return { placed: [], scaled };

  if (!known.length) springLayout(stops, routes, board, margin);
  else {
    const done = new Set(known);
    let progress = true;
    while (progress) {
      progress = false;
      for (const stop of unknown) {
        if (done.has(stop)) continue;
        const anchors = near.get(stop)!.filter((other) => done.has(other));
        if (!anchors.length) continue;
        stop.x = anchors.reduce((sum, other) => sum + other.x, 0) / anchors.length;
        stop.y = anchors.reduce((sum, other) => sum + other.y, 0) / anchors.length;
        // A stop with a single placed neighbour would land on top of it: set it a little way off.
        if (anchors.length === 1) { stop.x += 40; stop.y += 30; }
        done.add(stop);
        progress = true;
      }
    }
    // Stops with no placed stop anywhere in their part of the network (a routes file of a network the map does not have, read over a map that has
    // stops: the review of 1.9.0) are laid out among themselves by the spring layout, as on an empty map. Only a stop with no route at all waits
    // in a row along the top, to be dragged into place.
    const adrift = unknown.filter((stop) => !done.has(stop) && near.get(stop)!.length > 0);
    if (adrift.length > 1) {
      const ids = new Set(adrift.map((stop) => stop.id));
      springLayout(adrift, routes.filter((route) => ids.has(route.a) && ids.has(route.b)), board, margin);
      for (const stop of adrift) done.add(stop);
    }
    unknown.filter((stop) => !done.has(stop)).forEach((stop, index) => { stop.x = margin + (index % 14) * 70; stop.y = 30 + Math.floor(index / 14) * 40; });
  }
  spreadApart(stops, new Set(unknown), board, 30);
  for (const stop of unknown) { stop.x = Math.round(stop.x * 10) / 10; stop.y = Math.round(stop.y * 10) / 10; }
  return { placed: unknown.map((stop) => stop.name), scaled };
}

function fit(stops: Stop[], board: { width: number; height: number }, margin: number) {
  const xs = stops.map((stop) => stop.x), ys = stops.map((stop) => stop.y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const width = maxX - minX, height = maxY - minY;
  const scale = Math.min(width ? (board.width - 2 * margin) / width : Infinity, height ? (board.height - 2 * margin) / height : Infinity);
  const k = Number.isFinite(scale) ? scale : 1;
  const offsetX = (board.width - width * k) / 2, offsetY = (board.height - height * k) / 2;
  for (const stop of stops) { stop.x = Math.round((offsetX + (stop.x - minX) * k) * 10) / 10; stop.y = Math.round((offsetY + (stop.y - minY) * k) * 10) / 10; }
}

// How many rounds the layout takes for n stops: 500 for a map of the usual size, fewer as it grows, so the pairs it weighs stay about ten million
// at most (Codex, 2026-11-22: 400 stops took more than half a second in one go, the page standing still).
export const layoutSteps = (n: number): number => Math.max(40, Math.min(500, Math.floor(1e7 / Math.max(1, n * n))));
// Fruchterman–Reingold from a circle, deterministic: the same file always gives the same layout.
// Routes pull with a rest length that follows their wagon count, so a long route stays long.
function springLayout(stops: Stop[], routes: Route[], board: { width: number; height: number }, margin: number) {
  const n = stops.length;
  const index = new Map(stops.map((stop, i) => [stop.id, i]));
  const pos = stops.map((_, i) => ({ x: Math.cos((2 * Math.PI * i) / n) * 300, y: Math.sin((2 * Math.PI * i) / n) * 200 }));
  const k = Math.sqrt((board.width * board.height) / Math.max(1, n));
  const edges = routes.map((route) => [index.get(route.a)!, index.get(route.b)!, route.length] as const);
  const meanLength = edges.length ? edges.reduce((sum, edge) => sum + edge[2], 0) / edges.length : 1;
  let temperature = board.width / 8;
  const steps = layoutSteps(n);
  for (let step = 0; step < steps; step++) {
    const move = pos.map(() => ({ x: 0, y: 0 }));
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const dx = pos[i].x - pos[j].x, dy = pos[i].y - pos[j].y, d = Math.max(.01, Math.hypot(dx, dy)), f = (k * k) / d;
      move[i].x += (dx / d) * f; move[i].y += (dy / d) * f; move[j].x -= (dx / d) * f; move[j].y -= (dy / d) * f;
    }
    for (const [a, b, length] of edges) {
      const dx = pos[a].x - pos[b].x, dy = pos[a].y - pos[b].y, d = Math.max(.01, Math.hypot(dx, dy)), f = (d * d) / (k * (length / meanLength));
      move[a].x -= (dx / d) * f; move[a].y -= (dy / d) * f; move[b].x += (dx / d) * f; move[b].y += (dy / d) * f;
    }
    // A little gravity, so a part of the map that no route joins does not drift off.
    for (let i = 0; i < n; i++) { move[i].x -= pos[i].x * .02 * k / 100; move[i].y -= pos[i].y * .02 * k / 100; }
    for (let i = 0; i < n; i++) {
      const length = Math.max(.01, Math.hypot(move[i].x, move[i].y));
      pos[i].x += (move[i].x / length) * Math.min(length, temperature);
      pos[i].y += (move[i].y / length) * Math.min(length, temperature);
    }
    temperature = Math.max(1, temperature * .985);
  }
  stops.forEach((stop, i) => { stop.x = pos[i].x; stop.y = pos[i].y; });
  fit(stops, board, margin);
}

// Stops worked out can land too close to one another or to a stop that was read: push the worked-out
// ones apart, never the read ones, and keep them on the board.
function spreadApart(stops: Stop[], movable: Set<Stop>, board: { width: number; height: number }, gap: number) {
  for (let round = 0; round < 60; round++) {
    let moved = false;
    for (let i = 0; i < stops.length; i++) for (let j = i + 1; j < stops.length; j++) {
      const a = stops[i], b = stops[j];
      if (!movable.has(a) && !movable.has(b)) continue;
      let dx = b.x - a.x, dy = b.y - a.y;
      let d = Math.hypot(dx, dy);
      if (d >= gap) continue;
      if (d < .01) { dx = 1 + ((i + j) % 3); dy = 1 + ((i * j) % 2); d = Math.hypot(dx, dy); }
      const push = (gap - d) / (movable.has(a) && movable.has(b) ? 2 : 1);
      if (movable.has(a)) { a.x -= (dx / d) * push; a.y -= (dy / d) * push; }
      if (movable.has(b)) { b.x += (dx / d) * push; b.y += (dy / d) * push; }
      moved = true;
    }
    for (const stop of movable) { stop.x = Math.min(board.width - 20, Math.max(20, stop.x)); stop.y = Math.min(board.height - 20, Math.max(20, stop.y)); }
    if (!moved) break;
  }
}

// How much room the stops have: the median distance from a stop to its nearest neighbour, in map units (the board's long side is always W, so
// the same distance on a lying and a standing board is the same size on paper).
function nearestSpread(stops: Stop[]): number {
  const nearest = stops.map((stop) => Math.min(...stops.filter((other) => other !== stop).map((other) => Math.hypot(other.x - stop.x, other.y - stop.y))));
  const sorted = nearest.filter(Number.isFinite).sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
}

/** Whether the map's network is still the one an import made: each stop by id, name and place, each route by id, ends, length and bends. Turning
 *  the board for an import puts its stops and bends where the files say, so it is done only over that network (Codex's third look at 1.9.0: a stop
 *  moved since, under the same id, was moved back, and a changed route of the same length given the read's bends). */
export function madeByImport(map: Pick<MapData, "stops" | "routes">, base: Pick<CsvImport, "stops" | "routes">): boolean {
  const key = (stops: Stop[], routes: Route[]) => JSON.stringify([stops.map((stop) => [stop.id, stop.name, stop.x, stop.y]), routes.map((route) => [route.id, route.a, route.b, route.length, route.points ?? null])]);
  return key(map.stops, map.routes) === key(base.stops, base.routes);
}

/** After an import (the owner, 2026-11-24): the board turned the other way when the stops would have clearly more room on it, a fifth or more,
 *  with the files read for that board; else null. Stops made for a standing board read onto a lying one, a tall land by latitude and longitude,
 *  a wide map read onto a standing board. Not for stops laid out from routes, routes alone, fewer than two stops, or a square board. */
export function orientationOffer(files: { name: string; text: string; encoding?: string }[], data: MapData, result: CsvImport): { to: "landscape" | "portrait"; result: CsvImport; gain: number } | null {
  if (!result.network || result.part === "routes" || result.placed.length || result.stops.length < 2) return null;
  const board = boardOf(data);
  if (board.width === board.height) return null;
  const to = board.orientation === "portrait" ? "landscape" : "portrait";
  const turned: MapData = { ...data, orientation: to === "portrait" ? "portrait" : undefined };
  const other = readCsvImport(files, turned);
  const before = nearestSpread(result.stops), after = nearestSpread(other.stops);
  const gain = before > 0 ? after / before : 0;
  return gain >= 1.2 ? { to, result: other, gain: Math.round(gain * 100) / 100 } : null;
}
