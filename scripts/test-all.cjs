// `npm test`: everything that runs without a browser, then the production build. The type check and lint, every unit suite of
// scripts/suites.cjs (the calibration suites too) four at a time, and `next build` into out/. Green only when every step is.
//
//   npm test
const { spawnSync } = require("child_process");
const { FAST, SLOW, runSuites } = require("./suites.cjs");
const root = require("path").join(__dirname, "..");
const started = Date.now();
const results = [];
const report = (r) => {
  results.push(r);
  process.stdout.write(`${r.ok ? "ok  " : "FAIL"} ${r.name.padEnd(24)} ${r.seconds.toFixed(1)} s\n`);
  if (!r.ok) process.stdout.write(r.out.split("\n").filter((l) => /✗|FAIL|error/i.test(l)).slice(0, 20).join("\n") + "\n");
};
const step = (name, script) => {
  const t = Date.now();
  const run = spawnSync("npm", ["run", "--silent", script], { cwd: root, encoding: "utf8" });
  report({ name, seconds: (Date.now() - t) / 1000, ok: run.status === 0, out: run.stdout + run.stderr });
  return run.status === 0;
};

(async () => {
  step("typecheck", "typecheck");
  step("lint", "lint");
  await runSuites([...SLOW, ...FAST], { root, onDone: report });
  // The build last, and only on green: out/ is what the release tier scans and serves.
  if (results.every((r) => r.ok)) step("build", "build");
  const failed = results.filter((r) => !r.ok);
  console.log(`\nnpm test: ${failed.length ? `NOT green, ${failed.length} failed (${failed.map((r) => r.name).join(", ")})` : `green, ${results.length} steps`} in ${((Date.now() - started) / 1000).toFixed(0)} s.`);
  process.exit(failed.length || !results.some((r) => r.name === "build") ? 1 : 0);
})();
