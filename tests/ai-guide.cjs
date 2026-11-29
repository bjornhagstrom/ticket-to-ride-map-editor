// The guide for building a map with an AI assistant (Help → Build a map with AI; the owner, 2026-11-22): the prompt it gives says what the editor
// reads, its table of distances is the one Map balance measures by, on every kind of board, and the example it shows imports and fits as it stands.
//
//   npm run test:ai-guide
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const root = path.join(__dirname, "..");
const out = fs.mkdtempSync(path.join(os.tmpdir(), "ttr-ai-guide-"));
execFileSync(path.join(root, "node_modules", ".bin", "tsc"), ["app/ai-guide-text.ts", "app/csv-import.ts", "app/map-data.ts", "app/map-analysis.ts", "app/map-storage.ts", "--outDir", out, "--module", "commonjs", "--target", "es2022", "--moduleResolution", "node", "--skipLibCheck", "--lib", "es2022,dom"], { cwd: root, stdio: "inherit" });
const guide = require(path.join(out, "ai-guide-text.js"));
const csv = require(path.join(out, "csv-import.js"));
const analysis = require(path.join(out, "map-analysis.js"));
const { initialMap, boardDefinition, BOARD_PRESETS } = require(path.join(out, "map-data.js"));
const { boardOf } = require(path.join(out, "board.js"));
const ok = [], bad = [];
const check = (label, pass, detail = "") => { (pass ? ok : bad).push(`${label}${detail ? " — " + detail : ""}`); };

const standard = { ...initialMap, format: "board-2x3" };
const prompt = guide.aiMapPrompt({ subject: "the railways of Sweden around 1900", stops: 40, map: standard });
check("the prompt names what the map is of", /railways of Sweden around 1900/.test(prompt));
check("it asks for the two files by the columns the editor reads, places on the board and not latitude and longitude", /Name,Type,X,Y/.test(prompt) && /From,To,Length,Colour/.test(prompt) && !/Lat/.test(prompt));
check("it gives the board's own size in units and in millimetres", /X from 0 to 1100 across and Y from 0 to 731 down/.test(prompt) && /790 × 525 mm, lying/.test(prompt));
check("it asks for the geography to be bent to spread the stops over the board", /stretch the crowded parts/.test(prompt));
check("it says the lengths, the colours, the wagons per colour and how a double route is written", /1 to 6/.test(prompt) && /Grey, Red, Blue, Green, Yellow, Black, White, Orange, Purple/.test(prompt) && /count the wagon spaces/.test(prompt) && /double route/i.test(prompt));
check("it asks for about the number of stops given, and the assistant to name any route that does not fit", /about 40 stops/.test(prompt) && /name any route whose distance does not fit/.test(prompt));
check("with no name, it asks for two files to download, my-map-stops.csv and my-map-routes.csv, in the same answer and without asking first", /two files I can download, named exactly my-map-stops\.csv and my-map-routes\.csv, in this same answer: do not stop to ask/.test(prompt));
check("and says what to do when the assistant cannot make files: a code block each, the stops first", /Only if you cannot create files, put each in a code block of its own, my-map-stops\.csv first/.test(prompt));
// The owner, 2026-11-24: a name for the map, used in the names of the files, and a place of their own for the person's wishes.
const named = guide.aiMapPrompt({ name: "Sverige 1900", subject: "the railways of Sweden around 1900", stops: 40, wishes: "Kiruna and Narvik on it\n- a long route along the coast", map: standard });
check("a map named Sverige 1900 is called so, and its files are sverige-1900-stops.csv and sverige-1900-routes.csv, everywhere the prompt names them", /The map is called "Sverige 1900"\./.test(named) && /^sverige-1900-stops\.csv — columns/m.test(named) && /^sverige-1900-routes\.csv — columns/m.test(named) && /named exactly sverige-1900-stops\.csv and sverige-1900-routes\.csv/.test(named) && /stop names exactly as in sverige-1900-stops\.csv/.test(named) && !/(^|[^-])stops\.csv/.test(named.replace(/sverige-1900-stops\.csv/g, "")));
check("the wishes typed stand under My own wishes, one a line, before the rules", /My own wishes for the map[^\n]*\n- Kiruna and Narvik on it\n- a long route along the coast\n\nMake two CSV files/.test(named), (named.match(/My own wishes[\s\S]{0,160}/) || [""])[0]);
check("with no wishes typed, the prompt has a line in that place for the person to write them in", prompt.includes(`My own wishes for the map (follow them, unless one breaks a rule below; then say which and why):\n${guide.WISHES_PLACEHOLDER}\n`));
check("a name becomes a plain file name: letters and digits joined by hyphens, accents dropped, my-map when nothing is left", guide.fileSlug("Sverige 1900") === "sverige-1900" && guide.fileSlug("  Åre & Östersund!  ") === "are-ostersund" && guide.fileSlug("???") === "my-map" && guide.fileSlug("") === "my-map" && guide.fileSlug("Tromsø och Færøerne") === "tromso-och-faeroerne" && guide.fileSlug("Łódź Straße") === "lodz-strasse");
check("it allows a dead end only behind a double route (the owner: dead ends can be fun, but not shut off by one player)", /dead end[^.]*its one link must be a double route/.test(prompt));
check("it keeps north at the top and never turns the land (the owner: a Sweden turned a quarter, west at the top, is no map to play on)", /Keep north at the top: never turn the land/.test(prompt) && !/may be turned/.test(prompt));
check("it counts a double route as one link in the two to five a stop has, so that hubs stand out (the fourth try put 13 stops at five)", /two to five other stops \(a double route counts as one link\)/.test(prompt));
const made = guide.aiMapPrompt({ subject: "", stops: 40, map: standard });
check("with nothing said about the map, it asks the assistant to ask first", /ask me what the map should show/i.test(made));

