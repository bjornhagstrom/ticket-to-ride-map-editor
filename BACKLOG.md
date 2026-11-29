# Backlog

What is agreed with the owner and not built yet, newest decisions first within each part. Kept current
in the same commit as the work (AGENTS.md).

## Agreed and next

1.0 to 1.8.0 are published (1.0 and 1.1 on 2026-10-07, 1.2 on 2026-10-08, 1.3, 1.4 and 1.5 on 2026-10-09, 1.6 on 2026-10-11, 1.7 on 2026-10-13, 1.7.1 on 2026-10-16, 1.7.2 on 2026-10-17, 1.8.0 on 2026-11-21; the notes are in CHANGELOG.md and the What's new page).

- **Zoom, left after the 1.8.0 review** (2026-11-21). Done 2026-11-22 (section 92): the handles' distance from their line follows the zoom on a computer,
  the zoom bar is left where it is while the map area is hidden (print), its grip takes the focus on a press; the first zoom step at 800 px is checked.
  Sections 86 to 88 hear console errors since 2026-11-21. Left: on a touch screen wider than 720 px (a tablet) a finger can neither scroll nor pan a
  zoomed map, only "Show the whole map" brings it back; the image's rotate handle keeps its distance in map units.
- **Ticket numbers a person chose, remembered** (Codex's review of 1.8.0; the owner, 2026-11-21: after the release): a number is taken as the board's
  own when it equals the game of the board being left, so 2 and 1 chosen on the standard board, then Amsterdam, then Standard, come back as 3 and 2
  (the message says so, and Undo takes it back). Two ways: a field in the file that says the numbers were chosen (a file-format addition, the owner's
  OK), or a memory for as long as the page is open.
- **AI that helps build maps** (the owner, 2026-11-21: "låter som en plan"): (1) a `ttr_*` profile in the owner's modular MCP platform
  (`../ondata_extended`, the work done there, from a handover file): read and check a map, add stops and routes, Map balance and crossings, suggest
  and value tickets, write a map file or CSV, reusing `map-data`, `map-storage`, `map-analysis` and the suggester as pure functions; it calls no
  other service, so it can run as a remote service and nobody installs anything. (2) a link that opens a map in the editor,
  `…/ttr/#map=<compressed map>`: the part after `#` never reaches the server; the editor asks before it replaces the open map (a new way in, the
  owner's OK; a map with a background picture will not fit). Editing the map open in the browser live waits for a need: it would take a local
  server or a relay, against the editor never talking to other servers. A cheaper first step: a "Build a map with AI" guide in Help with a prompt
  that points at the file format and the CSV templates. Built 2026-11-22 (merge 8cf2bf5, section 93, tests/ai-guide.cjs), taken out before 1.8.3 and
  brought back after trying the prompt with Claude: with latitude and longitude Sweden came out cramped (all 88 routes too short for their
  lengths), so the second version asks for the board's own X,Y, a bent geography and a table of distances per length worked out for the board
  (85 of 87 routes fitted, none crossed); two more tries with Claude (2026-11-24) fitted every route, north up on a standing board, files to download named after the map. In 1.9.0. Left: a try in another assistant (ChatGPT or Gemini), the owner to say whether before or after the release.
- **A map file straight from the AI, or a service that joins spreadsheets into one** (the owner, 2026-11-24): a service that takes several CSV and
  gives one map file in the right format, or the AI guide asking the assistant for the map file (JSON, docs/FILE-FORMAT.md) at once, which the
  owner thinks simplest. To weigh: one file to download instead of two; but a JSON map has ids, styles and settings the assistant can get wrong
  where the CSV import forgives and says what it left out, and the editor would need to read a hand-made map file as generously. A middle way: the
  editor's own Open files already takes the two CSV together, so the gain is mostly one download instead of two.
- **Let other people's AI assistants know what the editor can do** (the owner, 2026-11-27; next minor release): most people use a chat assistant
  (ChatGPT, claude.ai, Gemini), which reads nothing on its own, so the editor hands the knowledge over itself, as the map prompt does. In order:
  (1) **Help → Build tickets with AI**: a prompt for a deck on the open map, with the numbers worked out from it as the map prompt works out its
  distances (tickets per stop, reach = the smaller of the map's longest shortest path and the rule's length cap × wagons per player, the five
  length shares, most tickets on one stop, the share of routes on no ticket's path; the Generic rule's figures, or the map's own rule). Points are
  the shortest path; the assistant is asked to work them out with code, and the editor's ticket review shows a wrong one. The deck comes in beside
  the others, so it can be set against one from Build a full deck. A draft, to be tried on the owner's Örebro map first, is in
  docs/PROPOSAL-AI-TICKETS.md. (2) **Help → Review my map with AI**: a prompt that carries the editor's own figures (Map balance, crowded routes, tickets that
  cannot be made), which no assistant can work out from the CSV, for help reading and fixing them. (3) **`/ttr/llms.txt`**: what the editor
  does, the three CSV files and the map file in short, that it talks to no server, where the templates are; every prompt ends with the link. Built 2026-11-27 (branch about-field, with the next item): `public/llms.txt`, and the map prompt ends with the link (tests/ai-guide.cjs). Few
  assistants fetch it unasked, but one that reads web pages can look things up. (4) Point the prompts at the templates zip (`columns.md` and the
  examples) as an attachment. Not chosen: `AGENTS.md` in the public repo (people work on the site, not in the repo, and agent files stay local), a
  downloadable skill (Claude only).
- **A word for AI in every saved file**: built 2026-11-27 on the owner's go ("börja bygga detta") for an object `about` in the envelope (text:
  what the file is, unofficial, sends nothing, the map is its maker's, how to open it, Help's AI prompt; links `web`, `format`, `source`, `forAI`),
  in every kind of file, after `app`; written anew by each build, never read, not carried from a file read (the envelope is written fresh; rule 3
  is about the payload). docs/FILE-FORMAT.md, "A word to whoever reads the file". Not in the CSV files (a line before the header breaks other
  spreadsheet programs); a line in docs/CSV.md, and so in the templates' `columns.md`, instead. Left: when the ticket prompt is built, the text may
  say Help has prompts for a map and its tickets.
- **A whole-code review by Codex** (the owner, 2026-11-21: after 1.8.0): not a range but the whole editor, about 11,000 lines of app and as much of
  tests, with files and data loss, import, print and access first. The prompt from `docs/user-test-2026-11-21/PROMPT-CODEX.md` as the start.
- **From the visitor test of 1.8.0 in Claude desktop** (2026-11-21). Done 2026-11-22 (section 92): a standing Extended board fits the height of the area,
  Wagon spaces says every size out of range, the zoom bar's grip takes the focus. Not a fault: Undo after dragging a bend point unselects the route, as
  Undo does (section 5). Left: the zoom bar moves on the screen when the zoom changes (the area grows), so a second click on the same spot can land on the
  map; the orientation stays when the board changes from New York (standing) to a standard one (the owner to say whether it should); on a phone the box
  with − and + grows large at a high zoom and the route tip covers a third of the map; the welcome box's choices sit below the fold at 1400 x 900.
- **From Codex's review of 1.8.3** (2026-11-22, at e67f721). Done before the release: an SVG after leading spaces, or with %-sequences cut where
  its head is read, was dropped from a stored map (now read generously; a BMP of text and XML with no svg are left out); the longest-journey cache
  key; a separate part of the map seen as corners of itself; the audit valuing without the rule's bonus; the dialog's length targets; the visits
  file read past its limit; an emptied stop name two steps of Undo. Left: kept tickets outside the suggester's range are added after the deck is
  sized and are not in its report (also fable's); the length box can sit on the middle wagon when clamped at the board's edge; mixed lists under a
  parent; weak checks in sections 91 (PNG text runs, the printed head)
  and 92 (a lost shape width passes); whether a width typed and not left is kept when another shape is picked. Accepted: a stop name starting with
  apostrophes before a formula character reads with one apostrophe more or less between 1.8.2 and 1.8.3 CSVs; the stop layout of a CSV with no coordinates is quadratic, slow only at some 2,000 stops,
  which no map has (the owner, 2026-11-22).
- **From the visitor test of 1.8.3 in Claude desktop** (2026-11-22). Done: Start over and then Undo keeps the version number (section 94);
  What's new in plainer words. Left: Escape on the open Add a deck menu closes the whole Tickets panel, and the next keys go to the map; Enter on a
  row of Map balance closes the panel and nothing is left selected (also in the opus review's uncertain list); the zoom bar's buttons move after
  the first click (above). Not faults: the Undo button behind a modal dialog closes the dialog; a route made parallel by the button takes two
  steps of Undo (the conversion, then the route).
- **Test upkeep after the analysis of 2026-11-21** (`docs/user-test-2026-11-21/TEST-ANALYS.md`, local). Done: console errors on every page, section
  times, one list of unit suites, the patch tier (2026-11-21); on 2026-11-22 the scanner's patterns D and E and the checks they found (three tested
  nothing), a fixed language and time zone, a rule that no request leaves the host but the film asked for, check counts per section, section 89
  (fields typed as a person types: it found the game's numbers written on every keystroke, a deal of 10 cutting the tickets kept to 1, and a name a
  step of Undo per letter, all fixed), and the example map waited for instead of a fixed wait (74 places). Left: `networkidle` (153) and the other
  wait helpers (panel open, closed, after reload), sections 33, 82, 83, 12 and 37 first; the golden drawing in Node with wagon-size and small-board
  cases; a mutation script.
- **A check that gave way once under load** (2026-11-21, the 1.8.1 release tier, Chromium, while other browser runs shared the machine): section 86, "the zoom bar
  can be dragged out of the way by its grip", moved 118 px up where it asks 150; green alone three times of three. Measure the room above the bar first.
- **From Codex's review of 1.8.0, for later:** the trial history in docs/REVIEW.md tells a reviewer reading it the answers of the seeded trial (move it
  out of its reach before the next trial); whether a pinch that starts on a stop on a phone can move the stop.
- **The BoardGameGeek column on About** is always 0 (BGG sends no referrer; 41 days, none): the owner to say whether it stays, as a column the note
  explains, or goes.
- **Visits on the About page** (the owner's wish, 2026-11-21: public): built 2026-11-21. A script on the server, outside this repository, writes
  `/ttr-stats/stats.csv` each morning from the access logs (days, page loads, visitors, and referrals from YouTube, BoardGameGeek and GitHub; no
  addresses); About reads it and shows nothing when it cannot. BoardGameGeek sends no referrer, so its visits count as direct ones.
- **Wagon spaces (the BGG thread, 2026-11-17)**: built 2026-11-21: Settings → Map → Wagon spaces sets the length, width, gap between spaces and gap between
  the lanes of a double route (`laneGapMm`, an addition) on any board; since 1.8.1 the fields hold the sizes in use, a line says whether they are the
  standard and Use the standard brings it back (the owner: an empty field's grey was too dark to read as a standard). Left: the **standard** size itself
  (the owner, 2026-11-21: fine as it is for now, and no ruler measurement promised). Measured from the reference photos (Switzerland,
  Nordic), the official spaces are longer with almost no gap between them, and their coloured part is slimmer inside a dark frame; their lanes sit about
  9.5 to 10.5 mm apart against our 11.5. A ruler on the owner's boards and plastic trains decides; then perhaps about 22 to 23 × 8 mm, a 3 mm gap and
  lanes about 10 mm apart, keeping 25.5 mm a space so routes hold as many as now. Changes the look of every map without sizes of its own: the owner decides.
- **Code review of 1.0** (`ttr-reviewer`, `docs/REVIEW.md`, Trials): the first full review is done and most of it is fixed. Done on the owner's word: the official figures in Build a full deck are the eight maps' own, with a test; tickets go with a deleted stop (asked first, Undo); an import that replaces the stops asks what became of the tickets of the other decks (flag, rebind or remove, undo the import); spreadsheets carry ids beside the names (ids decide, names are the reserve); the notes say that the default deck now crowds like the official maps; tickets go with a deleted stop (the question says so, Undo brings them back), a file with no map in it is refused, the tension chosen in Build a full deck is kept with the map, the video preconnect is a decision (`docs/DECISIONS.md`). The example map is made for two or three players (28 × 3 = 84 wagons against the 95 spaces open at three players), and its rules no longer speak of four or five (decided by Claude on the owner's word, 2026-10-08). Smaller, not done: the balance page of a print recounts on every render, section 34 of the suite runs on an empty map, network files do not filter `hub` and `contested`, "crowded on purpose" in README and About against TERMINOLOGY.md.
- **Faster testing**: three tiers (quick while working, merge before `main`, release before any push or
- **Test suite upkeep** (analysis of 2026-10-17, `docs/TESTING.md`; done that day: the five blind spots of the mutation experiment, `test:weak-checks`, the section times, axe over the main views (section 84, `tests/axe-known.json`), the same figure read from every place that shows it (section 85), the dev-server run of the release tier cut to the sections it is for). Left: section 33 of the browser suite is a grab-bag of 273 checks (route types, ticket lengths, the print dialog, the balance report) and could be split by subject, for maintenance only (it no longer lengthens a run); sections 1 to 34 run as one chain where an early failure hides the rest; about 1,000 fixed waits (408 s of the 663 s a sequential run takes) could be waits for a condition, one place at a time (a blanket "wait until the page is still" was tried and dropped: docs/TESTING.md); Firefox added to the release tier on 2026-10-18; picture comparison decided against (docs/TESTING.md); section 85 reads ticket, route, connection, reach and wagon figures, and more of them (points, crowding, shares) could be added as they are touched.
  deploy). Steps 1 to 5 are built: `npm run test:quick` (about 30 s), `npm run test:merge` (about 2 minutes), `npm run test:release` (about 3.5 minutes), `TTR_ONLY=…`, the parallel runner with shorter waits. Left: waits for a condition in the sections still on `--fast`'s list of real waits (37, 55), splitting the chain of sections 1–32 and 34 (about 93 s, the longest job), and step 6, the impact map. The plan and the measurements are in `docs/TESTING.md`.

## Waiting

- **Two-sided score targets**: too even counts against a deck too, so suggestions take on the
  official character by default. Needs the calibration redone. After deck tension, and only if the
  official setting proves to be what most people choose.
- **Playtest results**: which routes were claimed on the marked-up sheet and which tickets were made,
  entered after a game and set against the predicted crowding, per map version. A printed playtest
  sheet (date, players, scores, tickets made and missed, notes) could be its paper half. Large.
- **Short videos on reading the editor**, later: how to read Map balance (crowding, how the network
  holds together, the official ranges), building a deck and its tension, printing and playtesting.
  Each a few minutes, pointing to the others; an end card long enough for YouTube's end screen, the
  address in the picture and high in the description. The tour itself stays as it is.
- **Map collaboration** (accounts, shared maps, versions, live editing): waits; the editor stays
  without a backend for now. Notes on what a first version would hold are in the git history of this
  file.

## Smaller follow-ups

- **Build a map with AI, step 4: no dragging needed** (the owner, 2026-11-29: in the next release): the step still says "then drag the stops into
  place", from the first guide, when the prompt asked for latitude and longitude. Since the second version the stops land where the files put
  them. New words: "Import them with **Import the spreadsheets** below. The stops land where the files put them. Open **Map balance** to see
  whether a route is too short or too long for its wagons, and drag a stop a little where it is. Then make the map your own." A note in
  UNRELEASED. The number of stops stays 40 by default (the owner: 40 is right; 80 is the most the board holds, not a suggestion).
  In the same change (the owner, 2026-11-29): it is not clear that the fields fill in the prompt as one types, and the examples in the
  fields (Sweden 1900, the railways of Sweden around 1900, the wishes) look like text already typed, not suggestions, so the prompt seems to be
  about Sweden when it asks the assistant to ask. So: the box's label "The prompt, as you fill it in" and a line under the fields "Everything you
  type above goes into the prompt below"; the examples begin "e.g." and are drawn lighter and in italics, still readable (a contrast check);
  the button "Copy the full prompt". Perhaps later: the part of the prompt just changed lights up briefly. Checks in section 93 of the browser
  suite and tests/ai-guide.cjs, written first.
- **Bend a route of one wagon space as the longer ones bend** (the owner, 2026-11-27): a route of length 1 cannot be moved aside a little the
  way a longer one can by its bend points. The code draws a + at the middle of every stretch of a selected route whatever its length
  (`app/map-artwork.tsx`, `bend-insert-handle`), so the cause is to be found in the app first (is the + there, can it be reached between two
  stops this close, does it land on the one wagon space or under a stop), with a check in the browser suite that bends a length-1 route by
  its + and by dragging the bend, and that its one space follows.
- **Keyboard access to the objects on the map** (user test 2026-10-15, no. 50): Tab does not reach a stop, a route or a background shape. Needs a way to move between them (Tab or arrow keys), a name for each (the stop's name, the route's two ends), Enter to select, and the arrow keys to move the selected one; a larger piece than a fix, and it touches how the map is drawn.


- **ttr-map-generator, orientation**: not checked by eye in the tool's own window (the tool's code reads y upward, like ours). Left to the tool's author by the owner's word on 2026-10-08; corrected if he reports a mirror or an upside-down map. Fix would be in `positionsJson`.
- **The lane rule of a map** (`laneRule`; the analysis called it `lanesUsableByPlayers`, a name every older build drops, so the field was renamed before release): built on the owner's word (2026-10-09): Settings has a box, "Second lane opens from" 2 to 6 players (4, the standard, is no rule in the file), carried through export and import, and Map balance follows it. Released as 1.5.0. Not covered: triple routes ruled apart from doubles, as Northern Lights does.
- **Small boards (New York, Amsterdam, London)**: built 2026-10-11 to 2026-10-12 and released as 1.7.0 (`docs/PROPOSAL-SMALL-BOARDS.md`): the board profile (`panelMm`, `wagonMm`, `stopMm`, `nameMm`; additions to the file, OK'd by the owner), drawing in millimetres with the standard boards unchanged (golden test), analysis with the map's own wagon, printing (one A4 sheet per panel, small ticket cards), Settings presets (New York standing, Amsterdam and London lying) and real sizes, the game that follows the board (15 or 16 wagons, 2 to 4 players, only where the person has not chosen), and Map balance ranges of its own for boards under 500 mm. Open: London's data when it comes (the ranges rest on two maps and are narrow), San Francisco, the Deck builder has a set of rules for small boards from the two maps (Amsterdam's own deck does not fit it well; London will tell), the tickets follow the board since 2026-10-18 (New York, Amsterdam and London deal 2 and a player keeps at least 1, from their rulebooks; a person's own numbers are kept); the double-route rule on the small boards is not known, so a preset leaves it alone, a mention in the welcome guide.
- **Rules text**: a link from one part of the rules to another, images, and a way to see in the
  preview where a printed page would break.
- **Safari** has not been tried for the small ticket map, the standing board or its print.
- **Phones**: built (below 721 px: the header in two rows with a menu, the facts of the map in a row of their own that folds, the map first, the tools and the properties as sheets with a cross, zoom in the bar and a pinch, Settings in one column, notices above the bar; sections 66, 67, 69 and 70 of the suite). Not done: it has been tried only in Chromium and WebKit at 390 px with synthetic touches, never on a real phone or with a real screen reader; the wide tables in Map balance and Tickets are read by scrolling the sheet.
## Decided against

- Tickets to countries or groups of stops, as Switzerland has: no support. A person draws the countries as background areas and puts the stops where they belong; decided by the owner on 2026-10-10.
- Pictures for a stop's size and symbol (the selected stop shows on the map) and for where its name
  sits (it is dragged on the map now). Route types, the board and the wagon spaces already have theirs;
  stop types were added after 0.4.1. A drawing of how the print's sheets divide the board was added and taken away again: it counted the board alone.

- The rules in the PNG image of the map.
- Mirroring or turning a map's content on its own board.
- Reading a stop × stop table of route lengths (as fan generators use) as a route list.

## The case for uneven maps

`docs/PROPOSAL-UNEVEN-MAPS.md` has the measurements. Built: hubs and routes contested on purpose, a deck's tension (a slider from calm through like the official maps to tense), every balance figure beside the official range (Against the official maps), crowding set against it,
and how the network holds together (dead ends, routes that cut the map in two, corners), with buttons
for what it warns of. The rest is above.
