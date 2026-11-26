// What reading a spreadsheet back must do. Written before the import was built.
//
//   npm run test:csv-import
//
// Stops, routes and tickets come in as CSV: our own exports, the reference data's exports, or a
// list somebody typed into a spreadsheet. The rules: the kind of file is told from its header; names
// tie the files together; positions are kept when they fit the board, fitted to it when they do not,
// and worked out when there are none; anything that cannot be used is left out and said so.
// The official maps, when the private reference data is beside this repository, are the hard cases:
// Europe's lonely end stations, USA without a single position, Switzerland's countries.
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const root = path.join(__dirname, "..");
const out = fs.mkdtempSync(path.join(os.tmpdir(), "ttr-csv-import-"));
execFileSync("npx", ["tsc", "app/csv-import.ts", "app/csv-export.ts", "app/map-data.ts", "app/map-storage.ts",
  "--outDir", out, "--module", "commonjs", "--target", "es2022", "--moduleResolution", "node", "--skipLibCheck", "--lib", "es2022,dom"],
  { cwd: root, stdio: "inherit" });
const imp = require(path.join(out, "csv-import.js"));
const exp = require(path.join(out, "csv-export.js"));
const { initialMap, emptyMap, mapFormats } = require(path.join(out, "map-data.js"));
const { buildAdjacency, shortestPath } = require(path.join(out, "map-analysis.js"));

const ok = [];
const bad = [];
const check = (label, pass, detail = "") => { (pass ? ok : bad).push(`${label}${detail ? " — " + detail : ""}`); };

const board = mapFormats["board-2x3"];
const blank = JSON.parse(JSON.stringify(emptyMap));
const inBoard = (stop) => stop.x >= 0 && stop.x <= board.width && stop.y >= 0 && stop.y <= board.height;
const closest = (stops) => { let best = Infinity; for (let i = 0; i < stops.length; i++) for (let j = i + 1; j < stops.length; j++) best = Math.min(best, Math.hypot(stops[i].x - stops[j].x, stops[i].y - stops[j].y)); return best; };
const byName = (result, name) => result.stops.find((stop) => stop.name === name);
const neighbours = (result, name) => { const id = byName(result, name).id; return new Set(result.routes.filter((r) => r.a === id || r.b === id).map((r) => (r.a === id ? r.b : r.a))); };

// ---------------------------------------------------------------- reading the text
{
  const rows = imp.parseCsv('﻿Name;X;Y\r\n"Semi;colon";1;2\nPlain;3;4\n');
  check("a semicolon file, as Swedish Excel saves it, is read", rows.length === 3 && rows[1][0] === "Semi;colon" && rows[2][2] === "4", JSON.stringify(rows));
  const tabbed = imp.parseCsv("Name\tX\tY\nA\t1\t2\n");
  check("so is a tab-separated one", tabbed[1].join("|") === "A|1|2", JSON.stringify(tabbed));
  const quoted = imp.parseCsv('a,b\r\n"Line\nbreak","Say ""hi"""\r\n');
  check("quotes, doubled quotes and line breaks inside quotes survive", quoted[1][0] === "Line\nbreak" && quoted[1][1] === 'Say "hi"', JSON.stringify(quoted));
  check("empty lines at the end are not rows", imp.parseCsv("a,b\n1,2\n\n\n").length === 2);
  const defused = imp.parseCsv(exp.toCsv([["Name"], ["=SUM(A1)"], ["-x"]]));
  check("a cell our export defused with an apostrophe reads back as it was written", defused[1][0] === "=SUM(A1)" && defused[2][0] === "-x", JSON.stringify(defused));
}

// ---------------------------------------------------------------- å, ä and ö, however the file was saved
// Excel's plain "CSV" is not UTF-8: Windows-1252 on Windows, Mac Roman on older Macs. And the same å can
// be one character or an a with a ring added (macOS file names, some exports). All of them must read as
// the names a person typed, and match each other.
{
  const bytes = (codes) => new Uint8Array(codes);
  const text = "Name;X;Y\nMalmö;10;20\nÅhus;30;40\nBjärsjölagård;50;60\n";
  const utf8 = new TextEncoder().encode(text);
  check("UTF-8 reads as written", imp.decodeCsvBytes(utf8) === text);
  check("UTF-8 with a BOM reads as written, BOM and all for the parser to drop", imp.decodeCsvBytes(new Uint8Array([0xef, 0xbb, 0xbf, ...utf8])).replace(/^\uFEFF/, "") === text);
  const latin = { "ö": 0xf6, "Å": 0xc5, "ä": 0xe4, "å": 0xe5 };
  const win = bytes([...text].map((c) => latin[c] ?? c.charCodeAt(0)));
  check("Excel's CSV from Windows (Windows-1252) reads with å, ä and ö", imp.decodeCsvBytes(win) === text, JSON.stringify(imp.decodeCsvBytes(win).slice(0, 40)));
  const mac = { "ö": 0x9a, "Å": 0x81, "ä": 0x8a, "å": 0x8c };
  const roman = bytes([...text].map((c) => mac[c] ?? c.charCodeAt(0)));
  check("Excel's CSV from an older Mac (Mac Roman) reads with å, ä and ö", imp.decodeCsvBytes(roman) === text, JSON.stringify(imp.decodeCsvBytes(roman).slice(0, 40)));
  check("plain ASCII is left alone", imp.decodeCsvBytes(new TextEncoder().encode("Name,X\nA,1\n")) === "Name,X\nA,1\n");
  // One file with the composed å, the other with a + ring: they are the same stop.
  const nfd = imp.readCsvImport([
    { name: "s.csv", text: "Name,X,Y\nÅhus,100,100\nMalmö,300,300\n" },
    { name: "r.csv", text: "From,To,Length\n" + "Åhus".normalize("NFD") + "," + "Malmö".normalize("NFD") + ",3\n" },
  ], blank);
  check("a name with å written as a + ring finds the stop written with å, and is kept as å", nfd.routes.length === 1 && nfd.warnings.length === 0 && nfd.stops.every((s) => s.name === s.name.normalize("NFC")), nfd.warnings.join(" | "));
  const tickets = imp.readCsvImport([{ name: "t.csv", text: "From,To,Points\n" + "Westport".normalize("NFD") + ",Harbour,5\n" }], initialMap);
  check("and tickets alone find the map's stops the same way", tickets.tickets.length === 1);
}

