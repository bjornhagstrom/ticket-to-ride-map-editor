"use client";

// Help → Build a map with AI (the owner, 2026-11-22): a prompt to copy into an AI assistant of the person's own choosing, which answers with the two
// spreadsheets the editor imports. The editor sends nothing anywhere. Kept in this file and app/ai-guide-text.ts, with a menu item and a few lines in
// map-editor.tsx, so that the whole of it can be taken out again in one step.
import { useMemo, useState } from "react";
import { Copy, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AI_EXAMPLE, aiMapPrompt, fileSlug, lengthDistances, mostStops, type GuideMap } from "./ai-guide-text";

export function AiGuideDialog({ open, onOpenChange, map, mapName, onImport }: { open: boolean; onOpenChange: (open: boolean) => void; map: GuideMap; mapName: string; onImport: () => void }) {
  // What a person types stays while the guide is closed and opened again (the review of 1.9.0: it was lost each time, also on a trip to Settings
  // for a standing board). Until something is typed, the name follows the open map's (not the example's or the blank one's) and the number of
  // stops follows what the board holds.
  const [nameText, setNameText] = useState<string | null>(null);
  const name = nameText ?? (/^(Example map( with problems)?|Untitled map|New map)?$/i.test(mapName.trim()) ? "" : mapName);
  const [subject, setSubject] = useState("");
  const [wishes, setWishes] = useState("");
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  // The board, by value: a map's own panels or wagon come as a new object on every change, and the table is worth working out once per board.
  const boardKey = JSON.stringify([map.format, map.orientation ?? null, map.panelMm ?? null, map.wagonMm ?? null, map.laneGapMm ?? null]);
  const board = useMemo<GuideMap>(() => { const [format, orientation, panelMm, wagonMm, laneGapMm] = JSON.parse(boardKey); return { format, orientation: orientation ?? undefined, panelMm: panelMm ?? undefined, wagonMm: wagonMm ?? undefined, laneGapMm: laneGapMm ?? undefined }; }, [boardKey]);
  // The table is the costly part (it measures with routeSpacing): worked out once per board, and handed to the prompt and to the count of stops.
  const table = useMemo(() => lengthDistances(board), [board]);
  const most = useMemo(() => mostStops(board, table), [board, table]);
  // The number is typed freely (a 25 typed key by key must not turn into 8 on the 2) and held to 8 to the board's most; while the field is not
  // being typed in it shows the number held, so the field and the prompt always agree (Codex on 1.9.0: a small board showed 40 and asked for 32).
  // Only typing records a number: focus alone does not, so an untouched field keeps following the board (Codex, second look).
  const [stopsText, setStopsText] = useState<string | null>(null);
  const [typingStops, setTypingStops] = useState(false);
  const held = (text: string | null) => { const n = Math.round(Number(text)); return text !== null && text.trim() !== "" && Number.isFinite(n) ? Math.max(8, Math.min(most, n)) : Math.min(40, most); };
  const stops = held(stopsText);
  const prompt = useMemo(() => aiMapPrompt({ name, subject, stops, wishes, map: board, table }), [name, subject, stops, wishes, board, table]);
  const slug = fileSlug(name);
  const copy = async () => {
    try { await navigator.clipboard.writeText(prompt); setCopied("yes"); }
    catch { setCopied("no"); }
  };
  return <Dialog open={open} onOpenChange={(next) => { onOpenChange(next); if (!next) setCopied(null); }}>
    <DialogContent className="ai-guide-dialog">
      <DialogHeader>
        <DialogTitle>Build a map with AI</DialogTitle>
        <DialogDescription>An AI assistant can make a first draft of a map: the stops and the routes between them. You give it the prompt below, it answers with two spreadsheets, and you import them here. The editor sends nothing anywhere: you carry the prompt there and the files back.</DialogDescription>
      </DialogHeader>
      <ol className="ai-guide-steps">
        <li>Give the map a name, say what it is of and about how many stops it should have, and write your own wishes in their box. Is the land taller than it is wide, as Sweden or Italy? Then first choose <b>Portrait (standing)</b> in Settings: north stays at the top, and the prompt follows the board.</li>
        <li>Copy the prompt and paste it into the AI assistant you use.</li>
        <li>Download the two files it makes, <b>{slug}-stops.csv</b> and <b>{slug}-routes.csv</b>. If it shows them as text instead, save each block under that name.</li>
        <li>Import them with <b>Import the spreadsheets</b> below, then drag the stops into place and make the map your own.</li>
      </ol>
      <div className="ai-guide-fields">
        <div><Label htmlFor="ai-name">Name of the map</Label><Input id="ai-name" value={name} placeholder="Sweden 1900" onChange={(event) => { setNameText(event.target.value); setCopied(null); }} /><p className="helper">The files are named after it: {slug}-stops.csv</p></div>
        <div><Label htmlFor="ai-subject">What the map is of</Label><Input id="ai-subject" value={subject} placeholder="the railways of Sweden around 1900" onChange={(event) => { setSubject(event.target.value); setCopied(null); }} /></div>
        <div><Label htmlFor="ai-stops">Stops, about</Label><Input id="ai-stops" type="number" min={8} max={most} value={typingStops && stopsText !== null ? stopsText : String(stops)} onFocus={() => setTypingStops(true)} onChange={(event) => { setStopsText(event.target.value); setCopied(null); }} onBlur={() => setTypingStops(false)} onKeyDown={(event) => { if (event.key === "Enter") setStopsText(String(stops)); }} /><p className="helper">This board holds about {most} at most.</p></div>
      </div>
      <div><Label htmlFor="ai-wishes">Your own wishes</Label><Textarea id="ai-wishes" rows={3} value={wishes} placeholder={"Places that must be on it, a theme, a part to stress, how long the game should be. One wish a line."} onChange={(event) => { setWishes(event.target.value); setCopied(null); }} /><p className="helper">They go into the prompt under My own wishes. Left empty, the prompt has a line there to write them in yourself.</p></div>
      <div><Label htmlFor="ai-prompt">The prompt</Label><Textarea id="ai-prompt" readOnly rows={9} value={prompt} className="ai-guide-prompt" /></div>
      <p className="helper" role="status">{copied === "yes" ? "The prompt is copied: paste it into your AI assistant." : copied === "no" ? "The prompt could not be copied here: select it in the box and copy it yourself." : "An answer is a draft: check the names, the lengths and the places before you build on it."}</p>
      <details className="ai-guide-example"><summary>What the answer looks like</summary>
        <pre>{AI_EXAMPLE.stops}</pre><pre>{AI_EXAMPLE.routes}</pre>
      </details>
      <DialogFooter>
        <Button variant="outline" onClick={copy}><Copy />Copy the prompt</Button>
        <Button onClick={() => { onOpenChange(false); onImport(); }}><FileSpreadsheet />Import the spreadsheets</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
