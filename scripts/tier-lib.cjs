// Helpers for the test tiers (docs/TESTING.md, step 5). Plain functions so tests/tiers.cjs can check them.
const fs = require("fs");
const http = require("http");
const path = require("path");

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".woff2": "font/woff2", ".woff": "font/woff", ".mp4": "video/mp4", ".webmanifest": "application/manifest+json" };

// The production build under /ttr, as on the server: /ttr/ is index.html, a folder serves its index.html, nothing outside the
// build is ever read. Listens on a free port of its own, so a run never meets another.
function serveOut(outDir) {
  const base = path.resolve(outDir);
  const server = http.createServer((req, res) => {
    const send = (status, body, type = "text/plain") => { res.writeHead(status, { "content-type": type }); res.end(body); };
    let pathname;
    try { pathname = decodeURIComponent((req.url || "/").split("?")[0].split("#")[0]); } catch { return send(400, "bad request"); }
    if (pathname !== "/ttr" && !pathname.startsWith("/ttr/")) return send(404, "not found");
    const relative = pathname.slice("/ttr".length).replace(/^\/+/, "");
    let file = path.resolve(base, relative);
    if (file !== base && !file.startsWith(base + path.sep)) return send(404, "not found");
    try { if (fs.statSync(file).isDirectory()) file = path.join(file, "index.html"); } catch { return send(404, "not found"); }
    fs.readFile(file, (error, data) => (error ? send(404, "not found") : send(200, data, TYPES[path.extname(file).toLowerCase()] || "application/octet-stream")));
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ port: server.address().port, close: () => new Promise((done) => server.close(() => done())) })));
}

// Names the public notes carry on purpose (a public place name used as an example, a library's attribute, the editor's own storage
// key), and from the small boards the names of two published boards, New York and Amsterdam, which Settings offers as presets (their stops and routes are
// not in the build). Found in every build since 1.1.0 and looked at each time; a name outside this list is a failure.
const ALLOWED_NAMES = ["Edinburgh", "London", "Marseille", "Pamplona", "orebro", "Basel", "basel", "Monaco", "New York", "new-york", "Amsterdam"];

