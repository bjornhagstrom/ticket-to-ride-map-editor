// The notes a map comes with (the example's, the playtest box) that the person has folded away: remembered in this browser, so a map
// started or loaded again has them folded and nothing has to be closed again and again. What is remembered is the note's id and a
// fingerprint of its text; when the text is not the one that was closed (the editor's own wording changed in an upgrade) the note comes
// up open again. Only a convenience: nothing here is in a map file, and a store that cannot be read is no store.
import type { MapData, NoteBox } from "./map-data";
import { newerEditor } from "./version";

export const CLOSED_NOTES_KEY = "ttr-closed-notes";
/** The version of the editor that last saved the map kept in this browser (a file says it in its own envelope). */
export const SAVED_BY_KEY = "ttr-map-saved-by";

/** A short fingerprint of a note's text (djb2): enough to tell one wording from another. */
export function noteTextFingerprint(text: string): string {
  let hash = 5381;
  for (let index = 0; index < text.length; index += 1) hash = ((hash << 5) + hash + text.charCodeAt(index)) | 0;
  return (hash >>> 0).toString(36);
}

// Pairs, not an object: an id from a file can be __proto__ or toString.
function readClosed(): Map<string, string> {
  const closed = new Map<string, string>();
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(CLOSED_NOTES_KEY) ?? "[]");
    if (Array.isArray(parsed)) for (const entry of parsed) if (Array.isArray(entry) && typeof entry[0] === "string" && typeof entry[1] === "string") closed.set(entry[0], entry[1]);
  } catch { /* nothing remembered */ }
  return closed;
}

function writeClosed(closed: Map<string, string>) {
  try { localStorage.setItem(CLOSED_NOTES_KEY, JSON.stringify([...closed].slice(-200))); } catch { /* not remembered */ }
}

/** The notes the editor ships, as they are in the map now: each one folded is remembered with its text, each one open is forgotten. Run whenever the notes change. */
export function rememberShippedFolds(notes: Pick<NoteBox, "id" | "text" | "collapsed">[]) {
  const shipped = new Set(BUILT_IN_NOTES.map((entry) => entry.id));
  const all = readClosed();
  let changed = false;
  for (const note of notes) {
    if (!shipped.has(note.id)) continue;
    const fingerprint = noteTextFingerprint(note.text);
    if (note.collapsed && all.get(note.id) !== fingerprint) { all.set(note.id, fingerprint); changed = true; }
    if (!note.collapsed && all.has(note.id)) { all.delete(note.id); changed = true; }
  }
  if (changed) writeClosed(all);
}

/** A note was folded (closed = true) or opened again. */
export function rememberNoteFolded(note: Pick<NoteBox, "id" | "text">, closed: boolean) {
  const all = readClosed();
  if (closed) { all.delete(note.id); all.set(note.id, noteTextFingerprint(note.text)); } else all.delete(note.id);
  writeClosed(all);
}

/** The map with its notes folded that the person folded before, as long as their text is what it was. */
export function withClosedNotes(map: MapData): MapData {
  const closed = readClosed();
  if (!closed.size || !map.notes.length) return map;
  return { ...map, notes: map.notes.map((note) => closed.get(note.id) === noteTextFingerprint(note.text) && !note.collapsed ? { ...note, collapsed: true } : note) };
}

// The notes the editor ships with its own maps, and the version in which the text of each last changed. A file that holds one of them
// folded, written by an editor older than that, opens with it open: the wording is new, so it is to be seen again. A text of
// these is never changed without a new line here: `tests/closed-notes.cjs` compares each with its fingerprint and fails otherwise. When a
// text changes, set `since` to the version that carries the change and `fingerprint` to the new one (the test prints it).
export const BUILT_IN_NOTES: { id: string; since: string; fingerprint: string }[] = [
  { id: "playtest", since: "1.0.0", fingerprint: "3q8zsu" },
  { id: "example-note", since: "1.0.0", fingerprint: "c5ll76" },
  { id: "problem-note", since: "1.7.1", fingerprint: "72yq1e" },
];

/**
 * The map with the editor's own notes opened again where their text is newer than the editor that wrote the file. `writtenBy` is the
 * version in the file's envelope (or the one that saved the map kept in this browser); a version that is not there or is not a version
 * leaves the notes as they are.
 */
export function reopenedByUpgrade(map: MapData, writtenBy: unknown): MapData {
  if (typeof writtenBy !== "string" || !/^\d+\.\d+\.\d+/.test(writtenBy.trim())) return map;
  const newer = new Map(BUILT_IN_NOTES.map((entry) => [entry.id, entry.since]));
  if (!map.notes.some((note) => note.collapsed && newer.has(note.id) && newerEditor(newer.get(note.id), writtenBy.trim()))) return map;
  return { ...map, notes: map.notes.map((note) => { if (!note.collapsed || !newer.has(note.id) || !newerEditor(newer.get(note.id), writtenBy.trim())) return note; const { collapsed, ...open } = note; void collapsed; return open; }) };
}
