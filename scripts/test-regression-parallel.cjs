// The regression suite in parallel (docs/TESTING.md, step 4): the chain (sections 1 to 32 and 34, which
// share one page) is one job, the other sections run alone and are shared out over the rest, balanced by
// how long each took last time (tests/section-times.json). Every job is a plain
// `TTR_ONLY=… node tests/regression.cjs`, so each can be run by hand too.
//
//   npm run test:regression:parallel                       # against http://localhost:3000/ttr/ or TTR_URL
//   npm run test:regression:parallel -- --workers 4
//   npm run test:regression:parallel -- --fast             # shorter fixed waits, for the merge tier
//   npm run test:regression:parallel -- --record           # also rewrite tests/section-times.json
//
// --fast runs every fixed wait at half of what is written, never under 250 ms, except in the sections that
// were found to need real time (tooltip delays, debounced saves: FAST_FULL_WAITS below). Found by running
// the suite with shorter waits until nothing failed, then five times over (docs/TESTING.md, step 3). The
// release tier does not use it: it runs the waits as written.
//
// TTR_URL, TTR_BROWSER, TTR_WAIT_SCALE and TTR_FULL_WAITS reach every job. One server is used by all of
// them, so do not rebuild out/ while it runs.
const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const root = path.join(__dirname, "..");
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name, fallback) => { const i = args.indexOf(name); return i >= 0 && args[i + 1] ? args[i + 1] : fallback; };
const workers = Math.max(2, Number(value("--workers", Math.min(6, Math.max(2, os.cpus().length - 2)))));
const record = flag("--record");
const FAST = { TTR_WAIT_SCALE: "0.5", TTR_WAIT_FLOOR: "250", TTR_FULL_WAITS: "37,55" };
if (flag("--fast")) for (const [key, value] of Object.entries(FAST)) if (!process.env[key]) process.env[key] = value;

