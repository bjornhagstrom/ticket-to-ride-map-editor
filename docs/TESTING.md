# Testing: what runs when

Status: **plan**, agreed with the owner on 2026-10-06. Steps 1 to 5 are built (marked below); step 6
is not. The aim is that ordinary development gets an answer in about a
minute, a merge into `main` in two to three minutes, and the full set only where it matters:
before a release.

## What it costs today

Measured on 2026-10-06 on the owner's laptop, against the production build (`out/`), one
browser at a time, one test after another.

| Part | Time | What it is |
|---|---|---|
| `typecheck`, `lint`, `build` | 2 s, 4 s, 7 s | |
| unit suites, all but two | about 15 s | each 0–4 s |
| `deck-tension` | 47 s | calibrates the deck tension on the eight official maps |
| `ticket-calibration` | 17 s | the ticket suggester against the same maps |
| regression, Chromium | about 7 min (418 s) | 850 checks in 58 sections when measured, one after another; **124 s in parallel, 93 s with shorter waits** (steps 3 and 4). At 1.9.0 (2026-11-24): about 1,500 checks in 97 sections, 4 to 6 min in parallel in the release tier |
| regression, WebKit | about the same | the same sections |
| a full release check | about 25 min | `npm test`, regression on dev and on the production build, and WebKit, one after another |

Where the regression time goes:

- **Fixed sleeps are over half of it.** 516 `waitForTimeout` calls add up to 205 s of the 385 s. Section
  33 alone sleeps 54 s and takes 106 s.
- **Most sections are independent, but the long ones are in the chain.** Sections 35–56 each open a
  browser of their own and run alone (checked on 2026-10-06: each passes by itself): about 155 s. Sections
  1–34 share one page and run as a chain, each starting from what the one before left: about 230 s,
  of which section 33 (the route types in Settings) is 106 s.
- The unit suites that take long (`deck-tension`, `ticket-calibration`, `balance-official`) only matter
  when the ticket suggester or the balance figures change.

## Three tiers

| Tier | When | What runs | Target |
|---|---|---|---|
| **quick** | while working, before each commit | `typecheck`, `lint`, the fast unit suites, and the regression sections for the area touched (see the map below) in Chromium against the dev server | about 1 minute |
| **merge** | before work is merged into `main` | for more than a small change, the review in `docs/REVIEW.md`; `npm test` without the calibration suites unless the suggester or balance figures changed, and the whole regression in Chromium in parallel with `--fast` | about 2–3 minutes (the regression 93 s) |
| **release** | before every push of a release and every deploy | the code review of the release (`docs/REVIEW.md`), then everything: `npm test` with the calibration suites, the whole regression on the production build, in Chromium and in WebKit, run in parallel (`npm run test:release`; the dev server with `--dev` and Firefox with `--firefox`, else left out, which it says), then the walk-through in `docs/DEPLOYMENT.md` | about 10 minutes (11 with `--dev`), plus the walk-through; a green run is recorded as the base the patch tier measures from |
| **patch** | before every push of a small change (a patch version, below) | `npm run test:patch`: the quick tier, the build, the scan, the whole regression in Chromium on the build with `--fast`, and in WebKit only the sections the change touches plus a core (56, 71, 84, 85); the dev server for the chain and 33 when a `.tsx` changed. It measures the change from the last green release tier and refuses, saying why, when that is more than 7 days old or the change is not small | about 3.5 minutes |

**When a change is small** (the owner, 2026-11-21; the test analysis of the same day, `docs/user-test-2026-11-21/TEST-ANALYS.md`): all of
these hold, and `npm run test:patch` checks them itself: the version stays within its minor (1.8.1 to 1.8.2); every changed file under `app/`,
`components/` and `public/` is in the patch table (`PATCH_AREAS` in `scripts/tier-lib.cjs`; `tests/tiers.cjs` fails when a file there is in no row);
nothing changed in what the editor writes and reads (`map-storage`, `map-data`, `map-version`, `csv-import`, `csv-export`), in the build
(`package*.json`, `next.config.ts`, `tsconfig.json`) or in `scripts/`; the suite's own helpers (the first 130 lines of `tests/regression.cjs`) are
untouched; and the last green release tier is under a week old. Line counts do not decide: every fix on 2026-11-21 was under 90 lines, and
the one to how sizes are stored took three rounds of review. Chromium runs every section all the same, so the table only decides what WebKit and the
dev server add; a wrong row can only hide a WebKit fault until the next full run. The release tier still runs before every minor release, and at
least weekly while there are changes.