// ---------------------------------------------------------------- telling the files apart
{
  const kind = (text) => imp.csvFileKind(imp.parseCsv(text));
  check("our stop export is a stop file", kind(exp.stopsCsv(initialMap)) === "stops");
  check("our route export is a route file", kind(exp.routesCsv(initialMap)) === "routes");
  check("our ticket export is a ticket file", kind(exp.ticketsCsv(initialMap, initialMap.ticketSets.map((s) => s.id))) === "tickets");
  check("our distance table is recognised, to be turned away", kind(exp.distancesCsv(initialMap)) === "distances");
  check("the reference data's headers are known too", kind("id,name,kind,x,y\n") === "stops" && kind("a,b,length,color,kind,tunnel,ferryLocomotives\n") === "routes" && kind("a,b,points,long\n") === "tickets");
  check("headers in any case, with a stray space", kind(" FROM ,to,LENGTH\n") === "routes" && kind("name , x, Y\n") === "stops");
  check("a file that is none of them is unknown", kind("foo,bar\n1,2\n") === "unknown");
  const refused = imp.readCsvImport([{ name: "d.csv", text: exp.distancesCsv(initialMap) }], blank);
  check("a distance table alone imports nothing, and says why", refused.stops.length === 0 && refused.routes.length === 0 && refused.tickets.length === 0 && refused.warnings.some((w) => /distance/i.test(w)), refused.warnings.join(" | "));
}

// ---------------------------------------------------------------- our own files, round trip
{
  const map = initialMap;
  const files = [
    { name: "stops.csv", text: exp.stopsCsv(map) },
    { name: "routes.csv", text: exp.routesCsv(map) },
    { name: "tickets.csv", text: exp.ticketsCsv(map, map.ticketSets.map((s) => s.id)) },
  ];
  // Back into a map with the same styles, as when a person exports, edits in a spreadsheet and imports.
  const back = imp.readCsvImport(files, map);
  const elsewhere = imp.readCsvImport(files, blank);
  check("into a map without the example's own route type, that route becomes a railway, and the import says so", elsewhere.routes.length === map.routes.length && elsewhere.warnings.some((w) => /Restricted/.test(w)), elsewhere.warnings.join(" | "));
  check("the example map comes back with every stop and route", back.stops.length === map.stops.length && back.routes.length === map.routes.length, `${back.stops.length} stops, ${back.routes.length} routes`);
  check("every stop where it was, to the rounding", map.stops.every((s) => { const b = byName(back, s.name); return b && Math.abs(b.x - s.x) <= .5 && Math.abs(b.y - s.y) <= .5; }));
  check("nothing was scaled or worked out", !back.scaled && back.placed.length === 0, JSON.stringify({ scaled: back.scaled, placed: back.placed }));
  check("a junction is a junction again", map.stops.every((s) => byName(back, s.name).type === s.type), map.stops.map((s) => `${s.type}/${byName(back, s.name).type}`).join(","));
  const sig = (data, r) => { const n = (id) => data.stops.find((s) => s.id === id).name; return [[n(r.a), n(r.b)].sort().join("~"), r.length, r.color, r.type, r.wagonStyle || "", (r.locomotiveSlots || []).length].join("|"); };
  const want = map.routes.map((r) => sig(map, r)).sort(), got = back.routes.map((r) => sig(back, r)).sort();
  check("every route with its length, colour, type, wagon style and locomotives, double routes as two", JSON.stringify(want) === JSON.stringify(got), want.filter((w, i) => w !== got[i]).slice(0, 3).join(" ; ") + " vs " + got.filter((g, i) => g !== want[i]).slice(0, 3).join(" ; "));
  check("every ticket, in a deck named after its own", back.tickets.length === map.tickets.length && back.sets.length === map.ticketSets.length && back.sets.every((s) => map.ticketSets.some((m) => s.label.startsWith(m.label))), back.sets.map((s) => s.label).join(" | "));
  const tsig = (data, t) => { const n = (id) => data.stops.find((s) => s.id === id).name; return `${[n(t.a), n(t.b)].sort().join("~")}|${t.points}|${t.long ? "L" : ""}`; };
  check("each with its stops, points and long flag", JSON.stringify(map.tickets.map((t) => tsig(map, t)).sort()) === JSON.stringify(back.tickets.map((t) => tsig(back, t)).sort()));
  check("and no warnings", back.warnings.length === 0, back.warnings.join(" | "));
  const all = new Set([...back.stops.map((s) => s.id), ...back.routes.map((r) => r.id), ...back.tickets.map((t) => t.id)]);
  check("every id is new and unique", all.size === back.stops.length + back.routes.length + back.tickets.length);
}

