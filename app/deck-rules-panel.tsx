"use client";

// The rules the ticket suggester follows on this map. Our four sets are shown as they are and cannot
// be changed; a set of the map's own is made from one of them and can be. The map chooses which one
// the suggester follows. Shares are kept as fractions and shown as percentages.
import { Plus, Trash2 } from "lucide-react";
import { CommitNumberInput } from "./commit-number-input";
import { officialFor } from "./deck-rule-reference";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { TensionSlider } from "./tension-slider";
import { deckRuleFor, deckRules, defaultStyle, type DeckRule } from "./map-analysis";
import { tensionOf, type DeckRuleSet, type MapData } from "./map-data";

// Short enough to sit on one line above a field; how far a ticket reaches, as a share of reach.
export const BIN_LABELS = ["< 30 %", "30–45 %", "45–60 %", "60–75 %", "75 %+"];
// The same bands in words, for the deck rules: how far across the map a ticket reaches.
const REACH_WORDS = ["under 30 % of reach", "30–45 % of reach", "45–60 % of reach", "60–75 % of reach", "75 % of reach or more"];
const pct = (share: number) => Math.round(share * 1000) / 10;
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
// "relative" and "point" in TICKET_SUGGESTER: how far from the middle of the map a deck's tickets end.
const PERIPHERY = {
  relative: "Long ones at least as far out as an average stop, short ones at most; no set distance",
  point: "Long ones 0.62 from the middle, the USA deck's own distance; short ones 0.05 inside an average stop",
};
const signed = (value: number) => `${value > 0 ? "+" : value < 0 ? "−" : "±"}${Math.abs(value).toFixed(2)}`;
// What a copy of one of ours starts with: Generic's no preference, or Classic's and Europe's point
// targets, as near as a distance from the average stop comes (0.62 is +0.21 on the USA map).
const endsFrom = (rule: DeckRule): { longEnds: number | null; shortEnds: number | null } =>
  rule.custom ? { longEnds: rule.longEnds ?? null, shortEnds: rule.shortEnds ?? null }
    : rule.periphery === "point" ? { longEnds: 0.21, shortEnds: -0.05 } : { longEnds: null, shortEnds: null };

export function DeckRulesPanel({ data, change }: { data: MapData; change: (fn: (draft: MapData) => MapData) => void }) {
  const rules = deckRules(data);
  const chosenId = data.deckRule ?? defaultStyle(data);
  const chosen = deckRuleFor(data, chosenId);
  const choose = (id: string) => change((draft) => { draft.deckRule = id; return draft; });
  const createFrom = (base: DeckRule) => change((draft) => {
    const id = `rules-${Date.now()}`;
    const own: DeckRuleSet = {
      id, label: `${base.label} (own)`, basedOn: base.custom ? base.basedOn : base.id,
      ticketsPerStop: base.ticketsPerStop, longPerStop: base.longPerStop, bins: [...base.bins],
      longRange: base.longRange ? [base.longRange[0], base.longRange[1]] : null, bonusFrom: base.bonusFrom,
      lengthCap: base.lengthCap, maxPerStop: base.maxPerStop, dupRate: base.dupRate, periphery: base.periphery,
      ...endsFrom(base),
    };
    draft.deckRules = [...(draft.deckRules ?? []), own];
    draft.deckRule = id;
    return draft;
  });
  const update = (id: string, patch: Partial<DeckRuleSet>) => change((draft) => {
    draft.deckRules = (draft.deckRules ?? []).map((rule) => rule.id === id ? { ...rule, ...patch } : rule);
    return draft;
  });
  const remove = (id: string) => change((draft) => {
    draft.deckRules = (draft.deckRules ?? []).filter((rule) => rule.id !== id);
    if (!draft.deckRules.length) draft.deckRules = undefined;
    if (draft.deckRule === id) draft.deckRule = undefined;
    return draft;
  });
  const why = chosen.id === "small" ? "this board is small, so it starts on the rules made from New York and Amsterdam" : "it is the average of the seven classic official maps";

  return <div className="deck-rules">
    <fieldset className="deck-rule-list">
      <legend>Rules for building a full deck of tickets on this map</legend>
      {rules.map((rule) => <label key={rule.id} className={cn("deck-rule-choice", rule.id === chosen.id && "chosen")}>
        <input type="radio" name="deck-rule" aria-label={rule.label} checked={rule.id === chosen.id} onChange={() => choose(rule.id)} />
        <span><strong>{rule.label}</strong><small>{rule.custom ? "this map's own" : "ours, fixed"}</small></span>
      </label>)}
    </fieldset>
    {/* How tense a full deck built for this map is; Build a full deck of tickets starts from it. */}
    <TensionSlider className="deck-tension-choice" legend="How tense a full deck of tickets is" name="map-tension" value={tensionOf(data)} onChange={(level) => change((draft) => { draft.deckTension = level; return draft; })} />
    {data.deckRule === undefined && <p className="helper deck-rule-default">Nothing chosen yet, so a full deck of tickets is built on {chosen.label}, because {why}. Choose a set to fix it for this map.</p>}
    <div className="deck-rule-values">
      {chosen.custom ? <OwnRuleFields rule={chosen} onChange={(patch) => update(chosen.id, patch)} onDelete={() => remove(chosen.id)} /> : <FixedRuleValues rule={chosen} />}
      {!chosen.custom && <Button size="sm" variant="outline" onClick={() => createFrom(chosen)}><Plus />Create your own from {chosen.label}</Button>}
      <p className="helper">{data.ticketMix
        ? "This map has its own ticket mix, below. A full deck of tickets is built to that mix rather than to these length shares."
        : "A full deck of tickets follows these length shares until you change the ticket mix below; from then on it is built to the map's own mix instead."}</p>
    </div>
  </div>;
}

