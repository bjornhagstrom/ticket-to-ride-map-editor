// The words of Help → Build a map with AI (the owner, 2026-11-22): a prompt a person copies into an AI assistant of their choice, which answers with
// the two spreadsheets the editor imports (docs/CSV.md). Nothing is sent anywhere by the editor: the person carries the prompt there and the files back.
//
// Second version, after trying the first with Claude (2026-11-22): with latitude and longitude a real country came out far too cramped (Sweden on a
// lying board used a third of its width, and all 88 routes were too short for their lengths). So the prompt asks for the board's own coordinates,
// a geography bent the way real game boards bend it, and the distance each length needs, worked out for the board the map is on by the same
// measure Map balance uses (routeSpacing). With those, the next try fitted 85 of 87 routes and crossed none.
import { boardOf } from "./board";
import { SPACING_LONG, SPACING_SHORT, routeSpacing } from "./map-analysis";
import { W, boardDefinition, initialMap, wagonOf, type MapData, type Route } from "./map-data";

/** A small example in the same form, with made-up names (a real place name can be one of the private reference maps', which the build must not hold), shown in the guide and imported as it stands by tests/ai-guide.cjs; on the standard board each route fits. */
export const AI_EXAMPLE = {
  stops: "Name,Type,X,Y\nWestport,Regular,200,400\nMillbrook,Regular,300,400\nHighfield,Regular,440,380\nSaltmarsh,Regular,220,500\n",
  routes: "From,To,Length,Colour\nWestport,Millbrook,2,Red\nWestport,Millbrook,2,Blue\nMillbrook,Highfield,3,Green\nWestport,Saltmarsh,2,Yellow\nSaltmarsh,Millbrook,3,Black\n",
  stopCount: 4,
  routeCount: 5,
};

export type GuideMap = Pick<MapData, "format"> & Partial<Pick<MapData, "orientation" | "panelMm" | "wagonMm" | "laneGapMm">>;

/** For each length from 1 to 6, the straight distance between two stops, in map units, at which Map balance finds a route of that length neither
 *  too short nor too long for its wagons on this map's board, measured by routeSpacing itself. Where a range fits a route alone and both lanes of a
 *  double route it is that range (`double: true`); a lane is drawn a little longer than the straight line, and with a wide lane gap or short wagons no
 *  distance may fit both (Codex on 1.9.0: every row came out as 10 to 9), so then the range is a single route's and that length takes no double
 *  route (`double: false`). A length no distance fits even alone is left out. */
export type LengthRow = { length: number; min: number; max: number; double: boolean };
export function lengthDistances(map: GuideMap): LengthRow[] {
  const unitMm = boardDefinition(map).widthMm / W;
  const wagon = wagonOf(map);
  const probe = (length: number, distance: number, double: boolean) => {
    const routes = [{ id: "r1", a: "a", b: "b", length, color: "red" }, ...(double ? [{ id: "r2", a: "a", b: "b", length, color: "blue" }] : [])] as Route[];
    const data: MapData = { ...initialMap, format: map.format, orientation: map.orientation, panelMm: map.panelMm, wagonMm: map.wagonMm, laneGapMm: map.laneGapMm, stops: [{ id: "a", name: "A", type: "regular", x: 0, y: 0 }, { id: "b", name: "B", type: "regular", x: distance, y: 0 }], routes, tickets: [], ticketSets: [] };
    return routeSpacing(data, boardDefinition(map).widthMm).every((s) => s.verdict === "ok");
  };
  // No two stops can stand farther apart than the board's diagonal inside the 40 kept clear at each edge (Codex's third look at 1.9.0: on a small
  // custom board with long wagons length 2 began at 1,403, more than the whole board).
  const inside = boardOf(map), reach = Math.floor(Math.hypot(Math.max(0, inside.width - 80), Math.max(0, inside.height - 80)));
  const rows: LengthRow[] = [];
  for (const length of [1, 2, 3, 4, 5, 6]) {
    const neededMm = length * (wagon.length + wagon.gap) + wagon.endMargin;
    // A route alone: its range is the reckoned one, rounded inwards and checked at both ends.
    let min = Math.max(1, Math.ceil(SPACING_SHORT * neededMm / unitMm)), max = Math.min(reach, Math.floor(SPACING_LONG * neededMm / unitMm));
    while (min <= max && !probe(length, min, false)) min++;
    while (max >= min && !probe(length, max, false)) max--;
    if (min > max) continue;
    // Both lanes of a double route as well, within the single range.
    let both = min, top = max;
    while (both <= top && !probe(length, both, true)) both++;
    while (top >= both && !probe(length, top, true)) top--;
    rows.push(both <= top ? { length, min: both, max: top, double: true } : { length, min, max, double: false });
  }
  return rows;
}