// ---------------------------------------------------------------- positions
{
  // Pixels from a scanned map: far outside the board. Fitted to it, the shape kept.
  const big = imp.readCsvImport([{ name: "s.csv", text: "Name,X,Y\nWest,0,1000\nEast,4000,1000\nNorth,2000,0\nSouth,2000,2000\n" }], blank);
  check("positions far outside the board are fitted to it, and the import says so", big.scaled && big.stops.every(inBoard), JSON.stringify(big.stops.map((s) => [s.x, s.y])));
  const w = byName(big, "West"), e = byName(big, "East"), n = byName(big, "North"), s = byName(big, "South");
  check("with the shape kept: twice as wide as tall stays so", Math.abs((e.x - w.x) / (s.y - n.y) - 2) < .01, `${e.x - w.x} by ${s.y - n.y}`);
  const geo = imp.readCsvImport([{ name: "s.csv", text: "Name,Lat,Lon\nMalmö,55.60,13.00\nYstad,55.43,13.82\nKristianstad,56.03,14.16\nHelsingborg,56.05,12.69\n" }], blank);
  check("latitude and longitude are read as a map: north up, east right", geo.stops.length === 4 && geo.stops.every(inBoard) && byName(geo, "Kristianstad").y < byName(geo, "Ystad").y && byName(geo, "Helsingborg").x < byName(geo, "Ystad").x, JSON.stringify(geo.stops.map((x) => [x.name, x.x, x.y])));

  // Routes alone, as a fan map's list would be: the stops are made from the names and laid out.
  const list = "From,To,Length\nA,B,3\nB,C,2\nC,D,4\nD,A,2\nA,C,5\nD,E,1\n";
  const routesOnly = imp.readCsvImport([{ name: "r.csv", text: list }], blank);
  check("a route list alone makes the stops from its names", routesOnly.stops.map((x) => x.name).sort().join("") === "ABCDE" && routesOnly.routes.length === 6);
  check("and lays them out on the board, apart, and says which", routesOnly.stops.every(inBoard) && closest(routesOnly.stops) >= 40 && routesOnly.placed.length === 5, `closest ${closest(routesOnly.stops).toFixed(0)}, placed ${routesOnly.placed.length}`);
  const again = imp.readCsvImport([{ name: "r.csv", text: list }], blank);
  check("the same file gives the same layout every time", JSON.stringify(again.stops.map((x) => [x.x, x.y])) === JSON.stringify(routesOnly.stops.map((x) => [x.x, x.y])));

  // One stop without a position among stops that have one goes between its neighbours.
  const partial = imp.readCsvImport([
    { name: "s.csv", text: "Name,X,Y\nLeft,200,300\nRight,600,300\nMiddle,,\n" },
    { name: "r.csv", text: "From,To,Length\nLeft,Middle,2\nMiddle,Right,2\n" },
  ], blank);
  const mid = byName(partial, "Middle");
  check("a stop without a position goes between its neighbours", mid && mid.x > 200 && mid.x < 600 && Math.abs(mid.y - 300) < 80 && partial.placed.join() === "Middle", JSON.stringify(mid));
}

// ---------------------------------------------------------------- what cannot be used
{
  const result = imp.readCsvImport([
    { name: "s.csv", text: "Name,X,Y\nAlpha,100,100\nBeta,300,100\nAlpha,500,500\n" },
    { name: "r.csv", text: "From,To,Length,Colour\nAlpha,Beta,2,Pink\nAlpha,Gamma,3,Red\nBeta,Alpha,0,Red\nAlpha,Beta,x,Red\n" },
  ], blank);
  check("a stop named twice is kept once, and said so", result.stops.filter((x) => x.name === "Alpha").length === 1 && result.warnings.some((w) => /Alpha/.test(w) && /twice|more than once/i.test(w)), result.warnings.join(" | "));
  check("a route to a stop the stop file does not have is left out, and said so", result.routes.length === 1 && result.warnings.some((w) => /Gamma/.test(w)), result.warnings.join(" | "));
  check("a route without a usable length is left out, and said so", result.warnings.some((w) => /length/i.test(w)));
  check("a colour the editor does not have becomes grey, and said so", result.routes[0].color === "neutral" && result.warnings.some((w) => /Pink/i.test(w)));
}

// ---------------------------------------------------------------- tickets for the map already open
{
  const map = initialMap;
  const tickets = exp.ticketsCsv(map, [map.ticketSets[0].id]) + "Main deck,Nowhere,Westport,5,,,\r\n";
  const result = imp.readCsvImport([{ name: "t.csv", text: tickets }], map);
  check("tickets alone are matched to the map's stops by name", result.stops.length === 0 && result.tickets.length === map.tickets.filter((t) => (t.set || map.ticketSets[0].id) === map.ticketSets[0].id).length && result.tickets.every((t) => map.stops.some((s) => s.id === t.a) && map.stops.some((s) => s.id === t.b)), `${result.tickets.length}`);
  check("and one naming a stop the map does not have is dropped, and counted", result.dropped === 1 && result.warnings.some((w) => /1 ticket/.test(w)), `${result.dropped} | ${result.warnings.join(" | ")}`);
  check("they arrive as a new deck, never into one that is there", result.sets.length === 1 && !map.ticketSets.some((s) => s.id === result.sets[0].id));
  check("the import says it is tickets only", result.network === false);
}

