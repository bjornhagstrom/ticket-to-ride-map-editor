// What Codex's review of files and data found in 1.8.1 (2026-11-22, part 1 of the full review), one check per finding, written before the fixes.
// Finding 1 (a map-wide endGapMm left behind since 2026-09-29) was let go by the owner: no build since then could set it.
//
//   npm run test:codex-files
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const root = path.join(__dirname, "..");
const out = fs.mkdtempSync(path.join(os.tmpdir(), "ttr-codex-files-"));
execFileSync(path.join(root, "node_modules", ".bin", "tsc"), ["app/map-storage.ts", "app/map-data.ts", "app/board.ts", "app/map-version.ts", "app/csv-import.ts", "app/csv-export.ts",
  "--outDir", out, "--module", "commonjs", "--target", "es2022", "--moduleResolution", "node", "--skipLibCheck", "--lib", "es2022,dom"], { cwd: root, stdio: "inherit" });
const storage = require(path.join(out, "map-storage.js"));
const data = require(path.join(out, "map-data.js"));
const board = require(path.join(out, "board.js"));
const version = require(path.join(out, "map-version.js"));
const csvIn = require(path.join(out, "csv-import.js"));
const csvOut = require(path.join(out, "csv-export.js"));

const ok = [];
const bad = [];
const check = (label, pass, detail = "") => { (pass ? ok : bad).push(`${label}${detail ? " — " + detail : ""}`); };
const clone = (value) => JSON.parse(JSON.stringify(value));
const fresh = () => clone(data.initialMap);
const attempt = (fn) => { try { return { value: fn() }; } catch (error) { return { error: String(error) }; } };

// 2. A deck exported and read back keeps the designer's own point corrections.
{
  const map = fresh();
  const [a, b] = map.stops;
  map.tickets = [{ id: "t1", a: a.id, b: b.id, points: 7, adjust: 3, set: map.ticketSets[0].id }];
  const file = storage.buildTicketFile(map, [map.ticketSets[0].id]);
  const back = storage.normalizeTicketFile(clone(file), map);
  check("a ticket's own adjustment (adjust) comes back from a ticket file", back.tickets.length === 1 && back.tickets[0].adjust === 3 && back.tickets[0].points === 7, JSON.stringify(back.tickets));
}

// 3. A square board stood up can be laid down again, and its network file reads back.
{
  const map = fresh();
  const square = storage.applyBoard(map, { format: "board-2x2", profile: { panelMm: { width: 100, height: 100 } } });
  const before = clone(square.stops);
  const up = board.rotateMap(clone(square), "portrait");
  const down = board.rotateMap(clone(up), "landscape");
  check("a square board stood up lies down again when asked", up.orientation === "portrait" && down.orientation !== "portrait", `${up.orientation} then ${down.orientation}`);
  check("and its stops come back where they were", down.stops.every((s, i) => Math.abs(s.x - before[i].x) < 1e-6 && Math.abs(s.y - before[i].y) < 1e-6));
  const payload = storage.networkPayload(up);
  const read = attempt(() => storage.normalizeNetworkFile(clone({ ...payload, format: up.format, panelMm: up.panelMm, orientation: up.orientation }), board.boardOf(up)));
  check("a standing square board's network file reads back without an error", !read.error, read.error || "");
}

