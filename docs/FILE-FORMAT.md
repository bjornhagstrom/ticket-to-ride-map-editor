# The file format

What the editor writes and reads, and what you can rely on if you share files with someone else.

The format is versioned so that it can grow. This document is the contract: what is guaranteed,
what may change, and how a reader should behave when it meets something it does not understand.

## The envelope

Every file has the same wrapper.

```json
{
  "format": "ticket-to-ride-map",
  "version": 3,
  "kind": "map",
  "written": "2026-09-29T15:12:00.000Z",
  "app": { "name": "Map prototypes", "version": "1.2.0" },
  "about": { "text": "A map file made with Ticket to Ride Map Editor, …", "web": "https://www.hagstrom.nu/ttr/", "format": "…", "source": "…", "forAI": "https://www.hagstrom.nu/ttr/llms.txt" },
  "board": { "width": 1100, "height": 731 },
  "payload": { }
}
```

| Field | What it is |
| --- | --- |
| `format` | Always `ticket-to-ride-map`. A file without it is a version 1 file (see below). |
| `version` | The schema this file follows. Currently 3. |
| `kind` | `map`, `background`, `network` or `tickets`. |
| `written` | When it was written, ISO 8601. For your information; nothing depends on it. |
| `app` | What wrote it: the name and the version of the editor (`1.2.0`). For tracing a problem back to a build, and read from 1.3.0 on for a warning (rule 7). |
| `about` | A word to whoever reads the file, a person or an AI assistant: what it is, that the editor is unofficial and never uploads a map, and links to the editor, this page, the source and the page for AI assistants (`/ttr/llms.txt`). The same in every file; never read. Added after 1.9.0: see *A word to whoever reads the file* below. |
| `board` | The frame the coordinates are in. Positions in the payload are in these units. |
| `payload` | The content. Its shape depends on `kind`. |

Which file is read as what is told by `kind`, except for **Import → Tickets only, from a map file…**: that reads only the decks and tickets
of whatever file it is given (a ticket file, a whole map or a network), matches each ticket to the open map's stops by id and then by
name, adds the decks as new decks, and leaves the stops, routes and everything else of the open map alone. **Import → Open files…** reads
the file as its `kind` says. Nothing changes in the files themselves.

The payload has its own key on purpose. In version 1 the map's fields sat directly on the top
level, which meant a new file-level field could collide with a map field of the same name.

## The four kinds

**`map`** — a whole project: the board format, the background, stops, routes, notes, every style,
every ticket deck, and the game setup. This is the one to send if you want someone to have your map
as you see it.

**`network`** — stops and routes only, with the styles those objects refer to and any tickets that
belong to them. For lifting a network onto another background, or for sharing a transcribed board.
It carries `stopTypeStyles`, `routeTypeStyles`, `wagonStyles` and `lineStyles` filtered down to the
ones actually used, so nothing it refers to is missing.

**`background`** — background shapes and the background image. For sharing artwork without giving
away the network.

**`tickets`** — one or more decks. Each ticket carries `aName` and `bName` beside its stop ids, so a
deck can be moved to another copy of a map where the ids differ but the cities are the same.

## Spreadsheets (CSV) are not map files

Export → Spreadsheet (CSV) writes the tickets, the routes, the stops, or the shortest distance between
every two stops, and the Tickets panel writes one deck. They are for reading a map in a spreadsheet or
in another tool. They have no envelope: one header row, then a row per thing, named by stop names and,
since 1.0, with the stops' ids beside the names (see below). RFC 4180 quoting, comma-separated, CRLF line ends, UTF-8 with a BOM so a spreadsheet
reads å, ä and ö. Text that a spreadsheet would run as a formula (starting with `=`, `+`, `-` or `@`)
gets a leading apostrophe. `tests/csv-export.cjs` holds the columns.

Import → Open files… reads stops, routes and tickets back, one file or several at once (it also opens map files
and background pictures, told by type, name or content). It is not a way to move a whole map: the background,
styles and settings are only in the JSON files.

- **What a file replaces** (from 1.9.0): stops and routes together replace the network. A stop file alone
  replaces only the stops, and keeps the map's routes between stops the file has, found by the stop's id when a
  stop of the file has it, else by its name; a route to a stop the file leaves out, or one that would join a stop
  to itself, is left out and said. A route file alone replaces only the routes, and keeps every stop of the map,
  also two that share a name. Tickets arrive as new decks either way. Before 1.9.0 a stop file alone dropped
  every route, and a route file alone dropped the stops no route named.

