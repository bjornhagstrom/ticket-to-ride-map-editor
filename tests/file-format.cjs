// What a shared file must survive. Written before the envelope was built.
//
//   npm run test:file-format
//
// The rules under test come from docs/FILE-FORMAT.md: every file says what it is and which schema
// it follows, every file we have ever written still opens, a file from a newer build is refused
// rather than quietly stripped, and anything a reader does not understand comes back out untouched.
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const root = path.join(__dirname, "..");
const out = fs.mkdtempSync(path.join(os.tmpdir(), "ttr-file-format-"));
execFileSync("npx", ["tsc", "app/map-storage.ts", "app/map-data.ts",
  "--outDir", out, "--module", "commonjs", "--target", "es2022", "--moduleResolution", "node", "--skipLibCheck", "--lib", "es2022,dom"],
  { cwd: root, stdio: "inherit" });
const storage = require(path.join(out, "map-storage.js"));
const { initialMap, FILE_FORMAT, FILE_VERSION } = { ...require(path.join(out, "map-data.js")), ...storage };

const ok = [];
const bad = [];
const check = (label, pass, detail = "") => { (pass ? ok : bad).push(`${label}${detail ? " — " + detail : ""}`); };

const sample = storage.normalizeMap(require(path.join(out, "map-data.js")).initialMap);

// ---------------------------------------------------------------- the envelope
const file = storage.writeMapFile("map", storage.mapPayload(sample), sample);
check("a file says which version of the editor wrote it, and it is the package's", file.app && file.app.version === JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version, JSON.stringify(file.app));
check("a file says what format it is", file.format === storage.FILE_FORMAT, String(file.format));
// A lying map is still written as version 3, so every version 3 reader opens it; only a standing
// map is version 4 (tests/board.cjs).
check("and which schema it follows: 3 for a lying map, the newest a version 3 reader still opens", file.version === 3 && storage.FILE_VERSION === 4, String(file.version));
check("and what kind of file it is", file.kind === "map");
check("and when it was written", typeof file.written === "string" && !Number.isNaN(Date.parse(file.written)), file.written);
check("and by what", Boolean(file.app && file.app.name && file.app.version), JSON.stringify(file.app));
check("and in what frame its coordinates are", Boolean(file.board && file.board.width > 0 && file.board.height > 0), JSON.stringify(file.board));
check("the payload sits under its own key, never spread", Boolean(file.payload) && file.name === undefined && file.stops === undefined);

// ---------------------------------------------------------------- round trips
const readBack = storage.readMapFile(JSON.parse(JSON.stringify(file)));
check("a map file reads back as a map", readBack.kind === "map" && readBack.version === 3);
const reloaded = storage.normalizeMap(readBack.payload);
check("a map survives a round trip", reloaded.stops.length === sample.stops.length && reloaded.routes.length === sample.routes.length && reloaded.name === sample.name,
  `${reloaded.stops.length} stops, ${reloaded.routes.length} routes`);
{
  // A deck's tension is a number from 0 (calm) to 100 (tense), 50 being like the official maps. The
  // three words an earlier development build wrote still read, as 0, 50 and 100.
  const { tensionOf, DEFAULT_TENSION } = require(path.join(out, "map-data.js"));
  const read = (value) => storage.normalizeMap({ ...JSON.parse(JSON.stringify(sample)), deckTension: value }).deckTension;
  check("the three words an earlier build wrote read as 0, 50 and 100", read("calm") === 0 && read("official") === 50 && read("tense") === 100, JSON.stringify([read("calm"), read("official"), read("tense")]));
  check("a number is kept as a whole number from 0 to 100", read(30) === 30 && read(62.4) === 62 && read(250) === 100 && read(-3) === 0, JSON.stringify([read(30), read(62.4), read(250), read(-3)]));
  check("anything else is left out", [read("furious"), read(NaN), read(null), read(true), read({})].every((value) => value === undefined));
  const set = storage.normalizeMap({ ...JSON.parse(JSON.stringify(sample)), deckTension: 37 });
  const back = storage.normalizeMap(storage.readMapFile(JSON.parse(JSON.stringify(storage.writeMapFile("map", storage.mapPayload(set), set)))).payload);
  check("a map's deck tension is written as a number and read back", back.deckTension === 37 && !(back.unknown && back.unknown.deckTension), String(back.deckTension));
  const even = storage.normalizeMap({ ...JSON.parse(JSON.stringify(sample)), deckTension: 50 });
  const evenBack = storage.normalizeMap(storage.readMapFile(JSON.parse(JSON.stringify(storage.writeMapFile("map", storage.mapPayload(even), even)))).payload);
  check("one chosen on purpose at 50 stays in the file, so it never turns into a silent default", evenBack.deckTension === 50, String(evenBack.deckTension));
  check("a map from 0.4.1 or before, with no tension, has none and is read as like the official maps", sample.deckTension === undefined && tensionOf(sample) === DEFAULT_TENSION && DEFAULT_TENSION === 50);
}
check("its settings survive too", reloaded.wagonsPerPlayer === sample.wagonsPerPlayer && reloaded.startingTickets === sample.startingTickets);