// ---------------------------------------------------------------- the templates a person can start from
// Three files, one per kind, with the columns the import reads and a few rows that together make a
// tiny map: imported as they are, they give a working board with no warnings. The column guide in
// docs/CSV.md names every column the templates have.
{
  check("there is a template for stops, routes and tickets", ["stops", "routes", "tickets"].every((kind) => typeof exp.csvTemplate(kind) === "string"));
  check("each template is read as the kind it is for", ["stops", "routes", "tickets"].every((kind) => imp.csvFileKind(imp.parseCsv(exp.csvTemplate(kind))) === kind));
  const fromTemplates = imp.readCsvImport(["stops", "routes", "tickets"].map((kind) => ({ name: `${kind}.csv`, text: exp.csvTemplate(kind) })), blank);
  check("imported as they are, the three make a small map with no warnings", fromTemplates.stops.length >= 4 && fromTemplates.routes.length >= 4 && fromTemplates.tickets.length >= 2 && fromTemplates.warnings.length === 0 && fromTemplates.placed.length === 0, `${fromTemplates.stops.length} stops, ${fromTemplates.routes.length} routes, ${fromTemplates.tickets.length} tickets | ${fromTemplates.warnings.join(" | ")}`);
  check("on the board whether it lies or stands", fromTemplates.stops.every((s) => inBoard(s) && s.x <= mapFormats["board-2x3"].height && s.y <= mapFormats["board-2x3"].height));
  const net = { ...blank, stops: fromTemplates.stops, routes: fromTemplates.routes };
  const adjacency = buildAdjacency(net);
  check("and every example ticket is worth its shortest path", fromTemplates.tickets.every((t) => shortestPath(adjacency, t.a, t.b)?.distance === t.points));
  check("the examples show the harder cases: a double route, a tunnel, a locomotive, a boat, a junction and a long-deck ticket",
    fromTemplates.routes.some((r, i) => fromTemplates.routes.some((o, j) => i !== j && [r.a, r.b].sort().join() === [o.a, o.b].sort().join()))
    && fromTemplates.routes.some((r) => r.wagonStyle === "tunnel") && fromTemplates.routes.some((r) => (r.locomotiveSlots || []).length > 0)
    && fromTemplates.routes.some((r) => r.type === "boat") && fromTemplates.stops.some((s) => s.type === "junction") && fromTemplates.tickets.some((t) => t.long));
  const guide = fs.readFileSync(path.join(root, "docs", "CSV.md"), "utf8");
  const columns = ["stops", "routes", "tickets"].flatMap((kind) => imp.parseCsv(exp.csvTemplate(kind))[0].map((name) => [kind, name]));
  check("the column guide names every column the templates have", columns.every(([, name]) => guide.includes(`\`${name}\``)), columns.filter(([, name]) => !guide.includes(`\`${name}\``)).map((c) => c.join(":")).join(", "));
  check("and every colour the editor knows by name", Object.values(require(path.join(out, "map-data.js")).colorLabels).every((label) => guide.includes(label)));
}

// ---------------------------------------------------------------- the official maps, when the private data is here
const reference = process.env.TTR_REFERENCE_DATA ? path.join(path.dirname(process.env.TTR_REFERENCE_DATA), "export") : path.join(root, "..", "ttr-reference-data", "export");
if (!fs.existsSync(path.join(reference, "europe", "routes.csv"))) {
  console.log(`Reference exports not found at ${reference}: the checks on the official maps are skipped.`);
} else {
  const read = (map, kinds = ["stops", "routes", "tickets"]) => imp.readCsvImport(kinds.map((k) => ({ name: `${k}.csv`, text: fs.readFileSync(path.join(reference, map, `${k}.csv`), "utf8") })), blank);
  const rows = (map, kind) => imp.parseCsv(fs.readFileSync(path.join(reference, map, `${kind}.csv`), "utf8")).length - 1;

  const europe = read("europe");
  const refStops = imp.parseCsv(fs.readFileSync(path.join(reference, "europe", "stops.csv"), "utf8")).slice(1);
  check("Europe: every stop, route and ticket", europe.stops.length === rows("europe", "stops") && europe.routes.length === rows("europe", "routes") && europe.tickets.length === rows("europe", "tickets"), `${europe.stops.length} stops, ${europe.routes.length} routes, ${europe.tickets.length} tickets`);
  check("Europe: on the board as drawn, nothing moved or worked out", !europe.scaled && europe.placed.length === 0 && refStops.every((r) => byName(europe, r[1]) && byName(europe, r[1]).x === Number(r[7]) && byName(europe, r[1]).y === Number(r[8])));
  // The end stations at the edge (Edinburgh behind its double route to London, Cadiz and Lisboa in
  // their corner) are where a careless import loses a route; every stop keeps all its neighbours.
  const refPairs = imp.parseCsv(fs.readFileSync(path.join(reference, "europe", "routes.csv"), "utf8")).slice(1);
  const refNeighbours = (name) => new Set(refPairs.filter((r) => r[0] === name || r[1] === name).map((r) => (r[0] === name ? r[1] : r[0]))).size;
  check("Europe: every stop keeps every neighbour, the lonely end stations too", europe.stops.every((s) => neighbours(europe, s.name).size === refNeighbours(s.name)) && neighbours(europe, "Edinburgh").size === 1 && neighbours(europe, "Cadiz").size === 2, ["Edinburgh", "Cadiz", "Lisboa"].map((n) => `${n} ${neighbours(europe, n).size}/${refNeighbours(n)}`).join(", "));
  check("Europe: Edinburgh–London is still a double route", europe.routes.filter((r) => [r.a, r.b].sort().join() === [byName(europe, "Edinburgh").id, byName(europe, "London").id].sort().join()).length === 2);
  const refRoutes = imp.parseCsv(fs.readFileSync(path.join(reference, "europe", "routes.csv"), "utf8")).slice(1);
  check("Europe: every tunnel, and every ferry locomotive", europe.routes.filter((r) => r.wagonStyle === "tunnel").length === refRoutes.filter((r) => r[5] === "True").length && europe.routes.reduce((s, r) => s + (r.locomotiveSlots || []).length, 0) === refRoutes.reduce((s, r) => s + Number(r[6] || 0), 0));
  check("Europe: no warnings", europe.warnings.length === 0, europe.warnings.join(" | "));
  const adjacency = buildAdjacency({ ...blank, stops: europe.stops, routes: europe.routes });
  const exact = europe.tickets.filter((t) => shortestPath(adjacency, t.a, t.b)?.distance === t.points).length;
  check("Europe: the tickets are worth their shortest path on the imported board, as on the real one", exact >= europe.tickets.length - 3, `${exact} of ${europe.tickets.length}`);

  const usa = read("usa", ["stops", "routes"]);
  check("USA, without one position: every stop laid out on the board, apart", usa.stops.length === rows("usa", "stops") && usa.placed.length === usa.stops.length && usa.stops.every(inBoard) && closest(usa.stops) >= 25, `${usa.placed.length} placed, closest ${closest(usa.stops).toFixed(0)}`);
  const ny = byName(usa, "New York"), la = byName(usa, "Los Angeles");
  check("USA: the layout follows the routes: New York and Los Angeles end up far apart", ny && la && Math.hypot(ny.x - la.x, ny.y - la.y) > board.width / 3, ny && la ? `${Math.hypot(ny.x - la.x, ny.y - la.y).toFixed(0)}` : "missing");

  const swiss = read("switzerland", ["stops", "routes"]);
  check("Switzerland: the countries, with no place and no route, are kept as stops and said so", swiss.stops.length === rows("switzerland", "stops") && swiss.placed.length === 4 && swiss.stops.every(inBoard) && swiss.warnings.some((w) => /4 stops/.test(w)), `${swiss.placed.join(", ")} | ${swiss.warnings.join(" | ")}`);

  const lights = read("northernlights", ["stops", "routes"]);
  const waypoints = imp.parseCsv(fs.readFileSync(path.join(reference, "northernlights", "stops.csv"), "utf8")).filter((r) => r[2] === "waypoint").length;
  check("Northern Lights: a waypoint arrives as a junction", waypoints > 0 && lights.stops.filter((s) => s.type === "junction").length === waypoints, `${waypoints} waypoints`);
}