- **Which file is which** is told from the header, in any case: `from`/`a`, `to`/`b` and `points` make a
  ticket file, the same with `length` a route file, and `name` without ends a stop file. Our own
  exports and the reference data's exports both read; so does a list typed by hand. Comma, semicolon
  (as Swedish Excel saves) and tab all work. A distance table is recognised and turned away.
- **Ids and names.** Added in 1.0, an addition: the stop file has an `Id` column, and the route and ticket
  files `From id` and `To id`, after the columns that were there (which keep their places). When an import
  has an id that a stop of the files has, the id decides; otherwise the name does, as before, so a file
  from 0.4.1 or before, a list typed by hand and the reference data's exports read as they always did. An
  older build reads by header: it takes a stop file's `Id` as one more name for the stop, to tie rows
  together (so if one stop's id is another stop's name, as the reference data's exports have, an older build can
  confuse the two), passes over the other new columns, and matches by name as it always did; a file it wrote has
  none, and reads here by name. Later columns are added after these, and readers go by header. Two stops may share a name when
  their ids differ; a row whose id and name disagree goes to the stop the id names, and is said. The ids of
  a map are those of its JSON files, so reading an export back keeps every id. The meaning of each column
  is in `docs/CSV.md` (*Ids and names*); `tests/csv-ids.cjs` holds the rules, including an export from
  before ids.
