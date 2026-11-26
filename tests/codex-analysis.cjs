// What Codex's review of analysis and tickets found in 1.8.1 (2026-11-22, part 2 of the full review), one check per finding, written before the fixes.
//
//   npm run test:codex-analysis
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const root = path.join(__dirname, "..");
const out = fs.mkdtempSync(path.join(os.tmpdir(), "ttr-codex-analysis-"));
execFileSync(path.join(root, "node_modules", ".bin", "tsc"), ["app/ticket-suggester.ts", "app/map-data.ts", "app/map-analysis.ts", "app/map-geometry.ts", "app/ticket-valuation.ts", "app/suggestion-reply.ts", "app/deck-rule-reference.ts", "app/ticket-lengths-text.ts",
  "--outDir", out, "--module", "commonjs", "--target", "es2022", "--moduleResolution", "node", "--skipLibCheck", "--lib", "es2022,dom"], { cwd: root, stdio: "inherit" });
const S = require(path.join(out, "ticket-suggester.js"));
const A = require(path.join(out, "map-analysis.js"));
const G = require(path.join(out, "map-geometry.js"));
const V = require(path.join(out, "ticket-valuation.js"));
const reply = require(path.join(out, "suggestion-reply.js"));
const reference = require(path.join(out, "deck-rule-reference.js"));
const lengthsText = require(path.join(out, "ticket-lengths-text.js"));
const maps = require("./fixtures/synthetic-maps.cjs");

const ok = [];
const bad = [];
const check = (label, pass, detail = "") => { (pass ? ok : bad).push(`${label}${detail ? " — " + detail : ""}`); };
// The CPU time a piece of work takes, in ms, with its result: user and system time of this process, which a busy machine does not add to.
const cpuTime = (work) => { const start = process.cpuUsage(); const result = work(); const used = process.cpuUsage(start); return [result, Math.round((used.user + used.system) / 1000)]; };
// A check whose code throws (a helper not there yet) is a failure, not the end of the run.
const guard = (label, fn) => { try { fn(); } catch (error) { check(label, false, String(error).slice(0, 120)); } };
const clone = (value) => JSON.parse(JSON.stringify(value));
const chain = (lengths, extra = {}) => maps.build({ name: "chain", stops: lengths.concat(0).map((_, i) => [`c${i}`, `C${i}`, 100 + 150 * i, 300]), routes: lengths.map((length, i) => [`c${i}`, `c${i + 1}`, length]), ...extra });

// 1. Keep the tickets this deck already has: kept cards come back as they were, even outside the lengths the suggester draws from.
guard('1. Keep the tickets this deck already has: kept cards com', () => {
  const map = chain([1, 3, 4]);
  map.tickets = [{ id: "keep-1", a: "c0", b: "c1", points: 9, set: "main" }, { id: "keep-2", a: "c1", b: "c2", points: 17, adjust: 2, set: "main" }];
  const { tickets } = S.suggestTickets(map, { keep: ["keep-1", "keep-2"], seed: 1 });
  const one = tickets.find((t) => t.id === "keep-1"), two = tickets.find((t) => t.id === "keep-2");
  check("a kept ticket shorter than any the suggester draws stays in the suggestion, as it was", one && one.points === 9, JSON.stringify(tickets));
  check("and a kept ticket keeps its own points and adjustment", two && two.points === 17 && two.adjust === 2, JSON.stringify(two));
  const ring = maps.ring();
  const first = S.suggestTickets(ring, { seed: 3 }).tickets.slice(0, 3).map((t, i) => ({ ...t, id: `k${i}`, points: t.points + 5, set: "main" }));
  ring.tickets = first;
  const again = S.suggestTickets(ring, { keep: first.map((t) => t.id), seed: 4 }).tickets;
  check("on a ring, three kept tickets with points of their own come back with those points", first.every((t) => again.some((u) => u.id === t.id && u.points === t.points)), JSON.stringify(again.filter((u) => /^k/.test(u.id))));
});