// A file of stops alone, or of routes alone, takes the place of only what it holds (the owner, 2026-11-24: routes first and then stops lost the
// routes; the other way round worked). Stops alone keep the map's routes between stops the file has; routes alone keep the map's stops.
{
  const clone = (m) => JSON.parse(JSON.stringify(m));
  const apply = (map, result) => ({ ...map, ...(result.network ? { stops: result.stops, routes: result.routes } : {}) });
  const map = clone(initialMap);
  const moved = "Name,Type,X,Y\n" + map.stops.map((st) => `${st.name},,${Math.round(st.x) + 10},${Math.round(st.y) + 10}`).join("\n") + "\n";
  const onlyStops = imp.readCsvImport([{ name: "stops.csv", text: moved }], clone(map));
  const byName = new Map(onlyStops.stops.map((st) => [st.name, st]));
  const oldName = new Map(map.stops.map((st) => [st.id, st.name]));
  const same = map.routes.every((r) => onlyStops.routes.some((n) => n.length === r.length && n.color === r.color && ((n.a === byName.get(oldName.get(r.a))?.id && n.b === byName.get(oldName.get(r.b))?.id) || (n.b === byName.get(oldName.get(r.a))?.id && n.a === byName.get(oldName.get(r.b))?.id))));
  check("a file of stops alone keeps every route of the map, now between the stops of the file", onlyStops.part === "stops" && onlyStops.routes.length === map.routes.length && same && onlyStops.keptRoutes === map.routes.length, `${onlyStops.routes.length} of ${map.routes.length}, part ${onlyStops.part}`);
  check("and the stops stand where the file says", onlyStops.stops.every((st) => { const was = map.stops.find((o) => o.name === st.name); return Math.abs(st.x - (Math.round(was.x) + 10)) < 0.01; }));
  const lost = map.stops[0];
  const fewer = "Name,Type,X,Y\n" + map.stops.slice(1).map((st) => `${st.name},,${Math.round(st.x)},${Math.round(st.y)}`).join("\n") + "\n";
  const without = imp.readCsvImport([{ name: "stops.csv", text: fewer }], clone(map));
  const atLost = map.routes.filter((r) => r.a === lost.id || r.b === lost.id).length;
  check("a route of the map to a stop the file leaves out is left out, counted and said", atLost > 0 && without.routes.length === map.routes.length - atLost && without.droppedRoutes === atLost && without.warnings.some((w) => /route/.test(w) && w.includes(String(atLost)) || /route/.test(w) && /left out/.test(w)), `${atLost} at ${lost.name}; ${without.warnings.join(" | ")}`);

  // The owner's case: routes first, on an empty map, then the stops.
  let fresh = clone(emptyMap);
  const routesFirst = imp.readCsvImport([{ name: "routes.csv", text: "From,To,Length,Colour\nAlpha,Beta,2,Red\nBeta,Gamma,3,Blue\nAlpha,Beta,2,Green\n" }], fresh);
  fresh = apply(fresh, routesFirst);
  const thenStops = imp.readCsvImport([{ name: "stops.csv", text: "Name,Type,X,Y\nAlpha,Regular,200,200\nBeta,Regular,300,200\nGamma,Regular,440,240\n" }], fresh);
  fresh = apply(fresh, thenStops);
  const at = (name) => fresh.stops.find((st) => st.name === name);
  check("routes first and then stops: the three routes stay, and the stops stand where the stop file says", fresh.routes.length === 3 && at("Gamma") && at("Gamma").x === 440 && at("Alpha").y === 200 && fresh.routes.every((r) => fresh.stops.some((st) => st.id === r.a) && fresh.stops.some((st) => st.id === r.b)), `${fresh.routes.length} routes`);
  // And the other way round, as before.
  let other = clone(emptyMap);
  other = apply(other, imp.readCsvImport([{ name: "stops.csv", text: "Name,Type,X,Y\nAlpha,Regular,200,200\nBeta,Regular,300,200\nGamma,Regular,440,240\n" }], other));
  other = apply(other, imp.readCsvImport([{ name: "routes.csv", text: "From,To,Length,Colour\nAlpha,Beta,2,Red\nBeta,Gamma,3,Blue\nAlpha,Beta,2,Green\n" }], other));
  check("stops first and then routes ends the same: three routes, the stops where the file put them", other.routes.length === 3 && other.stops.find((st) => st.name === "Gamma").x === 440 && other.stops.length === 3);

  // Routes alone keep the stops of the map that no route names.
  const lonely = clone(map);
  const routesOnly = imp.readCsvImport([{ name: "routes.csv", text: `From,To,Length,Colour\n${map.stops[0].name},${map.stops[1].name},2,Red\n` }], lonely);
  check("a file of routes alone keeps every stop of the map, those it names and those it does not, where they were", routesOnly.part === "routes" && routesOnly.stops.length === map.stops.length && map.stops.every((st) => routesOnly.stops.some((n) => n.name === st.name && n.x === st.x && n.y === st.y)), `${routesOnly.stops.length} of ${map.stops.length}, part ${routesOnly.part}`);
  check("and it replaces the routes: the one route of the file", routesOnly.routes.length === 1);
  // Two stops of the map with one name (the review of 1.9.0): a routes file naming the first, with or without its id, keeps the second as well.
  const twins = clone(map); twins.stops.push({ ...clone(map.stops[0]), id: "twin-of-first", x: 50, y: 50 });
  for (const withIds of [false, true]) {
    const text = withIds ? `From,From id,To,To id,Length,Colour\n${map.stops[0].name},${map.stops[0].id},${map.stops[1].name},${map.stops[1].id},2,Red\n` : `From,To,Length,Colour\n${map.stops[0].name},${map.stops[1].name},2,Red\n`;
    const kept = imp.readCsvImport([{ name: "routes.csv", text }], clone(twins));
    check(`routes alone ${withIds ? "with ids" : "by name"}: two stops of the map with one name are both kept`, kept.stops.length === twins.stops.length && kept.stops.some((st) => st.id === "twin-of-first"), `${kept.stops.length} of ${twins.stops.length}`);
  }
  // A stop of the file with a map stop's id is that stop, renamed or not: the id decides, as the docs say.
  const renamed = "Name,Id,Type,X,Y\n" + map.stops.map((st, i) => `${i === 0 ? "Renamed Port" : st.name},${st.id},,${Math.round(st.x)},${Math.round(st.y)}`).join("\n") + "\n";
  const byIdFirst = imp.readCsvImport([{ name: "stops.csv", text: renamed }], clone(map));
  const firstId = byIdFirst.stops.find((st) => st.name === "Renamed Port")?.id;
  check("stops alone: a route of the map follows its stop by id when the file renames it", byIdFirst.routes.length === map.routes.length && byIdFirst.routes.filter((r) => r.a === firstId || r.b === firstId).length === map.routes.filter((r) => r.a === map.stops[0].id || r.b === map.stops[0].id).length, `${byIdFirst.routes.length} routes`);
  const both = imp.readCsvImport([{ name: "stops.csv", text: moved }, { name: "routes.csv", text: `From,To,Length,Colour\n${map.stops[0].name},${map.stops[1].name},2,Red\n` }], clone(map));
  check("stops and routes together replace the network as before: only the routes of the file", both.part === "both" && both.routes.length === 1 && both.stops.length === map.stops.length && !both.keptRoutes);
}

