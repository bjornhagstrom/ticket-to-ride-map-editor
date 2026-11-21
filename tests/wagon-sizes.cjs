// The wagon spaces of a map, set in Settings (the BGG thread, 2026-11-17: spaces fatter than on the official boards, and a wish to set their width and the
// gap between the lanes of a double route). Written before the code.
//
//   npm run test:wagon-sizes
//
// wagonMm {length[, width, gap, endMargin]}  as before (the board profile), but now on any board: a standard board may carry it without a panel.
// laneGapMm                                    the room between the two lanes of a double route, edge to edge, 0 to 30 mm. Absent: 2.5 (3 more for lanes
//                                              of a wagon style of their own, as before). Beside endGapMm at the top of the map, so an older build keeps it.
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const root = path.join(__dirname, "..");
const out = fs.mkdtempSync(path.join(os.tmpdir(), "ttr-wagon-sizes-"));
execFileSync(path.join(root, "node_modules", ".bin", "tsc"), ["app/map-data.ts", "app/map-storage.ts", "app/map-geometry.ts", "--outDir", out, "--module", "commonjs", "--target", "es2022", "--moduleResolution", "node", "--skipLibCheck", "--lib", "es2022,dom"], { cwd: root, stdio: "inherit" });
const data = require(path.join(out, "map-data.js"));
const storage = require(path.join(out, "map-storage.js"));
const geometry = require(path.join(out, "map-geometry.js"));

const ok = [];
const bad = [];
const check = (label, pass, detail = "") => { (pass ? ok : bad).push(`${label}${detail ? " — " + detail : ""}`); };
const clone = (value) => JSON.parse(JSON.stringify(value));
const near = (a, b, e = 0.01) => Math.abs(a - b) <= e;
const fresh = () => clone(data.initialMap);

// ---------------------------------------------------------------- the gap between the lanes
check("without a lane gap the lanes sit as they always have: 11.5 mm apart, 14.5 for lanes of a wagon style of their own", near(data.parallelSpacingMm({}), 11.5) && near(data.parallelSpacingMm({}, true), 14.5));
check("a lane gap of 0 puts the lanes edge to edge: a wagon's width apart", near(data.parallelSpacingMm({ laneGapMm: 0 }), 9));
check("the lane gap and the width add up: 6 mm wagons with 1 mm between the lanes are 7 mm apart, 10 with a style of their own", near(data.parallelSpacingMm({ wagonMm: { length: 20, width: 6 }, laneGapMm: 1 }), 7) && near(data.parallelSpacingMm({ wagonMm: { length: 20, width: 6 }, laneGapMm: 1 }, true), 10));
check("a lane gap that is not a number in 0–30 mm is the standard one", [-1, 31, "2", NaN, null, {}, [], Infinity].every((v) => near(data.parallelSpacingMm({ laneGapMm: v }), 11.5)));
check("the lane gap the map has, for the field in Settings", data.laneGapMmOf({}) === 2.5 && data.laneGapMmOf({ laneGapMm: 0 }) === 0 && data.laneGapMmOf({ laneGapMm: "x" }) === 2.5);

// ---------------------------------------------------------------- the wagon on a standard board
const std = { format: "board-2x3", wagonMm: { length: 22, width: 7 } };
check("a standard board may carry a wagon of its own without becoming a custom board", data.boardDefinition(std).label === data.boardDefinition({ format: "board-2x3" }).label && !data.hasPanelProfile(std));
check("its stops and names stay as on any standard board", data.stopRadiusUnits(std, "medium") === data.stopRadiusUnits({ format: "board-2x3" }, "medium") && data.nameScale(std) === 1);
check("and its wagon is the one it says", data.wagonOf(std).length === 22 && data.wagonOf(std).width === 7);

