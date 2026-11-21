// Why some tickets are not in the bars of Ticket lengths, said whether or not any ticket is (Codex, 2026-11-22: a deck whose every ticket was left
// out said only that it had none).
export function excludedSentence(skipped: number, long: number): string {
  const parts: string[] = [];
  if (skipped > 0) parts.push(`${skipped} ticket${skipped === 1 ? " is" : "s are"} not in the bars: longer than reach, or to a stop nothing reaches.`);
  if (long > 0) parts.push(`${long} long ticket${long === 1 ? " is" : "s are"} kept apart from them.`);
  return parts.join(" ");
}
