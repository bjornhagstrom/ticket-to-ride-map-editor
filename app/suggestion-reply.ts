// The rules of the conversation between the deck dialog and the worker that builds a deck (Codex's review of 1.8.1, 2026-11-22), apart from React
// so they can be tried on their own (tests/codex-analysis.cjs).
import type { TicketDeckReport, TicketSuggestOptions } from "./ticket-suggester";
import type { Ticket } from "./map-data";

export type Suggestion = { tickets: Ticket[]; report: TicketDeckReport };

/** A question is the map as it is and the options: a lower wagon count is a new question, not the old answer (it was the options alone). */
export const questionKey = (mapStamp: number, options: Partial<TicketSuggestOptions>): string => `${mapStamp}|${JSON.stringify(options)}`;

/** What a message from the worker is to the request waiting for it: its answer, an error that ends the wait, or nothing (an older request). */
export function readReply(message: { id?: unknown; result?: Suggestion; error?: unknown }, request: number): { kind: "result"; result: Suggestion } | { kind: "error"; message: string } | { kind: "ignore" } {
  if (!message || message.id !== request) return { kind: "ignore" };
  if (message.result) return { kind: "result", result: message.result };
  if (message.error !== undefined) return { kind: "error", message: String(message.error) };
  return { kind: "ignore" };
}

/** The answer without what nothing in the editor reads (every reachable pair, thousands on a large map), so less is copied back from the worker. */
export const lighten = (suggestion: Suggestion): Suggestion => ({ ...suggestion, report: { ...suggestion.report, reachablePairs: [] } });