// ---------------------------------------------------------------- setting the sizes, as Settings does
const set = (map, sizes) => data.applyWagonSizes(clone(map), sizes);
const a = set(fresh(), { width: 7 });
check("a width alone is a wagon of the standard length with that width", a.wagonMm && a.wagonMm.length === 20 && a.wagonMm.width === 7 && a.wagonMm.gap === undefined, JSON.stringify(a.wagonMm));
const b = set(a, { width: 7, gap: 3, laneGap: 1 });
check("the gap between spaces and between lanes are kept as given", b.wagonMm.gap === 3 && b.laneGapMm === 1, JSON.stringify([b.wagonMm, b.laneGapMm]));
check("a length of 20 mm alone is the standard: no wagon written", set(fresh(), { length: 20 }).wagonMm === undefined);
const c = set(b, {});
check("every field empty: the map is the file it always was, with no wagon and no lane gap", c.wagonMm === undefined && c.laneGapMm === undefined && !("wagonMm" in c) && !("laneGapMm" in c));
const small = storage.applyBoardPreset(fresh(), "small-amsterdam");
const smallThin = set(small, { length: 24, width: 8 });
check("on a small board the length and the end margin it has are kept, and the width is the one given", smallThin.wagonMm.length === 24 && smallThin.wagonMm.width === 8, JSON.stringify(smallThin.wagonMm));
const withMargin = set({ ...fresh(), wagonMm: { length: 24, endMargin: 18 } }, { length: 24, width: 8 });
check("an end margin from a file is not lost when the width is set", withMargin.wagonMm.endMargin === 18, JSON.stringify(withMargin.wagonMm));
// ---------------------------------------------------------------- what Settings writes since 1.8.1 (the fields hold the sizes in use)
// One size is set at a time, when its field is left; only that size is compared with the standard, at the tenth the field shows (Codex's review of 1.8.1).
const put = (map, key, value) => data.applyWagonSizes(clone(map), data.withWagonSize(map, key, value));
check("the standard typed back writes nothing: the file it always was", (() => { let m = put(fresh(), "width", 9); m = put(m, "laneGap", 2.5); m = put(m, "length", 20); return m.wagonMm === undefined && m.laneGapMm === undefined && data.atStandardWagonSizes(m); })());
const exact = { ...fresh(), wagonMm: { length: 20, width: 8.25 } };
check("a width a file brought with two decimals stays exact when only the gap is typed", JSON.stringify(put(exact, "gap", 3).wagonMm) === JSON.stringify({ length: 20, width: 8.25, gap: 3 }), JSON.stringify(put(exact, "gap", 3).wagonMm));
const nearStd = { ...fresh(), wagonMm: { length: 20, width: 9.04 } };
check("and so does one a hair from the standard (9.04): only the size typed in is compared with it", put(nearStd, "gap", 3).wagonMm.width === 9.04, JSON.stringify(put(nearStd, "gap", 3).wagonMm));
const explicit9 = { ...fresh(), wagonMm: { length: 20, width: 9 } };
check("a width of 9 written in a file is the map's own, not the standard: it does not follow the length, so Use the standard has work to do", !data.atStandardWagonSizes(explicit9));
const longer = put(fresh(), "length", 25);
check("a longer length on the standard board leaves the width and gap at the standard, so they follow it", JSON.stringify(longer.wagonMm) === JSON.stringify({ length: 25 }) && Math.abs(data.wagonOf(longer).width - 11.25) < 1e-9, JSON.stringify(longer.wagonMm));
const pinned = put(put(longer, "width", 8), "width", 11.3);
check("11.3, the width the field shows for 11.25, typed back is the standard again, not a width of its own", pinned.wagonMm.width === undefined, JSON.stringify(pinned.wagonMm));
const ny = storage.applyBoardPreset(fresh(), "small-new-york");
check("on New York the standard is its own 24 mm wagon, width 10.8 and gap 6.6 in proportion", data.standardWagonLength(ny) === 24 && data.atStandardWagonSizes(ny));
check("typing New York's own 10.8 in Width writes nothing but its 24 mm length", JSON.stringify(put(ny, "width", 10.8).wagonMm) === JSON.stringify({ length: 24 }), JSON.stringify(put(ny, "width", 10.8).wagonMm));
const nyNear = put(ny, "length", 24.04);
check("24.04 on New York, shown as 24, is its standard: the exact 24 is stored", nyNear.wagonMm.length === 24 && data.atStandardWagonSizes(nyNear), JSON.stringify(nyNear.wagonMm));
const ny20 = put(ny, "length", 20);
check("a length of 20 on New York is kept in the map and is not its standard (Codex: it was dropped and read as 24)", ny20.wagonMm && ny20.wagonMm.length === 20 && data.wagonOf(ny20).length === 20 && !data.atStandardWagonSizes(ny20), JSON.stringify(ny20.wagonMm));
const nyOwn = put(ny, "width", 8);
const nyBack = data.withStandardWagonSizes(clone(nyOwn));
check("Use the standard on New York keeps its 24 mm length and takes the width away", JSON.stringify(nyBack.wagonMm) === JSON.stringify({ length: 24 }) && data.atStandardWagonSizes(nyBack) && !data.atStandardWagonSizes(nyOwn), JSON.stringify(nyBack.wagonMm));
const margin = data.withStandardWagonSizes({ ...fresh(), wagonMm: { length: 20, width: 6, endMargin: 12 }, laneGapMm: 1 });
check("Use the standard keeps an end margin a file brought, and takes the width and lane gap away", JSON.stringify(margin.wagonMm) === JSON.stringify({ length: 20, endMargin: 12 }) && margin.laneGapMm === undefined, JSON.stringify([margin.wagonMm, margin.laneGapMm]));
const customBoard = storage.applyBoard(fresh(), { format: "board-2x2", profile: { panelMm: { width: 200, height: 150 }, wagonMm: { length: 30 } } });
check("on a board of panels of one's own the standard is 20 mm: a length of 30 is the map's own, and Use the standard brings 20", data.standardWagonLength(customBoard) === 20 && !data.atStandardWagonSizes(customBoard) && data.wagonOf(data.withStandardWagonSizes(clone(customBoard))).length === 20 && data.atStandardWagonSizes(data.withStandardWagonSizes(clone(customBoard))), JSON.stringify(customBoard.wagonMm));
check("the preset of a small board is found by its format and panel, and none for a standard board", data.boardPresetOf(ny)?.id === "small-new-york" && data.boardPresetOf(fresh()) === undefined);
check("a value out of range is not stored (the field says so; nothing changes)", set(fresh(), { width: 99 }).wagonMm === undefined && set(fresh(), { laneGap: -2 }).laneGapMm === undefined && set(fresh(), { length: 2 }).wagonMm === undefined);