// 4. Fields a newer editor puts inside the background image are kept (file rule 3).
{
  const map = fresh();
  map.backgroundImage = { dataUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", naturalWidth: 1, naturalHeight: 1, x: 0, y: 0, width: 10, height: 10, credit: "A", crop: { top: 0, right: 0, bottom: 0, left: 0, unit: "px" } };
  const { map: repaired } = storage.repairMap(clone(map));
  check("a field inside the background image that this build does not know is kept", repaired.backgroundImage && repaired.backgroundImage.credit === "A", JSON.stringify(repaired.backgroundImage && Object.keys(repaired.backgroundImage)));
  check("and so is one inside its crop", repaired.backgroundImage && repaired.backgroundImage.crop && repaired.backgroundImage.crop.unit === "px");
}

// 5. A broken member of a style list is taken out, so exports do not throw on it.
{
  const map = fresh();
  map.routeTypeStyles = [null, ...map.routeTypeStyles];
  const { map: repaired, repairs } = storage.repairMap(clone(map));
  check("a style list holding null is mended: the null is taken out and the repair said", !repaired.routeTypeStyles.includes(null) && repairs.length > 0, JSON.stringify(repairs));
  const csv = attempt(() => csvOut.routesCsv(repaired));
  check("and the routes CSV of the mended map is written", !csv.error, csv.error || "");
}

// 6. A ticket file naming a stop two stops share is not attached to one of them at random.
{
  const map = fresh();
  map.stops = [{ ...map.stops[0], id: "s1", name: "A" }, { ...map.stops[1], id: "s2", name: "A" }, { ...map.stops[2], id: "s3", name: "B" }];
  const file = { kind: "tickets", map: "x", sets: [{ id: "d", label: "D" }], tickets: [{ id: "t", a: "gone", b: "s3", aName: "A", bName: "B", points: 5, set: "d" }] };
  const back = storage.normalizeTicketFile(file, map);
  check("a ticket whose stop is named by two stops is left out and counted, not attached to the last", back.tickets.length === 0 && back.dropped === 1, JSON.stringify(back));
}

// 7. A change in the middle of long rules gives the map a new fingerprint (and so a new version number).
{
  const one = fresh(), two = fresh();
  one.rules = `${"x".repeat(2300)}a${"y".repeat(2300)}`;
  two.rules = `${"x".repeat(2300)}b${"y".repeat(2300)}`;
  check("two maps whose long rules differ in the middle have different fingerprints", version.fingerprint(one) !== version.fingerprint(two));
}

// 8. A CSV round trip keeps a name that begins with an apostrophe and a formula sign, and one that begins with a tab.
{
  const names = ["'=Hill", "=Hill", "+44", "\t=1+1", "''@x"];
  const back = csvIn.parseCsv(csvOut.toCsv([["Name"], ...names.map((n) => [n])])).slice(1).map((row) => row[0]);
  check("names beginning with ', =, +, a tab or '' come back from a CSV as they were", JSON.stringify(back) === JSON.stringify(names), JSON.stringify(back));
  const tab = csvOut.toCsv([["\t=1+1"]]);
  check("and a cell beginning with a tab and a formula is guarded on export", tab.includes("'\t=1+1"), JSON.stringify(tab));
}

// 9. Laying out stops a CSV gave no place for stays quick on a large network.
{
  check("the layout of stops with no coordinates does a bounded amount of work however many stops there are", typeof csvIn.layoutSteps === "function" && csvIn.layoutSteps(400) * 400 * 400 <= 1.2e7 && csvIn.layoutSteps(50) >= 300, typeof csvIn.layoutSteps === "function" ? String(csvIn.layoutSteps(400)) : "no layoutSteps");
}

// 10. Unknown data nested deeper than any map is cut, so Undo history and the fingerprint work on the mended map.
{
  let deep = {};
  const top = deep;
  for (let i = 0; i < 20000; i += 1) { deep.n = {}; deep = deep.n; }
  const { map, repairs } = storage.repairMap({ ...fresh(), stops: [], routes: [], tickets: [], unknown: { future: top } });
  const history = attempt(() => storage.cloneForHistory(map));
  const print = attempt(() => version.fingerprint(map));
  check("a map with unknown data nested 20,000 deep is mended: history and the fingerprint work, and the repair is said", !history.error && !print.error && repairs.some((r) => /deep/i.test(r)), `${history.error || ""} ${print.error || ""} ${JSON.stringify(repairs)}`);
}

// 11. A CSV that is not UTF-8 is read in a guessed encoding, and the import says so.
{
  const bytes = Uint8Array.from([0x4e, 0x61, 0x6d, 0x65, 0x0a, 0x8a, 0x69, 0x62, 0x65, 0x6e, 0x69, 0x6b, 0x0a]);
  const read = typeof csvIn.decodeCsvFile === "function" ? csvIn.decodeCsvFile(bytes) : null;
  check("a file that is not UTF-8 says which encoding it was read in", read && /windows-1252|macintosh/.test(read.encoding), JSON.stringify(read));
  const imported = read && csvIn.readCsvImport([{ name: "stops.csv", text: `Name,X,Y\nA,1,1\n`, encoding: read.encoding }], fresh());
  check("and the import warns that a name may read wrong, with what to do", imported && imported.warnings.some((w) => /UTF-8/.test(w) && /stops\.csv/.test(w)), JSON.stringify(imported && imported.warnings));
}

// 12. A background picture whose bytes are not the picture its type says is left out, and the repair says so.
{
  const map = fresh();
  map.backgroundImage = { dataUrl: "data:image/png;base64,AAAA", naturalWidth: 10, naturalHeight: 10, x: 0, y: 0, width: 10, height: 10 };
  const { map: repaired, repairs } = storage.repairMap(clone(map));
  check("a background 'PNG' that is not a PNG is left out, and the repair says so", !repaired.backgroundImage && repairs.some((r) => /picture|image/i.test(r)), JSON.stringify(repairs));
  map.backgroundImage.dataUrl = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  check("a real PNG is kept", Boolean(storage.repairMap(clone(map)).map.backgroundImage));
  // fable, 2026-11-22: the type comes from the file's name, the decoder from its bytes, so a JPEG named .png is a picture the browser draws.
  map.backgroundImage.dataUrl = "data:image/png;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8U";
  check("a JPEG labelled PNG is kept", Boolean(storage.repairMap(clone(map)).map.backgroundImage));
  map.backgroundImage.dataUrl = "data:image/svg+xml;charset=utf-8," + encodeURIComponent("\ufeff<svg xmlns='http://www.w3.org/2000/svg'/>");
  check("an SVG that starts with a byte-order mark is kept", Boolean(storage.repairMap(clone(map)).map.backgroundImage));
  // Codex, 2026-11-22: an SVG after 50 spaces was dropped from a map that opened in 1.8.2, and the loss saved; a %-sequence cut at the end of
  // what is read must not count against a picture either; a "BMP" of hello and an XML file with no svg are no pictures.
  const svg = "<svg xmlns='http://www.w3.org/2000/svg' width='10' height='10'><rect width='10' height='10'/></svg>";
  map.backgroundImage.dataUrl = "data:image/svg+xml;base64," + Buffer.from(" ".repeat(50) + svg).toString("base64");
  check("an SVG after 50 spaces is kept", Boolean(storage.repairMap(clone(map)).map.backgroundImage));
  map.backgroundImage.dataUrl = "data:image/svg+xml;charset=utf-8," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg'><title>" + "å".repeat(3000) + "</title></svg>");
  check("a long SVG of letters written as %-sequences is kept", Boolean(storage.repairMap(clone(map)).map.backgroundImage));
  map.backgroundImage.dataUrl = "data:image/svg+xml;charset=utf-8," + encodeURIComponent("<!-- " + "x".repeat(5000) + " --><svg xmlns='http://www.w3.org/2000/svg'/>");
  check("an SVG whose element comes after a long comment is kept", Boolean(storage.repairMap(clone(map)).map.backgroundImage));
  // fable, 2026-11-22: a picture of a kind not listed under a listed name is drawn by the browser, so it is kept.
  map.backgroundImage.dataUrl = "data:image/jpeg;base64," + Buffer.from([0, 0, 0, 0x1c, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66, 0, 0, 0, 0]).toString("base64");
  check("an AVIF named .jpg is kept", Boolean(storage.repairMap(clone(map)).map.backgroundImage));
  map.backgroundImage.dataUrl = "data:image/png;base64," + Buffer.from([0, 0, 1, 0, 1, 0, 16, 16, 0, 0, 1, 0, 32, 0]).toString("base64");
  check("an icon named .png is kept", Boolean(storage.repairMap(clone(map)).map.backgroundImage));
  map.backgroundImage.dataUrl = "data:image/svg+xml;charset=utf-8," + encodeURIComponent("<svg:svg xmlns:svg='http://www.w3.org/2000/svg' width='10' height='10'/>");
  check("an SVG whose root has a prefix is kept", Boolean(storage.repairMap(clone(map)).map.backgroundImage));
  map.backgroundImage.dataUrl = "data:image/constructor;base64,AAAA";
  check("a type named after an object's own field is taken as it says, like any type not listed", Boolean(storage.repairMap(clone(map)).map.backgroundImage));
  map.backgroundImage.dataUrl = "data:image/bmp;base64," + Buffer.from("hello").toString("base64");
  check("a BMP whose bytes are hello is left out", !storage.repairMap(clone(map)).map.backgroundImage);
  map.backgroundImage.dataUrl = "data:image/svg+xml;charset=utf-8," + encodeURIComponent('<?xml version="1.0"?><book/>');
  check("an XML file with no svg in it is left out", !storage.repairMap(clone(map)).map.backgroundImage);
  const file = storage.normalizeBackgroundFile({ background: [], backgroundImage: { dataUrl: "data:image/png;base64,AAAA", naturalWidth: 1, naturalHeight: 1, x: 0, y: 0, width: 1, height: 1 } }, { width: 1000, height: 700 });
  check("a background file whose picture is not one says so to the editor", !file.backgroundImage && file.pictureLeftOut === true);
}

for (const line of ok) console.log(`  ok    ${line}`);
for (const line of bad) console.log(`  FAIL  ${line}`);
console.log(`\n${ok.length} passed, ${bad.length} failed`);
fs.rmSync(out, { recursive: true, force: true });
process.exit(bad.length ? 1 : 0);