// 2. The map's diameter is worked out once per source, not once per pair: quick on a large map, and the same number.
guard("2. The map's diameter is worked out once per source, not ", () => {
  const stops = Array.from({ length: 150 }, (_, i) => [`r${i}`, `R${i}`, 500 + 400 * Math.cos(i / 150 * 2 * Math.PI), 350 + 250 * Math.sin(i / 150 * 2 * Math.PI)]);
  const routes = []; for (let i = 0; i < 150; i += 1) { routes.push([`r${i}`, `r${(i + 1) % 150}`, 3]); routes.push([`r${i}`, `r${(i + 7) % 150}`, 3]); }
  const big = maps.build({ name: "big", stops, routes });
  // Timed by the CPU time this process spends, not by the clock: other programs on the machine (a virtual machine of the owner's, 2026-11-24) slow
  // the clock, not the work (cpuTime below; the check that it counts work is at the end).
  const [diameter, ms] = cpuTime(() => A.mapDiameter(big));
  check("the diameter of a 150-stop map is right and takes well under a second (it took about 1 s)", diameter === 39 && ms < 400, `${diameter} in ${ms} ms`);
  const moved = clone(big); moved.background = [{ id: "b", type: "area", points: [{ x: 1, y: 1 }, { x: 2, y: 2 }, { x: 3, y: 1 }], fill: "#fff", stroke: "#000" }];
  const [, again] = cpuTime(() => { A.mapDiameter(moved); A.mapDiameter(moved); });
  check("and asked again for the same routes, it is not worked out again", again < 40, `${again} ms`);
});

// 3, 13, 14. The suggestion hook: a reply belongs to the question asked, an error ends the wait and says so.
guard('3, 13, 14. The suggestion hook: a reply belongs to the qu', () => {
  check("a question is keyed by the map too, not the options alone (a lower wagon count is a new question)", reply.questionKey(1, { style: "classic" }) !== reply.questionKey(2, { style: "classic" }));
  check("a worker's error for the current request ends the wait and says what went wrong", JSON.stringify(reply.readReply({ id: 4, error: "failed" }, 4)) === JSON.stringify({ kind: "error", message: "failed" }));
  check("a reply to an older request is not taken", reply.readReply({ id: 3, result: {} }, 4).kind === "ignore");
  check("the reply leaves out the reachable pairs nothing in the editor reads", (() => { const r = { tickets: [], report: { reachablePairs: [[1, 2]], note: "" } }; return reply.lighten(r).report.reachablePairs.length === 0; })());
});

// 4. A custom bonus threshold is used; only a single longest ticket gets the larger bonus; the audit values tickets as the generator does.
guard('4. A custom bonus threshold is used; only a single longes', () => {
  const path = { spaces: 3, routes: [], ferrySpaces: 0, frac: 0.6, longest: false };
  check("a bonus from 50 % of reach is given to a ticket at 60 %", V.valueTicket(path, maps.ring(), { longBonus: true, bonusFrom: 0.5 }).points === 4 && V.valueTicket(path, maps.ring(), { longBonus: true }).points === 3);
  const ring = maps.ring();
  const { tickets } = S.suggestTickets(ring, { style: "classic", seed: 2 });
  ring.tickets = tickets.map((t) => ({ ...t, set: "main" }));
  // The map's own valuation is left as it is: the audit turns the rule's bonus on as generation does (Codex, 2026-11-22: setting it here hid that).
  const audit = S.evaluateTicketDeck(ring, { style: "classic", pointsAudit: true }).valuation;
  check("a deck the suggester made with the bonus is valued the same by the audit", audit.total > 0 && audit.exact === audit.total, JSON.stringify(audit.off.slice(0, 3)));
  const square = maps.build({ name: "sq", stops: [["a", "A", 100, 100], ["b", "B", 300, 100], ["c", "C", 300, 300], ["d", "D", 100, 300]], routes: [["a", "b", 3], ["b", "c", 3], ["c", "d", 3], ["d", "a", 3]] });
  square.deckRules = [{ ...S.deckRuleFor(square, "classic"), id: "own", label: "Own", basedOn: "classic", bonusFrom: 0.5 }];
  const made = S.suggestTickets(square, { style: "own", deckSize: 6, seed: 1, wagonsPerPlayer: 15 }).tickets.map((t) => [[t.a, t.b].sort().join(""), t.points]).sort();
  check("on a square at reach 6 with the bonus from 50 %: the sides (half of reach) get it, and the two tied diagonals get the bonus but not the one for the single longest", JSON.stringify(made) === JSON.stringify([["ab", 4], ["ac", 7], ["ad", 4], ["bc", 4], ["bd", 7], ["cd", 4]]), JSON.stringify(made));
});

