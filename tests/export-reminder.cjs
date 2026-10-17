// The reminder to export, as a pure thing: when it is due, what "later", "less often" and "stop" do to it, what survives a new map, how old an export is said to be.
// It was tried only through the browser (section 37); a change in when it falls due was found there or not at all (a mutation experiment, 2026-10-17).
//
//   npm run test:export-reminder
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const root = path.join(__dirname, "..");
const out = fs.mkdtempSync(path.join(os.tmpdir(), "ttr-export-reminder-"));
execFileSync("npx", ["tsc", "app/export-reminder.ts", "--outDir", out, "--module", "commonjs", "--target", "es2022", "--moduleResolution", "node", "--skipLibCheck", "--lib", "es2022,dom"], { cwd: root, stdio: "inherit" });
const r = require(path.join(out, "export-reminder.js"));

const ok = [], bad = [];
const check = (label, pass, detail = "") => { (pass ? ok : bad).push(`${label}${detail ? " — " + detail : ""}`); };
const times = (n, f, x) => { for (let i = 0; i < n; i += 1) x = f(x); return x; };

const fresh = r.freshReminder();
check("a new reminder has counted nothing, is on, and waits for 40 changes", fresh.changes === 0 && fresh.off === false && fresh.nextAt === 40 && fresh.level === 0 && fresh.lastExport === null);
check("it is not due before the 40th change", !r.isDue(times(39, r.countChange, fresh)));
check("it is due at the 40th change, exactly", r.isDue(times(40, r.countChange, fresh)));
check("and after it", r.isDue(times(55, r.countChange, fresh)));
check("a reminder that is off is never due", !r.isDue({ ...times(500, r.countChange, fresh), off: true }));

const at40 = times(40, r.countChange, fresh);
const afterLater = r.later(at40);
check("Later waits as long again: 40 changes more", afterLater.nextAt === 80 && !r.isDue(afterLater) && !r.isDue(times(39, r.countChange, afterLater)) && r.isDue(times(40, r.countChange, afterLater)));
const less = r.lessOften(at40);
check("Remind me less often waits longer: 120 changes more, and the level goes up", less.level === 1 && less.nextAt === 40 + 120 && !r.isDue(less));
const lessAgain = r.lessOften(r.lessOften(r.lessOften(at40)));
check("it stops at the longest wait, 300, and says it is the last step", lessAgain.level === 2 && lessAgain.nextAt === 40 + 300 && r.isLastStep(lessAgain) && !r.isLastStep(at40));
check("Stop turns it off, and turning it on starts from the shortest wait again", r.stop(at40).off === true && !r.isDue(r.stop(at40)) && (() => { const on = r.turnOn({ ...r.stop(less) }); return on.off === false && on.level === 0 && on.nextAt === less.changes + 40; })());
const exp = r.exported(less, new Date("2026-10-17T10:00:00Z"));
check("an export starts the count again at the wait the person chose, and notes when", exp.changes === 0 && exp.nextAt === 120 && exp.level === 1 && exp.lastExport === "2026-10-17T10:00:00.000Z");
const newMap = r.forNewMap({ ...less, changes: 77, lastExport: "2026-10-17T10:00:00.000Z", off: true });
check("a different map on the screen has not been exported and has no count; the choice to be reminded or not stays", newMap.changes === 0 && newMap.lastExport === null && newMap.off === true && newMap.level === 0 && newMap.nextAt === 40);

check("a stored reminder is read back, field for field", (() => { const back = r.readReminder(JSON.stringify(less)); return ["changes", "nextAt", "level", "off", "lastExport"].every((key) => back[key] === less[key]); })());
check("nothing stored, or a store that is not JSON, or null, gives a new one", ["null", null, "not json", "[]x"].every((raw) => JSON.stringify(r.readReminder(raw)) === JSON.stringify(r.freshReminder())));
check("odd values are mended: a level beyond the last, a negative count, a count that is text, a missing nextAt", (() => { const mended = r.readReminder(JSON.stringify({ level: 99, changes: -5, off: "yes", lastExport: 7 })); return mended.level === 2 && mended.changes === 0 && mended.off === false && mended.lastExport === null && mended.nextAt === 300; })());
check("a store that is a word or a number does no harm", ["\"x\"", "42", "true"].every((raw) => { try { const m = r.readReminder(raw); return Number.isFinite(m.nextAt) && m.level >= 0; } catch { return false; } }));

const now = new Date("2026-10-17T12:00:00Z");
const ago = (ms) => new Date(now.getTime() - ms).toISOString();
check("how old an export is said to be: never, just now, minutes, hours, days, in the singular too", r.exportAge(null, now) === "not exported yet" && r.exportAge(ago(20000), now) === "exported just now" && r.exportAge(ago(60000), now) === "exported 1 minute ago" && r.exportAge(ago(5 * 60000), now) === "exported 5 minutes ago" && r.exportAge(ago(60 * 60000), now) === "exported 1 hour ago" && r.exportAge(ago(3 * 3600000), now) === "exported 3 hours ago" && r.exportAge(ago(24 * 3600000), now) === "exported 1 day ago" && r.exportAge(ago(50 * 3600000), now) === "exported 2 days ago", [r.exportAge(ago(60000), now), r.exportAge(ago(24 * 3600000), now), r.exportAge(ago(50 * 3600000), now)].join(" | "));
check("an export that lies in the future is just now, not a negative age", r.exportAge(new Date(now.getTime() + 600000).toISOString(), now) === "exported just now");

console.log("PASS:"); ok.forEach((line) => console.log("  ✓ " + line));
if (bad.length) { console.log("FAIL:"); bad.forEach((line) => console.log("  ✗ " + line)); }
console.log(`\n${ok.length} passed, ${bad.length} failed`);
fs.rmSync(out, { recursive: true, force: true });
process.exit(bad.length ? 1 : 0);