// ---------------------------------------------------------------- what a change of board does with them
const own = set(fresh(), { width: 6, gap: 3, laneGap: 1 });
const wider = storage.rescaleMapToFormat(clone(own), "board-2x4");
check("a standard map keeps its own wagon and lane gap when it moves to another standard board", wider.wagonMm && wider.wagonMm.width === 6 && wider.wagonMm.gap === 3 && wider.laneGapMm === 1, JSON.stringify([wider.wagonMm, wider.laneGapMm]));
const toSmall = storage.applyBoardPreset(clone(own), "small-new-york");
check("a small board brings its own wagon", toSmall.wagonMm && toSmall.wagonMm.length === 24, JSON.stringify(toSmall.wagonMm));
const back = storage.applyBoardPreset(clone(small), "standard");
check("and a small board's wagon goes with it when the map moves to a standard board, as before", back.wagonMm === undefined, JSON.stringify(back.wagonMm));

// ---------------------------------------------------------------- the file
// The round trip goes through normalizeMap, as every import and every reload does.
const read = storage.normalizeMap(clone(own));
check("a map with its own wagon and lane gap reads back the same", read.wagonMm.width === 6 && read.wagonMm.gap === 3 && read.laneGapMm === 1 && !data.hasPanelProfile(read), JSON.stringify([read.wagonMm, read.laneGapMm, read.panelMm]));
const odd = storage.normalizeMap({ ...clone(own), laneGapMm: "wide" });
check("a lane gap that is not a number in range is left out", odd.laneGapMm === undefined);
const repaired = storage.repairMap({ ...clone(own), laneGapMm: 99 });
check("and the reader says so when a file brings one: the repair names the gap between lanes", repaired.map.laneGapMm === undefined && repaired.repairs.some((line) => /gap between lanes/.test(line)), JSON.stringify(repaired.repairs));
const keptUnknown = storage.normalizeMap({ ...fresh(), unknown: { laneGapMm: 1 } });
check("a lane gap an older build kept aside as a field it did not know is the map's own again", keptUnknown.laneGapMm === 1 && !(keptUnknown.unknown && "laneGapMm" in keptUnknown.unknown), JSON.stringify([keptUnknown.laneGapMm, keptUnknown.unknown]));
check("a map without them is the file it always was", !("laneGapMm" in storage.normalizeMap(fresh())) && !("wagonMm" in storage.normalizeMap(fresh())));

