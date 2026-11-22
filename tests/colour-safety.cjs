// Colours a map file brings are colours, never something the browser fetches (Codex's full review, part 4, 2026-11-22: a route type's stroke of
// url(…) was set as a CSS background in the rules, and the reader's browser asked the map author's server for it).
//
//   npm run test:colour-safety
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const root = path.join(__dirname, "..");
const out = fs.mkdtempSync(path.join(os.tmpdir(), "ttr-colour-"));
execFileSync(path.join(root, "node_modules", ".bin", "tsc"), ["app/map-storage.ts", "app/map-data.ts", "--outDir", out, "--module", "commonjs", "--target", "es2022", "--moduleResolution", "node", "--skipLibCheck", "--lib", "es2022,dom"], { cwd: root, stdio: "inherit" });
const storage = require(path.join(out, "map-storage.js"));
const data = require(path.join(out, "map-data.js"));
const ok = [], bad = [];
const check = (label, pass, detail = "") => { (pass ? ok : bad).push(`${label}${detail ? " — " + detail : ""}`); };
const clone = (v) => JSON.parse(JSON.stringify(v));

const map = clone(data.initialMap);
map.routeTypeStyles[0].stroke = "url(https://example.invalid/track.png)";
map.stopTypeStyles[0].fill = "image-set(url(https://example.invalid/a.png) 1x)";
map.stopTypeStyles[0].stroke = "red";
map.background = [{ id: "b", type: "area", points: [{ x: 1, y: 1 }, { x: 9, y: 1 }, { x: 5, y: 9 }], fill: "#a1b2c3", stroke: "var(--x, url(https://example.invalid/b.png))" }];
const { map: read, repairs } = storage.repairMap(map);
check("a route type's stroke of url(…) is no longer in the map", !/url\(/i.test(read.routeTypeStyles[0].stroke), read.routeTypeStyles[0].stroke);
check("nor a stop type's fill of image-set(…)", !/url\(|image-set/i.test(read.stopTypeStyles[0].fill), read.stopTypeStyles[0].fill);
check("nor a shape's stroke hiding a url in var(…)", !/url\(|var\(/i.test(read.background[0].stroke), read.background[0].stroke);
check("and the repair says fields were mended", repairs.some((r) => /mended/.test(r)), JSON.stringify(repairs));
check("real colours stay as they were: a hex value, a name", read.background[0].fill === "#a1b2c3" && read.stopTypeStyles[0].stroke === "red");
for (const colour of ["#fff", "#ffffffcc", "rgb(1, 2, 3)", "rgba(1,2,3,.5)", "hsl(120 50% 50%)", "transparent", "currentColor", "none"]) check(`${colour} is a colour`, data.isCssColour(colour));
for (const notColour of ["url(x)", "red url(x)", "expression(alert(1))", "var(--x)", "#ff00zz", "image-set(a)", "rgb(1,2,3) url(x)", "", "red;background:url(x)"]) check(`${JSON.stringify(notColour)} is not`, !data.isCssColour(notColour));

for (const line of ok) console.log(`  ok    ${line}`);
for (const line of bad) console.log(`  FAIL  ${line}`);
console.log(`\n${ok.length} passed, ${bad.length} failed`);
fs.rmSync(out, { recursive: true, force: true });
process.exit(bad.length ? 1 : 0);