What does not change: **tests are designed before the feature**, the checks that are worth keeping are
folded into `tests/regression.cjs` (or a unit suite), and a failing check is first judged for which
side is wrong. Only *how much runs when* changes. The release tier is the safety net for what the
lighter tiers skip, so it may not be skipped, and the owner's go for a push or deploy is given after it.

### Which sections an area touches

A first map (a guide for `TTR_ONLY=…`; the file `tests/impact.json` was never built, see step 6). A change to a file in the left column
runs the sections on the right, on top of the section for the feature itself.

| Changed | Run |
|---|---|
| `app/ticket-suggester.ts`, `app/map-analysis.ts` | the calibration suites, `intended`, and the sections on Tickets, Map balance and tension (12, 45, 51, 52, 54, 55) |
| `app/map-storage.ts`, `app/map-data.ts` | `file-format`, `corrupt-files`, `map-version`, `editor-version`, `csv-*`, `board`, and the sections on persistence and import (11, 43, 49, 50) |
| `app/map-print.tsx`, `app/print-*` | `print-plan` and the printing sections (10, 12, 22, 41) |
| `app/map-dialogs.tsx`, `app/deck-rules-panel.tsx`, `app/tension-slider.tsx` | the Tickets, Map balance and Settings sections |
| `app/*.css` | the contrast and layout sections (34, 56) and one section per panel |
| `app/version.ts`, `CHANGELOG.md` | `releases`, `editor-version` |
| anything else | the sections found by `git diff --stat` against a short list, then ask |

The numbers are to be checked against the real section titles when the map is written; this table is
the idea, not the contract.

## What gets built, in this order

Each step stands on its own and can be stopped after any of them.

1. **`npm run test:quick`. Built.** Runs `typecheck`, `lint` and the fast unit suites (everything
   except `deck-tension`, `ticket-calibration` and `balance-official`), four at a time from one list (`scripts/suites.cjs`, which `npm test` runs too), with the time of each:
   about 35 s in all. `--with-calibration` adds the three slow ones; `npm test` runs everything.
2. **Pick sections. Built.** `TTR_ONLY=51,52 node tests/regression.cjs` (ranges too: `36-40`) runs
   only those sections: section 51 alone takes 8 s. Sections 35–56 run alone. Sections 1–34 are a chain
   and naming any of them runs all of them; the final line says the run was partial, so a partial run
   is never mistaken for the whole suite. All 22 independent sections were run alone, six at a time, in
   39 s.
3. **Shorter waits. Built, in a blunter form than planned.** Rewriting 516 `waitForTimeout` calls one by
   one to wait for a condition was too much and too risky for one go; instead the one place that all of
   them go through can scale them: `TTR_WAIT_SCALE=0.5 TTR_WAIT_FLOOR=250 TTR_FULL_WAITS=37,55`
   runs every fixed wait at half of what is written, never under 250 ms (a wait written shorter is left
   alone), and with the real waits in the sections named. Found by running the suite with shorter waits
   and putting every section that failed on the list, until nothing failed: at 0.4 with no floor eight
   sections failed (tooltip delays, debounced saves, a stubbed slow player), at 0.5 with a floor of 250 ms
   two did (37, 55). That is `--fast` in the runner below, and it was run five times in a row without a
   failure before being trusted. The release tier does not use it. A wait that is still worth turning
   into a wait for a condition is one in a section on the list.