// The table, on each kind of board: two stops at the least distance given hold a route of that length as Map balance sees it, and at the most; one
// unit nearer than the least is too short and one further than the most too long, so the table is the measure itself, not one near it.
const boards = [
  ["the standard board", standard],
  ["the extended board", { ...initialMap, format: "board-2x4" }],
  ["the standard board standing", { ...initialMap, format: "board-2x3", orientation: "portrait" }],
  ...BOARD_PRESETS.filter((p) => p.profile).map((p) => [p.label, { ...initialMap, format: p.format, orientation: p.orientation, panelMm: p.profile.panelMm, wagonMm: p.profile.wagonMm }]),
];
// Measured here on its own: a route alone, and the two lanes of a double route, between two stops `distance` apart.
const verdictsAt = (map, length, distance, double) => {
  const routes = [{ id: "r", a: "a", b: "b", length, color: "red" }, ...(double ? [{ id: "r2", a: "a", b: "b", length, color: "blue" }] : [])];
  const data = { ...map, stops: [{ id: "a", name: "A", x: 100, y: 300, type: "regular" }, { id: "b", name: "B", x: 100 + distance, y: 300, type: "regular" }], routes };
  return analysis.routeSpacing(data, boardDefinition(map).widthMm).map((s) => s.verdict);
};
const allOk = (map, length, distance) => [...verdictsAt(map, length, distance, false), ...verdictsAt(map, length, distance, true)].every((v) => v === "ok");
for (const [label, map] of boards) {
  const ranges = guide.lengthDistances(map);
  const wrong = ranges.length === 0 ? [{ empty: true }] : ranges.filter((r) => !allOk(map, r.length, r.min) || !allOk(map, r.length, r.max) || !allOk(map, r.length, Math.round((r.min + r.max) / 2)) || verdictsAt(map, r.length, r.min - 1, false)[0] !== "short" || !verdictsAt(map, r.length, r.max + 1, true).includes("long"));
  check(`on ${label}, every distance in the table is one Map balance finds right for its length, alone or doubled, and one step outside it is not`, wrong.length === 0 && ranges.every((r) => r.min < r.max), JSON.stringify(wrong.length ? wrong : ranges));
  const p = guide.aiMapPrompt({ subject: "x", stops: 30, map });
  const board = boardOf(map);
  check(`on ${label}, the prompt gives that board's size and table`, p.includes(`X from 0 to ${board.width} across and Y from 0 to ${board.height} down`) && p.includes(ranges.map((r) => `length ${r.length}: ${r.min} to ${r.max}`).join("; ")));
}
check("the standard board's table has all six lengths, each one taking a double route", guide.lengthDistances(standard).length === 6 && guide.lengthDistances(standard).every((r) => r.double && r.min <= r.max));
// Codex on 1.9.0: with 5 mm wagons 30 mm wide, no gap or end margin, and a lane gap of 30 mm, every row came out as 10 to 9.
const odd = { ...standard, wagonMm: { length: 5, width: 30, gap: 0, endMargin: 0 }, laneGapMm: 30 };
const oddRows = guide.lengthDistances(odd);
const oddPrompt = guide.aiMapPrompt({ subject: "x", stops: 30, map: odd });
const inverted = [...oddPrompt.matchAll(/length (\d): (\d+) to (\d+)/g)].filter((m) => Number(m[2]) > Number(m[3]));
check("no range in the table is ever upside down: where no distance fits a double route, the row is a single route's and says so", oddRows.length > 0 && oddRows.every((r) => r.min <= r.max) && inverted.length === 0 && oddRows.filter((r) => !r.double).every((r) => verdictsAt(odd, r.length, r.min, false)[0] === "ok" && verdictsAt(odd, r.length, r.max, false)[0] === "ok"), JSON.stringify(oddRows));
check("on that board every length is single routes only, as measured, and the prompt says so for each, asks for no double route and no dead end", oddRows.map((r) => r.length).join() === "1,2,3,4,5,6" && oddRows.every((r) => !r.double) && (oddPrompt.match(/single routes only/g) || []).length === 6 && /No double routes: on this board no length takes one/.test(oddPrompt) && /No dead ends/.test(oddPrompt) && !/A double route is two rows/.test(oddPrompt), JSON.stringify(oddRows.map((r) => r.double)));
// Codex, second look: a 2×4 board of 1000 × 500 mm panels with those wagons has no length 1, and the prompt must not ask for routes of it.
const wide = { ...standard, format: "board-2x4", panelMm: { width: 1000, height: 500 }, wagonMm: { length: 5, width: 30, gap: 0, endMargin: 0 }, laneGapMm: 30 };
const wideRows = guide.lengthDistances(wide);
const widePrompt = guide.aiMapPrompt({ subject: "x", stops: 30, map: wide });
check("where the table has no length 1, the prompt names the lengths it has and asks for no route of length 1", !wideRows.some((r) => r.length === 1) && new RegExp(`one of ${wideRows.map((r) => r.length).join(", ")} \\(this board takes no other\\)`).test(widePrompt) && !/length 1\b/.test(widePrompt.replace(/length 1\d/g, "")), JSON.stringify(wideRows.map((r) => r.length)));
check("the table worked out once and handed to the prompt gives the same prompt", guide.aiMapPrompt({ subject: "x", stops: 30, map: wide, table: wideRows }) === widePrompt);
// Codex, third look: the check above passes as well when the prompt works its own table out again. A table it could not work out shows it is used.
const handed = guide.aiMapPrompt({ subject: "x", stops: 30, map: standard, table: [{ length: 3, min: 111, max: 222, double: true }] });
check("a table handed to the prompt is the one it uses, not one it works out again", /length 3: 111 to 222/.test(handed) && /one of 3 \(this board takes no other\)/.test(handed) && !/length 1:/.test(handed));
// Codex, third look: on a small custom board with long wagons, length 2 began at 1,403 units, farther than any two stops can stand on that board.
const tiny = { ...standard, format: "board-2x4", panelMm: { width: 40, height: 40 }, wagonMm: { length: 60, width: 30, gap: 30, endMargin: 60 }, laneGapMm: 30 };
const tinyBoard = boardOf(tiny), reach = Math.hypot(tinyBoard.width - 80, tinyBoard.height - 80);
const tinyRows = guide.lengthDistances(tiny);
const tinyPrompt = guide.aiMapPrompt({ subject: "x", stops: 30, map: tiny });
check("no row of the table asks for more than the board's diagonal inside its margins", tinyRows.every((r) => r.min <= r.max && r.max <= reach), JSON.stringify({ reach: Math.round(reach), tinyRows }));
check("where the board takes one length only, the prompt asks for that length and no mix", tinyRows.length !== 1 || (new RegExp(`Every route is of length ${tinyRows[0].length}\\.`).test(tinyPrompt) && !/a quarter/.test(tinyPrompt)), JSON.stringify(tinyRows.map((r) => r.length)));
check("and a board no length fits says so in the prompt, with no mix of lengths it cannot hold", tinyRows.length > 0 || (/No length fits this board/.test(tinyPrompt) && !/Aim for/.test(tinyPrompt) && !/undefined/.test(tinyPrompt)), JSON.stringify(tinyRows.map((r) => r.length)));
const emptyTable = guide.aiMapPrompt({ subject: "x", stops: 30, map: standard, table: [] });
check("an empty table gives a prompt that says no length fits, and nothing undefined", /No length fits this board/.test(emptyTable) && !/undefined/.test(emptyTable) && !/Aim for/.test(emptyTable));
check("a double route's lanes are longer than the straight line, so the table's top is below a single route's own", guide.lengthDistances(standard)[1].max < 124 && verdictsAt(standard, 2, 124, false)[0] === "ok", JSON.stringify(guide.lengthDistances(standard)[1]));
check("a map's own lane gap is taken into account: a wide one lowers the top further", guide.lengthDistances({ ...standard, laneGapMm: 20 })[1].max < guide.lengthDistances(standard)[1].max);
const fractional = guide.aiMapPrompt({ subject: "x", stops: 30, map: { ...standard, panelMm: { width: 263.3, height: 262.5 } } });
check("a board with a fractional panel gives its size in millimetres as a person writes it, not as a long float", /a board of 789\.9 × 525 mm/.test(fractional), (fractional.match(/a board of [^,]*/) || [""])[0]);
check("the most stops a board holds: 80 on the standard board, far fewer on a small one", guide.mostStops(standard) === 80 && guide.mostStops(boards[3][1]) < 40 && guide.mostStops(boards[3][1]) >= 8, `${guide.mostStops(standard)}, ${guide.mostStops(boards[3][1])}`);
check("on a small board a wagon takes more of the board, so its table is its own", guide.lengthDistances(boards[3][1])[0].min !== guide.lengthDistances(standard)[0].min, `${boards[3][0]}`);