// ---------------------------------------------------------------- files we wrote before the envelope
const legacyMap = { kind: "map", ...JSON.parse(JSON.stringify(sample)) };
delete legacyMap.unknown;
const legacyRead = storage.readMapFile(legacyMap);
check("a file written before the envelope still opens", legacyRead.kind === "map" && legacyRead.version === 1, `version ${legacyRead.version}`);
check("and keeps its content", storage.normalizeMap(legacyRead.payload).stops.length === sample.stops.length);

const legacyNoKind = JSON.parse(JSON.stringify(sample));
check("even one with no kind at all is taken as a map", storage.readMapFile(legacyNoKind).kind === "map");

for (const kind of ["background", "network", "tickets"]) {
  const legacy = { kind, format: "board-2x3", stops: [], routes: [], background: [], tickets: [], sets: [] };
  check(`a ${kind} file written before the envelope still opens`, storage.readMapFile(legacy).kind === kind);
}

// ---------------------------------------------------------------- a file from a newer build
let refused = null;
try { storage.readMapFile({ ...file, version: storage.FILE_VERSION + 1 }); }
catch (error) { refused = error.message; }
check("a file from a newer build is refused, not quietly stripped", Boolean(refused), refused || "it was accepted");
check("and the refusal names both versions", refused && refused.includes(String(storage.FILE_VERSION + 1)) && refused.includes(String(storage.FILE_VERSION)), refused || "");

// ---------------------------------------------------------------- what a reader does not understand
const fromTheFuture = JSON.parse(JSON.stringify(file));
fromTheFuture.payload.weatherRules = { rain: "slows ferries" };
fromTheFuture.payload.stops[0].elevation = 120;
const keptMap = storage.normalizeMap(storage.readMapFile(fromTheFuture).payload);
const writtenAgain = storage.writeMapFile("map", storage.mapPayload(keptMap), keptMap);
check("a field this build has never heard of comes back out untouched",
  JSON.stringify(writtenAgain.payload.weatherRules) === JSON.stringify({ rain: "slows ferries" }), JSON.stringify(writtenAgain.payload.weatherRules));
