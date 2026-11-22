"use client";

// The visits on the About page (the owner's wish, 2026-11-21): read from the file the server writes each morning (visit-stats-data.ts). Nothing is shown
// until the file is read, and nothing at all when it cannot be: on this machine, or with an error page in its place, the section is simply not there.
import { useEffect, useRef, useState } from "react";
import { plural } from "./plural";
import { VISIT_STATS_URL, VISIT_STATS_MAX_BYTES, lastDays, parseVisitStats, visitWeeks, type DayVisits, type WeekVisits } from "./visit-stats-data";

const day = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const sources = (counts: { bgg: number; youtube: number; github: number }) =>
  [counts.bgg && `${counts.bgg} from BoardGameGeek`, counts.youtube && `${counts.youtube} from YouTube`, counts.github && `${counts.github} from GitHub`].filter(Boolean) as string[];
const weekSays = (week: WeekVisits) => {
  const from = sources(week);
  // A week the file holds only part of (the first, and the one going on) says so, so a short bar is not read as a quiet week.
  return `Week of ${day(week.monday)}${week.days < 7 ? ` (${plural(week.days, "day", "days")} of it)` : ""}: ${plural(week.visitors, "visitor", "visitors")}, ${plural(week.loads, "page load", "page loads")}${from.length ? `; ${from.join(", ")}` : ""}`;
};

// The chart shows the last half year; the table below it has every week.
const WEEKS_DRAWN = 26;

export function VisitStats() {
  const [days, setDays] = useState<DayVisits[] | null>(null);
  const [lit, setLit] = useState<number | null>(null);
  // Drawn at the width it has, so the numbers on the axis are the same size on a phone as on a computer.
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(680);
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setWidth(Math.max(240, Math.round(element.clientWidth))));
    observer.observe(element);
    return () => observer.disconnect();
  }, [days]);
  useEffect(() => {
    let live = true;
    // Never sent on to another place, and not read at all when it says it is larger than the file can be (Codex, 2026-11-22: a redirect was followed,
    // and the size was checked only after the whole answer was read).
    fetch(VISIT_STATS_URL, { cache: "no-store", redirect: "error" })
      .then((response) => (response.ok && Number(response.headers.get("content-length") ?? 0) <= VISIT_STATS_MAX_BYTES ? response.text() : ""))
      .then((text) => { if (live) setDays(parseVisitStats(text)); })
      .catch(() => { if (live) setDays([]); });
    return () => { live = false; };
  }, []);
  if (!days || !days.length) return null;

  const month = lastDays(days, 30);
  const visitors30 = month.reduce((sum, d) => sum + d.visitors, 0), loads30 = month.reduce((sum, d) => sum + d.loads, 0);
  const all = days.reduce((sum, d) => ({ bgg: sum.bgg + d.bgg, youtube: sum.youtube + d.youtube, github: sum.github + d.github }), { bgg: 0, youtube: 0, github: 0 });
  const from = sources(all);
  const weeks = visitWeeks(days);
  const drawn = weeks.slice(-WEEKS_DRAWN);

  // The bars: one a week, visitors, from a baseline at zero; four grid lines at round steps.
  const W = width, H = width < 480 ? 170 : 200, left = 28, right = 4, top = 10, bottom = 24;
  const plotW = W - left - right, plotH = H - top - bottom;
  const step = Math.max(1, Math.ceil(Math.max(...drawn.map((w) => w.visitors), 4) / 4));
  const yMax = step * 4;
  const slot = plotW / drawn.length, barW = Math.min(36, Math.max(4, slot - 4));
  const base = top + plotH;
  const y = (value: number) => base - (value / yMax) * plotH;
  const barPath = (x: number, h: number) => {
    const r = Math.min(4, barW / 2, h);
    return `M${x},${base} V${base - h + r} Q${x},${base - h} ${x + r},${base - h} H${x + barW - r} Q${x + barW},${base - h} ${x + barW},${base - h + r} V${base} Z`;
  };
  const shown = lit === null ? null : drawn[lit];
  const labelAt: number[] = [];
  const newest = new Date(`${days[days.length - 1].date}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

  return <section className="about-visits" aria-labelledby="about-visits-heading">
    <h2 id="about-visits-heading">How many use it</h2>
    <p>
      In the last 30 days, {plural(visitors30, "visitor", "visitors")} opened the editor {plural(loads30, "time", "times")}.
      {from.length ? ` Since ${day(days[0].date)}, links have brought ${from.join(", ")}.` : ""}
    </p>
    <div className="visit-chart" ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`Visitors a week, the last ${drawn.length} weeks`} onMouseLeave={() => setLit(null)}>
        {Array.from({ length: 5 }, (_, i) => i * step).map((value) => <g key={value} className="visit-grid">
          <line x1={left} x2={W - right} y1={y(value)} y2={y(value)} />
          <text x={left - 6} y={y(value) + 4} textAnchor="end">{value}</text>
        </g>)}
        {drawn.map((week, i) => {
          const x = left + i * slot + (slot - barW) / 2, h = Math.max(week.visitors ? 2 : 0, base - y(week.visitors));
          // A month's name under its first week, when there is room for it after the one before (about 44 px a name).
          const newMonth = i === 0 || week.monday.slice(0, 7) !== drawn[i - 1].monday.slice(0, 7);
          const labelled = newMonth && labelAt.every((at) => Math.abs(at - i) * slot >= 46) && labelAt.push(i) > 0;
          return <g key={week.monday}>
            {/* The whole column is the target, not only the bar: a week of one visitor is as easy to point at as a busy one. */}
            <rect className="visit-hit" x={left + i * slot} y={top} width={slot} height={plotH} onMouseEnter={() => setLit(i)} />
            <path className={lit === i ? "visit-bar lit" : "visit-bar"} d={barPath(x, h)} tabIndex={0} role="img" aria-label={weekSays(week)}
              onMouseEnter={() => setLit(i)} onFocus={() => setLit(i)} onBlur={() => setLit(null)} />
            {labelled && <text className="visit-axis" x={left + i * slot + slot / 2} y={H - 6} textAnchor="middle">{day(week.monday)}</text>}
          </g>;
        })}
      </svg>
      <p className={shown ? "visit-tip" : "visit-tip idle"} role="status">{shown ? weekSays(shown) : "Point at a week, or move to it with Tab, to see its numbers."}</p>
    </div>
    <details>
      <summary>The weeks as a table</summary>
      <p className="visit-scroll-hint">The table is wider than the screen: move it sideways.</p>
      <div className="visit-table" tabIndex={0} role="region" aria-label="The weeks as a table">
        <table>
          <thead><tr><th scope="col">Week of</th><th scope="col">Visitors</th><th scope="col">Page loads</th><th scope="col">From BoardGameGeek</th><th scope="col">From YouTube</th><th scope="col">From GitHub</th></tr></thead>
          <tbody>{[...weeks].reverse().map((week) => <tr key={week.monday}><th scope="row">{day(week.monday)}</th><td>{week.visitors}</td><td>{week.loads}</td><td>{week.bgg}</td><td>{week.youtube}</td><td>{week.github}</td></tr>)}</tbody>
        </table>
      </div>
    </details>
    <p className="about-note">
      Counted from the web server&apos;s logs, with no cookies and nothing in the editor itself, up to {newest}. A visitor is one address on one day,
      so someone who comes back on another day is counted again; bots are left out. A link is counted by where it came from; BoardGameGeek does not
      say, so visits from there count as direct ones. Updated each morning with the day before.
    </p>
  </section>;
}
