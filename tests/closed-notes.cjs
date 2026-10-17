// The notes a map comes with, and when an upgrade of the editor changes their text (the owner, 2026-10-17).
//
//   npm run test:closed-notes
//
// A file that holds such a note folded, written by an editor older than the one where the note's text last changed, opens with the
// note open again. The table of the editor's own notes says in which version each text last changed; this test checks that the table
// still describes the texts, so that changing a text without saying so in the table fails here.
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const root = path.join(__dirname, "..");
const out = fs.mkdtempSync(path.join(os.tmpdir(), "ttr-closed-notes-"));
execFileSync("npx", ["tsc", "app/closed-notes.ts", "app/map-data.ts", "app/version.ts",
  "--outDir", out, "--module", "commonjs", "--target", "es2022", "--moduleResolution", "node", "--skipLibCheck", "--lib", "es2022,dom"],
  { cwd: root, stdio: "inherit" });
const notes = require(path.join(out, "closed-notes.js"));
const data = require(path.join(out, "map-data.js"));
const { APP_VERSION } = require(path.join(out, "version.js"));

const ok = [], bad = [];
const check = (label, pass, detail = "") => { (pass ? ok : bad).push(`${label}${detail ? " — " + detail : ""}`); };

const shipped = [data.emptyMap, data.initialMap, data.problemMap].flatMap((map) => map.notes);
check("the table names the notes the editor ships", ["playtest", "example-note", "problem-note"].every((id) => notes.BUILT_IN_NOTES.some((entry) => entry.id === id)), notes.BUILT_IN_NOTES.map((e) => e.id).join());
for (const entry of notes.BUILT_IN_NOTES) {
  const note = shipped.find((item) => item.id === entry.id);
  check(`${entry.id}: its text is the one the table says it was (changing a text means saying in which version, in the table)`, Boolean(note) && notes.noteTextFingerprint(note.text) === entry.fingerprint, note ? `${notes.noteTextFingerprint(note.text)} against ${entry.fingerprint}` : "no such note");
}

const folded = (id, extra = {}) => ({ ...data.initialMap, notes: [{ id, x: 0, y: 0, width: 100, height: 50, text: "t", collapsed: true, ...extra }] });
const since = notes.BUILT_IN_NOTES[0].since;
const older = "0.0.1";
const reopened = (map, writtenBy) => notes.reopenedByUpgrade(map, writtenBy).notes[0].collapsed;
check("a folded note of the editor's own, in a file from an editor older than its text, is open", reopened(folded("example-note"), older) === undefined);
check("in a file from the version where the text last changed, it stays folded", reopened(folded("example-note"), since) === true);
check("in a file from a later version, it stays folded", reopened(folded("example-note"), APP_VERSION) === true && reopened(folded("example-note"), "99.0.0") === true);
check("a file that says nothing about its version is left as it is", reopened(folded("example-note"), undefined) === true && reopened(folded("example-note"), "x.y") === true && reopened(folded("example-note"), 7) === true);
check("the map with problems' note, reworded in 1.7.1, comes up open from a 1.7.0 file and stays folded from a 1.7.1 one (found by the review of 1.7.2)", reopened(folded("problem-note"), "1.7.0") === undefined && reopened(folded("problem-note"), "1.7.1") === true);
check("a note the person wrote is never opened by an upgrade", reopened(folded("note-1700000000000"), older) === true);
check("an id like __proto__ or toString is a note of the person's", reopened(folded("__proto__"), older) === true && reopened(folded("toString"), older) === true && reopened(folded("constructor"), older) === true);
check("a note that was open stays as it is", notes.reopenedByUpgrade({ ...data.initialMap, notes: [{ id: "example-note", x: 0, y: 0, width: 1, height: 1, text: "t" }] }, older).notes[0].collapsed === undefined);
check("the map itself is not changed in anything but the notes", (() => { const before = JSON.stringify({ ...folded("example-note"), notes: [] }); return JSON.stringify({ ...notes.reopenedByUpgrade(folded("example-note"), older), notes: [] }) === before; })());

console.log("PASS:"); ok.forEach((line) => console.log("  ✓ " + line));
if (bad.length) { console.log("FAIL:"); bad.forEach((line) => console.log("  ✗ " + line)); }
console.log(`\n${ok.length} passed, ${bad.length} failed`);
fs.rmSync(out, { recursive: true, force: true });
process.exit(bad.length ? 1 : 0);