const example = csv.readCsvImport([{ name: "stops.csv", text: guide.AI_EXAMPLE.stops }, { name: "routes.csv", text: guide.AI_EXAMPLE.routes }], standard);
check("the example in the guide imports as it stands: its stops and routes, nothing left out", example.stops.length === guide.AI_EXAMPLE.stopCount && example.routes.length === guide.AI_EXAMPLE.routeCount && example.dropped === 0 && example.warnings.length === 0, JSON.stringify({ stops: example.stops.length, routes: example.routes.length, dropped: example.dropped, warnings: example.warnings }));
check("and its double route is two lanes between the same stops", example.routes.filter((r) => r.a === example.routes[0].a && r.b === example.routes[0].b).length === 2);
const exampleMap = { ...standard, stops: example.stops, routes: example.routes };
const misfit = analysis.routeSpacing(exampleMap, boardDefinition(standard).widthMm).filter((s) => s.verdict !== "ok");
check("and on the standard board every route of it fits its length, and none crosses another", misfit.length === 0 && analysis.crossings(exampleMap).length === 0, misfit.map((s) => `${s.route.length} ${s.verdict}`).join(", "));
check("its stops stand where the file says (the coordinates are the board's own)", example.stops.find((s) => s.name === "Highfield").x === 440 && example.stops.find((s) => s.name === "Highfield").y === 380);

