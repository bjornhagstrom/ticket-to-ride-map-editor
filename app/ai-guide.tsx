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
import { AI_EXAMPLE, aiMapPrompt, fileSlug, mostStops, type GuideMap } from "./ai-guide-text";

export function AiGuideDialog({ open, onOpenChange, map, mapName, onImport }: { open: boolean; onOpenChange: (open: boolean) => void; map: GuideMap; mapName: string; onImport: () => void }) {
  // The map's name starts as the open map's, unless that is the example's or the blank one's; it names the files the assistant makes.
  const [name, setName] = useState(/^(Example map( with problems)?|Untitled map|New map)?$/i.test(mapName.trim()) ? "" : mapName);
  const [subject, setSubject] = useState("");
  const [wishes, setWishes] = useState("");
  // The number is typed freely and held to 8 to the board's most when the field is left (a 25 typed key by key must not turn into 8 on the 2).
  const [stopsText, setStopsText] = useState("40");
  const [copied, setCopied] = useState(false);
  const { format, orientation, panelMm, wagonMm, laneGapMm } = map;
  const most = useMemo(() => mostStops({ format, orientation, panelMm, wagonMm, laneGapMm }), [format, orientation, panelMm, wagonMm, laneGapMm]);
  const held = (text: string) => { const n = Math.round(Number(text)); return Number.isFinite(n) && text.trim() !== "" ? Math.max(8, Math.min(most, n)) : Math.min(40, most); };
  const stops = held(stopsText);
  const board = useMemo(() => ({ format, orientation, panelMm, wagonMm, laneGapMm }), [format, orientation, panelMm, wagonMm, laneGapMm]);
  const prompt = useMemo(() => aiMapPrompt({ name, subject, stops, wishes, map: board }), [name, subject, stops, wishes, board]);
  const slug = fileSlug(name);
  const copy = async () => {
    try { await navigator.clipboard.writeText(prompt); setCopied(true); }
    catch { setCopied(false); }
  };
  return <Dialog open={open} onOpenChange={(next) => { onOpenChange(next); if (!next) setCopied(false); }}>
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
        <div><Label htmlFor="ai-name">Name of the map</Label><Input id="ai-name" value={name} placeholder="Sweden 1900" onChange={(event) => { setName(event.target.value); setCopied(false); }} /><p className="helper">The files are named after it: {slug}-stops.csv</p></div>
        <div><Label htmlFor="ai-subject">What the map is of</Label><Input id="ai-subject" value={subject} placeholder="the railways of Sweden around 1900" onChange={(event) => { setSubject(event.target.value); setCopied(false); }} /></div>
        <div><Label htmlFor="ai-stops">Stops, about</Label><Input id="ai-stops" type="number" min={8} max={most} value={stopsText} onChange={(event) => { setStopsText(event.target.value); setCopied(false); }} onBlur={() => setStopsText(String(stops))} onKeyDown={(event) => { if (event.key === "Enter") setStopsText(String(stops)); }} /><p className="helper">This board holds about {most} at most.</p></div>
      </div>
      <div><Label htmlFor="ai-wishes">Your own wishes</Label><Textarea id="ai-wishes" rows={3} value={wishes} placeholder={"Places that must be on it, a theme, a part to stress, how long the game should be. One wish a line."} onChange={(event) => { setWishes(event.target.value); setCopied(false); }} /><p className="helper">They go into the prompt under My own wishes. Left empty, the prompt has a line there to write them in yourself.</p></div>
      <div><Label htmlFor="ai-prompt">The prompt</Label><Textarea id="ai-prompt" readOnly rows={9} value={prompt} className="ai-guide-prompt" /></div>
      <p className="helper" role="status">{copied ? "The prompt is copied: paste it into your AI assistant." : "An answer is a draft: check the names, the lengths and the places before you build on it."}</p>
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
