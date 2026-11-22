"use client";

// A number field that writes when it is left, or Enter or Escape is pressed, and only when it was typed in (the test analysis of 2026-11-21, section 89):
// written on every keystroke, "12" wrote 1 on the way, a deal of "10" cut the tickets kept to 1, and every digit was a step of Undo. What the map holds
// shows again when it changes from elsewhere (Undo, another board), unless the field is being typed in.
import { useState } from "react";
import { Input } from "@/components/ui/input";

type Props = Omit<React.ComponentProps<typeof Input>, "value" | "onChange" | "onBlur" | "onKeyDown"> & {
  value: number | string | null;
  /** The text as typed; the caller reads and bounds it. Called once per edit. */
  onCommit: (text: string) => void;
};

export function CommitNumberInput({ value, onCommit, ...rest }: Props) {
  const shown = value === null ? "" : String(value);
  const [text, setText] = useState(shown);
  const [edited, setEdited] = useState(false);
  const [seen, setSeen] = useState(shown);
  if (seen !== shown) {
    setSeen(shown);
    if (!edited) setText(shown);
  }
  const commit = () => {
    if (!edited) return;
    setEdited(false);
    // Shown again as the map holds it: what the caller made of the text, or as it was if nothing came of it.
    setText(shown);
    onCommit(text);
  };
  return <Input {...rest} value={text} onChange={(event) => { setText(event.target.value); setEdited(true); }} onBlur={commit}
    onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); commit(); } else if (event.key === "Escape") commit(); }} />;
}