/** About how many stops the board holds when no two may stand nearer than a route of length 1 needs: half of the closest packing, at most 80. */
export function mostStops(map: GuideMap, table: LengthRow[] = lengthDistances(map)): number {
  const board = boardOf(map);
  const near = table[0]?.min ?? 60;
  const area = Math.max(0, board.width - 80) * Math.max(0, board.height - 80);
  return Math.max(8, Math.min(80, Math.floor(area / (0.866 * near * near) / 2)));
}

const mm = (value: number) => String(Math.round(value * 10) / 10);

/** How the lengths should be spread, said of the lengths the board's table has (Codex on 1.9.0: a board whose table starts at 2 was asked for a
 *  quarter of the routes at length 1). */
function lengthMix(rows: LengthRow[]): string {
  const share: Record<number, string> = { 1: "a quarter", 2: "a third", 3: "a fifth", 4: "an eighth" };
  const lengths = rows.map((r) => r.length);
  if (!lengths.length) return "";
  if (lengths.length === 1) return `Every route is of length ${lengths[0]}.`;
  if (lengths.join() === "1,2,3,4,5,6") return "Aim for roughly: a quarter of the routes length 1, a third length 2, a fifth length 3, an eighth length 4, and only a few of 5 or 6.";
  const short = lengths.filter((l) => l <= 4), long = lengths.filter((l) => l > 4);
  if (short.length && lengths[0] === 1) return `Aim for roughly: ${short.map((l) => `${share[l]} of the routes length ${l}`).join(", ")}${long.length ? `, and only a few of ${long.join(" or ")}` : ""}.`;
  return `Aim for most routes at the shortest of these lengths, fewer at each longer one, and only a few at ${lengths[lengths.length - 1]}.`;
}

/** A map's name as it goes into a file name: plain letters and digits, words joined by hyphens ("Sverige 1900" → "sverige-1900"); "my-map" if
 *  nothing is left. */
export function fileSlug(name: string): string {
  // Letters with no accent to drop are spelled out first (Tromsø, Færøerne, Straße, Łódź), so they do not become hyphens.
  const spelled = name.replace(/[øØ]/g, "o").replace(/[æÆ]/g, "ae").replace(/ß/g, "ss").replace(/[łŁ]/g, "l").replace(/[đĐ]/g, "d").replace(/[þÞ]/g, "th");
  const slug = spelled.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
  return slug || "my-map";
}

/** The page for AI assistants (public/llms.txt), which the prompt ends by pointing at; every saved file points at it too (FILE_ABOUT). */
export const LLMS_TXT = "https://www.hagstrom.nu/ttr/llms.txt";

/** Where the person's own wishes go when none are typed in the guide: a line to replace in the prompt itself before it is sent. */
export const WISHES_PLACEHOLDER = "[Write your own wishes here, or delete this line: places that must be on the map, a theme, a part of the land to stress, how long or hard the game should be.]";

/** The prompt for a map named `name`, of `subject`, with about `stops` stops, on the board of `map`, with the person's own `wishes` in a place of
 *  their own (the owner, 2026-11-24). With no subject, the assistant is asked to ask first. The files are named after the map. */
