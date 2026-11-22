// The unit suites, in one list for every tier (the test analysis of 2026-11-21: `npm test` and the quick tier had lists of their own, and five
// suites of the quick tier were missing from the release tier). tests/tiers.cjs checks that every suite in tests/ is on it.
//
// FAST: the quick tier and every tier above it. SLOW: the calibration suites, about a minute together, which matter when the ticket suggester
// or the balance figures change (scripts/tier-lib.cjs, needsCalibration); `npm test` and the release tier run them always.
const { spawn } = require("child_process");
const path = require("path");

const FAST = ["synthetic", "suggester", "file-format", "closed-notes", "geometry", "weak-checks", "weak-checks-self", "export-reminder", "print-plan",
  "markdown", "releases", "editor-version", "custom-board", "lane-rule", "turn-names", "tiers", "codex-findings", "small-deck", "hostile-maps",
  "board-profile", "wagon-sizes", "visit-stats", "csv-editor-version", "license", "csv", "csv-import", "csv-ids", "setup-balance", "csv-curves",
  "ticket-rebind", "board", "terminology", "network-shape", "map-version", "corrupt-files", "intended", "problem-example", "ttr-map-generator",
  "codex-files", "codex-analysis", "colour-safety"];
const SLOW = ["calibration", "balance-official", "deck-tension"];
// Files in tests/ that are not unit suites: the browser suite, and the data the suites read.
const NOT_SUITES = ["regression"];

// Runs `npm run test:<name>` for each, `width` at a time (each suite compiles and runs on its own, in its own temporary folder), and reports each as
// it ends: { name, seconds, ok, out }.
function runSuites(names, { root = path.join(__dirname, ".."), width = 4, onDone = () => {} } = {}) {
  return new Promise((resolve) => {
    const queue = [...names];
    const results = [];
    let running = 0;
    const next = () => {
      if (!queue.length && !running) { resolve(results); return; }
      while (running < width && queue.length) {
        const name = queue.shift();
        running += 1;
        const started = Date.now();
        const child = spawn("npm", ["run", "--silent", `test:${name}`], { cwd: root });
        let out = "";
        child.stdout.on("data", (d) => { out += d; });
        child.stderr.on("data", (d) => { out += d; });
        child.on("close", (code) => {
          running -= 1;
          const result = { name, seconds: (Date.now() - started) / 1000, ok: code === 0, out };
          results.push(result);
          onDone(result);
          next();
        });
      }
    };
    next();
  });
}

module.exports = { FAST, SLOW, NOT_SUITES, runSuites };