// Ours, shown as they are: what each value is, and where the official decks measure.
function FixedRuleValues({ rule }: { rule: DeckRule }) {
  // The small boards' rules are set against what the two small official maps measure, the others against the large ones.
  const small = rule.id === "small";
  const official = officialFor(rule);
  const row = (label: string, value: string, range?: string) => <div key={label}><dt>{label}</dt><dd>{value}{range && <small> · {small ? "small official maps" : "official"} {range}</small>}</dd></div>;
  return <>
    <p className="helper">{rule.blurb}</p>
    <dl className="deck-rule-table">
      {row("Tickets per stop", String(rule.ticketsPerStop), `${official.perStop[0]}–${official.perStop[1]}`)}
      {row("Long deck, per stop", rule.longPerStop ? String(rule.longPerStop) : "none")}
      <div key="lengths"><dt>How long the tickets are</dt><dd><ul className="deck-rule-lengths">{rule.bins.map((share, index) => <li key={index}>{pct(share)} % of the tickets are {REACH_WORDS[index]}</li>)}</ul><small>Reach is the longest regular ticket this style asks for: a share of a player&apos;s wagons ({pct(rule.lengthCap)} % of the wagons), not the length of the map.</small></dd></div>
      {row("Long tickets reach", rule.longRange ? `${pct(rule.longRange[0])}–${pct(rule.longRange[1])} % of reach` : "no separate long deck")}
      {row("Extra points for the longest tickets", rule.bonusFrom === null ? "none: a ticket is worth its distance" : `+1 for a ticket of ${pct(rule.bonusFrom)} % of reach or more, +2 for the single longest`)}
      {row("Longest regular ticket", `${pct(rule.lengthCap)} % of the wagons`, `${pct(official.lengthCap[0])}–${pct(official.lengthCap[1])} %`)}
      {row("Most tickets on one stop", String(rule.maxPerStop), `${official.maxPerStop[0]}–${official.maxPerStop[1]}`)}
      {row("Near-duplicate tickets", `${pct(rule.dupRate)} %`, `${official.dupPct[0]}–${official.dupPct[1]} %`)}
      {row("Where tickets start and end", rule.periphery === "relative" ? PERIPHERY.relative : PERIPHERY.point)}
    </dl>
  </>;
}

