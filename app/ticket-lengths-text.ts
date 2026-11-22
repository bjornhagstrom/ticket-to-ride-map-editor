// Why some tickets are not in the bars of Ticket lengths, said whether or not any ticket is (Codex, 2026-11-22: a deck whose every ticket was left
// out said only that it had none).
export function excludedSentence(skipped: number, long: number): string {
  const parts: string[] = [];
  if (skipped > 0) parts.push(`${skipped} ticket${skipped === 1 ? " is" : "s are"} not in the bars: longer than reach, or to a stop nothing reaches.`);
  if (long > 0) parts.push(`${long} long ticket${long === 1 ? " is" : "s are"} kept apart from them.`);
  return parts.join(" ");
}

// The target count of each length band, as the scorer reads the shares: scaled to add up to the whole (Codex, 2026-11-22: shares of 50/50/50 were
// shown as 6/6/6 of 12 while the scorer aimed at 4/4/4).
export function binTargets(shares: number[], regular: number): string[] {
  const sum = shares.reduce((a, b) => a + b, 0);
  return shares.map((share) => (sum > 0 ? (share / sum) * regular : 0).toFixed(1));
}