// The names of places and maps in the private reference data: strings of five or more letters under a key that is a name.
function referenceNames(file) {
  let data;
  try { data = JSON.parse(fs.readFileSync(file, "utf8")); } catch { return null; }
  const names = new Set();
  const walk = (value, key) => {
    if (typeof value === "string") { if (/name|label|title|city|^a$|^b$/i.test(key || "") && value.length >= 5 && /^[A-Za-zÀ-ÿ .'-]+$/.test(value)) names.add(value); }
    else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) walk(v, k);
  };
  walk(data, "");
  return [...names];
}

// Every name found in a readable file of out/: those on the allowed list apart from the rest.
function scanOut(outDir, names) {
  const files = [];
  const walk = (dir) => { for (const entry of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, entry.name); if (entry.isDirectory()) walk(p); else if (!/\.(png|jpe?g|webp|woff2?|mp4|ico)$/i.test(entry.name)) files.push(p); } };
  walk(outDir);
  const unexpected = [], allowed = [];
  const texts = files.map((file) => [path.relative(outDir, file), fs.readFileSync(file, "utf8")]);
  for (const name of names) for (const [file, text] of texts) if (text.includes(name)) (ALLOWED_NAMES.includes(name) ? allowed : unexpected).push({ name, file });
  return { unexpected, allowed, files: files.length };
}

// "949 passed, 0 failed in 128 s": the last such line of a run's output, or null when there is none.
function regressionSummary(output) {
  const found = [...String(output).matchAll(/(\d+) passed, (\d+) failed/g)];
  if (!found.length) return null;
  const last = found[found.length - 1];
  return { passed: Number(last[1]), failed: Number(last[2]) };
}

// A change to the ticket suggester or the balance figures is what the three calibration suites measure.
const CALIBRATION_FILES = [/^app\/ticket-suggester/, /^app\/map-analysis\.ts$/, /^app\/ticket-valuation\.ts$/, /^app\/map-data\.ts$/];
const needsCalibration = (files) => files.some((file) => CALIBRATION_FILES.some((pattern) => pattern.test(file)));

// The dev server on a free port of its own (reached as localhost: it refuses another host name for its own files, so the page would not start), ready when /ttr/ answers; null if it does not within three minutes. close() stops it.
async function startDev(root) {
  const { spawn } = require("child_process");
  const net = require("net");
  const port = await new Promise((resolve) => { const s = net.createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => resolve(p)); }); });
  const child = spawn("npx", ["next", "dev", "-p", String(port)], { cwd: root, stdio: "ignore", detached: true });
  const stop = () => new Promise((done) => { try { process.kill(-child.pid, "SIGTERM"); } catch { /* already gone */ } setTimeout(done, 500); });
  const until = Date.now() + 180000;
  while (Date.now() < until) {
    const up = await new Promise((resolve) => { http.get({ host: "localhost", port, path: "/ttr/" }, (res) => { res.resume(); resolve(res.statusCode === 200); }).on("error", () => resolve(false)); });
    if (up) {
      // The first load compiles the page on demand; six workers meeting a cold server all time out. One real page load first, until the app has started.
      try {
        const browser = await require("playwright").chromium.launch();
        const page = await browser.newPage();
        await page.goto(`http://localhost:${port}/ttr/`, { waitUntil: "load", timeout: 120000 });
        await page.getByRole("button", { name: "Load the example map" }).waitFor({ timeout: 120000 });
        await browser.close();
      } catch { /* the run will say what is wrong */ }
      return { port, close: stop };
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  await stop();
  return null;
}

// The sections the release tier runs against the dev server (scripts/test-tiers.cjs says why these).
const DEV_SECTIONS = "1-34,37,51,59-62,66-70,77-84,86-88";

// ------------------------------------------------------------ the patch tier (docs/TESTING.md; the owner, 2026-11-21: a small change runs what it touches)
// Chromium runs the whole suite on the production build all the same; this table only decides what WebKit and the dev server run beside it, so a
// wrong row can only hide a WebKit fault until the next full run. Section 1 stands for the chain (1 to 32 and 34). tests/tiers.cjs fails when a
// file under app/ or components/ matches no row, so the table cannot fall behind the code without a red check.
const CHAIN = 1;
const PATCH_AREAS = [
  { files: /^app\/map-editor\.tsx$/, sections: [CHAIN, 33, 37, 40, 42, 44, 47, 56, 59, 60, 66, 67, 68, 69, 70, 77, 78, 79, 80, 81, 82, 83, 86, 89, 91, 92, 94, 95, 96, 97] },
  { files: /^app\/(editor-additions|globals)\.css$|^vendor\//, sections: [CHAIN, 33, 47, 56, 66, 67, 69, 70, 84, 86, 91, 92] },
  { files: /^app\/(map-styles|commit-number-input)\.tsx$/, sections: [CHAIN, 33, 35, 48, 63, 64, 73, 75, 87, 89, 91, 92] },
  { files: /^app\/(map-dialogs|deck-rules-panel|tension-slider|deck-compare|ticket-lengths)\.tsx$|^app\/(deck-rule-reference|ticket-lengths-text)\.ts$/, sections: [CHAIN, 33, 45, 49, 50, 51, 76, 85, 91] },
  { files: /^app\/map-properties\.tsx$/, sections: [CHAIN, 52, 56, 59, 68, 82, 89, 91, 92] },
  { files: /^app\/(map-artwork\.tsx|map-geometry\.ts|background-shapes\.ts)$/, sections: [CHAIN, 33, 35, 36, 71, 72, 77, 78, 86, 87, 92, 95] },
  { files: /^app\/(map-print\.tsx|print-plan\.ts|map-image\.tsx)$/, sections: [CHAIN, 39, 49, 74, 91] },
  { files: /^app\/(ticket-suggester[\w.-]*|map-analysis|ticket-valuation|use-ticket-suggestion|suggestion-reply|ticket-rebind)\.tsx?$/, sections: [CHAIN, 33, 45, 50, 51, 52, 60, 61, 76, 85] },
  { files: /^app\/(rules-panel\.tsx|rules-text\.tsx|markdown\.ts)$/, sections: [CHAIN, 33, 49, 90] },
  { files: /^app\/(csv-guide|ttr-map-generator-export)\.tsx?$/, sections: [CHAIN, 58, 60, 61] },
  { files: /^app\/(board\.ts|board-preview\.tsx)$/, sections: [CHAIN, 35, 63, 65, 72, 73] },
  { files: /^app\/(about\/.*|visit-stats(-data)?\.tsx?|about\.css)$/, sections: [54, 84, 88, 91] },
  { files: /^app\/(whats-new\/.*|version\.ts)$/, sections: [33, 39, 62] },
  { files: /^app\/(closed-notes\.ts|export-reminder\.ts)$/, sections: [37, 57, 83] },
  { files: /^app\/(control-names|plural|logo)\.tsx?$/, sections: [CHAIN, 84, 91] },
  { files: /^app\/built-in-maps\.ts$/, sections: [CHAIN, 57, 71, 82] },
  { files: /^app\/ai-guide(-text)?\.tsx?$/, sections: [93] },
  { files: /^app\/map-facts\.tsx$/, sections: [CHAIN, 70, 85] },
  { files: /^app\/(layout|page)\.tsx$|^app\/[\w-]+\.(ico|png|svg)$/, sections: [CHAIN, 84] },
  { files: /^components\/|^lib\//, sections: [CHAIN, 33, 84] },
  { files: /^public\//, sections: [CHAIN, 55] },
];
// Always in WebKit beside the table's sections: the golden drawing (a change anywhere can move a line), the columns, access and the figures said
// in different places.
const PATCH_CORE = [56, 71, 84, 85];
// A change to any of these is not small: what the editor writes and reads (the file format, how the map is stored), the build, the tiers
// themselves. The release tier runs instead.
const NOT_SMALL = [
  [/^app\/(map-storage|map-data|map-version|csv-import|csv-export)\.ts$/, "what the editor writes and reads"],
  [/^(package(-lock)?\.json|next\.config\.ts|tsconfig\.json|eslint\.config\.\w+|postcss\.config\.\w+|components\.json|\.npmrc)$/, "the build"],
  [/^scripts\//, "the test tiers and scripts"],
];
// Files that touch no section: documents, the notes, unit suites (they run in the quick tier anyway), the agent's files.
const NO_SECTIONS = /^(docs\/|[^/]+\.md$|tests\/(?!regression\.cjs$)|LICENSE$|\.gitignore$)/;
const patchKnows = (file) => NOT_SMALL.some(([pattern]) => pattern.test(file)) || PATCH_AREAS.some((row) => row.files.test(file));

/** What the patch tier runs for these changed files, or why it will not: { small, why, webkit, dev }. `regressionLines` are the line numbers of
 *  tests/regression.cjs that changed, and `sectionLines` the [line, section] where each section starts, so a changed check runs its own section. */
function patchPlan(files, { versionBase, versionNow, regressionLines = [], sectionLines = [], harnessFrom = Infinity, versionOnlyPackage = false }) {
  const why = [];
  const minor = (v) => String(v || "").split(".").slice(0, 2).join(".");
  if (minor(versionBase) !== minor(versionNow)) why.push(`the version goes from ${versionBase} to ${versionNow}: a minor or major release takes the release tier`);
  for (const file of files) {
    // A version bump changes package.json and package-lock.json; with nothing else changed in them they are no change to the build (opus's review).
    if (versionOnlyPackage && /^package(-lock)?\.json$/.test(file)) continue;
    const large = NOT_SMALL.find(([pattern]) => pattern.test(file));
    if (large) why.push(`${file} is ${large[1]}`);
    else if (file !== "tests/regression.cjs" && !NO_SECTIONS.test(file) && !PATCH_AREAS.some((row) => row.files.test(file))) why.push(`${file} is in no row of the patch table`);
  }
  if (regressionLines.some((line) => line <= 130)) why.push("the regression suite's own helpers (its first 130 lines) changed");
  if (regressionLines.some((line) => line >= harnessFrom)) why.push("the end of the regression suite (its summary, the lines the runners read) changed");
  const sections = new Set(PATCH_CORE);
  for (const file of files) for (const row of PATCH_AREAS) if (row.files.test(file)) row.sections.forEach((n) => sections.add(n));
  const starts = [...sectionLines].sort((a, b) => a[0] - b[0]);
  for (const line of regressionLines) { const at = starts.filter(([start]) => start <= line).pop(); if (at) sections.add(at[1] <= 34 && at[1] !== 33 ? CHAIN : at[1]); }
  const tsx = files.some((f) => /\.tsx$/.test(f));
  return { small: why.length === 0, why, webkit: [...sections].sort((a, b) => a - b), dev: tsx ? "1-34" : null };
}
// The WebKit sections as the parallel runner takes them (the chain as 1-34, since naming any of 1 to 32 or 34 runs it whole).
const sectionsArg = (list) => list.map((n) => (n === CHAIN ? "1-34" : String(n))).join(",");

// What git says changed since the base, read without rename detection (a file moved keeps its old path in the list too, so moving map-storage.ts
// cannot hide it), with files not yet added; null when the base commit is not in this repository.
function gitChanges(root, base) {
  const { spawnSync } = require("child_process");
  const git = (args) => spawnSync("git", args, { cwd: root, encoding: "utf8" });
  if (git(["cat-file", "-e", `${base}^{commit}`]).status !== 0) return null;
  const files = [...new Set([...git(["diff", "--name-only", "--no-renames", base]).stdout.split("\n"), ...git(["ls-files", "--others", "--exclude-standard"]).stdout.split("\n")].filter(Boolean))];
  // The lines of tests/regression.cjs that changed, on the side of the working copy: a deletion counts at the line it was removed before.
  const hunks = git(["diff", "-U0", "--no-renames", base, "--", "tests/regression.cjs"]).stdout;
  const regressionLines = [...hunks.matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)].flatMap((m) => { const start = Number(m[1]), count = m[2] === undefined ? 1 : Number(m[2]); return count ? Array.from({ length: count }, (_, i) => start + i) : [Math.max(1, start)]; });
  const read = (ref, file) => { const r = git(["show", `${ref}:${file}`]); return r.status === 0 ? r.stdout : null; };
  const json = (text) => { try { return JSON.parse(text); } catch { return null; } };
  const versionBase = (json(read(base, "package.json")) || {}).version || null;
  // package.json and its lock changed in nothing but the version.
  const withoutVersion = (text) => { const o = json(text); if (!o) return null; delete o.version; if (o.packages && o.packages[""]) delete o.packages[""].version; return JSON.stringify(o); };
  const fs = require("fs"), path = require("path");
  const now = (file) => { try { return fs.readFileSync(path.join(root, file), "utf8"); } catch { return null; } };
  const versionOnlyPackage = ["package.json", "package-lock.json"].every((file) => !files.includes(file) || (withoutVersion(read(base, file)) !== null && withoutVersion(read(base, file)) === withoutVersion(now(file))));
  return { files, regressionLines, versionBase, versionOnlyPackage };
}

// The commit a whole green release tier tested: read before it runs, kept only if it is still the commit, with nothing uncommitted, when it ends.
function cleanHead(root) {
  const { spawnSync } = require("child_process");
  const head = spawnSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).stdout.trim();
  const dirty = spawnSync("git", ["status", "--porcelain"], { cwd: root, encoding: "utf8" }).stdout.trim();
  return dirty ? null : head;
}

module.exports = { serveOut, startDev, scanOut, referenceNames, regressionSummary, needsCalibration, ALLOWED_NAMES, DEV_SECTIONS, PATCH_AREAS, PATCH_CORE, patchPlan, patchKnows, sectionsArg, gitChanges, cleanHead };