check("and it is not left lying in the map as a stray key", keptMap.weatherRules === undefined);
// The map kept in the browser is the map as JSON, `unknown` and all, and is read again when the page reloads: what a build does not know
// must come through that as well as through a file (it did not: the stored `unknown` was left out as a field the reader knows).
const storedCopy = JSON.parse(JSON.stringify(keptMap));
const afterStore = storage.normalizeMap(storedCopy);
const afterReload = storage.writeMapFile("map", storage.mapPayload(afterStore), afterStore);
check("a field this build has never heard of survives the map being kept in the browser and read again after a reload", JSON.stringify(afterReload.payload.weatherRules) === JSON.stringify({ rain: "slows ferries" }), JSON.stringify(afterReload.payload.weatherRules));
const twice = storage.normalizeMap(JSON.parse(JSON.stringify(afterStore)));
check("and again after a second reload, without being nested in itself", JSON.stringify(storage.mapPayload(twice).weatherRules) === JSON.stringify({ rain: "slows ferries" }) && twice.unknown && twice.unknown.unknown === undefined, JSON.stringify(twice.unknown));
const mixed = JSON.parse(JSON.stringify(storedCopy)); mixed.climate = "wet";
const mixedMap = storage.normalizeMap(mixed);
check("a field added beside the stored ones is kept with them", JSON.stringify(mixedMap.unknown) === JSON.stringify({ weatherRules: { rain: "slows ferries" }, climate: "wet" }), JSON.stringify(mixedMap.unknown));
const notObject = storage.normalizeMap(Object.assign(JSON.parse(JSON.stringify(storedCopy)), { unknown: "not an object" }));
check("a stored `unknown` that is not an object is left out, and nothing breaks", notObject.unknown === undefined);
check("an unknown field on a stop survives as well", writtenAgain.payload.stops[0].elevation === 120, String(writtenAgain.payload.stops[0].elevation));

// ---------------------------------------------------------------- a file carries what it refers to
const network = storage.networkPayload(sample);
const styleIds = new Set([...(network.stopTypeStyles || []).map((s) => s.id)]);
const missingStopTypes = [...new Set(network.stops.map((stop) => stop.type))].filter((type) => !styleIds.has(type));
check("a network file carries every stop type its stops use", missingStopTypes.length === 0, missingStopTypes.join(", "));
const wagonIds = new Set((network.wagonStyles || []).map((s) => s.id));
const missingWagons = [...new Set(network.routes.map((route) => route.wagonStyle).filter(Boolean))].filter((id) => !wagonIds.has(id));
check("and every wagon style its routes use", missingWagons.length === 0, missingWagons.join(", "));
const routeTypeIds = new Set((network.routeTypeStyles || []).map((s) => s.id));
const missingRouteTypes = [...new Set(network.routes.map((route) => route.type))].filter((type) => !routeTypeIds.has(type));
check("and every route type", missingRouteTypes.length === 0, missingRouteTypes.join(", "));

// ---------------------------------------------------------------- formats that are now print choices
// Test sheets and boards measured in sheets of paper stopped being board formats: a map is a 2×3 or
// a 2×4 board, and paper is chosen when printing. A file that names an old format opens on the
// nearest board, scaled uniformly and centred, so nothing is stretched out of shape.
//
// Heights are in map units, where the board is always 1100 wide:
//   a4 778, a3 778, us-letter 850, board-2x3-large 733  →  board-2x3, 731
//   a4-3x2 519, a4-4x2 389, letter-3x2 567, letter-4x2 425  →  board-2x4, 549
const legacyFile = (format, extra = {}) => ({
  format: "ticket-to-ride-map", version: 3, kind: "map", written: "2026-09-01T00:00:00.000Z",
  app: { name: "Map prototypes", version: "0.1.0" }, board: { width: 1100, height: 778 },
  payload: {
    ...JSON.parse(JSON.stringify(sample)), format,
    stops: [{ id: "s1", name: "Centre", x: 550, y: 389, type: sample.stops[0].type }, { id: "s2", name: "Corner", x: 0, y: 0, type: sample.stops[0].type }],
    routes: [{ ...sample.routes[0], a: "s1", b: "s2", points: [{ x: 1100, y: 0 }] }],
    notes: [{ id: "n1", x: 100, y: 100, width: 200, height: 100, text: "note" }],
    // Two points: a shape with fewer cannot be drawn and is left out when read (tests/corrupt-files.cjs).
    background: [{ id: "b1", type: "area", points: [{ x: 0, y: 778 }, { x: 1100, y: 778 }], labelPoint: { x: 550, y: 389 } }],
    ...extra,
  },
});
const open = (format) => storage.normalizeMap(storage.readMapFile(JSON.parse(JSON.stringify(legacyFile(format)))).payload);
const near = (a, b) => Math.abs(a - b) < 0.01;
for (const [format, to] of [["a4", "board-2x3"], ["a3", "board-2x3"], ["us-letter", "board-2x3"], ["board-2x3-large", "board-2x3"],
  ["a4-3x2", "board-2x4"], ["a4-4x2", "board-2x4"], ["letter-3x2", "board-2x4"], ["letter-4x2", "board-2x4"]]) {
  check(`a map on the old ${format} format opens as ${to}`, open(format).format === to, open(format).format);
}
const a4 = open("a4");
const s = 731 / 778;
check("an A4 test sheet shrinks evenly to fit the board: the centre stays the centre",
  near(a4.stops[0].x, 550) && near(a4.stops[0].y, 731 / 2), `${a4.stops[0].x}, ${a4.stops[0].y}`);