// 5. Of two lanes of the same length, the easier one is what a ticket costs, whichever was drawn first.
guard('5. Of two lanes of the same length, the easier one is wha', () => {
  const make = (ferryFirst) => {
    const lanes = ferryFirst ? [["a", "b", 3, { locos: 1 }], ["a", "b", 3]] : [["a", "b", 3], ["a", "b", 3, { locos: 1 }]];
    const m = maps.build({ name: "p", stops: [["a", "A", 100, 100], ["b", "B", 300, 100], ["c", "C", 500, 100], ["d", "D", 700, 100]], routes: [...lanes, ["b", "c", 3], ["c", "d", 3]] });
    m.ticketValuation = { longBonus: false, ferryPremium: 0.5 };
    m.tickets = [{ id: "t", a: "a", b: "b", points: 3, set: "main" }];
    return S.evaluateTicketDeck(m, { pointsAudit: true, wagonsPerPlayer: 45 });
  };
  const x = make(true), y = make(false);
  check("a ticket over a double route of an ordinary and a ferry lane is valued the same whichever lane was drawn first", x.valuation.exact === y.valuation.exact && x.hard.length === y.hard.length && y.valuation.exact === 1, `${JSON.stringify(x.valuation)} / ${JSON.stringify(y.valuation)}`);
});

// 6. A deck asked to be of one ticket is not twelve.
guard('6. A deck asked to be of one ticket is not twelve.', () => {
  const ring = maps.ring();
  const europe = S.deckRuleFor(ring, "europe");
  ring.deckRules = [{ ...europe, id: "own", label: "Own", basedOn: "europe", longPerStop: 1, longRange: [0.3, 1] }];
  const { tickets } = S.suggestTickets(ring, { style: "own", deckSize: 1, seed: 1 });
  check("a deck of one asked for, with a long deck per stop of 1, gives at most one ticket", tickets.length <= 1, String(tickets.length));
});

// 7. Two tickets with the same ends are named as the two they are.
guard('7. Two tickets with the same ends are named as the two th', () => {
  const ring = maps.ring();
  ring.tickets = [{ id: "x", a: "s1", b: "s4", points: 5, set: "main" }, { id: "y", a: "s4", b: "s1", points: 5, set: "main" }];
  const report = S.evaluateTicketDeck(ring, {});
  check("a pair of tickets between the same stops is listed as those two, not one with itself", report.duplicatePairs.some(([p, q]) => (p === "x" && q === "y") || (p === "y" && q === "x")) && !report.duplicatePairs.some(([p, q]) => p === q), JSON.stringify(report.duplicatePairs));
});

// 8. A deck with no tickets uses none of the routes.
guard('8. A deck with no tickets uses none of the routes.', () => {
  const ring = maps.ring();
  const report = S.evaluateTicketDeck(ring, {});
  check("an empty deck leaves every route unused: 100 %", report.unusedPct === 100 && report.unusedRoutes.length > 0, `${report.unusedPct} % of ${report.unusedRoutes.length}`);
});

// 9. Custom length shares that do not add up to 100 % are scaled, as the editor says.
guard('9. Custom length shares that do not add up to 100 % are s', () => {
  check("and the dialog shows the targets the scorer aims at: 4/4/4 of 12, not 6/6/6", JSON.stringify(lengthsText.binTargets([0.5, 0.5, 0.5, 0, 0], 12)) === JSON.stringify(["4.0", "4.0", "4.0", "0.0", "0.0"]), JSON.stringify(lengthsText.binTargets([0.5, 0.5, 0.5, 0, 0], 12)));
  check("shares of 50, 50 and 50 % are scaled to a third each", JSON.stringify(S.scaledBins([0.5, 0.5, 0.5, 0, 0]).map((v) => Math.round(v * 1000) / 1000)) === JSON.stringify([0.333, 0.333, 0.333, 0, 0]) && S.scaledBins([0, 0, 0, 0, 0]).every((v) => v === 0));
});

// The longest journey is remembered by a key that ids holding the separator cannot make the same for two maps (Codex, 2026-11-22).
guard('9b. The remembered longest journey of one map is not given', () => {
  const stops = [["a", "A", 0, 0], ["b|c", "BC", 100, 0], ["a|b", "AB", 200, 0], ["c", "C", 300, 0], ["d", "D", 400, 0]];
  const first = maps.build({ name: "one", stops, routes: [["a", "b|c", 3], ["c", "d", 4]] });
  const second = maps.build({ name: "two", stops, routes: [["a|b", "c", 3], ["c", "d", 4]] });
  const d1 = A.mapDiameter(first), d2 = A.mapDiameter(second);
  check("two maps whose routes joined with | read the same get each its own longest journey (4, then 7)", d1 === 4 && d2 === 7, `${d1}, ${d2}`);
});

// 10. The median of an even number of lengths is the mean of the middle two.
guard('10. The median of an even number of lengths is the mean o', () => {
  const m = chain([1, 2]);
  m.tickets = [{ id: "a", a: "c0", b: "c1", points: 1, set: "main" }, { id: "b", a: "c0", b: "c2", points: 3, set: "main" }];
  const figures = A.deckFigures(m, "main", S.evaluateTicketDeck(m, {}));
  check("the median of ticket lengths 1 and 3 is 2", figures.median === 2, String(figures.median));
});

