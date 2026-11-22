// The visits to the editor, as the About page shows them (the owner's wish, 2026-11-21: public, on the About page). The numbers come from the web
// server's access logs, not from the editor: a script on the server (outside the repository) writes /ttr-stats/stats.csv every morning, one line a day,
// with no addresses in it. Nothing here counts anything; it only reads that file, and a file it cannot read is no statistics.

export type DayVisits = { date: string; loads: number; visitors: number; youtube: number; bgg: number; github: number };
export type WeekVisits = { monday: string; days: number; loads: number; visitors: number; youtube: number; bgg: number; github: number };

/** Where the server puts the file: beside the editor's folder, so a new release of the editor does not take it away. */
export const VISIT_STATS_URL = "/ttr-stats/stats.csv";

const HEADER = ["date", "page_loads", "visitors", "from_youtube", "from_bgg", "from_github"];
const count = (text: string | undefined): number | null => (text !== undefined && /^\d{1,7}$/.test(text.trim()) ? Number(text.trim()) : null);

/** A date as YYYY-MM-DD that is in the calendar: 2026-13-01 and 2026-02-30 are not, and would fail everything that counts weeks from them. */
const realDate = (text: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || text < "1000") return false;
  const day = new Date(`${text}T12:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === text;
};

/** The most of the file that is read: the server writes a line of about 25 bytes a day, so this is twenty years; anything larger is not the file. */
export const VISIT_STATS_MAX_BYTES = 200_000;

/** The days of the file, oldest first. A file without the header is none (an error page, say), and so is one larger than the limit; a line that is
 * not a date and six counts is left out, and the rest is shown. */
/** The body of an answer, read no further than `max` bytes: "" when it is longer, whatever its headers said (Codex, 2026-11-22: with no length
 * given, the whole body was read, and a long file of wide characters passed a check that counted characters). */
export async function readCappedText(response: Response, max: number = VISIT_STATS_MAX_BYTES): Promise<string> {
  if (Number(response.headers.get("content-length") ?? 0) > max) return "";
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) { await reader.cancel().catch(() => undefined); return ""; }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) { all.set(chunk, at); at += chunk.byteLength; }
  return new TextDecoder().decode(all);
}
export function parseVisitStats(text: string): DayVisits[] {
  if (text.length > VISIT_STATS_MAX_BYTES) return [];
  const lines = text.replace(/\r/g, "").trim().split("\n");
  if (lines[0]?.split(",").map((cell) => cell.trim()).join(",") !== HEADER.join(",")) return [];
  const days = new Map<string, DayVisits>();
  for (const line of lines.slice(1)) {
    const [date, ...cells] = line.split(",");
    if (!realDate(date?.trim() ?? "") || cells.length !== 5) continue;
    const [loads, visitors, youtube, bgg, github] = cells.map(count);
    if (loads === null || visitors === null || youtube === null || bgg === null || github === null || visitors > loads) continue;
    days.set(date.trim(), { date: date.trim(), loads, visitors, youtube, bgg, github });
  }
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** The Monday of a day's week (dates as written, read at noon so no time zone moves them a day). */
export function mondayOf(date: string): string {
  const day = new Date(`${date}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}

/** The days added up week by week, Monday first, oldest week first. */
export function visitWeeks(days: DayVisits[]): WeekVisits[] {
  const weeks = new Map<string, WeekVisits>();
  for (const day of days) {
    const monday = mondayOf(day.date);
    const week = weeks.get(monday) ?? { monday, days: 0, loads: 0, visitors: 0, youtube: 0, bgg: 0, github: 0 };
    week.days += 1; week.loads += day.loads; week.visitors += day.visitors; week.youtube += day.youtube; week.bgg += day.bgg; week.github += day.github;
    weeks.set(monday, week);
  }
  return [...weeks.values()].sort((a, b) => a.monday.localeCompare(b.monday));
}

/** The last `n` days of the file, counted back from its newest day (not from today: the file is written each morning with the day before). */
export function lastDays(days: DayVisits[], n: number): DayVisits[] {
  if (!days.length) return [];
  const newest = new Date(`${days[days.length - 1].date}T12:00:00Z`);
  newest.setUTCDate(newest.getUTCDate() - (n - 1));
  const from = newest.toISOString().slice(0, 10);
  return days.filter((day) => day.date >= from);
}