check("and a corner moves in by the same factor both ways",
  near(a4.stops[1].x, 550 - 550 * s) && near(a4.stops[1].y, 0), `${a4.stops[1].x}, ${a4.stops[1].y}`);
check("bend points move with it", near(a4.routes[0].points[0].x, 550 + 550 * s) && near(a4.routes[0].points[0].y, 0), JSON.stringify(a4.routes[0].points[0]));
check("notes move and shrink with it", near(a4.notes[0].x, 550 - 450 * s) && near(a4.notes[0].y, 100 * s) && near(a4.notes[0].width, 200 * s) && near(a4.notes[0].height, 100 * s), JSON.stringify(a4.notes[0]));
check("background shapes and their labels too", near(a4.background[0].points[0].y, 731) && near(a4.background[0].labelPoint.y, 731 / 2), JSON.stringify(a4.background[0]));
const strip = open("a4-4x2");
check("a narrower strip is not stretched: it keeps its scale and is centred on the taller board",
  near(strip.stops[1].x, 0) && near(strip.stops[1].y, (549 - 389) / 2), `${strip.stops[1].x}, ${strip.stops[1].y}`);
const kept = open("board-2x3");
check("a map already on a board keeps every coordinate", kept.stops[0].x === 550 && kept.stops[0].y === 389 && kept.notes[0].width === 200);
const oldNetwork = storage.normalizeNetworkFile({ format: "a4", stops: [{ id: "s", x: 10, y: 778 }], routes: [] }, { width: 1100, height: 731 });
check("a network file from an old format still lands on the board", near(oldNetwork.stops[0].y, 731), String(oldNetwork.stops[0].y));
check("a migrated map is written back out under a board format", storage.writeMapFile("map", storage.mapPayload(a4), a4).payload.format === "board-2x3");

// ---------------------------------------------------------------- deck rules of a map's own
// A set of rules the suggester follows instead of ours travels with the map. A value that cannot be
// used is dropped rather than handed to the suggester.
const own = { id: "rules-1", label: "Sparse", basedOn: "generic", ticketsPerStop: 0.5, longPerStop: 0, bins: [0.18, 0.33, 0.22, 0.16, 0.11], longRange: null, bonusFrom: null, lengthCap: 0.47, maxPerStop: 7, dupRate: 0.03, periphery: "relative" };
const withRules = storage.normalizeMap({ ...JSON.parse(JSON.stringify(sample)), deckRules: [own], deckRule: "rules-1" });
const rulesBack = storage.normalizeMap(storage.readMapFile(JSON.parse(JSON.stringify(storage.writeMapFile("map", storage.mapPayload(withRules), withRules)))).payload);
check("a map's own deck rules survive a round trip", JSON.stringify(rulesBack.deckRules) === JSON.stringify([own]) && rulesBack.deckRule === "rules-1", JSON.stringify(rulesBack.deckRules));
const broken = storage.normalizeMap({ ...JSON.parse(JSON.stringify(sample)), deckRules: [{ ...own, id: "bad", ticketsPerStop: -2 }, { label: "no id" }, own], deckRule: "gone" });
const keptRules = broken.deckRules || [];
check("a set with a value that cannot be used, or no id, is dropped", keptRules.length === 1 && keptRules[0].id === "rules-1", JSON.stringify(keptRules.map((r) => r.id)));
check("and a choice that names no set falls back to ours", broken.deckRule === undefined, String(broken.deckRule));