// The page for AI assistants, public/llms.txt, served at /ttr/llms.txt (the owner, 2026-11-27): what the editor does and what its files hold, for an
// assistant that reads web pages; the prompt and every saved file point at it.
const LLMS = "https://www.hagstrom.nu/ttr/llms.txt";
check("the prompt ends by pointing at the page for AI assistants", prompt.trimEnd().endsWith(`More about the editor and its files, if you can read web pages: ${LLMS}`), prompt.slice(-160));
const llmsFile = path.join(root, "public", "llms.txt");
const llms = fs.existsSync(llmsFile) ? fs.readFileSync(llmsFile, "utf8") : "";
check("public/llms.txt is there, with a title and a one-line summary as llms.txt pages begin", /^# Ticket to Ride Map Editor\n\n> .{80,}\n/.test(llms), llms.slice(0, 120));
check("it says the editor is unofficial and not affiliated with the game's publisher", /unofficial/.test(llms) && /not affiliated with/.test(llms));
check("and that the editor runs in the browser and never uploads a map, naming the one thing it fetches from elsewhere (Codex on 1.10.0)", /runs in the browser/.test(llms) && /never uploads a map/.test(llms) && /tour video/.test(llms) && /YouTube/.test(llms) && !/sends nothing/.test(llms));
check("it gives a ticket's worth as the shortest path by default, and names the one setting a person has that changes it, Extra points for the longest tickets in a deck rule (Codex on 1.10.0; fable: there is no ferry premium to set)", /shortest path[^.]*by default/.test(llms) && /Extra points for the longest tickets/.test(llms) && fs.readFileSync(path.join(root, "app", "deck-rules-panel.tsx"), "utf8").includes("Extra points for the longest tickets") && !/ferry premium/i.test(llms));
check("and says when Help warms up the connection to YouTube: when the pointer is on the tour's picture, not only when it plays (fable on 1.10.0)", /tour video in Help/.test(llms) && /pointer is on its picture/.test(llms));
check("it gives the three spreadsheets by the columns the editor reads, as the prompts ask for them", /Name,Type,X,Y/.test(llms) && /From,To,Length,Colour/.test(llms) && /Deck,From,To,Points/.test(llms));
check("and the map file by its envelope, with the schema version a standing board takes (the visitor test of 1.10.0)", /"format": "ticket-to-ride-map"/.test(llms) && /"payload"/.test(llms) && /`version` is 3, or 4 for a standing board/.test(llms));
const appText = fs.readdirSync(path.join(root, "app")).filter((f) => /\.(tsx?|ts)$/.test(f)).map((f) => fs.readFileSync(path.join(root, "app", f), "utf8")).join("\n");
// Each path is looked for under its own menu: from the menu's button in the toolbar to the end of that menu (Codex on 1.10.0: the words alone were
// found anywhere, so Help → Full map passed).
const toolbar = fs.readFileSync(path.join(root, "app", "map-editor.tsx"), "utf8");
const menuOf = (name) => { const at = toolbar.search(new RegExp(`(?:<[A-Za-z]+ />)?${name}</Button></DropdownMenuTrigger>`)); return at < 0 ? "" : toolbar.slice(at, toolbar.indexOf("</DropdownMenuContent></DropdownMenu>", at)); };
// Written in plain ASCII (the visitor test of 1.10.0: the site sends .txt with no character set, so × → … came out garbled), a menu path is
// "Import > Open files..." and is compared with the editor's "Import → Open files…".
check("llms.txt is plain ASCII, so it reads right whatever character set a server names or leaves out", /^[\x00-\x7f]*$/.test(llms), JSON.stringify([...new Set(llms.replace(/[\x00-\x7f]/g, ""))]));
const paths = [...llms.matchAll(/\*\*([^*]+)\*\*/g)].map((m) => m[1]).filter((m) => / > /.test(m)).map((m) => m.replace(/\.\.\./g, "…").split(" > "));
const wrongPaths = paths.filter(([menu, ...items]) => { const inside = menuOf(menu); return !inside || items.some((item) => !inside.includes(`${item}<`) && !inside.includes(`>${item}`)); });
check("every menu path it names (in bold, with >) is found under that menu, word for word", paths.length >= 5 && wrongPaths.length === 0, JSON.stringify(wrongPaths));
check("and the check itself sees a wrong menu: Help → Full map is not under Help", (() => { const inside = menuOf("Help"); return inside.length > 0 && !inside.includes("Full map"); })());
const links = [...llms.matchAll(/\]\((https?:[^)\s]+)\)/g)].map((m) => m[1]);
const repoLinks = links.filter((l) => l.startsWith("https://github.com/bjornhagstrom/ticket-to-ride-map-editor/blob/main/"));
check("every link into the repository names a file it has", repoLinks.length >= 3 && repoLinks.every((l) => fs.existsSync(path.join(root, l.replace("https://github.com/bjornhagstrom/ticket-to-ride-map-editor/blob/main/", "")))), JSON.stringify(repoLinks));
check("and every other link is the editor's own site or its repository", links.every((l) => l.startsWith("https://www.hagstrom.nu/ttr/") || l.startsWith("https://github.com/bjornhagstrom/ticket-to-ride-map-editor")), JSON.stringify(links));
const exampleJson = (llms.match(/```json\n([\s\S]*?)\n```/) || [])[1];
const storage = require(path.join(out, "map-storage.js"));
let exampleOpened = null;
try { exampleOpened = storage.normalizeMap(storage.readMapFile(JSON.parse(exampleJson)).payload); } catch (error) { exampleOpened = String(error); }
check("the map file it shows is one the editor opens as it stands: two stops, a route and a ticket between them, of the types and colour it names", exampleOpened && exampleOpened.stops && exampleOpened.stops.length === 2 && exampleOpened.routes.length === 1 && exampleOpened.routes[0].color === "red" && exampleOpened.stops.every((s) => s.type === "city") && exampleOpened.tickets.length === 1 && exampleOpened.tickets[0].a === "s1", typeof exampleOpened === "string" ? exampleOpened : JSON.stringify({ stops: exampleOpened && exampleOpened.stops && exampleOpened.stops.length }));
check("its about is the one every saved file carries, shortened", JSON.parse(exampleJson).about.web === storage.FILE_ABOUT.web && storage.FILE_ABOUT.text.startsWith(JSON.parse(exampleJson).about.text.replace("...", "")));
const { colorLabels } = require(path.join(out, "map-data.js"));
const colourLine = (llms.split("\n").find((line) => /colour is written by its id/.test(line)) || "");
const colourIds = [...colourLine.matchAll(/`([a-z]+)` \(([A-Z][a-z]+)\)/g)].map((m) => [m[1], m[2]]);
check("the map file's colours are given by the ids the editor stores, each once and beside the name a person sees (Grey is neutral)", colourIds.length === Object.keys(colorLabels).length && new Set(colourIds.map(([id]) => id)).size === colourIds.length && colourIds.every(([id, label]) => Object.hasOwn(colorLabels, id) && colorLabels[id] === label), JSON.stringify(colourIds));
check("it promises to keep unknown fields only where the editor keeps them, in a map file's payload (Codex on 1.10.0: a background or network file keeps only what it knows)", /keeps every field it does not know in the payload of a map file/.test(llms) && /network, background and ticket files keep only what the editor knows/.test(llms));
check("it says the name the editor's own menus use, so that a person's words can be matched to this page", /Map prototypes/.test(llms.split("## The map file")[0]));
check("it names no AI assistant by brand, so it reads the same to all of them", !/\b(Claude|ChatGPT|Gemini|Copilot|OpenAI|Anthropic)\b/.test(llms));

for (const line of ok) console.log(`  ok    ${line}`);
for (const line of bad) console.log(`  FAIL  ${line}`);
console.log(`\n${ok.length} passed, ${bad.length} failed`);
fs.rmSync(out, { recursive: true, force: true });
process.exit(bad.length ? 1 : 0);
