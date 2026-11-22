// The guide for building a map with an AI assistant (Help → Build a map with AI; the owner, 2026-11-22): the prompt it gives says what the editor
// reads, and the example it shows is a pair of files the editor imports as they stand.
//
//   npm run test:ai-guide
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const root = path.join(__dirname, "..");
const out = fs.mkdtempSync(path.join(os.tmpdir(), "ttr-ai-guide-"));
execFileSync(path.join(root, "node_modules", ".bin", "tsc"), ["app/ai-guide-text.ts", "app/csv-import.ts", "app/map-data.ts", "--outDir", out, "--module", "commonjs", "--target", "es2022", "--moduleResolution", "node", "--skipLibCheck", "--lib", "es2022,dom"], { cwd: root, stdio: "inherit" });
const guide = require(path.join(out, "ai-guide-text.js"));
const csv = require(path.join(out, "csv-import.js"));
const { initialMap } = require(path.join(out, "map-data.js"));
const ok = [], bad = [];
const check = (label, pass, detail = "") => { (pass ? ok : bad).push(`${label}${detail ? " — " + detail : ""}`); };

const prompt = guide.aiMapPrompt({ subject: "the railways of Sweden around 1900", stops: 40, board: "board-2x3" });
check("the prompt names what the map is of", /railways of Sweden around 1900/.test(prompt));
check("it asks for the two files by the columns the editor reads", /Name,Type,Lat,Lon/.test(prompt) && /From,To,Length,Colour/.test(prompt));
check("it says the lengths, the colours and how a double route is written", /1 to 6/.test(prompt) && /Grey, Red, Blue, Green, Yellow, Black, White, Orange, Purple/.test(prompt) && /double route/i.test(prompt));
check("it asks for about the number of stops given", /about 40 stops/.test(prompt));
check("it tells the assistant to answer with the files only, ready to save", /stops\.csv/.test(prompt) && /routes\.csv/.test(prompt));
const made = guide.aiMapPrompt({ subject: "", stops: 40, board: "board-2x3" });
check("with nothing said about the map, it asks the assistant to ask first", /ask me what the map should show/i.test(made));
const example = csv.readCsvImport([{ name: "stops.csv", text: guide.AI_EXAMPLE.stops }, { name: "routes.csv", text: guide.AI_EXAMPLE.routes }], initialMap);
check("the example in the guide imports as it stands: its stops and routes, nothing left out", example.stops.length === guide.AI_EXAMPLE.stopCount && example.routes.length === guide.AI_EXAMPLE.routeCount && example.dropped === 0, JSON.stringify({ stops: example.stops.length, routes: example.routes.length, dropped: example.dropped, warnings: example.warnings }));
check("and its double route is two lanes between the same stops", example.routes.filter((r) => r.a === example.routes[0].a && r.b === example.routes[0].b).length === 2);

for (const line of ok) console.log(`  ok    ${line}`);
for (const line of bad) console.log(`  FAIL  ${line}`);
console.log(`\n${ok.length} passed, ${bad.length} failed`);
fs.rmSync(out, { recursive: true, force: true });
process.exit(bad.length ? 1 : 0);
