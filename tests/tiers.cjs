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
  const appFiles = [];
  const walkApp = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walkApp(p); else appFiles.push(path.relative(path.join(__dirname, ".."), p).split(path.sep).join("/")); } };
  for (const dir of ["app", "components"]) walkApp(path.join(__dirname, "..", dir));
  const unknown = appFiles.filter((f) => !lib.patchKnows(f));
  check("every file under app/ and components/ is in the patch table (or named as one that makes a change large)", unknown.length === 0, unknown.join(", "));
  const allSections = new Set([...suite.matchAll(/sectionStart\((\d+)\)/g)].map((m) => Number(m[1])));
  const badSection = lib.PATCH_AREAS.flatMap((row) => row.sections).filter((n) => n !== 1 && !allSections.has(n));
  check("every section the table names is a section of the suite", badSection.length === 0, badSection.join(", "));

  for (const line of ok) console.log(`  ok    ${line}`);
  for (const line of bad) console.log(`  FAIL  ${line}`);
  console.log(`\n${ok.length} passed, ${bad.length} failed`);
  fs.rmSync(dir, { recursive: true, force: true });
  process.exit(bad.length ? 1 : 0);
})();