// After an import the editor asks whether to turn the board when the stops would have clearly more room on it turned (the owner, 2026-11-24, both
// ways): stops made for a standing board read onto a lying one, a tall land by latitude and longitude, and a wide map read onto a standing board.
{
  const lying = JSON.parse(JSON.stringify(emptyMap)), standing = { ...JSON.parse(JSON.stringify(emptyMap)), orientation: "portrait" };
  const files = (text) => [{ name: "stops.csv", text }, { name: "routes.csv", text: "From,To,Length,Colour\nA,B,2,Red\nB,C,2,Blue\nC,D,2,Green\nD,E,2,Black\n" }];
  const tall = files("Name,Type,X,Y\nA,Regular,100,80\nB,Regular,300,300\nC,Regular,500,550\nD,Regular,400,800\nE,Regular,600,1040\n");
  const read = imp.readCsvImport(tall, lying);
  const offer = imp.orientationOffer(tall, lying, read);
  check("stops made for a standing board, read onto a lying one: the editor offers to stand it up", offer && offer.to === "portrait", JSON.stringify(offer && { to: offer.to, gain: offer.gain }));
  check("and on the standing board the stops stand exactly where the file says", offer && offer.result.stops.find((st) => st.name === "E").x === 600 && offer.result.stops.find((st) => st.name === "E").y === 1040 && !offer.result.scaled);
  check("the same file read onto a standing board: nothing to offer", imp.orientationOffer(tall, standing, imp.readCsvImport(tall, standing)) === null);
  const wide = files("Name,Type,X,Y\nA,Regular,60,100\nB,Regular,300,300\nC,Regular,560,200\nD,Regular,800,500\nE,Regular,1040,650\n");
  const wideOffer = imp.orientationOffer(wide, standing, imp.readCsvImport(wide, standing));
  check("and the other way: a wide map read onto a standing board offers to lay it down", wideOffer && wideOffer.to === "landscape", JSON.stringify(wideOffer && { to: wideOffer.to, gain: wideOffer.gain }));
  check("a map that fits the board as it is: nothing to offer", imp.orientationOffer(wide, lying, imp.readCsvImport(wide, lying)) === null);
  const sweden = files("Name,Type,Lat,Lon\nA,Regular,55.6,13.0\nB,Regular,57.7,12.0\nC,Regular,59.3,18.1\nD,Regular,63.8,20.3\nE,Regular,67.9,20.2\n");
  const geo = imp.orientationOffer(sweden, lying, imp.readCsvImport(sweden, lying));
  check("a tall land by latitude and longitude on a lying board: the editor offers to stand it up", geo && geo.to === "portrait" && geo.gain >= 1.2, JSON.stringify(geo && { to: geo.to, gain: geo.gain }));
  const routesOnly = [{ name: "routes.csv", text: "From,To,Length,Colour\nA,B,2,Red\nB,C,2,Blue\nC,D,2,Green\n" }];
  check("routes alone, laid out from the routes: nothing to offer", imp.orientationOffer(routesOnly, lying, imp.readCsvImport(routesOnly, lying)) === null);
  // Routes alone over a map whose stops stand where they are (none laid out): still nothing, because routes alone move no stop.
  const placedMap = { ...JSON.parse(JSON.stringify(emptyMap)), stops: ["A", "B", "C", "D"].map((n, i) => ({ id: n, name: n, type: "city", x: 100 + i * 150, y: 100 + i * 150 })) };
  const routesOver = imp.readCsvImport(routesOnly, placedMap);
  check("routes alone over stops that are all placed: nothing to offer, as routes alone move no stop", routesOver.placed.length === 0 && imp.orientationOffer(routesOnly, placedMap, routesOver) === null);
}

