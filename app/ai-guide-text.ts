// The words of Help → Build a map with AI (the owner, 2026-11-22): a prompt a person copies into an AI assistant of their choice, which answers with
// the two spreadsheets the editor imports (docs/CSV.md). Nothing is sent anywhere by the editor: the person carries the prompt there and the files back.

/** A small example in the same form, shown in the guide and imported as it stands by tests/ai-guide.cjs. */
export const AI_EXAMPLE = {
  stops: "Name,Type,Lat,Lon\nGöteborg,Regular,57.71,11.97\nBorås,Regular,57.72,12.94\nJönköping,Regular,57.78,14.16\nVarberg,Regular,57.11,12.25\n",
  routes: "From,To,Length,Colour\nGöteborg,Borås,2,Red\nGöteborg,Borås,2,Blue\nBorås,Jönköping,3,Green\nGöteborg,Varberg,2,Yellow\nVarberg,Borås,3,Black\n",
  stopCount: 4,
  routeCount: 5,
};

const BOARD_WORDS: Record<string, string> = {
  "board-2x3": "a standard board of 2 × 3 panels",
  "board-2x4": "an extended board of 2 × 4 panels",
};

/** The prompt for a map of `subject` with about `stops` stops. With no subject, the assistant is asked to ask first. */
export function aiMapPrompt({ subject, stops, board }: { subject: string; stops: number; board: string }): string {
  const what = subject.trim()
    ? `The map is of ${subject.trim()}.`
    : "Before you start, ask me what the map should show: a country, a region, a city, an invented land.";
  return `I am designing a map for a game in the style of Ticket to Ride, in a map editor that reads two spreadsheets as CSV. Help me make a first draft.

${what} It is for ${BOARD_WORDS[board] ?? "a game board"}, with about ${stops} stops and about ${Math.round(stops * 2.2)} routes.

Write two files, as CSV with a header row, nothing else in them:

stops.csv — columns: Name,Type,Lat,Lon
- Name: the stop's name as it is printed on the board.
- Type: Regular (or Junction for a point where routes only meet, which no ticket ends at).
- Lat and Lon: latitude and longitude in decimal degrees, for real places; the editor draws them with north up. For an invented land, leave Lat and Lon out and write X,Y instead: 0 to 1100 across and 0 to 731 down.

routes.csv — columns: From,To,Length,Colour
- From and To: stop names exactly as in stops.csv.
- Length: wagon spaces, a whole number from 1 to 6; most routes 2 to 4, a few long ones of 5 or 6 between distant stops.
- Colour: one of Grey, Red, Blue, Green, Yellow, Black, White, Orange, Purple. Spread the colours evenly, with grey for about a fifth of the routes.
- A double route is two rows with the same From and To and two different colours. Use a few of them on the busiest links.

Make a network where every stop can be reached, each stop has two to five routes, routes do not cross each other, and a few stops are hubs with more routes than the rest.

Answer with the two files in two code blocks, stops.csv first, so that I can save each as it stands. Then say in a few lines what you chose and why.`;
}