// Where an own set wants tickets to end: from the map's average stop, or no preference (null).
const ends = { ...own, id: "ends", longEnds: 0.15, shortEnds: null };
const endsBack = storage.normalizeMap(storage.readMapFile(JSON.parse(JSON.stringify(storage.writeMapFile("map", storage.mapPayload(storage.normalizeMap({ ...JSON.parse(JSON.stringify(sample)), deckRules: [ends] })), sample)))).payload);
check("where an own set ends its tickets survives a round trip", (endsBack.deckRules || [])[0]?.longEnds === 0.15 && (endsBack.deckRules || [])[0]?.shortEnds === null, JSON.stringify((endsBack.deckRules || [])[0]));
const wild = storage.normalizeMap({ ...JSON.parse(JSON.stringify(sample)), deckRules: [{ ...ends, longEnds: 0.9 }] });
check("and an end further than the map allows drops the set", !(wild.deckRules || []).length);

// The rules text: a plain string in the map, optional, kept as written.
const ruled = storage.normalizeMap({ ...JSON.parse(JSON.stringify(sample)), rules: "# Rules\n\nClaim **routes**.\n\n- see [[Westport]]\n" });
const ruledBack = storage.normalizeMap(storage.readMapFile(JSON.parse(JSON.stringify(storage.writeMapFile("map", storage.mapPayload(ruled), ruled)))).payload);
check("the rules text survives a round trip exactly", ruledBack.rules === "# Rules\n\nClaim **routes**.\n\n- see [[Westport]]\n", JSON.stringify(ruledBack.rules));
check("and is not mistaken for a field this build does not know", !(ruledBack.unknown && "rules" in ruledBack.unknown));
check("a map with no rules has none, rather than an empty text", storage.normalizeMap({ ...JSON.parse(JSON.stringify(sample)), rules: undefined }).rules === undefined && storage.normalizeMap({ ...JSON.parse(JSON.stringify(sample)), rules: "  \n " }).rules === undefined);
check("the example map carries rules, and they survive being saved and read back", typeof sample.rules === "string" && sample.rules.length > 100 && storage.normalizeMap(storage.readMapFile(JSON.parse(JSON.stringify(storage.writeMapFile("map", storage.mapPayload(sample), sample)))).payload).rules === sample.rules);
check("and a rules field that is not text is dropped", storage.normalizeMap({ ...JSON.parse(JSON.stringify(sample)), rules: 42 }).rules === undefined);
check("a network file does not carry the rules, which belong to the whole map", !("rules" in storage.networkPayload(ruled)));