const timesFile = process.env.TTR_SECTION_TIMES || path.join(root, "tests", "section-times.json");
const known = fs.existsSync(timesFile) ? JSON.parse(fs.readFileSync(timesFile, "utf8")).sections : {};
// The number of sections is read from the suite itself, so a section added later is run too, not skipped
// without a word.
const SECTIONS = Math.max(...[...fs.readFileSync(path.join(root, "tests", "regression.cjs"), "utf8").matchAll(/wants\((\d+)\)/g)].map((m) => Number(m[1])));
const chain = [...Array(32).keys()].map((i) => i + 1).concat([34]);
const alone = [33, ...Array.from({ length: SECTIONS - 34 }, (_, i) => 35 + i)];
// A section with no recorded time is estimated from its own source, so a new one is shared out fairly before anyone has timed it: the
// recorded times fit about 0.42 s a fixed wait and 0.08 s a check (the figures of 2026-10-17, with --fast; roughly right is enough).
const suiteSource = fs.readFileSync(path.join(root, "tests", "regression.cjs"), "utf8");
const estimate = (n) => {
  const start = suiteSource.indexOf(`sectionStart(${n});`);
  if (start < 0) return 10;
  const next = suiteSource.indexOf("sectionStart(", start + 10);
  const body = suiteSource.slice(start, next < 0 ? undefined : next);
  return Math.max(3, Math.round((0.42 * (body.match(/waitForTimeout/g) || []).length + 0.08 * (body.match(/\bcheck\(/g) || []).length) * 10) / 10);
};
const weight = (n) => Number(known[n] ?? estimate(n));
// --sections 1-34,37,59-62 runs only those (the chain counts as one if any of 1 to 32 or 34 is named). The release tier uses it for the dev server.
const picked = (() => { const raw = value("--sections", ""); if (!raw) return null; const set = new Set(); for (const part of raw.split(",")) { const m = /^(\d+)(?:-(\d+))?$/.exec(part.trim()); if (m) for (let n = Number(m[1]); n <= Number(m[2] || m[1]); n++) set.add(n); } return set; })();
if (picked) { for (let i = alone.length - 1; i >= 0; i -= 1) if (!picked.has(alone[i])) alone.splice(i, 1); if (!chain.some((n) => picked.has(n))) chain.length = 0; }

// The chain is one job. The sections that run alone are placed longest first on the least loaded of the
// other workers.
const bins = Array.from({ length: workers }, () => ({ sections: [], load: 0, chain: false }));
bins[0].chain = chain.length > 0; bins[0].load = chain.reduce((sum, n) => sum + weight(n), 0);
for (const n of [...alone].sort((a, b) => weight(b) - weight(a))) {
  const bin = bins.reduce((best, b) => (b.load < best.load ? b : best), bins[0]);
  bin.sections.push(n); bin.load += weight(n);
}
const jobs = bins.filter((b) => b.chain || b.sections.length).map((b, i) => ({ id: i + 1, only: [...(b.chain ? [1] : []), ...b.sections.sort((x, y) => x - y)], chain: b.chain, planned: b.load, sections: b.sections }));

const started = Date.now();
const results = [];
const runJob = (job) => new Promise((resolve) => {
  const times = path.join(os.tmpdir(), `ttr-times-${process.pid}-${job.id}.json`);
  const counts = path.join(os.tmpdir(), `ttr-checks-${process.pid}-${job.id}.json`);
  const child = spawn("node", ["tests/regression.cjs"], { cwd: root, env: { ...process.env, TTR_ONLY: job.only.join(","), TTR_TIMES: times, TTR_CHECKS: counts } });
  let out = "";
  child.stdout.on("data", (d) => { out += d; });
  child.stderr.on("data", (d) => { out += d; });
  const t = Date.now();
  child.on("close", (code) => {
    const passed = Number((/(\d+) passed, (\d+) failed/.exec(out) || [])[1] || 0);
    const failed = Number((/(\d+) passed, (\d+) failed/.exec(out) || [])[2] || 0);
    // The first page's errors, and since 2026-11-21 those of every page, by section (tests/regression.cjs hears them all).
    const consoleFirst = (/CONSOLE ERRORS: (.*)/.exec(out) || [])[1] || "(no summary)";
    const consoleAll = (/CONSOLE ERRORS BY SECTION: (.*)/.exec(out) || [])[1] || "none";
    const console_ = consoleFirst === "none" && consoleAll === "none" ? "none" : `${consoleFirst === "none" ? "" : consoleFirst + " "}${consoleAll === "none" ? "" : `by section ${consoleAll}`}`.trim();
    const harness = /HARNESS FAILED.*/.exec(out);
    let sectionTimes = {};
    try { sectionTimes = JSON.parse(fs.readFileSync(times, "utf8")); fs.rmSync(times); } catch { /* the job broke off before writing */ }
    let sectionChecks = {};
    try { sectionChecks = JSON.parse(fs.readFileSync(counts, "utf8")); fs.rmSync(counts); } catch { /* the job broke off before writing */ }
    const result = { job, code, passed, failed, console: console_, harness: harness ? harness[0] : null, seconds: (Date.now() - t) / 1000, sectionChecks, failures: out.split("\n").filter((l) => l.startsWith("  ✗")), sectionTimes };
    results.push(result);
    process.stdout.write(`job ${job.id} (${job.chain ? "chain + " : ""}${job.sections.length} section${job.sections.length === 1 ? "" : "s"}${job.sections.length ? ` ${job.sections.join(",")}` : ""}): ${passed} passed, ${failed} failed in ${result.seconds.toFixed(0)} s (planned ${job.planned.toFixed(0)})${harness ? " HARNESS FAILED" : ""}\n`);
    resolve();
  });
});

console.log(`Regression in parallel: ${jobs.length} jobs on ${workers} workers, against ${process.env.TTR_URL || "http://localhost:3000/ttr/"}${process.env.TTR_BROWSER ? ` in ${process.env.TTR_BROWSER}` : ""}${process.env.TTR_WAIT_SCALE ? `, waits ×${process.env.TTR_WAIT_SCALE}` : ""}`);
Promise.all(jobs.map(runJob)).then(() => {
  const passed = results.reduce((sum, r) => sum + r.passed, 0);
  const failed = results.reduce((sum, r) => sum + r.failed, 0);
  const broken = results.filter((r) => r.harness || (r.code !== 0 && r.failed === 0));
  const consoleErrors = results.filter((r) => r.console !== "none");
  for (const r of results) for (const line of r.failures) console.log(`job ${r.job.id}${line}`);
  for (const r of broken) console.log(`job ${r.job.id} ${r.harness || `exited ${r.code} without a summary`}`);
  for (const r of consoleErrors) console.log(`job ${r.job.id} CONSOLE ERRORS: ${r.console}`);
  console.log(`\n${passed} passed, ${failed} failed in ${((Date.now() - started) / 1000).toFixed(0)} s (the suite one after another takes about ${Object.values(known).reduce((sum, v) => sum + Number(v), 0).toFixed(0)} s)`);
  // How many checks each section made, against tests/section-checks.json: one that made fewer than recorded skipped some without a word (the test
  // analysis of 2026-11-21). More is fine (checks were added); --record writes the new counts.
  const checksFile = path.join(root, "tests", "section-checks.json");
  const recordedChecks = fs.existsSync(checksFile) ? JSON.parse(fs.readFileSync(checksFile, "utf8")).sections : {};
  const fewer = [];
  for (const r of results) for (const [n, count] of Object.entries(r.sectionChecks)) if (recordedChecks[n] !== undefined && count < recordedChecks[n]) fewer.push(`section ${n} made ${count} checks, ${recordedChecks[n]} recorded`);
  for (const line of fewer) console.log(`FEWER CHECKS: ${line}`);
  if (record && !broken.length) {
    const counted = { ...recordedChecks };
    for (const r of results) for (const [n, count] of Object.entries(r.sectionChecks)) counted[n] = count;
    fs.writeFileSync(checksFile, `${JSON.stringify({ _comment: "Checks each regression section makes (a skipped one counted too); a run in which a section makes fewer fails. `npm run test:regression:parallel -- --record` rewrites it.", sections: Object.fromEntries(Object.entries(counted).sort((a, b) => Number(a[0]) - Number(b[0]))) }, null, 1)}\n`);
    console.log("Check counts written to tests/section-checks.json.");
  }
  if (record && !broken.length) {
    const merged = { ...known };
    for (const r of results) for (const [n, seconds] of Object.entries(r.sectionTimes)) merged[n] = seconds;
    const file = JSON.parse(fs.readFileSync(timesFile, "utf8"));
    file.sections = Object.fromEntries(Object.entries(merged).sort((a, b) => Number(a[0]) - Number(b[0])));
    fs.writeFileSync(timesFile, `${JSON.stringify(file, null, 1)}\n`);
    console.log("Section times written to tests/section-times.json.");
  }
  process.exit(failed || broken.length || consoleErrors.length || fewer.length ? 1 : 0);
});