// The map's own: every value can be changed, and lengths that do not add up are flagged.
function OwnRuleFields({ rule, onChange, onDelete }: { rule: DeckRule; onChange: (patch: Partial<DeckRuleSet>) => void; onDelete: () => void }) {
  const official = officialFor(rule);
  const number = (id: string, label: string, value: number, apply: (value: number) => void, step = 0.05, hint?: string) => <div key={id}>
    <Label htmlFor={id}>{label}</Label>
    <CommitNumberInput id={id} type="number" step={step} value={value} onCommit={(text) => { const next = Number(text); if (text.trim() !== "" && Number.isFinite(next)) apply(next); }} />
    {hint && <small className="deck-rule-hint">{hint}</small>}
  </div>;
  const binTotal = Math.round(rule.bins.reduce((sum, share) => sum + share, 0) * 1000) / 10;
  const setBin = (index: number, percent: number) => onChange({ bins: rule.bins.map((share, i) => i === index ? clamp(percent, 0, 100) / 100 : share) });
  const optionalPct = (id: string, label: string, value: number | null, apply: (value: number | null) => void) => <div key={id}>
    <Label htmlFor={id}>{label}</Label>
    <CommitNumberInput id={id} type="number" step={1} placeholder="none" value={value === null ? "" : pct(value)} onCommit={(text) => apply(text.trim() === "" ? null : clamp(Number(text) || 0, 0, 100) / 100)} />
  </div>;
  return <>
    <div><Label htmlFor="rule-name">Name</Label><Input id="rule-name" value={rule.label} onChange={(event) => onChange({ label: event.target.value })} /></div>
    <p className="helper">{rule.blurb}</p>
    <div className="deck-rule-fields">
      {number("rule-tickets-per-stop", "Tickets per stop", rule.ticketsPerStop, (value) => onChange({ ticketsPerStop: clamp(value, 0.05, 5) }), 0.05, `official ${official.perStop[0]}–${official.perStop[1]}`)}
      {number("rule-long-per-stop", "Long deck, per stop", rule.longPerStop, (value) => onChange({ longPerStop: clamp(value, 0, 2) }), 0.01)}
      {number("rule-max-per-stop", "Most tickets on one stop", rule.maxPerStop, (value) => onChange({ maxPerStop: Math.max(1, Math.round(value)) }), 1, `official ${official.maxPerStop[0]}–${official.maxPerStop[1]}`)}
      {number("rule-length-cap", "Longest regular ticket, % of the wagons", pct(rule.lengthCap), (value) => onChange({ lengthCap: clamp(value, 1, 100) / 100 }), 1, `official ${pct(official.lengthCap[0])}–${pct(official.lengthCap[1])} %`)}
      {number("rule-dup-rate", "Near-duplicate tickets, %", pct(rule.dupRate), (value) => onChange({ dupRate: clamp(value, 0, 100) / 100 }), 0.5, `official ${official.dupPct[0]}–${official.dupPct[1]} %`)}
      {optionalPct("rule-bonus-from", "Bonus from, % of reach", rule.bonusFrom, (value) => onChange({ bonusFrom: value }))}
      {optionalPct("rule-long-from", "Long deck reaches from, %", rule.longRange ? rule.longRange[0] : null, (value) => onChange({ longRange: value === null ? null : [value, Math.max(value, rule.longRange?.[1] ?? 1)] }))}
      <div className="deck-rule-wide deck-rule-ends">
        <Label>Where tickets start and end</Label>
        <small className="deck-rule-hint">Measured from this map&apos;s average stop, on a scale from the middle of the map (0) to its edge (1). The official decks end long tickets further out and short ones mostly a little further in.</small>
        <EndControl id="rule-long-ends" label="Long tickets end, further out than an average stop" value={rule.longEnds ?? null} fallback={0.17} min={-0.1} max={0.35} official={official.longEnds} onChange={(value) => onChange({ longEnds: value, shortEnds: rule.shortEnds ?? null })} />
        <EndControl id="rule-short-ends" label="Short tickets end, further out (+) or in (−) than an average stop" value={rule.shortEnds ?? null} fallback={-0.07} min={-0.25} max={0.1} official={official.shortEnds} onChange={(value) => onChange({ shortEnds: value, longEnds: rule.longEnds ?? null })} />
        {(rule.basedOn === "classic" || rule.basedOn === "europe") && <small className="deck-rule-hint">Made from {rule.basedOn === "europe" ? "Europe" : "Classic"}, which aims its long tickets at 0.62 from the middle, the USA deck&apos;s own distance. Here that is +0.21 from an average stop: the same on a map shaped like the USA&apos;s, a little different on others.</small>}
      </div>
    </div>
    <Label>Lengths: share of the regular deck in each band</Label>
    <small className="deck-rule-hint">Bands are how long a ticket is, as a share of reach: the longest regular ticket this style asks for, a share of a player&apos;s wagons.</small>
    <div className="deck-rule-bins">
      {rule.bins.map((share, index) => <div key={index}>
        <Label htmlFor={`rule-bin-${index}`}>{BIN_LABELS[index]}</Label>
        <Input id={`rule-bin-${index}`} type="number" step={1} min={0} max={100} value={pct(share)} onChange={(event) => setBin(index, Number(event.target.value) || 0)} />
      </div>)}
    </div>
    <p className={cn("helper", Math.abs(binTotal - 100) > 1 && "helper-warning")}>{Math.abs(binTotal - 100) > 1 ? `These add up to ${binTotal} %, not 100 %. The editor scales them when it builds a deck, but the shares will not mean what they say.` : "Reach is the longest ticket a player can build with the map's wagons."}</p>
    <Button size="sm" variant="ghost" onClick={onDelete}><Trash2 />Delete this set</Button>
  </>;
}

// One end of the deck: no preference (only the wrong side of the average stop counts), or a distance
// from the average stop, with every official deck's own value beside it to compare against.
function EndControl({ id, label, value, fallback, min, max, official: marks, onChange }: { id: string; label: string; value: number | null; fallback: number; min: number; max: number; official: [string, number][]; onChange: (value: number | null) => void }) {
  const any = value === null;
  return <div className="deck-rule-end">
    <Label htmlFor={id}>{label}</Label>
    <label className="checkbox-row"><input type="checkbox" id={`${id}-any`} checked={any} onChange={(event) => onChange(event.target.checked ? null : fallback)} />No preference: only the wrong side of an average stop counts</label>
    <div className="deck-rule-end-row">
      <input id={id} className="range-input" type="range" min={min} max={max} step={0.01} disabled={any} value={any ? fallback : value}
        onChange={(event) => onChange(Math.round(Number(event.target.value) * 100) / 100)} />
      <output htmlFor={id}>{any ? "any" : signed(value)}</output>
    </div>
    <small className="deck-rule-hint">Official decks: {marks.map(([name, mark]) => `${name} ${signed(mark)}`).join(" · ")}</small>
  </div>;
}
