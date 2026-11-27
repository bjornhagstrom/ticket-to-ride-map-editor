# Proposal: Help → Build tickets with AI

A draft (2026-11-27) of the prompt for BACKLOG's "Let other people's AI assistants know what the editor can do", item 1. To be tried
by hand on the owner's Örebro map before it is built. The figures are the Generic rule's (`TICKET_SUGGESTER.styles.generic` in
`app/ticket-suggester.ts`); built into the editor, every bracket is worked out from the open map and its chosen deck rule, as the map
prompt works out its distances (`app/ai-guide-text.ts`).

```
I am designing a game in the style of Ticket to Ride in a map editor. The map is done: I attach its
two spreadsheets, [orebro]-stops.csv (Name,Type,X,Y) and [orebro]-routes.csv (From,To,Length,Colour;
a double route is two rows with the same two stops). Now make the destination tickets for it.

The game: [2 to 5] players, [45] wagons each, each player starts with [3] tickets.

Make one CSV file, [orebro]-tickets.csv, with a header row and nothing else in it: Deck,From,To,Points
- Deck: "[Örebro]" on every row.
- From and To: stop names exactly as in the stops file. Never a stop of type Junction.
- Points: the length of the shortest path between the two stops, counted in wagon spaces along the
  routes (a double route counts once). No bonus for long tickets.

Work the distances out with code (a shortest-path search over the routes), not by eye. If you cannot
run code, say so at the top of your answer and mark the points as estimates.

The deck:
- About 1.1 tickets per stop: [44] tickets for [40] stops.
- Reach, the longest ticket a player can realistically build: the smaller of the map's longest
  shortest path and 0.47 × wagons per player ([21] with [45] wagons). No ticket longer than reach,
  none shorter than 0.15 × reach.
- Spread the lengths as shares of reach: up to 0.30 about 18% of the tickets; 0.30–0.45 about 33%;
  0.45–0.60 about 22%; 0.60–0.75 about 16%; 0.75–1 about 11%.
- Every stop on at least one ticket, no stop on more than 7. At most one pair twice in the deck.
- Long tickets end towards the edges of the map, short ones nearer the middle.
- Let tickets share the busy corridors, above all where there is a double route, but leave about a
  fifth of the routes on no ticket's shortest path.
- Prefer pairs that mean something in the place the map shows: a trip people really make, two
  rivals, a story. Say in a word why, where there is one.

My own wishes (follow them unless one breaks a rule above; then say which and why):
[Write your own wishes here, or delete this line.]

Deliver the file in this same answer: if you can create files, create it and give me the link;
otherwise put it in one code block. Then report in a few lines: the reach you used, how many tickets
fall in each length band, the most tickets on one stop, the share of routes on no ticket's path, and
any ticket whose shortest path has a tie or that you were unsure of.
```