// ---------------------------------------------------------------- the lanes as drawn
const lanes = (map) => {
  const twins = map.routes.filter((r, i) => map.routes.some((s, j) => j !== i && geometry.samePair(r, s)));
  return twins.length >= 2 ? Math.abs(geometry.parallelOffset(map, twins[0]) - geometry.parallelOffset(map, twins[1])) : null;
};
const unitMm = data.REFERENCE_BOARD_MM / data.W;
const example = clone(data.initialMap);
if (lanes(example) === null) bad.push("the example map has a double route to measure (test set-up)");
else {
  check("the example's double route is drawn 11.5 mm between its lanes' middles", near(lanes(example) * unitMm, 11.5, 0.05), (lanes(example) * unitMm).toFixed(2));
  const thin = set(example, { width: 6, laneGap: 1 });
  check("with 6 mm wagons and 1 mm between the lanes, 7 mm", near(lanes(thin) * unitMm, 7, 0.05), (lanes(thin) * unitMm).toFixed(2));
  // The lanes are measured on the board the wagons are drawn on (boardDefinition's width), so the millimetres hold on every board, not only the 790 mm one.
  for (const format of ["board-2x4", "board-2x2"]) {
    const moved = storage.rescaleMapToFormat(clone(example), format);
    const mm = lanes(moved) * data.unitMmOf(moved);
    check(`on ${format} the lanes are 11.5 mm apart on the board too`, near(mm, 11.5, 0.05), mm.toFixed(2));
  }
}

// ---------------------------------------------------------------- the builds before it: 1.7.2 (live when this was built) and 1.6.0
const file = { format: "ticket-to-ride-map", version: 3, kind: "map", payload: storage.mapPayload(storage.normalizeMap(clone(own))) };
for (const [commit, name, drawsWagon] of [["1b4741d", "1.7.2", true], ["ce85e72", "1.6.0", false]]) {
  let there = true;
  try { execFileSync("git", ["cat-file", "-e", commit], { cwd: root, stdio: "pipe" }); } catch { there = false; console.log(`The ${name} commit (${commit}) is not at hand: the check against it is skipped.`); }
  if (!there) continue;
  const old = fs.mkdtempSync(path.join(os.tmpdir(), "ttr-wagon-sizes-old-"));
  try {
    execFileSync("sh", ["-c", `git archive ${commit} app | tar -x -C ${old}`], { cwd: root, stdio: "pipe" });
    fs.symlinkSync(path.join(root, "node_modules"), path.join(old, "node_modules"));
    execFileSync(path.join(old, "node_modules", ".bin", "tsc"), ["app/map-storage.ts", "app/map-data.ts", "--outDir", "out", "--module", "commonjs", "--target", "es2022", "--moduleResolution", "node", "--skipLibCheck", "--lib", "es2022,dom"], { cwd: old, stdio: "pipe" });
    const oldStorage = require(path.join(old, "out", "map-storage.js"));
    const oldData = require(path.join(old, "out", "map-data.js"));
    const read = oldStorage.repairMap(oldStorage.readMapFile(clone(file)).payload).map;
    if (drawsWagon) check(`${name} draws the spaces as wide as the file says`, oldData.wagonOf(read).width === 6, JSON.stringify(oldData.wagonOf(read)));
    const through = oldStorage.mapPayload(read);
    const again = storage.normalizeMap(storage.readMapFile({ format: "ticket-to-ride-map", version: 3, kind: "map", payload: through }).payload);
    check(`a map through ${name} comes back with its own wagon and lane gap`, again.wagonMm && again.wagonMm.width === 6 && again.wagonMm.gap === 3 && again.laneGapMm === 1, JSON.stringify([again.wagonMm, again.laneGapMm]));
  } catch (error) { check(`the ${name} build compiles, to be read against`, false, String(error.stdout || error.message).slice(0, 300)); }
  fs.rmSync(old, { recursive: true, force: true });
}

console.log("PASS:"); ok.forEach((l) => console.log("  ✓ " + l));
if (bad.length) { console.log("FAIL:"); bad.forEach((l) => console.log("  ✗ " + l)); }
console.log(`\n${ok.length} passed, ${bad.length} failed`);
process.exit(bad.length ? 1 : 0);
