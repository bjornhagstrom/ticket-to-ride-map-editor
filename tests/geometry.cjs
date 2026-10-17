// The small pure functions behind the map's pointer work: from a pointer to a point of the map, and the shapes of the background layer.
// They used to be tried only through the browser; a slip in one of them (a margin dropped, an axis mixed up, a point put on the wrong side) was
// found by a person drawing, or not at all. Written after a mutation experiment (2026-10-17) found five faults the suites did not.
//
//   npm run test:geometry
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const root = path.join(__dirname, "..");
const out = fs.mkdtempSync(path.join(os.tmpdir(), "ttr-geometry-"));
execFileSync("npx", ["tsc", "app/map-geometry.ts", "app/background-shapes.ts", "app/map-data.ts",
  "--outDir", out, "--module", "commonjs", "--target", "es2022", "--moduleResolution", "node", "--skipLibCheck", "--lib", "es2022,dom"],
  { cwd: root, stdio: "inherit" });
const geo = require(path.join(out, "map-geometry.js"));
const shapes = require(path.join(out, "background-shapes.js"));

const ok = [], bad = [];
const check = (label, pass, detail = "") => { (pass ? ok : bad).push(`${label}${detail ? " — " + detail : ""}`); };
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const same = (p, q) => near(p.x, q.x) && near(p.y, q.y);
const svg = (left, top, width, height) => ({ getBoundingClientRect: () => ({ left, top, width, height, right: left + width, bottom: top + height }) });

// ---- from the pointer to a point of the map
{
  const board = svg(100, 50, 500, 250); // a 1000 x 500 map drawn at half size
  check("a point of the screen is a point of the map: both axes scaled by their own side", same(geo.canvasPointRaw(board, 350, 175, 500, 1000), { x: 500, y: 250 }), JSON.stringify(geo.canvasPointRaw(board, 350, 175, 500, 1000)));
  check("the axes are not mixed up: a board that is wider than it is high", same(geo.canvasPointRaw(svg(0, 0, 800, 200), 400, 100, 500, 1000), { x: 500, y: 250 }));
  const zoomed = svg(-500, -200, 2000, 1000); // the same map at four times the size, scrolled
  check("a zoomed and scrolled canvas gives the same map point for the same spot of the picture", same(geo.canvasPointRaw(zoomed, 500, 300, 500, 1000), { x: 500, y: 250 }), JSON.stringify(geo.canvasPointRaw(zoomed, 500, 300, 500, 1000)));
  check("the raw point may lie outside the map", geo.canvasPointRaw(board, 50, 0, 500, 1000).x < 0 && geo.canvasPointRaw(board, 650, 400, 500, 1000).y > 500);
  check("a placed point keeps 18 units inside the map on every side", same(geo.canvasPoint(board, 100, 50, 500, 1000), { x: 18, y: 18 }) && same(geo.canvasPoint(board, 600, 300, 500, 1000), { x: 982, y: 482 }), JSON.stringify([geo.canvasPoint(board, 100, 50, 500, 1000), geo.canvasPoint(board, 600, 300, 500, 1000)]));
  check("and one far outside is kept inside as well", same(geo.canvasPoint(board, -900, -900, 500, 1000), { x: 18, y: 18 }) && same(geo.canvasPoint(board, 9000, 9000, 500, 1000), { x: 982, y: 482 }));
  check("a point well inside is left where it is", same(geo.canvasPoint(board, 350, 175, 500, 1000), { x: 500, y: 250 }));
}

// ---- rectangles, circles, what a drag makes
{
  const rect = shapes.rectanglePoints({ x: 50, y: 40 }, { x: 10, y: 90 });
  check("a rectangle is four corners, clockwise from the top left, whichever way it was dragged", JSON.stringify(rect) === JSON.stringify([{ x: 10, y: 40 }, { x: 50, y: 40 }, { x: 50, y: 90 }, { x: 10, y: 90 }]), JSON.stringify(rect));
  const ring = shapes.circlePoints({ x: 100, y: 100 }, { x: 130, y: 100 });
  check("a circle is a ring of 32 points, all on the radius, the first at the edge that was dragged to", ring.length === 32 && ring.every((p) => near(Math.hypot(p.x - 100, p.y - 100), 30, 0.02)) && same(ring[0], { x: 130, y: 100 }), `${ring.length}`);
  check("a drag under 8 units either way is no rectangle, and 8 is", shapes.dragShape("rectangle", { x: 0, y: 0 }, { x: 7.9, y: 50 }) === null && shapes.dragShape("rectangle", { x: 0, y: 0 }, { x: 50, y: 7.9 }) === null && shapes.dragShape("rectangle", { x: 0, y: 0 }, { x: 8, y: 8 }) !== null);
  check("a drag under 8 units out from the middle is no circle, and 8 is", shapes.dragShape("circle", { x: 0, y: 0 }, { x: 7.9, y: 0 }) === null && shapes.dragShape("circle", { x: 0, y: 0 }, { x: 8, y: 0 }) !== null);
}

