// The command that looks for checks that cannot fail (scripts/check-weak-tests.cjs) must itself catch the kinds the review of 1.7.1 and the test analysis of 2026-11-21 found, and let a sound check be.
//
//   npm run test:weak-checks-self
const { spawnSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const script = path.join(__dirname, "..", "scripts", "check-weak-tests.cjs");
const ok = [], bad = [];
const check = (label, pass, detail = "") => { (pass ? ok : bad).push(`${label}${detail ? " — " + detail : ""}`); };
const run = (source) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ttr-weak-"));
  fs.writeFileSync(path.join(dir, "sample.cjs"), source);
  const result = spawnSync("node", [script], { env: { ...process.env, WEAK_CHECKS_DIR: dir }, encoding: "utf8" });
  fs.rmSync(dir, { recursive: true, force: true });
  return { code: result.status, out: result.stdout };
};

const orNot = 'check("sends the person to the right place", /Settings → Board/.test(text) || !/Settings → Map\\b/.test(text));\n';
const optionalGroup = 'check("the tickets are deleted too", /(\\d+ routes? that ended there and )?\\d+ tickets? that named it/.test(note), note);\n';
const swallowed = 'check("named, and not Custom", /Small board/.test(body) && !/Custom board/.test(await facts.first().textContent().catch(() => "")));\n';
const sound = 'check("a sound one", /Small board, New York/.test(body) && !/Custom board 2×2/.test(body));\ncheck("a variant of a sentence", /print(ed)? (them )?apart/.test(text)); // weak-ok: spelling variants\n';

// The test analysis of 2026-11-21 found two kinds more: a check passed a literal true, and one whose first test is a way out (the thing missing,
// nothing to compare, too few to tell) that makes the rest of it never asked.
const literalTrue = 'check("per-stop spacing control exists", true, "moved to Properties");\n';
const wayOutFirst = 'check("the curve default is shown", curveDefault === null || curveDefault.checked, "");\ncheck("names the decks", decks < 2 || /two decks/.test(text));\ncheck("the field is read", !got || got.value === 5);\n';
for (const [label, source, letter] of [["an `a || !b` way out", orNot, "A"], ["an optional group of words in a regex", optionalGroup, "B"], ["a swallowed lookup beside a negative regex", swallowed, "C"], ["a check passed a literal true", literalTrue, "D"], ["a check whose first test is a way out", wayOutFirst, "E"]]) {
  const result = run(source);
  check(`${label} is found and fails the run`, result.code === 1 && new RegExp(`  ${letter}  `).test(result.out), result.out.split("\n").slice(0, 3).join(" | "));
}
const clean = run(sound);
check("a sound check, and one that says why it is let through, are left alone", clean.code === 0 && /PASS/.test(clean.out), clean.out);
check("the checks of this repository themselves are clean", spawnSync("node", [script], { encoding: "utf8" }).status === 0);

console.log("PASS:"); ok.forEach((line) => console.log("  ✓ " + line));
if (bad.length) { console.log("FAIL:"); bad.forEach((line) => console.log("  ✗ " + line)); }
console.log(`\n${ok.length} passed, ${bad.length} failed`);
process.exit(bad.length ? 1 : 0);
