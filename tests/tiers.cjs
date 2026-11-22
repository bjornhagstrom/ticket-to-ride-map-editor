// The helpers of the test tiers (docs/TESTING.md, step 5): a static server for the production build under /ttr, the scan of
// out/ for names from the private reference data, the summary line of a regression run, and which suites a change asks for.
// Written before the code.
//
//   npm run test:tiers
const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");

const lib = require(path.join(__dirname, "..", "scripts", "tier-lib.cjs"));
const ok = [];
const bad = [];
const check = (label, pass, detail = "") => { (pass ? ok : bad).push(`${label}${detail ? " — " + detail : ""}`); };
const get = (port, urlPath) => new Promise((resolve, reject) => http.get({ host: "127.0.0.1", port, path: urlPath }, (res) => { const parts = []; res.on("data", (c) => parts.push(c)); res.on("end", () => resolve({ status: res.statusCode, type: res.headers["content-type"] || "", body: Buffer.concat(parts).toString("utf8") })); }).on("error", reject));

(async () => {
  // ------------------------------------------------------------ the server for out/
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ttr-tiers-"));
  const outDir = path.join(dir, "out");
  fs.mkdirSync(path.join(outDir, "about"), { recursive: true });
  fs.mkdirSync(path.join(outDir, "_next", "static"), { recursive: true });
  fs.writeFileSync(path.join(outDir, "index.html"), "<!doctype html><title>home</title>");
  fs.writeFileSync(path.join(outDir, "about", "index.html"), "<!doctype html><title>about</title>");
  fs.writeFileSync(path.join(outDir, "_next", "static", "a.js"), "console.log(1)");
  fs.writeFileSync(path.join(outDir, "_next", "static", "a.css"), "a{}");
  fs.writeFileSync(path.join(dir, "secret.txt"), "not in out");
  const server = await lib.serveOut(outDir);
  try {
    const home = await get(server.port, "/ttr/");
    check("/ttr/ is the home page of the build, as on the server", home.status === 200 && /home/.test(home.body) && /html/.test(home.type), `${home.status} ${home.type}`);
    check("a folder serves its index.html", (await get(server.port, "/ttr/about/")).status === 200 && /about/.test((await get(server.port, "/ttr/about/")).body));
    check("a folder without the slash is not lost either", (await get(server.port, "/ttr/about")).status === 200);
    const js = await get(server.port, "/ttr/_next/static/a.js"), css = await get(server.port, "/ttr/_next/static/a.css");
    check("scripts and styles carry the type a browser needs", /javascript/.test(js.type) && /css/.test(css.type), `${js.type} | ${css.type}`);
    check("a file that is not there is a 404", (await get(server.port, "/ttr/nothing.html")).status === 404);
    check("the page is under /ttr only: / itself is a 404, as on the server", (await get(server.port, "/")).status === 404);
    check("a path that climbs out of the build is refused", [(await get(server.port, "/ttr/../secret.txt")).status, (await get(server.port, "/ttr/%2e%2e/secret.txt")).status, (await get(server.port, "/ttr/..%2fsecret.txt")).status].every((s) => s === 404 || s === 400), "");
    check("and says nothing of what is outside", !/not in out/.test((await get(server.port, "/ttr/%2e%2e/secret.txt")).body));
  } finally { await server.close(); }

  // ------------------------------------------------------------ the scan of out/ for the private reference names
  const names = ["Zzyzx Junction", "Quuxville", "London", "Basel"];
  const scan = (files) => { const o = fs.mkdtempSync(path.join(os.tmpdir(), "ttr-scan-")); for (const [name, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(o, name)), { recursive: true }); fs.writeFileSync(path.join(o, name), text); } const r = lib.scanOut(o, names); fs.rmSync(o, { recursive: true, force: true }); return r; };
  const clean = scan({ "index.html": "nothing here", "a.js": "let x=1" });
  check("an out/ with no reference name is clean", clean.unexpected.length === 0 && clean.allowed.length === 0);
  const planted = scan({ "index.html": "this page names Quuxville", "_next/x.js": "var a='Zzyzx Junction'" });
  check("a private name in any file is found, with the file", planted.unexpected.length === 2 && planted.unexpected.some((h) => h.name === "Quuxville" && /index\.html/.test(h.file)) && planted.unexpected.some((h) => h.name === "Zzyzx Junction" && /x\.js/.test(h.file)), JSON.stringify(planted.unexpected));
  const harmless = scan({ "index.html": "Edinburgh to London, near Basel" });
  check("names the editor may carry on purpose (public place names in the notes) are listed apart, not failures", harmless.unexpected.length === 0 && harmless.allowed.some((h) => h.name === "London") && harmless.allowed.some((h) => h.name === "Basel"), JSON.stringify(harmless));
  const mixed = scan({ "a.html": "London and Quuxville" });
  check("an allowed name does not hide one that is not", mixed.unexpected.length === 1 && mixed.unexpected[0].name === "Quuxville");
  check("pictures and fonts are left unread, as before", scan({ "logo.png": "Quuxville", "f.woff2": "Quuxville" }).unexpected.length === 0);
  const refFile = path.join(dir, "ref.json");
  fs.writeFileSync(refFile, JSON.stringify({ maps: [{ name: "Quuxland", stops: [{ name: "Zzyzx Junction" }, { name: "Ab" }, { city: "Plugh Falls" }], routes: [{ a: "Plugh Falls", b: "Zzyzx Junction", id: "r-1" }] }] }));
  const got = lib.referenceNames(refFile);
  check("the names are read out of the reference data: places and maps, not short words or ids", got.includes("Zzyzx Junction") && got.includes("Plugh Falls") && got.includes("Quuxland") && !got.includes("Ab") && !got.includes("r-1"), JSON.stringify(got));
  check("with no reference data the scan says so, and is skipped", lib.referenceNames(path.join(dir, "missing.json")) === null);

  // ------------------------------------------------------------ the summary of a regression run
  check("the summary line is read: passed and failed", JSON.stringify(lib.regressionSummary("noise\n949 passed, 0 failed in 128 s (the suite one after another takes about 408 s)\n")) === JSON.stringify({ passed: 949, failed: 0 }));
  check("and a run with no summary line is not green", lib.regressionSummary("crashed") === null);

  // ------------------------------------------------------------ which suites a change asks for
  check("a change to the suggester or the balance figures asks for the calibration suites", lib.needsCalibration(["app/ticket-suggester.ts"]) && lib.needsCalibration(["app/map-analysis.ts", "README.md"]) && lib.needsCalibration(["app/ticket-valuation.ts"]));
  check("a change to something else does not", !lib.needsCalibration(["app/map-styles.tsx", "docs/TESTING.md", "tests/regression.cjs"]) && !lib.needsCalibration([]));

  // ------------------------------------------------------------ the section times the parallel runner shares jobs out by
  // A section with no measured time is guessed, and the guess for 86 made its job run about 40 s longer than the rest (the test analysis of 2026-11-21).
  const suite = fs.readFileSync(path.join(__dirname, "regression.cjs"), "utf8");
  const sections = [...new Set([...suite.matchAll(/sectionStart\((\d+)\)/g)].map((m) => Number(m[1])))];
  const timed = JSON.parse(fs.readFileSync(path.join(__dirname, "section-times.json"), "utf8")).sections;
  const untimed = sections.filter((n) => !(String(n) in timed));
  const counted = JSON.parse(fs.readFileSync(path.join(__dirname, "section-checks.json"), "utf8")).sections;
  const uncounted = sections.filter((n) => !(String(n) in counted));
  check("every section has its number of checks in tests/section-checks.json, so one that makes fewer is seen", uncounted.length === 0, uncounted.length ? `none for ${uncounted.join(", ")}: npm run test:regression:parallel -- --fast --record` : "");
  check("every section of the regression suite has a measured time in tests/section-times.json", untimed.length === 0, untimed.length ? `none for ${untimed.join(", ")}: npm run test:regression:parallel -- --fast --record` : "");

  // ------------------------------------------------------------ one list of unit suites for every tier (scripts/suites.cjs)
  const suites = require(path.join(__dirname, "..", "scripts", "suites.cjs"));
  const scripts = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8")).scripts;
  const listed = [...suites.FAST, ...suites.SLOW];
  const fileOf = (name) => ((scripts[`test:${name}`] || "").match(/(?:tests|scripts)\/([\w-]+)\.cjs/) || [])[1];
  const listedFiles = new Set(listed.map(fileOf));
  const unlisted = fs.readdirSync(__dirname).filter((f) => f.endsWith(".cjs")).map((f) => f.replace(/\.cjs$/, "")).filter((f) => !listedFiles.has(f) && !suites.NOT_SUITES.includes(f));
  check("every suite in tests/ is on the one list the quick tier and npm test both run", unlisted.length === 0, unlisted.length ? `not listed: ${unlisted.join(", ")}` : "");
  const noScript = listed.filter((name) => !scripts[`test:${name}`]);
  check("and every name on the list is a script in package.json", noScript.length === 0, noScript.join(", "));
  check("npm test runs that list (scripts/test-all.cjs), not a list of its own", /scripts\/test-all\.cjs/.test(scripts.test || ""), scripts.test);

  // ------------------------------------------------------------ the patch tier (docs/TESTING.md: a small change runs what it touches)
  const plan = (files, extra = {}) => lib.patchPlan(files, { versionBase: "1.8.1", versionNow: "1.8.2", regressionLines: [], sectionLines: [], ...extra });
  const settings = plan(["app/map-styles.tsx", "tests/regression.cjs", "app/version.ts", "CHANGELOG.md"], { regressionLines: [6700], sectionLines: [[6692, 87], [6864, 88]] });
  check("a change to Settings is small: WebKit runs its sections, the section whose lines changed and the core, not the rest", settings.small && settings.webkit.includes(87) && settings.webkit.includes(73) && lib.PATCH_CORE.every((n) => settings.webkit.includes(n)) && !settings.webkit.includes(55), JSON.stringify(settings));
  check("and a .tsx changed, so the dev server runs the chain and 33", settings.dev === "1-34");
  const docsOnly = plan(["docs/TESTING.md", "BACKLOG.md"]);
  check("documents alone: small, WebKit runs the core only, no dev server", docsOnly.small && JSON.stringify(docsOnly.webkit) === JSON.stringify([...lib.PATCH_CORE].sort((a, b) => a - b)) && docsOnly.dev === null, JSON.stringify(docsOnly));
  for (const [file, why] of [["app/map-storage.ts", "the file format"], ["app/map-data.ts", "how the map is stored"], ["app/csv-import.ts", "the file format"], ["package.json", "the build"], ["scripts/test-tiers.cjs", "the tiers"]]) {
    check(`a change to ${file} (${why}) is not small: the release tier`, !plan([file]).small);
  }
  check("a new minor or major version is not small", !plan(["docs/TESTING.md"], { versionNow: "1.9.0" }).small && !plan(["docs/TESTING.md"], { versionNow: "2.0.0" }).small && plan(["docs/TESTING.md"], { versionNow: "1.8.1" }).small);
  check("a change to the suite's own helpers (its first 130 lines) is not small", !plan(["tests/regression.cjs"], { regressionLines: [95] }).small);
  check("a file under app/ that the table does not know is not small: everything runs rather than a guess", !plan(["app/new-thing.tsx"]).small && /app\/new-thing\.tsx/.test(plan(["app/new-thing.tsx"]).why.join(" ")));
  // The files git tracks, not whatever is on disk (a Finder .DS_Store is not the editor's).
  const appFiles = require("child_process").spawnSync("git", ["ls-files", "app", "components", "lib", "vendor", "public"], { cwd: path.join(__dirname, ".."), encoding: "utf8" }).stdout.split("\n").filter(Boolean);
  const unknown = appFiles.filter((f) => !lib.patchKnows(f));
  check("every file under app/ and components/ is in the patch table (or named as one that makes a change large)", unknown.length === 0, unknown.join(", "));
  // A patch release bumps package.json and its lock; nothing else changed in them is no change to the build (opus's review: it refused every patch).
  const release = ["app/map-styles.tsx", "app/version.ts", "package.json", "package-lock.json", "CHANGELOG.md"];
  check("a patch release whose package files change in the version alone is small", plan(release, { versionOnlyPackage: true }).small, JSON.stringify(plan(release, { versionOnlyPackage: true }).why));
  check("but not when anything else in them changed", !plan(release, { versionOnlyPackage: false }).small);
  check("a file outside app/ that the table does not know (lib/, vendor/ are rows; a new one at the top is not) is not small", plan(["vendor/x.css"]).small && plan(["lib/utils.ts"]).small && !plan(["something.js"]).small);
  check("a change at the end of the suite (its summary, read by the runners) is not small", !plan(["tests/regression.cjs"], { regressionLines: [6950], sectionLines: [[6868, 88]], harnessFrom: 6940 }).small);
  // What git says, tried against a repository made here.
  const { spawnSync } = require("child_process");
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "ttr-patch-git-"));
  const g = (...args) => spawnSync("git", args, { cwd: repo, encoding: "utf8" });
  const write = (file, text) => { fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true }); fs.writeFileSync(path.join(repo, file), text); };
  g("init", "-q"); g("config", "user.email", "t@example.invalid"); g("config", "user.name", "t");
  write("package.json", JSON.stringify({ name: "x", version: "1.0.0" }, null, 1)); write("package-lock.json", JSON.stringify({ name: "x", version: "1.0.0", packages: { "": { version: "1.0.0" } } }, null, 1));
  write("app/map-storage.ts", "a\nb\nc\n"); write("tests/regression.cjs", "1\n2\n3\n4\n5\n"); g("add", "-A"); g("commit", "-qm", "base");
  const base = g("rev-parse", "HEAD").stdout.trim();
  write("package.json", JSON.stringify({ name: "x", version: "1.0.1" }, null, 1)); write("package-lock.json", JSON.stringify({ name: "x", version: "1.0.1", packages: { "": { version: "1.0.1" } } }, null, 1));
  let seen = lib.gitChanges(repo, base);
  check("git: a bump of the version alone in package.json and its lock is told apart", seen && seen.versionOnlyPackage && seen.versionBase === "1.0.0", JSON.stringify(seen));
  write("package.json", JSON.stringify({ name: "x", version: "1.0.1", dependencies: { y: "1" } }, null, 1));
  check("git: and a dependency added beside it is not", lib.gitChanges(repo, base).versionOnlyPackage === false);
  fs.mkdirSync(path.join(repo, "lib")); g("mv", "app/map-storage.ts", "lib/storage.ts"); write("lib/storage.ts", "a\nb\nc\nd\n"); g("add", "-A"); g("commit", "-qm", "move");
  seen = lib.gitChanges(repo, base);
  check("git: a file moved and changed keeps its old path in the list, so moving map-storage.ts cannot hide it", seen.files.includes("app/map-storage.ts") && seen.files.includes("lib/storage.ts"), JSON.stringify(seen.files));
  write("tests/regression.cjs", "1\n2\n4\n5\n"); write("new.txt", "x");
  seen = lib.gitChanges(repo, base);
  check("git: a line deleted from the suite counts where it was, and a file not yet added is in the list", seen.regressionLines.length > 0 && seen.regressionLines.every((n) => n >= 1 && n <= 4) && seen.files.includes("new.txt"), JSON.stringify([seen.regressionLines, seen.files]));
  check("git: a base commit that is not in the repository is said, not read as nothing changed", lib.gitChanges(repo, "0123456789abcdef0123456789abcdef01234567") === null);
  check("git: the commit a run tested is recorded only with nothing uncommitted", lib.cleanHead(repo) === null && (g("add", "-A"), g("commit", "-qm", "c"), lib.cleanHead(repo) === g("rev-parse", "HEAD").stdout.trim()));
  fs.rmSync(repo, { recursive: true, force: true });
  const allSections = new Set([...suite.matchAll(/sectionStart\((\d+)\)/g)].map((m) => Number(m[1])));
  const badSection = lib.PATCH_AREAS.flatMap((row) => row.sections).filter((n) => n !== 1 && !allSections.has(n));
  check("every section the table names is a section of the suite", badSection.length === 0, badSection.join(", "));

  for (const line of ok) console.log(`  ok    ${line}`);
  for (const line of bad) console.log(`  FAIL  ${line}`);
  console.log(`\n${ok.length} passed, ${bad.length} failed`);
  fs.rmSync(dir, { recursive: true, force: true });
  process.exit(bad.length ? 1 : 0);
})();