// 11. A part of the map that was never joined to a stop is not a corner behind it.
guard('11. A part of the map that was never joined to a stop is ', () => {
  const stops = [["a", "A", 0, 0], ["b", "B", 10, 0], ["c", "C", 10, 10], ["d", "D", 0, 10], ...Array.from({ length: 12 }, (_, i) => [`z${i}`, `Z${i}`, 300 + 50 * i, 300])];
  const routes = [["a", "b", 1], ["b", "c", 1], ["c", "d", 1], ["d", "a", 1], ["a", "c", 1], ...Array.from({ length: 12 }, (_, i) => [`z${i}`, `z${(i + 1) % 12}`, 1])];
  const shape = A.networkShape(maps.build({ name: "apart", stops, routes }));
  check("a separate part is not a corner gated by a stop of another part", shape.corners.every((corner) => corner.routeIds.length > 0), JSON.stringify(shape.corners.map((c) => [c.stops.map((s) => s.id), c.gates.map((s) => s.id)])));
  check("and a separate square is no corner of itself: taking one of its stops away cuts the others off from nothing", shape.corners.length === 0, JSON.stringify(shape.corners.map((c) => [c.stops.map((s) => s.id), c.gates.map((s) => s.id)])));
});

// 12. A route that crosses the lane of a double route as it is drawn is a crossing.
guard('12. A route that crosses the lane of a double route as it', () => {
  const m = maps.build({ name: "lanes", stops: [["a", "A", 0, 100], ["b", "B", 200, 100], ["c", "C", 100, 0], ["d", "D", 100, 0]], routes: [["a", "b", 3], ["a", "b", 3]] });
  const lane = G.parallelPoints(m, m.routes[1]);
  // Where the lane runs beside the centre line, not at its ends, where both lanes meet at the stops.
  const midY = lane.reduce((far, p) => (Math.abs(p.y - 100) > Math.abs(far - 100) ? p.y : far), 100);
  // The lane is drawn as a gentle curve, a little further out at the middle than its points: the route reaches 3 units either side of it.
  m.stops[2].y = midY - 3; m.stops[3].y = midY + 3;
  m.routes.push({ id: "v", a: "c", b: "d", length: 1, type: "city", color: "red" });
  check("a short route across one lane of a double route, where it is drawn, is found as a crossing", Math.abs(midY - 100) > 3 && A.crossings(m).length >= 1, `lane at y ${midY.toFixed(1)}`);
});

// 15. Ticket lengths says why no ticket is in the bars, also when none is.
guard('15. Ticket lengths says why no ticket is in the bars, als', () => {
  check("with no regular ticket in the bars, the excluded ones are still explained", /longer than reach/.test(lengthsText.excludedSentence(1, 0)) && /long ticket/.test(lengthsText.excludedSentence(0, 2)) && lengthsText.excludedSentence(0, 0) === "");
});

// 16. A rule made from Small boards shows the small official maps' ranges.
guard('16. A rule made from Small boards shows the small officia', () => {
  check("a rule of one's own made from Small boards is measured against the small official maps", reference.officialFor({ id: "own", basedOn: "small" }).maxPerStop.join() === S.TICKET_SUGGESTER.officialSmall.maxPerStop.join() && reference.officialFor({ id: "own", basedOn: "classic" }) === S.TICKET_SUGGESTER.official && reference.officialFor({ id: "small" }).maxPerStop.join() === S.TICKET_SUGGESTER.officialSmall.maxPerStop.join());
});

// The measure itself: work counts, waiting does not. A fixed piece of work (about 0.15 s on the owner's machine) counts as work; 150 ms asleep
// (as a process waits while other programs have the machine) does not, so slow code still fails the checks above and a busy machine does not.
// The work is a count, not a time on the clock (Codex on 1.9.0: spinning until the clock said 150 ms could count little work on a busy machine).
{
  const [, busy] = cpuTime(() => { let n = 0; for (let i = 0; i < 6e7; i += 1) n = (n + i * 7) % 1000003; return n; });
  const [, asleep] = cpuTime(() => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 150));
  check("the timer counts work: a fixed piece of work counts at least 20 ms, and 150 ms asleep under 30", busy >= 20 && asleep < 30, `busy ${busy} ms, asleep ${asleep} ms`);
}

for (const line of ok) console.log(`  ok    ${line}`);
for (const line of bad) console.log(`  FAIL  ${line}`);
console.log(`\n${ok.length} passed, ${bad.length} failed`);
fs.rmSync(out, { recursive: true, force: true });
process.exit(bad.length ? 1 : 0);