// The name of a downloaded file: Swedish and other letters keep their letter (found by the owner on 2026-10-15: a name starting with Ö came out with a hyphen in front).
check("Ö keeps its O in a file name, with no hyphen in front", storage.fileNameBase("Östersund (test map v0.1) v1") === "ostersund-test-map-v0-1-v1", storage.fileNameBase("Östersund (test map v0.1) v1"));
check("å, ä and ö become a, a and o", storage.fileNameBase("Åre Västerås Söder") === "are-vasteras-soder", storage.fileNameBase("Åre Västerås Söder"));
check("other letters of the alphabets around do too: ø, æ, ß, é, ñ, ł", storage.fileNameBase("Bø Æble Straße Café Año Łódź") === "bo-aeble-strasse-cafe-ano-lodz", storage.fileNameBase("Bø Æble Straße Café Año Łódź"));
check("a name with nothing to keep is called map, and hyphens are not left at the ends", storage.fileNameBase("???") === "map" && storage.fileNameBase("  (Test) ") === "test" && storage.fileNameBase("") === "map");
check("a name from a script that has no such letters is called map as before", storage.fileNameBase("地図") === "map");

// A deck that arrives with no name of its own is named after the map, the date and the time (the owner, 2026-10-15).
{
  const stamp = /\d{4}-\d\d-\d\d \d\d:\d\d$/;
  const arrived = storage.normalizeTicketFile({ sets: [{ id: "x" }], tickets: [] }, sample).sets[0].label;
  check("a deck with no name takes the map's name, the date and the time", arrived.startsWith(sample.name + " ") && stamp.test(arrived), arrived);
  const blank = storage.normalizeTicketFile({ sets: [{ id: "x", label: "   " }], tickets: [] }, sample).sets[0].label;
  check("and so does one whose name is only spaces", blank.startsWith(sample.name + " ") && stamp.test(blank), blank);
  const named = storage.normalizeTicketFile({ sets: [{ id: "x", label: "Long journeys" }], tickets: [] }, sample).sets[0].label;
  check("a deck with a name keeps it, with the moment it arrived", named.startsWith("Long journeys · ") && stamp.test(named), named);
  check("the default name for a new deck is the same shape", storage.defaultDeckName("My map", new Date(2026, 9, 15, 21, 40)) === "My map 2026-10-15 21:40", storage.defaultDeckName("My map", new Date(2026, 9, 15, 21, 40)));
}

// A note that was folded is folded when the map is opened again, from a file too (the owner, 2026-10-15).
{
  const folded = { ...sample, notes: sample.notes.map((note) => ({ ...note, collapsed: true })) };
  const back = storage.normalizeMap(storage.readMapFile(JSON.parse(JSON.stringify(storage.writeMapFile("map", storage.mapPayload(folded), folded)))).payload);
  check("a folded note is still folded after a round trip through a map file", back.notes.length > 0 && back.notes.every((note) => note.collapsed === true), JSON.stringify(back.notes.map((n) => n.collapsed)));
}