export function aiMapPrompt({ name = "", subject, stops, wishes = "", map, table }: { name?: string; subject: string; stops: number; wishes?: string; map: GuideMap; /** The board's table, when it is already worked out (the guide works it out once per board). */ table?: LengthRow[] }): string {
  const board = boardOf(map);
  const ranges = table ?? lengthDistances(map);
  const slug = fileSlug(name);
  const stopsFile = `${slug}-stops.csv`, routesFile = `${slug}-routes.csv`;
  const called = name.trim() ? `The map is called "${name.trim()}". ` : "";
  const what = subject.trim()
    ? `The map is of ${subject.trim()}.`
    : "Before you start, ask me what the map should show: a country, a region, a city, an invented land.";
  const lie = board.orientation === "portrait" ? "standing (taller than wide)" : "lying (wider than tall)";
  const own = wishes.trim() ? wishes.trim().split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => (line.startsWith("-") ? line : `- ${line}`)).join("\n") : WISHES_PLACEHOLDER;
  return `I am designing a map for a game in the style of Ticket to Ride, in a map editor that reads two spreadsheets as CSV. Help me make a first draft.

${called}${what} It is for a board of ${mm(board.widthMm)} × ${mm(board.heightMm)} mm, ${lie}, with about ${stops} stops and about ${Math.round(stops * 2.2)} routes.

My own wishes for the map (follow them, unless one breaks a rule below; then say which and why):
${own}

Make two CSV files, each with a header row and nothing else in it:

${stopsFile} — columns: Name,Type,X,Y
- Name: the stop's name as it is printed on the board.
- Type: Regular (or Junction for a point where routes only meet, which no ticket ends at).
- X and Y: the stop's place on the board, X from 0 to ${board.width} across and Y from 0 to ${board.height} down. Keep every stop at least 40 from the edges.
- Bend the geography the way real game boards do: keep the stops in their right order and direction from each other, but stretch the crowded parts and squeeze the empty ones so that the stops spread over the whole board. Keep north at the top: never turn the land, squeeze it instead to fit the board. No two stops closer than ${ranges[0]?.min ?? 60}.

${routesFile} — columns: From,To,Length,Colour
- From and To: stop names exactly as in ${stopsFile}.
- Length: wagon spaces, a whole number${ranges.length === 6 ? " from 1 to 6" : ranges.length ? `, one of ${ranges.map((r) => r.length).join(", ")} (this board takes no other)` : ". No length fits this board: its wagons are too long for it. Say so, and make no routes"}. ${lengthMix(ranges)}
- The distance between two stops on the board must fit the length of the route between them. Distance from (X,Y) to (X,Y), straight line:
  ${ranges.map((r) => `length ${r.length}: ${r.min} to ${r.max}${r.double ? "" : " (single routes only)"}`).join("; ")}.
  Place the stops so that these hold, and check every route against them before you answer.
- Colour: one of Grey, Red, Blue, Green, Yellow, Black, White, Orange, Purple. Spread the colours evenly, with grey for about a fifth of the routes, and count the wagon spaces too: each colour should have about as many spaces in all as the others.
${ranges.some((r) => r.double) ? `- A double route is two rows with the same From and To and two different colours. Use a few of them on the busiest links${ranges.some((r) => !r.double) ? `, and only at length ${ranges.filter((r) => r.double).map((r) => r.length).join(", ")}` : ""}.` : "- No double routes: on this board no length takes one."}

Make a network where every stop can be reached, each stop but a dead end (below) has links to two to five other stops (a double route counts as one link), routes do not cross each other or pass through another stop, and a few stops are hubs with more routes than the rest. ${ranges.some((r) => r.double) ? "A dead end (a stop reached from only one other stop) is welcome now and then, but its one link must be a double route, so that one player cannot shut it off." : "No dead ends: on this board no length takes a double route, and a dead end needs one, so that one player cannot shut it off."}

Deliver the result as two files I can download, named exactly ${stopsFile} and ${routesFile}, in this same answer: do not stop to ask whether I want them. If you can create files (with code, a file tool or an attachment), create both and give me the links to download them. Only if you cannot create files, put each in a code block of its own, ${stopsFile} first, so that I can save it under that name.

Then say in a few lines what you chose and why, and name any route whose distance does not fit its length.

More about the editor and its files, if you can read web pages: ${LLMS_TXT}`;
}