// Codex on 1.9.0: a stop file alone, giving two stops their very places and leaving a third without one, lost the bend of the route between the two.
{
  const bent = { ...JSON.parse(JSON.stringify(emptyMap)), stops: [{ id: "a", name: "A", type: "city", x: 200, y: 200 }, { id: "b", name: "B", type: "city", x: 400, y: 200 }, { id: "c", name: "C", type: "city", x: 600, y: 300 }],
    routes: [{ id: "ab", a: "a", b: "b", length: 3, type: "city", color: "red", points: [{ x: 300, y: 150 }] }, { id: "bc", a: "b", b: "c", length: 3, type: "city", color: "blue", points: [{ x: 500, y: 320 }] }] };
  const kept = imp.readCsvImport([{ name: "stops.csv", text: "Name,X,Y\nA,200,200\nB,400,200\nC,,\n" }], bent);
  const ab = kept.routes.find((r) => r.id === "ab"), bc = kept.routes.find((r) => r.id === "bc");
  check("stops alone: a route of the map whose stops stand where they stood keeps its bend, though another stop was laid out", ab && JSON.stringify(ab.points) === JSON.stringify([{ x: 300, y: 150 }]), JSON.stringify(ab && ab.points));
  check("and a route whose stop moved loses its bend, and it is said", bc && !bc.points && kept.warnings.some((w) => /lost its bends/.test(w)), kept.warnings.join(" | "));
}
// Two stops are enough for an offer to turn the board (Codex on 1.9.0).
{
  const two = [{ name: "stops.csv", text: "Name,Type,X,Y\nA,Regular,100,50\nB,Regular,100,1050\n" }];
  const lyingMap = JSON.parse(JSON.stringify(emptyMap));
  const offer2 = imp.orientationOffer(two, lyingMap, imp.readCsvImport(two, lyingMap));
  check("two stops made for a standing board, read onto a lying one: the offer to stand it up comes", offer2 && offer2.to === "portrait", JSON.stringify(offer2 && offer2.gain));
}

