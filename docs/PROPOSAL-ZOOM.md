# Proposal: zoom in the map

Status: **built** on 2026-10-18 (section 86 of the browser suite, section 67 for the phone), to the owner's answers below; not released. Two changes from the design as written: the zoom bar sits under the map where there is room for it and floats at the foot of the area when the map is larger, instead of in a corner over the map (where it took clicks meant for the map), and it has no 0 key (the owner chose + and −). It answers the backlog item "Zoom in the map"
(the owner, 2026-10-15): zoom and pan on a computer as well as on a phone, for drawing and editing close up.

## The idea in one paragraph

**Zoom is a view, not data.** It changes how large the map is drawn on the screen and nothing else: no coordinate, no
millimetre figure, no file, no print, no Undo step. That is what settles the question the backlog left open (how zoom sits
with the board's fixed size on the page): the board's size in millimetres belongs to the map's data and the print, and a
zoom never touches it. What the person sees on screen is the same drawing, made larger.

## How it works today (what the design builds on)

- The map is one SVG, `.map-canvas`, as wide as the area it is in (at least 760 px; a standing board has its own width rule).
  The area, `.map-wrap`, scrolls when the canvas is wider than it.
- **Every pointer position goes through `getBoundingClientRect`** (`canvasPoint`, `canvasPointRaw` in `app/map-geometry.ts`),
  so a click lands at the right map point at any size of the canvas. Zoom needs no change in the drawing code.
- The phone already zooms: a state `phoneMapWidth` in pixels (starting whole, since 1.7.1), buttons in the bar and a
  two-finger pinch, limits from the whole map to six times that (section 67 of the suite). It is a phone-only rule
  (`max-width: 720px` in `app/editor-additions.css`) and counts in pixels.
- There is no print preview of our own: the print dialog sets up `.print-pages`, and the browser's own print preview shows
  them. (So "the same zoom for the print preview" in the backlog has nothing to attach to; see the questions.)

## The design

**One zoom factor `z`, from 1 (the whole map in its area) to 8**, kept in the editor's state, not saved in the file or the
browser, and put back to 1 whenever a map is opened, started or loaded. The canvas width becomes *its width today × z*, set
through one CSS variable (`--map-zoom`) that multiplies the existing width rules (`100%` for a lying board, the `min()`
expression for a standing one), so there is no second layout to keep in step. The phone's pixel width is replaced by the same
factor, so there is one zoom for every screen.

**Ways to zoom**

| Input | What it does |
|---|---|
| Zoom bar: **−**, **Whole map**, **+** (a small bar in the corner of the map, on every screen; today only the phone has it) | Steps of ×1.4, about the middle of what is in view; Whole map goes to 1 |
| **Ctrl/Cmd + wheel** | Zooms about the pointer (the point under it stays under it) |
| **Trackpad pinch** | The same; Chrome and Firefox send it as Ctrl + wheel, Safari as gesture events, both handled |
| **Two-finger pinch** on a phone | As today |
| Keys **+**, **−**, **0** (whole map) | When the focus is on the page or the map, not in a field, and no box is open. Ctrl/Cmd and +/− stay the browser's own page zoom |

**Ways to move about when zoomed in**: the wheel and a two-finger scroll move the map as they do now (the area scrolls);
**hold Space and drag** (a hand cursor) or drag with the **middle button**; the scroll bars; on a phone one finger as today.
Space only pans when the focus is on the page or the map, so a Space in a text field is a space and on a button it still presses it.

**What has to be handled, with the riskiest first**

1. **Things that sit in the scrolling area and must stay in view.** The hints, the facts chip and the zoom bar are placed in
   `.map-wrap`, which scrolls; on the phone `.map-status` is already `position: sticky`. The same is done for the others.
2. **Handles keep the size you can grab.** The + and diamond handles, the points of a shape, the wagon box and the hit areas are drawn
   in map units, so at 4× they would be four times as large. They are scaled by 1/z about their own centre so they keep their
   size on the screen; the drawing itself (routes, stops, names, shapes) grows, which is what zoom is for.
3. **Large canvases.** At 8× the SVG is some 7,000 px wide. Browsers paint only what is in view, but it is measured in
   Chromium and WebKit before it is called done (the example map and the biggest test map).
4. **Standing boards and Map balance.** The standing board's width rule and the balance view's container-query width both get the
   factor in the same way; both are tested.
5. **Pointer capture and dragging at any zoom.** Stops, bends, shapes and notes are dragged by map units worked out from the
   canvas rectangle, so they follow the pointer at any zoom; tested at 4×, not assumed.
6. **Print, files and Undo are not touched.** The print tree is separate (`.print-pages`); `tests/golden-drawing.json` already
   proves the drawing does not change, and an export before and after a zoom must be the same bytes.

**Not in this version** (small, and can follow): a *Zoom to selection* button; a minimap; remembering the zoom per map; a
print preview of our own. None of them changes what is built here.

## Tests first (a new section, 84, and the phone section 67 adapted to the one zoom)

Written before the code and seen failing, driving the editor as a person does:

- the map starts whole: the canvas is as wide as its area (and, on a standing board, as wide as today);
- **+**, **−** and *Whole map* in steps; never below 1 or above 8; the same buttons on a desktop and on a phone;
- Ctrl + wheel zooms and the point under the pointer stays within 2 px of where it was (or the edge stops it); a plain wheel
  scrolls and does not zoom; a synthetic pinch (Chromium) and gesture events (WebKit) zoom;
- the keys **+**, **−**, **0**, and not while typing in a field or with a box open;
- Space and drag pans, Space in a text field types a space, Space on a button still presses it, the middle button pans;
- **at 4×:** a stop placed by a click is at the map point under the pointer (the same as at 1×); a stop, a bend and a shape
  dragged by a distance move by that distance in map units; a rectangle drawn in Draw background has the corners it should;
- handles and the wagon box keep their on-screen size within 10 % between 1× and 4×;
- the hint, the facts chip and the zoom bar are still in view after the map is scrolled at 4×;
- an export before and after a zoom is the same file; the print tree is the same; the golden drawing is the same;
- a map opened from a file, *Start over*, loading the example and the welcome box all put the zoom back to 1;
- a map with a standing board, and Map balance open, both zoom;
- a timing at 8×, reported (not a pass/fail gate) in Chromium and WebKit.

## Steps

1. The factor, the CSS variable, the zoom bar on every screen, the reset on opening a map; the phone moved onto it
   (section 67 adapted). *The tests of the first four bullets above.*
2. Ctrl + wheel and the trackpad pinch, and the keys.
3. Panning: Space and drag, the middle button.
4. The sticky overlays and the handles that keep their size.
5. Help and What's new say how (the notes are written with each step), BACKLOG updated, then the merge tier and a review
   with `ttr-reviewer` (this touches pointer handling in every tool, so it is reviewed before it is merged, not only before the release).

Rough size: a day or two of work, one new minor release (1.8.0: it is new for every user). No change to the file format.

## Questions for the owner

1. **The largest zoom**: 8× the whole map (my suggestion; the phone has 6× today). Enough?
2. **Keys +, − and 0** as above, or only buttons, wheel and pinch?
3. **Handles keep their size on screen** (my suggestion) or grow with the map?
4. **The print preview**: there is none of our own (the browser's own print preview has its own zoom). Drop that part of the wish, or
   is an in-app preview of the pages wanted (a larger piece of work, separate from zoom)?
5. **Remember the zoom** per map in the browser? My suggestion is no: a map opens whole, as today.

## The owner's answers (2026-10-18)

1. **8× is more than enough**: the largest zoom is 8 times the whole map.
2. **Keys + and −** (not 0), and **the zoom controls can be moved** out of the way when they are in it (dragged, the place kept in this browser like the hint's).
3. **Handles keep their size** on the screen.
4. **Print works as before**; zoom does not touch it, and no print preview of our own is made.
5. **The zoom is not remembered**: a map always opens whole.
