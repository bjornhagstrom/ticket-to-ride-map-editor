// The visits on the About page (the owner's wish, 2026-11-21): reading the server's stats.csv, and the weeks drawn from it. Written before the code.
//
//   npm run test:visit-stats
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const root = path.join(__dirname, "..");
const out = fs.mkdtempSync(path.join(os.tmpdir(), "ttr-visit-stats-"));
execFileSync(path.join(root, "node_modules", ".bin", "tsc"), ["app/visit-stats-data.ts", "--outDir", out, "--module", "commonjs", "--target", "es2022", "--moduleResolution", "node", "--skipLibCheck", "--lib", "es2022,dom"], { cwd: root, stdio: "inherit" });
const v = require(path.join(out, "visit-stats-data.js"));

const ok = [];
const bad = [];
const check = (label, pass, detail = "") => { (pass ? ok : bad).push(`${label}${detail ? " — " + detail : ""}`); };

const csv = [
  "date,page_loads,visitors,from_youtube,from_bgg,from_github",
  "2026-11-16,10,7,0,3,0",
  "2026-11-15,1,1,0,1,0",
  "2026-11-17,14,14,0,0,0",
  "2026-11-23,5,4,1,0,2",
].join("\n");
const days = v.parseVisitStats(csv);
check("the days are read, oldest first", days.length === 4 && days[0].date === "2026-11-15" && days[3].date === "2026-11-23", JSON.stringify(days.map((d) => d.date)));
check("with their counts", days[1].loads === 10 && days[1].visitors === 7 && days[1].bgg === 3 && days[3].youtube === 1 && days[3].github === 2);
check("a line ending in a carriage return (a file from Windows) reads the same", v.parseVisitStats(csv.replace(/\n/g, "\r\n")).length === 4);
check("a file without the header is no statistics: an error page, an empty file, nothing", v.parseVisitStats("<!doctype html><html>404</html>").length === 0 && v.parseVisitStats("").length === 0 && v.parseVisitStats("2026-11-16,10,7,0,3,0").length === 0);
const odd = v.parseVisitStats([
  "date,page_loads,visitors,from_youtube,from_bgg,from_github",
  "2026-11-16,10,7,0,3,0",
  "yesterday,1,1,0,0,0",
  "2026-11-17,-1,1,0,0,0",
  "2026-11-18,1.5,1,0,0,0",
  "2026-11-19,3,9,0,0,0",
  "2026-11-20,4,4,0,0",
  "2026-11-21,4,4,0,0,0,7",
  "2026-11-22,x,4,0,0,0",
  "2026-11-23,99999999,4,0,0,0",
  "2026-13-01,1,1,0,0,0",
  "0000-00-00,1,1,0,0,0",
  "2026-02-30,1,1,0,0,0",
  "",
].join("\n"));
check("a line that is not a date and five whole counts (or has more visitors than loads) is left out, and the rest kept", odd.length === 1 && odd[0].date === "2026-11-16", JSON.stringify(odd.map((d) => d.date)));
check("a date that is not in the calendar (month 13, day 0, 30 February) is left out, so nothing after it can fail on it", !odd.some((d) => /-13-|0000|02-30/.test(d.date)) && (() => { try { v.lastDays(odd, 30); v.visitWeeks(odd); return true; } catch { return false; } })());
check("a day written twice is read once, the later line", v.parseVisitStats(csv + "\n2026-11-16,12,8,0,3,0").find((d) => d.date === "2026-11-16").loads === 12);

check("a week starts on Monday", v.mondayOf("2026-11-16") === "2026-11-16" && v.mondayOf("2026-11-22") === "2026-11-16" && v.mondayOf("2026-11-15") === "2026-11-09" && v.mondayOf("2026-11-23") === "2026-11-23");
check("and across the turn of a month and a year", v.mondayOf("2026-11-01") === "2026-10-26" && v.mondayOf("2027-01-01") === "2026-12-28");
const weeks = v.visitWeeks(days);
check("the days add up week by week, oldest week first", weeks.length === 3 && weeks[0].monday === "2026-11-09" && weeks[1].monday === "2026-11-16" && weeks[1].visitors === 21 && weeks[1].loads === 24 && weeks[1].bgg === 3 && weeks[1].days === 2, JSON.stringify(weeks));
check("a week knows how many of its days the file has", weeks[0].days === 1 && weeks[2].days === 1);
check("no days, no weeks", v.visitWeeks([]).length === 0);

const last = v.lastDays(days, 7);
check("the last seven days are counted back from the newest day in the file", last.length === 2 && last[0].date === "2026-11-17" && last[1].date === "2026-11-23", JSON.stringify(last.map((d) => d.date)));
check("thirty days take them all here", v.lastDays(days, 30).length === 4 && v.lastDays([], 30).length === 0);
// A file far larger than years of days (the server writes one line a day) is not read at all, so nothing is done for every line of it (Codex's review of 1.8.0).
const huge = "date,page_loads,visitors,from_youtube,from_bgg,from_github\n" + Array.from({ length: 12000 }, (_, i) => `${new Date(Date.UTC(1990, 0, 1 + i)).toISOString().slice(0, 10)},2,1,0,0,0`).join("\n");
check("a file of more than 200 kB is not read: nothing is shown", huge.length > 200000 && v.parseVisitStats(huge).length === 0, String(huge.length));
// Codex, 2026-11-22: the size is counted in bytes as they come, also when the answer gives no length.
const wide = "date,page_loads,visitors,from_youtube,from_bgg,from_github\n2026-11-20,3,2,0,0,0\n# " + "€".repeat(90000) + "\n";
const pending = [
  v.readCappedText(new Response(wide), 200000).then((text) => check("an answer of more than 200 kB with no length given is not read, though it has fewer characters", Buffer.byteLength(wide) > 200000 && wide.length < 200000 && text === "", `${Buffer.byteLength(wide)} bytes`)),
  v.readCappedText(new Response(csv), 200000).then((text) => check("a small answer is read whole", text === csv)),
  v.readCappedText(new Response(csv, { headers: { "content-length": "999999" } }), 200000).then((text) => check("an answer that says it is larger than the limit is not read", text === "")),
];
check("the file is fetched from beside the editor's folder", v.VISIT_STATS_URL === "/ttr-stats/stats.csv");

Promise.all(pending).then(() => {
console.log("PASS:"); ok.forEach((l) => console.log("  ✓ " + l));
if (bad.length) { console.log("FAIL:"); bad.forEach((l) => console.log("  ✗ " + l)); }
console.log(`\n${ok.length} passed, ${bad.length} failed`);
process.exit(bad.length ? 1 : 0);
});
