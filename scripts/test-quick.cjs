// The quick tier (docs/TESTING.md): the type check, lint and the fast unit suites (scripts/suites.cjs), four suites at a time, with the time of
// each. Not the calibration suites (about a minute together), which matter when the ticket suggester or the balance figures change; `npm test`
// runs them, and so does the release tier. `--with-calibration` runs them here too.
//
//   npm run test:quick
//   npm run test:quick -- --with-calibration
const { spawnSync } = require("child_process");
const { FAST, SLOW, runSuites } = require("./suites.cjs");
const root = require("path").join(__dirname, "..");
const withCalibration = process.argv.includes("--with-calibration");
const started = Date.now();
const results = [];
const report = (r) => {
  results.push(r);
  process.stdout.write(`${r.ok ? "ok  " : "FAIL"} ${r.name.padEnd(24)} ${r.seconds.toFixed(1)} s\n`);
  if (!r.ok) process.stdout.write(r.out.split("\n").filter((l) => /✗|FAIL|error/i.test(l)).slice(0, 20).join("\n") + "\n");
};

(async () => {
  // The type check and lint first, one after the other: they are the heaviest and each uses every core.
  for (const script of ["typecheck", "lint"]) {
    const t = Date.now();
    const run = spawnSync("npm", ["run", "--silent", script], { cwd: root, encoding: "utf8" });
    report({ name: script, seconds: (Date.now() - t) / 1000, ok: run.status === 0, out: run.stdout + run.stderr });
  }
  await runSuites([...FAST, ...(withCalibration ? SLOW : [])], { root, onDone: report });
  const failed = results.filter((r) => !r.ok);
  console.log(`\nQuick tier: ${results.length - failed.length} of ${results.length} green in ${((Date.now() - started) / 1000).toFixed(0)} s.`);
  console.log(withCalibration ? "Ran the calibration suites too." : "Left out: calibration, balance-official, deck-tension (run with --with-calibration, or npm test), the regression suite (TTR_ONLY=… node tests/regression.cjs), the production build, WebKit.");
  process.exit(failed.length ? 1 : 0);
})();
