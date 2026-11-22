"use client";

// Help → Build a map with AI (the owner, 2026-11-22): a prompt to copy into an AI assistant of the person's own choosing, which answers with the two
// spreadsheets the editor imports. The editor sends nothing anywhere. Kept in this file and app/ai-guide-text.ts, with a menu item and a few lines in
// map-editor.tsx, so that the whole of it can be taken out again in one step.
import { useState } from "react";
import { Copy, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AI_EXAMPLE, aiMapPrompt } from "./ai-guide-text";

export function AiGuideDialog({ open, onOpenChange, board, onImport }: { open: boolean; onOpenChange: (open: boolean) => void; board: string; onImport: () => void }) {
  const [subject, setSubject] = useState("");
  const [stops, setStops] = useState(40);
  const [copied, setCopied] = useState(false);
  const prompt = aiMapPrompt({ subject, stops, board });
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
        <li>Say what the map is of, and about how many stops it should have.</li>
        <li>Copy the prompt and paste it into the AI assistant you use.</li>
        <li>Save its two answers as <b>stops.csv</b> and <b>routes.csv</b>.</li>
        <li>Import them with <b>Import the spreadsheets</b> below, then drag the stops into place and make the map your own.</li>
      </ol>
      <div className="ai-guide-fields">
        <div><Label htmlFor="ai-subject">What the map is of</Label><Input id="ai-subject" value={subject} placeholder="the railways of Sweden around 1900" onChange={(event) => { setSubject(event.target.value); setCopied(false); }} /></div>
        <div><Label htmlFor="ai-stops">Stops, about</Label><Input id="ai-stops" type="number" min={8} max={80} value={stops} onChange={(event) => { const n = Math.round(Number(event.target.value)); if (Number.isFinite(n)) setStops(Math.max(8, Math.min(80, n))); setCopied(false); }} /></div>
      </div>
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
