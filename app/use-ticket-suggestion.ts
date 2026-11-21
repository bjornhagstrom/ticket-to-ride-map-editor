"use client";

// Asks the worker for a suggested deck, and falls back to computing it here when a worker cannot be
// made — an older browser, or a page opened straight off the file system — or breaks.
import { useEffect, useRef, useState } from "react";
import type { MapData } from "./map-data";
import { suggestTickets, type TicketSuggestOptions } from "./ticket-suggester";
import { questionKey, readReply, type Suggestion } from "./suggestion-reply";

export type { Suggestion } from "./suggestion-reply";

// Each state of the map a number of its own, so a question is the map as it is and the options (Codex, 2026-11-22: lowering the wagon count kept the
// old deck on show, ready to be applied, until the new one came). The map is never changed in place, so a new state is a new object.
const stamps = new WeakMap<MapData, number>();
let lastStamp = 0;
const stampOf = (data: MapData): number => { let stamp = stamps.get(data); if (stamp === undefined) { stamp = ++lastStamp; stamps.set(data, stamp); } return stamp; };

export function useTicketSuggestion(active: boolean, data: MapData, options: Partial<TicketSuggestOptions>): { suggestion: Suggestion | null; busy: boolean; error?: string } {
  // What has been worked out, and for which question. Whether the answer is still being worked out
  // is read off those two rather than stored, so nothing has to be set while an effect runs.
  const [result, setResult] = useState<{ key: string; suggestion: Suggestion | null; error?: string } | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const requestRef = useRef(0);
  const pendingRef = useRef(false);
  // The options object is new on every render, so everything keys off its contents.
  const optionsKey = JSON.stringify(options);
  const key = questionKey(stampOf(data), options);

  useEffect(() => {
    if (!active) return;
    const request = ++requestRef.current;
    // A deck still being built for an older question is stopped rather than left to finish before this one (Codex: changes queued whole builds).
    if (pendingRef.current && workerRef.current) { workerRef.current.terminate(); workerRef.current = null; }
    pendingRef.current = false;

    if (!workerRef.current && typeof Worker !== "undefined") {
      try { workerRef.current = new Worker(new URL("./ticket-suggester.worker.ts", import.meta.url)); }
      catch { workerRef.current = null; }
    }
    const worker = workerRef.current;
    // Here, on the next tick, accepting the pause; an error is said rather than left as a wait that never ends.
    const here = () => window.setTimeout(() => {
      try { setResult({ key, suggestion: suggestTickets(data, JSON.parse(optionsKey)) }); }
      catch (error) { setResult({ key, suggestion: null, error: error instanceof Error ? error.message : String(error) }); }
    }, 0);
    if (!worker) {
      const timer = here();
      return () => window.clearTimeout(timer);
    }

    let fallback = 0;
    const onMessage = (event: MessageEvent<{ id: number; result?: Suggestion; error?: string }>) => {
      const reply = readReply(event.data, request);
      if (reply.kind === "ignore") return;
      pendingRef.current = false;
      if (reply.kind === "result") setResult({ key, suggestion: reply.result });
      else setResult({ key, suggestion: null, error: reply.message });
    };
    // The worker could not be loaded, or broke: the deck is worked out here instead.
    const onError = () => {
      if (requestRef.current !== request) return;
      pendingRef.current = false;
      worker.terminate();
      if (workerRef.current === worker) workerRef.current = null;
      fallback = here();
    };
    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError);
    pendingRef.current = true;
    worker.postMessage({ id: request, data, options: JSON.parse(optionsKey) });
    return () => { worker.removeEventListener("message", onMessage); worker.removeEventListener("error", onError); window.clearTimeout(fallback); };
  }, [active, data, key, optionsKey]);

  useEffect(() => () => { workerRef.current?.terminate(); workerRef.current = null; }, []);

  if (!active) return { suggestion: null, busy: false };
  const current = result?.key === key;
  return { suggestion: current ? result.suggestion : result?.suggestion ?? null, busy: !current, error: current ? result.error : undefined };
}
