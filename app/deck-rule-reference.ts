// The official figures a deck rule is set beside: the small official maps for Small boards and a rule made from it, the large ones for the rest
// (Codex, 2026-11-22: a rule copied from Small boards showed the large maps' ranges).
import { TICKET_SUGGESTER } from "./ticket-suggester";

export function officialFor(rule: { id: string; basedOn?: string }) {
  return rule.id === "small" || rule.basedOn === "small" ? { ...TICKET_SUGGESTER.official, ...TICKET_SUGGESTER.officialSmall } : TICKET_SUGGESTER.official;
}