- **Bends and curves.** Added after 1.0, an addition: the route file has `Bends` and `Curved` after the columns
  that were there. `Bends` holds the route's bend points, from its `From` stop to its `To` stop, as `x|y`
  pairs in board units separated by spaces; `Curved` holds `no` for a straightened route. They are read back only
  when the stops stay where the file puts them; otherwise they are left out, and the import says so. An older
  build reads by header and passes over both columns (`tests/csv-ids.cjs` reads this build's export, bends and all,
  with 0.4.1's own importer, and checks that the same stops, routes and tickets come out), so an older build loses the bends as it always did; a file from
  before has neither column and reads as it did. The columns can grow: a later build may add more after
  these, and readers go by header. `docs/CSV.md` (*Bends and curves*) has the details, `tests/csv-curves.cjs` the rules.
- **Positions** (`x`, `y`, in board units) are kept when every one fits the board, and fitted to it,
  shape kept, when they do not. `lat` and `lon` instead are drawn north up. Stops without a position
  are worked out from the routes: between neighbours that have one, or, when none has, by a spring
  layout that knows nothing of north. The import lists them so they can be dragged into place.
- **Routes**: colour by name (an unknown one becomes grey), type by name (`kind` = `ship` becomes a
  boat), `Wagon style` by name or `tunnel` = true, `Locomotives` or `ferryLocomotives` as a count.
  A double route is two rows.
- **Stops**: type by name; `kind` = `waypoint` becomes a junction.
- Stops and routes **replace** the network, after asking when the map has one. Tickets always arrive as
  **new decks**, named after their `Deck` column. Tickets alone are matched to the open map by id when a row has one the map has, else by name.
- Anything left out — a route to a stop the stop file lacks, a length that is not a whole number, a
  stop named twice — is said in the message after the import. `tests/csv-import.cjs` holds the rules,
  and checks them on Europe, USA, Switzerland and Northern Lights when the private reference data is
  beside this repository.

## Rules a reader follows

1. **No envelope means version 1.** Every file the editor wrote before the envelope existed still
   opens. `kind` sat beside the data; if it is missing the file is taken as a map.
2. **A newer version is refused, not guessed at.** If `version` is higher than the reader
   understands, it says so and names both versions. It never opens the file part way and drops the
   rest.
3. **Unknown fields survive.** Anything the reader does not recognise in the payload of a map file (the map and its parts) is carried along and written
   back out unchanged. The envelope is not: each build writes it anew, so a field added to the envelope by hand is not kept. Nor are the
   network, background and ticket files: their readers take the parts they know into the open map, and a field of their own is left out. Two people on different versions can pass a file back and forth without
   either of them destroying what the other added. This is the property that makes the format safe
   to share before it has settled.
4. **A file carries what it refers to.** No file points at a style it does not include.
5. **A file with nothing of a map in it is refused.** A JSON file that holds none of `stops`, `routes`,
   `tickets`, `ticketSets`, `background`, `backgroundImage`, `notes`, `rules` or the style lists (a
   `package.json`, another tool's graph) is not a map, a network, a background or a set of tickets. The reader
   says so and the map that is open stays as it was; it is never opened as an empty map. An older build (0.4.1 and before) turns away nothing that is JSON, so it opens such a file as an empty map, which then replaces the open one. The list of content fields is closed on purpose and grows with the format: a later build that writes a file whose only content is a field not in the list makes this build refuse it as not a map, until the list is brought up to date with it.
6. **Damaged parts of a map are left out, and the rest opens.** This is for a map file and for the map kept in the browser (a network or a background file is read by its own reader, part by part, without these messages, save that a background file says when its picture is left out). A reader leaves out a part it cannot use: a stop with no
   place on the map or with an id already taken, a route or a ticket that names a stop the map does not have (or
   the same stop twice), a deck with no id, a note with no place or size, a background shape with too few points, a background picture whose data names one of the common types (PNG, JPEG, GIF, WebP, BMP, SVG) but whose first bytes are no picture a browser draws (since 1.8.3; read generously, as leaving a picture out is saved over the map; a type not among these is taken as it says).
   It mends a value it can save: a number written as text becomes a number, a route's length becomes a whole number
   of at least 1, ticket points that are not a number become 1, a ticket in a deck that does not exist goes into the
   first deck. It says in a message what it left out or mended. A part that is whole is not touched, and fields it
   does not know stay (rule 3). A map kept in the browser that cannot be read at all is put aside (a copy under another key); with no room for the copy it is kept where it is, and nothing is saved over it until the map is changed.
   An older build (0.4.1 and before) mends less: it opens such a file with the damaged parts still in it. The rules
   are in `repairMap` (`app/map-storage.ts`) and `tests/corrupt-files.cjs` holds them.
7. **A file from a newer editor opens, with a warning.** From 1.3.0, a reader that finds `app.version` higher than its own (compared as numbers part by part, so 1.10.0 is newer than 1.9.0) opens the file as usual and says which version wrote it, which this is, and that some of it may be missing or changed here; reloading the page or updating a downloaded copy gets the newest. The warning is only a note, and rule 2 is the lock. A file with no `app`, a version that is not `x.y.z`, or one the same or older says nothing. Builds before 1.3.0 do not read `app.version` at all, so they never warn; for them rules 2 and 3 are all that protect a file. The spreadsheets carry it too, in a last column `Editor` (docs/CSV.md, "What the export writes"); the tool's zip, pictures and prints carry no editor version.
8. **A value the editor does not know opens the map all the same.** In a field of choice (a stop's `size`, `symbol`, a route's `color`,
   a style's `shape`, the board's `format`) a value this build does not know, one a newer build may have written, is kept as it is
   and drawn as the default (a stop of an unknown size as medium); it is never an error and never lost in a round trip. In a plain
   field of a stop, route, style, deck, note or background shape (a label, a colour, a width, a switch, the letter on a stop, the mark in
   a wagon space) a value of the wrong kind (an object where text belongs, a word where a number is counted with) is mended: text
   becomes the id or an empty text, a number a plain default, a switch or an optional mark is left out; the reader says how many.
   `tests/hostile-maps.cjs` and section 68 of the browser suite set one odd value at a time in every field to prove it.

### Notes the editor ships (a reading rule, not a field)

`notes[].collapsed` says a note is folded and is kept as it is. The editor ships a few notes of its own (`playtest`, `example-note`,
`problem-note`; the list is `BUILT_IN_NOTES` in `app/closed-notes.ts`, each with the version in which its text last changed). When a file
holds one of them folded and its envelope's `app.version` is older than that, the note is opened when the file is read, because its
wording is new. A file with no `app.version`, or a version that is not one, is left as it is; a note the person wrote is never touched.
The map kept in the browser has no envelope, so the editor that saved it is kept beside it (`ttr-map-saved-by`) and the same rule applies.
Nothing is added to the file. A text in the list is never changed without changing its line there: `tests/closed-notes.cjs` fails otherwise.

## What you can rely on

- The envelope fields above, and their meaning.
- The four kinds, and that a file of a given kind keeps its shape within a major version.
- Ids are opaque strings, unique within a file. Do not read anything into their form.
- Coordinates are numbers in the `board` frame. A map opened at a different board size is rescaled
  by the reader.
- Unknown fields in a map file's payload are preserved.

## What may change

- New fields may appear in any payload at any time. A reader that does not know them keeps them.
- Default values may change. A field that is absent takes the reader's current default, which is why
  writing a field explicitly is safer than relying on the default staying put.
- The style lists are the map's own vocabulary, not a fixed set. Do not assume any particular style
  id exists, apart from those a new map starts with.

## Versions

| Version | What changed |
| --- | --- |
| 1 | The original files: `kind` beside the data, no version, no envelope. Still readable. |
| 2 | The envelope. Payload under its own key, schema version, written-at, app, board frame. Network files carry the styles they refer to. Unknown fields are preserved. |
| 3 | Wagon styles and line styles folded into route types: a type describes the whole route. A version 2 map gets one route type per combination it used, so it keeps its look. |
| 4 | A board can stand: `orientation: "portrait"` in the map, and in network and background files, with the `board` frame standing (731 × 1100 for a 2×3). Only a standing map is written as version 4; a lying map is still written as version 3 and has no `orientation`, so every version 3 reader opens it unchanged, while one that cannot stand a board refuses a standing map rather than lays it down wrong. A version 3 file reads as lying. Content brought from a file on a board that lies or stands the other way is turned a quarter turn to fit (`tests/board.cjs`). |

### The map's version number

Added in 0.4.0, within versions 3 and 4: an addition, so the file version did not move. A map file may
carry `mapVersion`:

```json
"mapVersion": {
  "number": 8,
  "fingerprint": "3f9a01c2",
  "issued": [
    { "number": 1, "date": "2026-10-04T10:00:00.000Z", "by": "print" },
    { "number": 8, "date": "2026-10-12T18:30:00.000Z", "by": "export" }
  ]
}
```

- `number` is one series for every print and export (`by`: `print`, `export`, `image`). A print or export
  gets the same number while the map is unchanged and the next one after a change.
- `fingerprint` is opaque: a short hash of the map's content when the number was handed out, the
  version record left out. Do not compute or compare it outside the editor; it only tells the editor
  whether the map has changed since. A build that reads the content differently (a new default field,
  say) may see a change once and hand out one extra number; that is allowed.
- `issued` logs each number when it was handed out. Entries that make no sense are dropped on reading.
- A record without a whole `number` above 0 and a `fingerprint` is dropped, and the next print starts
  the series at 1 again. Anything a later build adds to the record or to an entry is kept.
- A file without it (every file before 0.4.0, every version 1 file) opens as before; its first print or
  export is version 1. An older build keeps the record untouched under rule 3, so a map edited there
  comes back with its old number and a fingerprint that no longer matches: its next print here is the
  next number. `tests/map-version.cjs` checks this against the build the live site runs.
- Only `map` files carry it. Background, network and ticket files and CSV carry the number in their
  file names only, and importing one never changes the map's number.

A note may have `kind: "playtest"`: the playtest box, which the editor draws itself with the version, a
line for the date played and where the players' names go. Its `text` says the same in words, so an
older build, which keeps the field, shows it as an ordinary note.

### Hubs and routes contested on purpose

Added after 0.4.1: additions. A stop may carry `hub: true`, a route `contested: true` (every lane between
the same two stops is marked together). Only `true` is kept when read. Older builds keep both untouched.

### A deck's tension

Added after 0.4.1: an addition. A map may carry `deckTension`, a whole number from 0 (calm) through 50
(like the official maps) to 100 (tense): how tickets crowd the same corridors when a full deck is built
for the map. It is written as soon as someone has chosen a place on the slider, 50 included, so that a
choice made on purpose never turns into a silent default. Without it, a map is read as 50: a file made
by 0.4.1 or before has none, and builds decks like the official maps from now on (tickets already in the
file are not touched). A number outside 0 to 100 is brought to the nearest end, a fraction is rounded.
The words `"calm"`, `"official"` and `"tense"`, which a development build wrote before 1.0, read as 0, 50
and 100; they were never in a release. Anything else is left out when read. An older build keeps the
field untouched (rule 3) and builds its own decks as it did, so a round trip through 0.4.1 keeps the
number. The field is a number so that the scale can grow: the measured places on it (and what they mean)
live in the editor, not in the file.

### Boards of any number of panels

Added in 1.4.0, within versions 3 and 4: an addition, so the file version did not move. `format` names the board by its fold
panels, rows then columns: `board-RxC` with R and C from 1 to 6, R not above C and C at least 2 (one panel alone is exactly square, so it could not be told to lie or stand). `board-2x3` and `board-2x4` are the two
boards the editor began with and keep their measured sizes (790 × 525 mm and 1053 × 526 mm); every other board is C panels
of 263.3 mm across and R of 262.5 mm down, so `board-3x3` is 790 × 788 mm and `board-3x4` 1053 × 788 mm. The long side is
always 1100 units, as before, and a board taller than wide is the wide board standing (`orientation: "portrait"`), so
`board-4x3` does not exist: it is `board-3x4` standing. A `format` that is none of these (a typo, `board-9x9`, a name from a
newer build) reads as `board-2x3`, as it always has.

**Older builds** (1.3.0 and before) know only the two boards: opening a file with another board they read it as `board-2x3`,
the positions on it unchanged, so the map sits on a board of the wrong shape, and saving it writes `board-2x3`. From 1.3.0 on
they say that the file was written by a newer editor (rule 7), which is why the boards came after that warning. The envelope's
`board` frame carries the map's size in units, as before.

### The lane rule

Added in 1.5.0, within versions 3 and 4: an addition, so the file version did not move. A map may carry `laneRule`, how many lanes of a
double or triple route a player may use at each player count. Keys are a player count (`"3"`) or a count and a plus (`"3+"`, that count
and up), values a number of lanes from 1 to 8 or `"all"`; an exact count wins over a `+`, and a count the rule does not reach follows the
standard rule (one lane below four players, all from four). Entries that are neither are left out when the file is read; a rule with
none left is no rule.

Settings has one box for it, **Second lane opens from** 2 to 6 players, 4 being the standard. It writes `{ "2+": "all" }` for 2 (always
open), `{ "2+": 1, "N+": "all" }` for 3, 5 and 6 (one lane from two players up, every lane from N), and nothing for 4, so a map that never
chose stays as it was. A rule of the map's own that no number says (a hand-written file's, with exact counts or a lane count in between)
is kept as it is and shown as "The map's own rule" until a number is chosen, which replaces it. Triple routes follow the same rule: one
lane below the number, all from it; ruling them separately, as Northern Lights does, has no setting.

A field an older build kept under `unknown` in the map it stored in its browser, and that this build knows (the lane rule, when a
1.4.0 page is upgraded to 1.5.0 before it has been reloaded), is read as the map's own field; a field on the map itself wins over the
same field under `unknown`, and what the map holds is never written over by what was kept (`mapPayload`).

**Why `laneRule`, and not the name the analysis used.** The analysis and the model called the field `lanesUsableByPlayers` from the start,
and every build up to 1.4.0 lists that name as a field it knows, but none ever copied it: a file carrying it comes out of any older build
without it. A name no older build knows is carried through under rule 3, so a map with a rule passes through 0.4.1 to 1.4.0 and comes out
with it, as a file, and for as long as the page stays open: those builds lose an unknown field when the map they keep in the browser is
read again after a reload (the stored copy holds it under `unknown`, which they leave out), so a rule carried by an older build lasts
until its page is reloaded. 1.5.0 reads it back, so a map kept in the browser holds what it does not know through any reload. `tests/lane-rule.cjs` checks both against the builds themselves (0.4.1 and 1.4.0). No build ever wrote the old name in a file, so
none is in the wild; a file that does carry it is kept as an unknown field (and, from 1.5.0, through a reload of the map kept in the browser). 1.3.0 and 1.4.0, which have the editor-version note (rule 7),
say that a file from a newer editor opens with that note; earlier builds say nothing, and read the map with the standard rule.

### The board profile (small boards)

Added with the small boards, within versions 3 and 4: additions, so the file version did not move. A map may carry four optional fields that say how big
its board and the things on it really are, so that a small board (New York, Amsterdam, London) can be drawn to scale. All are in millimetres.

- `panelMm` `{ width, height }`: one panel as the board **lies**, long side first, each 40 to 1500 mm. The board is the panels of its format times
  this; it must come out wider than tall (a standing board is `orientation: "portrait"`, as before). Absent: the standard panels of the format.
- `wagonMm` `{ length [, width, gap, endMargin] }`: length 5 to 60, width 2 to 30, gap 0 to 30, end margin 0 to 60. A part left out follows the standard
  proportions of the 20 mm wagon (width 9, gap 5.5, margin 15, scaled to the length).
- `stopMm`: across a medium stop, ring included, 3 to 40; small and large follow in the standard ratios. Absent: 9.
- `nameMm`: the height of a capital letter in a stop's name, 1.5 to 20; the type is that over 0.7. Absent: 6.

A field outside its limits is left out when the file is read (the reader says so), and a profile on a board of the editor's own measured sizes
(2 x 3, 2 x 4) is used all the same: the profile wins. Choosing Standard or Extended in Settings, or any other format, takes the profile off
(a `wagonMm` set on a board of standard panels stays; see the next section).
Without a profile every board is drawn as before, except the lanes of a double route: since 1.8.0 they are measured in the board's own millimetres, so on a
board other than 2 x 3 they sit as far apart as on a real board, where they were a third too far apart on the Extended boards and overlapped on 2 x 2
(`tests/golden-drawing.json` pins six maps; two of them moved for this).

Older builds keep the four fields as unknown names under rule 3, so a small map passes through them and comes out with its profile; they draw it on
standard panels. From 1.3.0 they say a newer editor wrote the file (rule 7). `tests/board-profile.cjs` reads files through the compiled 0.4.1 and 1.6.0 builds.

The network file and the background file carry `panelMm` too when the board has one, since the positions in them are drawn for that board's height; a file without it is read onto the standard panels of its format, as before. A part the profile may grow later needs a field of its own: this build keeps only the parts it knows (a newer key inside `panelMm` or `wagonMm` is not carried through it). An older build that changes the board of a small map rescales it as if the panels were standard and keeps the profile as an unknown name; this build then reads the profile again and the stops no longer fit the board, so a small map is best edited in one build.

The deck builder has a fourth set of rules, `small`: a map that chose it carries `deckRule: "small"`, which an older build does not know (it reads it as it reads any unknown rule, and uses its own default). A small board that chose nothing stores nothing; the start is worked out. A round trip through 1.6.0 loses the choice (it knows three built-in sets and drops a rule id it does not know, so a standard board that chose Small boards comes back on Generic); a small board is not harmed, since it starts on Small boards anyway.

### The wagon spaces on any board, and the gap between the lanes

Added after 1.7.2 (the BGG thread, 2026-11-17: spaces looked fatter than on the official boards), within version 4: additions. Settings → Map → Wagon spaces
sets the length, the width and the gap of a space, and the gap between the two lanes of a double route, on **any** board.

- `wagonMm` may now stand without `panelMm`: a standard board with spaces of its own. It is the same field as in the profile above, so the stops and names
  of such a map are drawn as on any standard board. A width or gap alone is written with the standard length (`{ "length": 20, "width": 6 }`). Moving the
  map to another standard board keeps it; a small board's `wagonMm` still goes with its panels when the map moves to a standard board.
- `laneGapMm`: the room between the two lanes of a double route, edge to edge, 0 to 30 mm, at the top of the map beside `endGapMm`. Absent: 2.5, with
  3 mm more for lanes of a wagon style of their own, as before. The lanes sit the width of a space plus this apart, middle to middle.

Settings shows the sizes in use as values (since 1.8.1); a size is written when its field is left, that size alone, and the others stay exactly as stored;
the size set is compared with the board's standard at the tenth the field shows, and one equal to the board's standard (a small board's own wagon, 20 mm on standard panels and on panels of one's own, the width and gap in proportion to the
length, 2.5 mm between lanes) is not written (on a board with a panel profile the length always is, since it is part of the profile), so a map at the standard sizes (Use the
standard) writes neither and is the file it always was, with one exception: an end margin (`wagonMm.endMargin`), which the form does not show, stays, so a file that brought one keeps `{ "length": 20, "endMargin": … }`. Older builds: 1.7.x draws `wagonMm` without a panel as written (it has read
the field since 1.7.0), but drops it when the map's board is changed there, and its Custom size offers that wagon under Real sizes, where applying it
makes the map a custom board; 1.6.0 and earlier keep it as an unknown name; 0.4.1 to 1.4.0 lose an unknown name when the map they keep in the browser is read again after a
reload, as with `laneRule` above, so in those builds both fields last until the page is reloaded (Codex's review of 1.8.0 tried it on 0.4.1; 1.6.0
and 1.7.2 keep both through a reload). Every older build keeps `laneGapMm` as an unknown name under rule 3 and draws
the lanes at the standard gap; the field is the map's own again when this build reads it. `laneGapMm` sits at the top of the map, not inside `wagonMm`,
because older builds carry an unknown top-level name through but drop unknown parts inside `wagonMm`. `tests/wagon-sizes.cjs` reads a file through the
compiled 1.7.2 and 1.6.0 builds.

A board preset also brings **a game**: Settings sets `wagonsPerPlayer` and `players` (New York 15 and 2 to 4, Amsterdam 16 and 2 to 4) when the person has not
chosen them, and since 1.8.0 `startingTickets` and `keptTickets` as their rulebooks say (2 and 1; 3 and 2 back on a standard board) when the person
has not changed them; no new field, all four were always in the file. A number is taken as unchanged only when it is the game of the board being
left (the standard game on standard panels): 3 and 2 chosen on New York stay on Amsterdam. Since the file does not say who set a number, one that a
person chose and that equals the game of the board they leave follows the next board (2 and 1 chosen on the standard board, then Amsterdam, then
Standard again, comes back as 3 and 2).

### Board formats that became print choices

Within version 3, `format` narrowed to the board's shape: `board-2x3` or `board-2x4`. Test sheets,
boards measured in sheets of paper and the Anniversary size are now chosen when printing and are not
stored. The version did not move, because nothing a version 3 reader writes changed shape: the two
remaining ids are the ones every version 3 reader already knows, so older builds read new files
unchanged. A file naming one of the old formats is migrated when it is read — scaled evenly, never
enlarged, and centred on the nearest board — and `docs/MAP-FORMAT.md` lists where each one lands.

When version 4 comes, a reader will migrate a version 3 file to it in one named step, with a test
that reads a real version 3 file and checks the result. `tests/file-format.cjs` is where those tests
live.

### A word to whoever reads the file

Added after 1.9.0, an addition: every file the editor writes, of every kind, carries `about` in the envelope, after `app` and before `board` and `payload`, so that
a person or an AI assistant who opens the file sees it before the map (the owner, 2026-11-27):

```json
"about": {
  "text": "A map file made with Ticket to Ride Map Editor, a free tool that runs in the browser for designing your own boards. It is an unofficial tool, not affiliated with the game's publisher. The editor never uploads a map: it is kept in the browser, and it belongs to whoever made it. To open this file, go to the web address below and choose Import → Open files…. The editor's Help shows how to build a map with an AI assistant.",
  "web": "https://www.hagstrom.nu/ttr/",
  "format": "https://github.com/bjornhagstrom/ticket-to-ride-map-editor/blob/main/docs/FILE-FORMAT.md",
  "source": "https://github.com/bjornhagstrom/ticket-to-ride-map-editor",
  "forAI": "https://www.hagstrom.nu/ttr/llms.txt"
}
```

It says nothing of the map, so it is the same in every file a build writes (`FILE_ABOUT` in `app/map-storage.ts`). It is written, never read: a
reader takes nothing from it, an odd value in it (a number, a list, `__proto__`) opens the file all the same, and a file without it, as every
file from 1.9.0 and before, opens as it always did. It is the envelope's and not the map's, so it is not one of the unknown fields a reader carries
(rule 3, which is about the payload): a file read and written again carries the `about` of the build that wrote it, and older builds, which
know nothing of it, write their files without it. No schema version changes. `tests/file-format.cjs` holds these, and section 39 of the browser
suite reads it in a real export. `/ttr/llms.txt` (`public/llms.txt`), the page it points at, says what the editor does and what its files and
spreadsheets hold, for an assistant that reads web pages; the prompt of **Help → Build a map with AI…** ends by pointing at it too.

## Files for other tools

The editor writes, and does not read, a zip for ttr-map-generator (Export → For ttr-map-generator): see
`docs/TTR-MAP-GENERATOR.md`. It is an addition to what the editor writes and changes nothing in the map,
network, background or ticket files.