// A word to whoever reads the file, a person or an AI assistant asked to look at it (the owner, 2026-11-27): `about` in the envelope, the same in
// every file, written by every build that writes the file and never carried from a file that was read.
{
  const WEB = "https://www.hagstrom.nu/ttr/";
  const REPO = "https://github.com/bjornhagstrom/ticket-to-ride-map-editor";
  const kinds = ["map", "network", "background", "tickets"];
  const files = kinds.map((kind) => JSON.parse(JSON.stringify(storage.writeMapFile(kind, storage.mapPayload(sample), sample))));
  const about = files[0].about || {};
  const text = typeof about.text === "string" ? about.text : "";
  check("a file says what it is to whoever reads it: about, with a text and four links", text.length > 80 && ["web", "format", "source", "forAI"].every((key) => typeof about[key] === "string"), JSON.stringify(about));
  check("the text says it is a map file of Ticket to Ride Map Editor, a free tool in the browser", /map file made with Ticket to Ride Map Editor/.test(text) && /free tool that runs in the browser/.test(text), text);
  check("that the editor is unofficial and not affiliated with the game's publisher", /unofficial tool, not affiliated with the game's publisher/.test(text), text);
  check("that the editor never uploads a map, which is kept in the browser and belongs to whoever made it (Codex on 1.10.0: \"sends nothing anywhere\" was too broad, Help plays its tour from YouTube)", /never uploads a map/.test(text) && /kept in the browser/.test(text) && /belongs to whoever made it/.test(text) && !/sends nothing/.test(text), text);
  check("how to open it, by the menu's own words, and that Help shows how to build a map with an AI assistant", /Import → Open files…/.test(text) && /Help shows how to build a map with an AI assistant/.test(text), text);
  check("the links: the editor, the file format, the source and the page for AI assistants", about.web === WEB && about.format === `${REPO}/blob/main/docs/FILE-FORMAT.md` && about.source === REPO && about.forAI === `${WEB}llms.txt`, JSON.stringify(about));
  check("the format link names a file the repository has, and the page for AI assistants is one the site serves (public/llms.txt)", fs.existsSync(path.join(root, "docs/FILE-FORMAT.md")) && fs.existsSync(path.join(root, "public/llms.txt")));
  check("about stands early, after app and before board and payload, so it is read before the map", Object.keys(files[0]).join() === "format,version,kind,written,app,about,board,payload", Object.keys(files[0]).join());
  check("every kind of file carries the same about", files.every((f) => JSON.stringify(f.about) === JSON.stringify(about)));
  const other = { ...sample, name: "Quite another map", stops: sample.stops.map((stop) => ({ ...stop, name: stop.name + " Town" })) };
  const otherFile = storage.writeMapFile("map", storage.mapPayload(other), other);
  check("and so does any other map: it holds nothing of the map itself", JSON.stringify(otherFile.about) === JSON.stringify(about) && !JSON.stringify(about).includes(sample.name) && !sample.stops.some((stop) => JSON.stringify(about).includes(`"${stop.name}`)));
  check("the text is plain words, without markup that a reader would see as symbols", !/[<>*_`#\[\]]/.test(text), text);

  // Reading: about is the envelope's, never the map's.
  const read = storage.readMapFile(files[0]);
  const opened = storage.normalizeMap(read.payload);
  check("reading a file leaves about out of the map: not in the payload, not kept under unknown", read.payload.about === undefined && !(opened.unknown && "about" in opened.unknown), JSON.stringify(opened.unknown || {}));
  const stale = { ...files[0], about: { text: "Written by an editor long ago.", web: "https://example.org/", extra: 1 } };
  const again = JSON.parse(JSON.stringify(storage.writeMapFile("map", storage.mapPayload(storage.normalizeMap(storage.readMapFile(stale).payload)), sample)));
  check("a file read and written again carries this build's about, never the one it came with", JSON.stringify(again.about) === JSON.stringify(about), JSON.stringify(again.about));
  const without = { ...files[0] }; delete without.about;
  check("a file without about, as every file before it, opens as it always did", JSON.stringify(storage.normalizeMap(storage.readMapFile(without).payload)) === JSON.stringify(opened));
  const odd = [null, 7, "just a text", [1, 2], { text: 5 }, JSON.parse('{"__proto__": {"polluted": true}, "text": {"toString": 1}}')];
  const oddOpen = odd.map((value) => { try { return JSON.stringify(storage.normalizeMap(storage.readMapFile({ ...files[0], about: value }).payload)) === JSON.stringify(opened); } catch (error) { return false; } });
  check("an odd about (null, a number, a text, a list, a wrong text, __proto__) opens the file all the same", oddOpen.every(Boolean) && ({}).polluted === undefined, JSON.stringify(oddOpen));
  check("the build says what it writes in one place: FILE_ABOUT, the same object", JSON.stringify(storage.FILE_ABOUT) === JSON.stringify(about));
}

console.log("PASS:"); ok.forEach((line) => console.log("  ✓ " + line));
if (bad.length) { console.log("FAIL:"); bad.forEach((line) => console.log("  ✗ " + line)); }
console.log(`\n${ok.length} passed, ${bad.length} failed`);
fs.rmSync(out, { recursive: true, force: true });
process.exit(bad.length ? 1 : 0);