// ---- moving and sizing
{
  const shape = { points: [{ x: 10, y: 10 }, { x: 30, y: 10 }, { x: 30, y: 30 }], labelPoint: { x: 20, y: 15 } };
  const moved = shapes.translateShape(shape, 5, -3);
  check("a shape moved takes its label with it, and the original is left alone", same(moved.points[0], { x: 15, y: 7 }) && same(moved.labelPoint, { x: 25, y: 12 }) && same(shape.points[0], { x: 10, y: 10 }));
  check("a shape with no label point stays without one", !("labelPoint" in shapes.translateShape({ points: shape.points }, 1, 1)));
  check("the centre is the middle of the box round the points", same(shapes.shapeCentre(shape.points), { x: 20, y: 20 }));
  const bigger = shapes.scaleShape(shape, 2);
  check("made twice as large it grows about the middle of its box, label too", same(bigger.points[0], { x: 0, y: 0 }) && same(bigger.points[2], { x: 40, y: 40 }) && same(bigger.labelPoint, { x: 20, y: 10 }), JSON.stringify(bigger.points));
  const round = shapes.scaleShape(shapes.scaleShape(shape, shapes.SIZE_STEP), 1 / shapes.SIZE_STEP);
  check("Larger and then Smaller puts a shape back", round.points.every((p, i) => near(p.x, shape.points[i].x, 1e-9) && near(p.y, shape.points[i].y, 1e-9)));
  check("a shape with no points is left alone", shapes.scaleShape({ points: [] }, 3).points.length === 0);
}

// ---- where a new point goes (insertNextTo)
{
  const line = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 200, y: 0 }];
  const at = (res) => `${res.index}:${JSON.stringify(res.points.map((p) => [p.x, p.y]))}`;
  const click = { x: 250, y: 50 };
  let r = shapes.insertNextTo(line, 2, click, false);
  check("a line whose last point is marked goes on beyond the end: the new point is last", r.index === 3 && same(r.points[3], click) && r.points.length === 4, at(r));
  r = shapes.insertNextTo(line, 0, { x: -50, y: 50 }, false);
  check("a line whose first point is marked goes on before it: the new point is first", r.index === 0 && same(r.points[0], { x: -50, y: 50 }) && r.points.length === 4, at(r));
  r = shapes.insertNextTo(line, 1, { x: 190, y: 5 }, false);
  check("a middle point: the click nearer the next one puts the new point after the marked one", r.index === 2 && same(r.points[2], { x: 190, y: 5 }), at(r));
  r = shapes.insertNextTo(line, 1, { x: 10, y: 5 }, false);
  check("and nearer the one before puts it before the marked one", r.index === 1 && same(r.points[1], { x: 10, y: 5 }) && same(r.points[2], { x: 100, y: 0 }), at(r));
  const area = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
  r = shapes.insertNextTo(area, 0, { x: 5, y: 95 }, true);
  check("on an area the first point has a neighbour before it, the last: a click nearer that one puts the new point at the end", r.index === 4 && same(r.points[4], { x: 5, y: 95 }), at(r));
  r = shapes.insertNextTo(area, 3, { x: 5, y: 5 }, true);
  check("and the last point's next neighbour is the first: a click nearer it puts the new point after the last", r.index === 4 && same(r.points[4], { x: 5, y: 5 }), at(r));
  r = shapes.insertNextTo([], 0, click, false);
  check("with no points the new one is the first", r.index === 0 && r.points.length === 1);
  r = shapes.insertNextTo(line, 99, click, false);
  check("a marked point that is not there is taken as the last", r.index === 3);
  r = shapes.insertNextTo([{ x: 0, y: 0 }, { x: 10, y: 0 }], 1, { x: 20, y: 0 }, true);
  check("an area of two points has no choice: after the marked one", r.index === 2, at(r));
}

// ---- which shape is under a point (shapeAt)
{
  const mk = (id, type, points) => ({ id, type, label: "", points, fill: "#000", stroke: "#000", opacity: 1, strokeWidth: 1 });
  const lower = mk("lower", "area", [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }]);
  const upper = mk("upper", "area", [{ x: 50, y: 50 }, { x: 150, y: 50 }, { x: 150, y: 150 }, { x: 50, y: 150 }]);
  const id = (shape) => (shape ? shape.id : null);
  check("a point inside an area finds it", id(shapes.shapeAt([lower], { x: 20, y: 20 })) === "lower");
  check("a point outside every shape finds nothing", shapes.shapeAt([lower, upper], { x: 400, y: 400 }) === null);
  check("where two areas overlap the one drawn last is on top", id(shapes.shapeAt([lower, upper], { x: 75, y: 75 })) === "upper" && id(shapes.shapeAt([upper, lower], { x: 75, y: 75 })) === "lower");
  check("an area is also found by its edge, within 8 units", id(shapes.shapeAt([lower], { x: 105, y: 50 })) === "lower" && shapes.shapeAt([lower], { x: 109, y: 50 }) === null);
  const line = mk("line", "line", [{ x: 0, y: 200 }, { x: 100, y: 200 }]);
  check("a line is found by its stroke, within 10 units, and not beyond its ends", id(shapes.shapeAt([line], { x: 50, y: 209 })) === "line" && shapes.shapeAt([line], { x: 50, y: 212 }) === null && shapes.shapeAt([line], { x: 125, y: 200 }) === null);
  check("a shape with no points is passed over", shapes.shapeAt([mk("empty", "area", []), lower], { x: 20, y: 20 }) !== null && id(shapes.shapeAt([mk("empty", "area", []), lower], { x: 20, y: 20 })) === "lower");
  const label = mk("label", "label", [{ x: 300, y: 300 }]);
  check("a label is found in its box, to the right of and above its point", id(shapes.shapeAt([label], { x: 340, y: 288 })) === "label" && shapes.shapeAt([label], { x: 300, y: 340 }) === null);
}

console.log("PASS:"); ok.forEach((line) => console.log("  ✓ " + line));
if (bad.length) { console.log("FAIL:"); bad.forEach((line) => console.log("  ✗ " + line)); }
console.log(`\n${ok.length} passed, ${bad.length} failed`);
fs.rmSync(out, { recursive: true, force: true });
process.exit(bad.length ? 1 : 0);
