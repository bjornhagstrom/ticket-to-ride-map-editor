// Looks through the tests for checks that cannot fail, or fail only when something is wrong in two places at once. A check that passes whether the
// thing is there or not is worse than no check: it says the thing is covered. Found by the review of 1.7.1 (2026-10-16) and by a mutation
// experiment (2026-10-17); this is the habit made into a command.
//
//   npm run test:weak-checks
//
// What it flags, one check at a time (a `check(` up to the line that closes it):
//   A. an "or not" way out:      `/a/.test(x) || !/b/.test(x)`   the check passes when the page says nothing about b
//   B. an optional group of words in a regex:  `(a word)?`   the old wording passes as well as the new
//   C. a swallowed lookup beside a negative regex:  `.catch(() => "")` with `!/.../.test(`   a missing element reads as "" and nothing is found in "" 
//   D. a literal true:  `check("…", true)`   it cannot fail at all (the test analysis of 2026-11-21)
//   E. a way out first:  `check("…", x === null || …)`, `!x || …`, `n < 2 || …`   when the thing is missing the rest is never asked
// A check that has a good reason says so on the same line, `// weak-ok: why`, and is let through. Also counted, not failed: a click whose failure
// is swallowed (`.click().catch(() => {})`), which hides a button that has gone.
const fs = require("fs");
const path = require("path");

const dir = process.env.WEAK_CHECKS_DIR || path.join(__dirname, "..", "tests");
const files = fs.readdirSync(dir).filter((name) => name.endsWith(".cjs"));
const findings = [];
let swallowedClicks = 0, checks = 0;

for (const name of files) {
  const lines = fs.readFileSync(path.join(dir, name), "utf8").split("\n");
  for (let i = 0; i < lines.length; i += 1) {
    if (/\.click\([^)]*\)\.catch\(\(\) => \{\}\)/.test(lines[i])) swallowedClicks += 1;
    if (!/^\s*check\(/.test(lines[i]) && !/[;{]\s*check\(/.test(lines[i])) continue;
    let statement = lines[i], end = i;
    while (!/\);\s*(\/\/.*)?$/.test(lines[end]) && end < i + 12 && end + 1 < lines.length) { end += 1; statement += "\n" + lines[end]; }
    checks += 1;
    if (/weak-ok:/.test(statement)) continue;
    const at = `${name}:${i + 1}`;
    if (/\.test\([^)]*\)\s*\|\|\s*!\s*\/[^/\n]+\/[a-z]*\.test/.test(statement)) findings.push(`${at}  A  an "or not" way out: it passes when the page says nothing about it — ${statement.trim().slice(0, 110)}`);
    if (/\/[^/\n]*\((?:\?:)?[^()\n]*[A-Za-z]{3,}[^()\n]*\)\?[^/\n]*\/[a-z]*\.test\(/.test(statement)) findings.push(`${at}  B  an optional group of words in a regex: the old wording passes too — ${statement.trim().slice(0, 110)}`);
    const pass = (/^\s*check\(\s*(?:`[^`]*`|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')\s*,\s*([\s\S]*)$/.exec(statement) || [])[1] || "";
    if (/^true\s*[,)]/.test(pass)) findings.push(`${at}  D  a literal true: it cannot fail — ${statement.trim().slice(0, 140)}`);
    if (/^\(?\s*(?:[\w.$]+(?:\(\))?\s*===?\s*(?:null|undefined)|!\s*[\w.$]+|[\w.$]+\s*<=?\s*\d+)\s*\|\|/.test(pass)) findings.push(`${at}  E  a way out first: when the thing is missing the rest is never asked — ${statement.trim().slice(0, 140)}`);
    if (/\.catch\(\(\) => ""\)/.test(statement) && /!\s*\/[^/\n]+\/[a-z]*\.test\(/.test(statement)) findings.push(`${at}  C  a swallowed lookup beside a negative regex: a missing element reads as "" — ${statement.trim().slice(0, 110)}`);
  }
}

console.log(`${checks} checks looked at in ${files.length} files; ${swallowedClicks} clicks whose failure is swallowed (counted, not failed).`);
if (findings.length) { console.log("FAIL:"); findings.forEach((line) => console.log("  ✗ " + line)); console.log(`\n${findings.length} weak check${findings.length === 1 ? "" : "s"}`); process.exit(1); }
console.log("PASS: no check that cannot fail was found.");