4. **Parallel runner. Built.** `npm run test:regression:parallel` (add `-- --fast` for the shorter waits,
   `-- --workers N`, `-- --record` to rewrite `tests/section-times.json`). The chain (sections 1–32 and 34)
   is one job; section 33, which was in the chain and 106 s long, has a page of its own now and runs
   alone; the rest are shared out over the other workers by how long each took. All of it is plain
   `TTR_ONLY=… node tests/regression.cjs`, so any job can be run by hand. Chromium, production build,
   six workers, 850 checks: **124 s with the waits as written, 93 s with `--fast`, against 418 s one after
   another.** In WebKit the same run, 838 checks (12 are Chromium's own), takes 129 s. What is left is the chain (about 93 s, real work and page loads rather than waiting) and
   section 33 (about 82 s); splitting the chain at a point where it starts afresh would be the next gain.
5. **One command for each tier. Built (2026-10-10).** `npm run test:quick`, `npm run test:merge`, `npm run test:release`,
   each printing what it ran, what it left out and why, and how long it took (`scripts/test-tiers.cjs`, helpers in
   `scripts/tier-lib.cjs`, checked by `tests/tiers.cjs`). **`test:merge`** (about 180 s): the quick tier (the calibration suites
   too when the change touches the ticket suggester, the balance figures or `map-data.ts`, found with `git diff --name-only
   main`), the build, and the whole regression in Chromium on that build with `--fast`. **`test:release`** (about 10 minutes, 11 with `--dev`):
   `npm test` (everything, the build included), a scan of `out/` for names from the private reference data (the public
   place names the notes carry on purpose are listed, any other name fails), and the whole regression on the production
   build with the waits as written in Chromium and in WebKit at the same time. It serves `out/` itself under `/ttr` on a free
   port, so nothing else has to run. It says "green" only when everything it ran was, exits non-zero otherwise, and always
   ends with what it did not run: Chromium against the dev server (the production build is the stricter of the two for what
   ships) **unless asked for with `--dev`**: `npm run test:release -- --dev` starts `next dev` on a free port and runs Chromium against it as a third regression run. Decided by the owner on 2026-10-11: the dev server is part of the release tier when the change touches how components are built, their effects, refs or state (it shows missing keys, effects run twice and hydration problems that the production build hides), and is left out otherwise; AGENTS.md says so. The dev server's round "N" badge is switched off in `next.config.ts` (`devIndicators: false`): at the bottom left it covers the phone bar's Tools button, and the browser cannot touch what it covers. The review, the walk-through and the owner's go are by hand.
6. **The impact map** (`tests/impact.json` and `npm run test:changed`): chooses the quick tier's sections
   from `git diff --name-only main`. **Not built, and set aside on 2026-10-17:** the whole browser suite now takes
   112 s in parallel and the quick tier 46 s, so a table that must be kept true by hand would save little and can
   only go stale (see the last bullet of "What can go wrong"). The table under "Which sections an area touches" stays as a
   guide to what to run by hand with `TTR_ONLY=…`. Build it only if the suite grows to where a run is again a coffee break.

## Rules this changes in AGENTS.md

Proposed wording, to be put into AGENTS.md when the owner has said yes (it is kept out of the
repository, so it is not part of this commit):

- *Work test first* stays as it is, except its last line: **run the quick tier while working, the merge
  tier before merging into `main`, and the whole release tier before any push or deploy.** Say in the
  hand-over which tier ran.
- *The public site is released: test more before it is updated* is the release tier, unchanged in what
  it asks for.
- *Merge when green* means the merge tier is green.

## Risks, and what is done about them

- **A regression slips through the lighter tiers.** The merge tier runs every section in Chromium, so
  what slips through is only what differs in WebKit or in the production build. Both are in the
  release tier, which runs before anything leaves the machine.
- **Faster waits make tests flaky.** Each converted section runs ten times in a row before it is
  trusted; a section that flakes goes back to its sleeps, with the reason in a comment.
- **Sharding hides order dependence.** The independent sections are checked once by running each one
  alone; the chain is never split.
- **The impact map goes stale.** `test:merge` ignores it and runs every section, so a wrong map only
  makes the quick tier less useful, not the merge tier less safe.

## A thing the dev server hides

React's dev mode runs a state updater twice, and the editor records a history step inside one, so against the dev
server every change leaves two identical steps. A check that counts undo steps (a notice's Undo after the toolbar's
Undo, section 59) passes there whatever the code does, and fails only against the production build. Run that
section against `out/` (the release tier does) before trusting it.

## Where the suites stood on 2026-10-17 (analysis and the first fixes)

A look through the suites, with a mutation experiment (thirteen planted faults, each run through `npm run test:merge`): eight were caught
(four by the browser suite, three by unit suites, one by the calibration suites) and five were not: the margin a placed point keeps inside
the board, where a point goes beside the last point of a line, the points a ticket is worth per space, the float tolerance in the number of
print sheets, and the Delete key while a box is open. Those five now have checks: `tests/geometry.cjs`, `tests/export-reminder.cjs`, more in
`tests/setup-balance.cjs` and `tests/print-plan.cjs`, and one in section 80. `npm run test:weak-checks` looks for checks that cannot fail (see
REVIEW.md). What is still to do is in BACKLOG.md under "Test suite upkeep".

`tests/section-times.json` was re-recorded on 2026-10-17: it had stopped at section 58, and the 25 sections after it were counted as 10 s each, so one
job in six held the heavy ones and took 172 s while the others took about 105. With the times in, the six jobs take 110 to 112 s each and a whole
run 112 s (merge tier's regression step: 171 s before, 112 s after, on the same laptop). A section with no recorded time is now estimated from its own
source (about 0.42 s a fixed wait and 0.08 s a check), so a new section is shared out fairly at once; `npm run test:regression:parallel -- --record`
still rewrites the file from a run and is worth doing after a few new sections.

**Tried and dropped (2026-10-17): waits that end when the page is still.** A fixed wait of 150 ms or more was replaced, in an experiment, by "until nothing in the
document has changed for 120 ms, at the latest as long as written". The whole suite ran in 121 s with 13 checks failing and four jobs broken off (a dialog still
opening, a CSS transition, a tooltip's delay, a debounced save make no change in the document that the page could be seen to be waiting for). The conclusion: a wait is
fixed because what it waits for is invisible to the page; the real fix is a wait for the condition itself, one place at a time, and the shorter fixed waits of `--fast`
stay as the cheap middle way. Not worth a second try as a blanket rule.

**Added the same day:** section 84 runs axe (axe-core, a development dependency only, MPL-2.0; nothing of it is in `out/`) over sixteen views, from the welcome box
to the phone's menu; it found seven kinds of fault, all fixed at once, so `tests/axe-known.json` is empty and any new finding fails. Section 85 reads the same figures
(the tickets of a deck, its long tickets, stops, routes, connections, reach, wagons) from every place that shows them on the example map and the map with problems, and
compares them with what the map holds. The release tier's dev-server run (`--dev`) now runs the sections it is for (`DEV_SECTIONS` in `scripts/tier-lib.cjs`: the chain,
33, the effect- and state-heavy ones, the phone, drawing and editing, access, zoom, wagon spaces and the visits on About): about 1,000 checks in 150 s instead of the whole suite a third time (about 300 s).

**Firefox (2026-10-18).** The browser suite runs in Firefox too (`TTR_BROWSER=firefox`); the release tier runs it after Chromium and WebKit when asked, `npm run test:release -- --firefox`, since six Firefox instances weigh on the laptop (the owner closed them mid-run once). The first run
found 6 failing checks and two broken-off jobs, and every one was the suite's fault, not the editor's: a test picture with a bad checksum (Chromium and WebKit
forgave it, Firefox did not), two drags that let go outside the window (Firefox loses a synthetic release there, a person's reaches the page through the
pointer capture), "cut off" measured on inline spans (which have no clientWidth), and a name's distance from its stop measured on the box of the line rather
than the letters (Firefox's is half again as tall). All four fixed; 1,294 checks pass in Firefox. Only the checks that read a PDF are skipped there.

**Left as they are, on purpose (2026-10-18):** splitting section 33 by subject and breaking up the chain of sections 1 to 34 would make the file tidier but
no run shorter, since the parallel jobs are balanced to within two seconds; they are not worth the risk of a large rewrite of a working suite on their own,
and are best done a piece at a time when a section is touched for other work. Picture comparison is not added: screenshots differ by font and browser version
from one machine to the next and would fail for reasons that are not faults; the golden drawing (section 71) already pins the map's artwork exactly, and
axe and the layout sections cover the rest. The fixed waits stay as they are for the same reason as before (a blanket rule failed; one place at a time, when
touched).