// The review of 1.9.0: branches with no check. (a) A route of the map whose two stops become one stop of the file is left out and said as such.
// (b) A map stop whose name the file has twice, under other ids, is not guessed at: its routes are left out. (c) A routes file of another network,
// read over a map with stops, lays its new stops out among themselves, not in a row along the top.
{
  const two = { ...JSON.parse(JSON.stringify(emptyMap)), stops: [{ id: "id1", name: "A", type: "city", x: 200, y: 200 }, { id: "id2", name: "B", type: "city", x: 400, y: 200 }, { id: "id3", name: "C", type: "city", x: 600, y: 200 }],
    routes: [{ id: "ab", a: "id1", b: "id2", length: 3, type: "city", color: "red" }, { id: "bc", a: "id2", b: "id3", length: 3, type: "city", color: "red" }] };
  const joined = imp.readCsvImport([{ name: "stops.csv", text: "Id,Name,X,Y\nid1,B,200,200\nid3,C,600,200\n" }], JSON.parse(JSON.stringify(two)));
  check("a route of the map whose two stops are one stop in the file is left out, and said as such", !joined.routes.some((r) => r.id === "ab") && joined.warnings.some((w) => /two stops that are one in the stop file/.test(w)), joined.warnings.join(" | "));
  const twice = imp.readCsvImport([{ name: "stops.csv", text: "Id,Name,X,Y\nx1,B,300,200\nx2,B,350,250\nid3,C,600,200\nid1,A,200,200\n" }], JSON.parse(JSON.stringify(two)));
  check("a map stop whose name the file has twice, under other ids, is not guessed at: its routes are left out and said", !twice.routes.some((r) => r.id === "ab" || r.id === "bc") && twice.droppedRoutes === 2, `${twice.routes.length} routes, ${twice.droppedRoutes} dropped`);
  const other = imp.readCsvImport([{ name: "routes.csv", text: "From,To,Length,Colour\nNorth,Middle,3,Red\nMiddle,South,3,Blue\nSouth,East,2,Green\nEast,North,4,Black\n" }], JSON.parse(JSON.stringify(initialMap)));
  const fresh = other.stops.filter((st) => ["North", "Middle", "South", "East"].includes(st.name));
  check("a routes file of another network over a map with stops lays its new stops out among themselves, not in a row along the top", fresh.length === 4 && new Set(fresh.map((st) => Math.round(st.y))).size > 1 && fresh.some((st) => st.y > 120), JSON.stringify(fresh.map((st) => [st.name, Math.round(st.x), Math.round(st.y)])));
}

// Codex, second look at 1.9.0: an empty route file chosen with a stop file cleared every route; and a stop moved by a hair kept its bends.
{
  const m = JSON.parse(JSON.stringify(initialMap));
  const stopsText = "Name,X,Y\n" + m.stops.map((st) => `${st.name},${st.x},${st.y}`).join("\n") + "\n";
  const pair = imp.readCsvImport([{ name: "stops.csv", text: stopsText }, { name: "routes.csv", text: "From,To,Length\n" }], JSON.parse(JSON.stringify(m)));
  check("a stop file with an empty route file: the map's routes are kept, and it is said", pair.part === "stops" && pair.routes.length === m.routes.length && pair.warnings.some((w) => /route file has no route in it/.test(w)), `${pair.part}, ${pair.routes.length} of ${m.routes.length}`);
  const bent = { ...JSON.parse(JSON.stringify(emptyMap)), stops: [{ id: "a", name: "A", type: "city", x: 100, y: 200 }, { id: "b", name: "B", type: "city", x: 400, y: 200 }], routes: [{ id: "ab", a: "a", b: "b", length: 3, type: "city", color: "red", points: [{ x: 250, y: 150 }] }] };
  const hair = imp.readCsvImport([{ name: "stops.csv", text: "Name,X,Y\nA,100.005,200\nB,400,200\n" }], bent);
  check("a stop moved by a hair is a stop that moved: the route loses its bends, and it is said", !hair.routes[0].points && hair.warnings.some((w) => /lost its bends/.test(w)));
}

// Codex, third look at 1.9.0: an empty route file chosen with a ticket file cleared every route; and turning the board for an import went ahead
// over a map whose stops had moved since, under the same ids.
{
  const m = JSON.parse(JSON.stringify(initialMap));
  const [s1, s2] = m.stops;
  const withTicket = imp.readCsvImport([{ name: "routes.csv", text: "From,To,Length\n" }, { name: "tickets.csv", text: `From,To,Points\n${s1.name},${s2.name},7\n` }], JSON.parse(JSON.stringify(m)));
  check("an empty route file with a ticket file: the network is left as it is and the ticket comes in on the map's own stops", withTicket.network === false && withTicket.part === "none" && withTicket.tickets.length === 1 && withTicket.tickets[0].a === s1.id && withTicket.tickets[0].b === s2.id && withTicket.warnings.some((w) => /route file has no route in it/.test(w)), `${withTicket.part}, network ${withTicket.network}, ${withTicket.tickets.length} tickets`);
  const alone = imp.readCsvImport([{ name: "routes.csv", text: "From,To,Length\nA,B,0\n" }], JSON.parse(JSON.stringify(m)));
  check("a route file alone that reads no route reads nothing: no network, no stops, no tickets", alone.network === false && alone.stops.length === 0 && alone.routes.length === 0 && alone.tickets.length === 0, `${alone.part}, ${alone.stops.length} stops`);
  const base = imp.readCsvImport([{ name: "stops.csv", text: "Name,X,Y\nA,100,200\nB,400,200\n" }, { name: "routes.csv", text: "From,To,Length\nA,B,3\n" }], JSON.parse(JSON.stringify(emptyMap)));
  const same = { stops: base.stops.map((st) => ({ ...st })), routes: base.routes.map((r) => ({ ...r })) };
  check("the map an import made is that import's, copied or not", imp.madeByImport(same, base));
  check("a stop moved since, under the same id and name, makes it another map", !imp.madeByImport({ ...same, stops: same.stops.map((st, i) => (i === 0 ? { ...st, x: st.x + 1 } : st)) }, base));
  check("so does a route changed since, under the same id and length", !imp.madeByImport({ ...same, routes: same.routes.map((r) => ({ ...r, points: [{ x: 250, y: 150 }] })) }, base) && !imp.madeByImport({ ...same, routes: same.routes.map((r) => ({ ...r, b: r.a })) }, base));
}

for (const line of ok) console.log(`  ok    ${line}`);
for (const line of bad) console.log(`  FAIL  ${line}`);
console.log(`\n${ok.length} passed, ${bad.length} failed`);
fs.rmSync(out, { recursive: true, force: true });
process.exit(bad.length ? 1 : 0);
