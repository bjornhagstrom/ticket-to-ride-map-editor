// The version of the editor, and what changed in each. The notes are for the people who use the
// editor, so they say what a person can now do, in plain words: no file names, no commit hashes.
// The newest release comes first, and its version is the one in package.json (a test checks it).
// Where the source code lives. Linked from Help and from the About page.
export const REPO_URL = "https://github.com/bjornhagstrom/ticket-to-ride-map-editor";

export type Release = { version: string; date: string; title: string; changes: string[] };

// Changes made since the last release, written as they are made, in the same plain words. They go at
// the top of CHANGELOG.md under Unreleased, and become the notes of the next version when it is
// decided; the What's new page in the editor shows released versions only.
export const UNRELEASED: string[] = [];

export const RELEASES: Release[] = [
  {
    version: "1.10.0",
    date: "2026-11-29",
    title: "Version 1.10.0: saved files that say what they are, and a page for AI assistants",
    changes: [
  "Every file the editor saves now begins with a few plain words on what it is and where the editor is, so that a person, or an AI assistant asked to look at the file, knows what they are holding. Nothing of your map is in them, and files from earlier versions open as before.",
  "A page for AI assistants, hagstrom.nu/ttr/llms.txt, says what the editor does and what its files and spreadsheets hold. The prompt in Help → Build a map with AI… ends by pointing at it.",
    ],
  },
  {
    version: "1.9.0",
    date: "2026-11-24",
    title: "Version 1.9.0: one way to open files, a board that turns for what you import, and a guide to build a map with AI",
    changes: [
  "After a spreadsheet import the editor asks to stand the board up or lay it down when the stops would have clearly more room that way, with north still at the top. One Undo takes it back.",
  "Import has one Open files… for everything: a map file, spreadsheets or a background picture, so no file is greyed out in the chooser. Import also has New empty map… and the spreadsheet column guide.",
  "A spreadsheet of stops alone now keeps the routes between them, and one of routes alone keeps the stops, so the order of the files no longer matters. Before, routes first and then stops lost the routes.",
  "On a standing board a note or the background picture stays under the pointer when dragged, and a note goes all the way to the edge. Before, it jumped to the side when pressed.",
  "Help has Build a map with AI: name the map, say what it is of and add your own wishes, copy the prompt into the AI assistant you use, and open the two spreadsheets it makes. The prompt gives your board's size and spacing. Nothing is sent anywhere.",
    ],
  },
  {
    version: "1.8.3",
    date: "2026-11-22",
    title: "Version 1.8.3: fixes from a review of the whole editor",
    changes: [
  "Numbers in Settings (players, wagons, tickets dealt and kept, a deck rule of your own, the ticket mix) now take effect when you leave the field or press Enter. Before, typing 10 tickets dealt cut the tickets kept to 1 on the way.",
  "Undo: a name or a note typed letter by letter is undone in one step; Ctrl or Cmd+Z does nothing while a question is open; Start over and then Undo brings the map back with its version number.",
  "Build a full deck of tickets with Keep the tickets this deck already has: the tickets you had stay exactly as they were, points and all, also when you save the result as a new deck.",
  "Ticket points: two tickets tied for the longest no longer both get the bonus for the longest; a double route of an ordinary and a ferry lane is costed as the ordinary one; a long-ticket bonus set in your own deck rule is used.",
  "Map balance is more exact: crossings are found on each lane of a double route, and an island of stops apart from the rest no longer counts as a corner. On a large map it is faster. Build a full deck of tickets says so if a deck cannot be worked out.",
  "Printing: the map's name and version stand at the top of every page of the rules, and lists in the rules print as written. The PNG export keeps the text of the playtest box.",
  "When zoomed in on a computer, the handles and the length box of a route stay near the route and clear of its wagon spaces. A standing board fits the window.",
  "Opening files: a background picture that is not a picture is left out with a message; a spreadsheet not saved as UTF-8 says how it was read; a ticket file keeps each ticket's own adjustment, and a ticket naming a stop two stops share is left out and counted.",
  "A map with a background picture or long rules gets one version number more at its first print or export in this version, because the editor now notices every change to them.",
  "The red of delete buttons is darker, so its white text is easier to read.",
    ],
  },
  {
    version: "1.8.2",
    date: "2026-11-22",
    title: "Version 1.8.2: nothing fetched from elsewhere",
    changes: [
  "A map file could make the browser of whoever opened it ask another server for a picture, through a colour of a route type shown in the rules. Colours a file brings are now only colours, and opening the rules asks nothing of anyone.",
    ],
  },
  {
    version: "1.8.1",
    date: "2026-11-21",
    title: "Version 1.8.1: wagon space sizes you can read",
    changes: [
  "The wagon spaces in Settings show the sizes in use as numbers to type over, taking effect when you leave the field or press Enter; a line says whether they are the board's standard, and Use the standard brings it back. Before, an empty field stood for the standard, in a grey too dark to read.",
    ],
  },
  {
    version: "1.8.0",
    date: "2026-11-21",
    title: "Version 1.8.0: zoom, wagon space sizes and small-board tickets",
    changes: [
  "About shows how many use the editor: visitors in the last 30 days, a bar a week and a table, counted from the web server's logs with no cookies and nothing in the editor.",
  "Zoom in the map on a computer as well as on a phone, up to eight times the whole map: the zoom bar under the map, Ctrl or Cmd and the wheel or a trackpad pinch (about the pointer), or the keys + and −. A map always opens whole.",
  "Move about a zoomed map with the wheel, by holding Space and dragging, or with the middle mouse button; none of them places anything.",
  "The zoom bar sits under the map and can be moved by its grip, dragged or with the arrow keys. On a computer the handles and the box with − and + keep their size on the screen; on a phone they grow, so a finger can reach them. Zoom changes nothing in the map, its file or its print.",
  "The two lanes of a double route are as far apart on every board as on a real one, on the screen and in print: on an Extended board or a board of your own size they were a third too far apart, or on a small one overlapped.",
  "Settings has the size of the wagon spaces, on any board: their length and width, the gap between two spaces and the gap between the lanes of a double route, in millimetres. Leave a field empty for the standard.",
  "Choosing New York or Amsterdam and London in Settings also sets the tickets of their game: 2 dealt at the start, and a player keeps at least 1, as their rulebooks say. Numbers you set yourself are kept.",
    ],
  },
  {
    version: "1.7.2",
    date: "2026-10-17",
    title: "Version 1.7.2: smaller things made easier",
    changes: [
  "For screen readers and the keyboard: the tables that scroll sideways can be reached with Tab, the buttons in the print table and the tour's play button are named by what they show, a ticket's row is no longer a button with buttons inside it, and the links in the text of About and What's new are underlined.",
  "A map file, or a map kept in the browser, from an older editor opens the editor's own notes open again if their text has changed since, and changing the text of a folded note opens it.",
  "A note that comes with a map, such as the example's or the playtest box, starts folded the next time if you folded it away, and comes up open again only if its text has changed since. Folding a note no longer makes the example count as changed.",
  "The box with − and + for the wagon spaces, which came up only for a route just drawn, comes up for a selected route too, on the side of the route away from the + and the handles that bend it.",
  "In Draw background, a press on the shape being edited and a drag moves the whole shape, without Shift; a press and a release without a drag still puts in a point. The drag is one step for Undo.",
  "Save as a new deck in Build a full deck of tickets works with the name box left empty: the box shows, in grey, the map's name, the date and the time, and the deck gets that name; a deck that arrives from a ticket file (JSON) with no name gets it too.",
    ],
  },
  {
    version: "1.7.1",
    date: "2026-10-16",
    title: "Version 1.7.1: fixes after a user test",
    changes: [
  "A small board is called by its name, Small board, New York or Amsterdam and London, in the facts row and in the print dialog, and no longer Custom board 2×2.",
  "Import > Map project asks before it replaces a map of your own. An unchanged example, the blank map or the map with problems is replaced without a question, also by Start over and in the welcome box.",
  "Choosing a board that turns the map, such as New York, moves the names that end up on a route clear of it in the same step, as turning the board does, and Undo takes both back.",
  "A new empty map no longer says it was exported minutes ago: the time of the last export belongs to the map, and a map opened from a file starts counting again.",
  "Compare decks counts a ticket worth more or less than its path under Points off the path rule, which always said 0, and calls what it counts Near-duplicate pairs. The map with problems keeps the version it was exported with.",
  "The deck dialog counts all the tickets of the deck under Now and says how many it leaves out of the other figures, says when a deck cannot be as big as asked, and shows no score that means nothing.",
  "Reach, the longest regular ticket a style asks for, is said the same way in Ticket lengths, Deck rules and the deck dialog. The length groups are short, medium and far; long is kept for a ticket in the long deck.",
  "Map balance says what a crowded route is, that it counts connections (a double route is one), that the busiest stop counts regular tickets, and which rules its figures are read with.",
  "The welcome box, About and the menus use the same words for the small boards and the templates, a newer file says Reload the page, and the welcome video no longer covers its list.",
  "On a phone the menu opens over an open panel, and the cells of the print table no longer run into each other.",
  "Shapes in Draw background start with no name, so nothing is written on the map or in the print until you give one.",
  "Every field, slider and tick box has a name for a screen reader, and the buttons of the welcome box are in the order Tab goes through them.",
  "Smaller things: one stop, one route and one ticket in the singular, the lists of the stop tool fit their words, a message with a button is wide, Esc leaves every tool but Select (also from the stop tool's Letter field), and Delete works after a click on a button in Properties.",
  "A stop name that is emptied becomes Unnamed stop, stops that share a name and double routes with lanes of different lengths are said in the side panel, and a deleted stop says how many routes went with it.",
  "A ticket's points keep their number while the field is empty, the sliders of the background image are one step of Undo, the picture is named like the map file, and the deck that was open is open again after a reload.",
  "A map named with å, ä, ö or another letter with a mark, such as Älvsund, keeps that letter in the name of an exported file (as a, a and o) and no longer starts it with a hyphen where the letter was.",
  "On a phone the map starts as the whole map, as wide as the screen, instead of 900 px of it; the zoom buttons and the pinch work as before.",
  "Properties of a stop, a route or a ticket say which properties are behind the panel; Wagon spaces says what the figure is; an empty map says \"No stops yet\", \"No routes yet\" and \"No routes to cross\" instead of showing empty tables.",
  "Start over, loading an example and opening a map file ask first whenever the map has been changed, also when it has no stops or routes yet but has its own board, rules or styles; the far column of Add ticket opens a dialog that says far tickets, and Deck rules gives the longest regular ticket as a share of the wagons.",
    ],
  },
  {
    version: "1.7.0",
    date: "2026-10-15",
    title: "Version 1.7: small boards and background shapes",
    changes: [
    "An area or a line in Draw background is saved at every click, so Ctrl+Z takes back the last point and nothing is lost if the page is closed; its points can be moved while it is being drawn.",
    "The welcome box has a button, Open a map file, beside the example, the map with problems and the blank map, so a map of your own can be opened from the very first screen.",
    "The Delete key, and Backspace on a Mac, takes away what is selected on the map, a stop, a route, a background shape, a note or the background image, with a message that says so and an Undo; in a field of text it only edits the text.",
    "Coming into Draw background nothing is being edited: click a shape to edit it, or click the map to start a new one of the kind chosen, and Alt (Option on a Mac) and click starts one on top of a shape. The shape being edited has a thicker outline and larger points, which go back to normal when the editing ends.",
    "Esc in Draw background ends the editing of the shape being drawn or edited, and keeps it if it has enough points (three for an area, two for a line); Esc again, with no shape being edited, goes back to Select & move. The tool stays chosen after a shape is finished.",
    "In Draw background a point that is clicked is marked, and the next point goes beside it, on the side of the neighbour the click is nearer; a double click on a point takes it away; Shift and drag moves a whole shape, locked or not.",
    "Esc also lets go of a rectangle or a circle that is being dragged out.",
    "Draw background lists how to use it under its options: click a shape to edit it, Shift and drag to move it, Smaller and Larger in Properties, Esc to end the editing and again to go back to Select & move, and Ctrl+Z.",
    "Draw background has a Rectangle and a Circle: drag from one corner to the other, or from the middle out to the edge. They are areas like the others, so their points can still be dragged one by one.",
    "In Select & move a background shape can be dragged round the board by its body, and with its geometry locked it moves only when Shift is held; it keeps a corner of itself on the board, so it cannot be lost off the edge.",
    "A background shape has Smaller and Larger buttons, a tenth at a time round its middle, off while the geometry is locked; a line can be sized too, and a label has no size.",
    "Ctrl+Z now undoes a colour, a slider or a tick box that was just changed, which it did not when the cursor was still in the field, and on a background shape a slider or a colour that is moved is one step of Undo, not one for every notch.",
    "Small boards: Settings offers New York (standing, 280 by 428 mm), Amsterdam and London (lying, 428 by 330 mm) as boards, with wagons, stops and names drawn at the size they are on the real board, and the map you have moves to the new board.",
    "Custom size has a part called Real sizes, where you give the size of a panel, a wagon, a stop and the capitals of the names in millimetres, for a small board of your own.",
    "Printing a small board takes one A4 sheet for each panel, and the ticket cards can be small (50 by 36 mm) so that more of them fit on a sheet; small is the start on a small board, and your choice is remembered.",
    "On New York, Amsterdam and London the print table has no Full size column: a panel fits a sheet at full size, so it is the same four sheets as Per panel and is shown once.",
    "Choosing New York or Amsterdam also sets 15 or 16 wagons a player and two to four players, if you have not chosen those yourself, and a message tells you so; going back to a standard board puts the standard game back in the same way.",
    "On a small board Map balance sets the map against the two small official maps, New York and Amsterdam, instead of the eight large ones, and says that two maps make a narrow range.",
    "Build a full deck of tickets has a fourth set of rules, Small boards, made from New York and Amsterdam, which is the start on a small board: about 1.3 tickets for each stop, and its numbers set against the two small official maps.",
    "On a small board Build a full deck of tickets says so at the top: the suggestions follow the rules made from New York and Amsterdam, and Generic is there to use the large maps' targets instead.",
    "On a phone the tools and the properties sheets fill all the room from the header to the bar at the foot, worked out by the page itself so that it is right on any screen and when the phone is turned, and Escape shuts the sheet that is open.",
    "On a phone the header is two rows: the name of the map with Undo, Redo and a menu button, and Help, Import, Print map and Export in the menu, which opens over the map and shuts when you choose, press Escape or touch the map.",
    "On a phone the boxes with facts about the map are a row of their own right under the header, with the saving state, and one button folds the row away, which is remembered.",
    "On a phone each sheet has a cross in its top right corner, in view as the sheet scrolls, which shuts it, and shuts the panel open in it (Map balance, Tickets, Rules, Suggest routes) as Done does.",
    "A map whose stops, routes or styles hold a value the editor does not know, such as a stop size from a newer version, or an object where a name belongs, now opens instead of stopping the drawing: a value in a field of choice is kept, and a field of the wrong kind is mended and said.",
    ],
  },
  {
    version: "1.6.0",
    date: "2026-10-11",
    title: "Version 1.6: the phone, and fixes after an independent review",
    changes: [
      "A route colour or a stop name that is also a word every object has, such as toString or __proto__, no longer breaks the stop-deletion question, the print, the spreadsheet or the file for the other tool; they are plain names now.",
      "A map read from a file whose stops or routes sit under the fields of a newer version is repaired like any other: a stop with no name gets one, a route to a stop that is not there is left out.",
      "On a phone a second finger on the board places nothing, a third finger does not make the zoom jump, and the zoom is brought back inside its limits when the screen is turned.",
      "On a phone the map can be zoomed with buttons in the bar or by pinching with two fingers, from the whole map in view to six times larger, and the point between your fingers stays where it is.",
      "On a phone Settings is one column with its pages in a row on top, the notices sit above the bar instead of over the buttons at the top, and the page itself no longer scrolls: the map has the room.",
      "A map file that names its board with a word every object has, such as toString, no longer loses its stops: it opens on the standard board as any unknown board name does.",
      "A map kept in the browser by an older version, with a lane rule it did not know, now has that rule here, and choosing another number is not written over by the old one.",
      "Two routes whose stop ids happen to join into the same text, such as a~b with c and a with b~c, are no longer counted as one double route.",
      "On a phone, keyboard focus moves into a sheet when it opens and back to the bar when it closes, so a keyboard or a screen reader does not end up on a button out of sight.",
      "On a phone the map comes first: the tools and the properties open in sheets from a bar at the foot of the screen, close when you choose a tool or touch the map, and the top of the page is shorter.",
      "Turning the board also moves the stop names that would end up on a route, as the Move names clear button does, in the same step, and Undo takes both back. A name that is already clear or locked stays where it is.",
      "The tension slider now makes its choice when it has stopped moving, so it also works moved by a screen reader on a phone, which sends no key or pointer.",
    ],
  },
  {
    version: "1.5.0",
    date: "2026-10-09",
    title: "Version 1.5: the second lane's rule is a setting",
    changes: [
      "A map kept in the browser keeps the fields this version does not know after the page is reloaded, as a file does, so a map opened from a newer editor does not lose them.",
      "Settings has a box for from how many players the second lane of a double route opens, 2 to 6 (4 is the standard), kept with the map and in its files. Map balance counts the spaces and says the rule by it, so a map made for a different rule is judged by that rule.",
    ],
  },
  {
    version: "1.4.0",
    date: "2026-10-09",
    title: "Version 1.4: boards of any number of fold panels",
    changes: [
      "The board can be any number of fold panels, up to 6 along each side: Settings → Custom size… asks for the panels along the long and the short side. The map moves to it, printing counts its sheets, and the file says which board it is.",
    ],
  },
  {
    version: "1.3.0",
    date: "2026-10-09",
    title: "Version 1.3: files say which version of the editor wrote them",
    changes: [
      "A map file written by a newer version of the editor than yours still opens, and now says which version wrote it and that some of it may be missing or changed here, so you know to reload the page or update your copy.",
      "The spreadsheet files carry the version of the editor too, in a last column, and say the same when you import files from a newer editor.",
    ],
  },
  {
    version: "1.2.0",
    date: "2026-10-08",
    title: "Version 1.2: Map balance judges the wagons against the room on the board",
    changes: [
      "Map balance judges the wagon count by what a full table holds against the spaces it can claim, as the official maps do (57 to 76 %), warns when the players hold more wagons than the board has room for or fewer than 40 % of it, and shows the figure beside the official range.",
      "The example map's rules no longer have a table of wagons for each number of players: the map holds one wagon count, and the figures use it at every table.",
      "The example map is made for two or three players, so its 28 wagons each fit the spaces it can claim; its rules no longer speak of four or five players. A copy of the old example saved in your browser keeps its five players, and Map balance will say that its wagons do not fit.",
    ],
  },
  {
    version: "1.1.0",
    date: "2026-10-07",
    title: "Version 1.1: importing spreadsheets with templates, Tickets only, bends in spreadsheets, and fixes",
    changes: [
      "The example map with problems now names a third thing that follows from its crossing route: a ticket worth more than its path, with the figures, where to see them in Tickets and what to do.",
      "Import → Spreadsheet opens a dialog that says which files to choose, with the column guide a click away; the templates are one zip with the guide inside it, a plain download under Import → Spreadsheet and under Export.",
      "Import → Tickets only now takes just the decks and tickets of a file, even a whole map, and leaves your stops and routes; Map project takes the whole map as before. The spreadsheet templates say on screen that they were saved.",
      "The spreadsheet export carries the bends and straightening of routes, and the import reads them back, so a round trip keeps the shape of every route.",
      "Importing a network file that carried tickets could, when stops had changed, move another deck's tickets into the deck you were working in and lose them from their own; the tickets that come with a file now get ids of their own.",
      "After the question about tickets to changed stops, Undo takes the whole import back, and the Undo in a notice does what it says or tells you that the map has changed since.",
      "Spreadsheet routes imported without their stops leave the stops the map has as they are, with their labels, symbols, sizes and marks, and two stops that share a name stay two.",
      "The print dialog no longer gets stuck when the whole board on one big page is chosen and the board is then left out of the run.",
    ],
  },
  {
    version: "1.0.0",
    date: "2026-10-07",
    title: "Version 1.0: the map against the official maps, decks calm or tense, and printing for playtests",
    changes: [
      "Map balance opens with the map against the official maps: crowded routes at a full table as a share of all routes, the ticket traffic on double routes against single ones, routes no ticket needs, the busiest stop and the average hub degree, each beside what the eight official maps measure.",
      "How tense a full deck of tickets is can be set on a slider, from calm through like the official maps (the default) to tense, in Build a full deck and in the map's deck rules; the choice is kept with the map, and each place says what it means beside the official decks.",
      "A stop can be marked a hub on purpose and a route contested on purpose, in Properties. A full deck of tickets then sends more tickets to the hub and through the route, and Map balance lists such a route as crowded on purpose.",
      "The welcome box has the tour of the editor in 80 seconds, which loads from YouTube only when you press play (it starts warming up when you point at it), and a link to About.",
      "Beside the clean example map there is an example map with problems on purpose, a route that crosses another and a dead end, so you can see how the warnings look before you draw your own.",
      "Export has For ttr-map-generator, a zip with the map's places, routes and tickets in the text files of that open source tool, where the places are, and a script that makes its own graph file of them.",
      "The example map is for the standard two to five players, its rules have a wagon table for each, and both of its ticket decks have 15 tickets, enough to deal a full table.",
      "Deleting a stop also deletes the routes that end at it and the tickets that name it, in every deck: the question lists each of them, and Undo brings them all back.",
      "Importing routes from a spreadsheet without its stop file leaves the stops the map already has where they are, instead of laying them out again.",
      "An import that replaces the stops asks what became of the tickets in your other decks that named a stop now gone or renamed: send each old stop to a new one, remove its tickets, or undo the import.",
      "Spreadsheets you export carry the stops' ids beside their names, so reading one back keeps every ticket, and two stops with the same name can be told apart.",
      "A full deck built without a choice of tension now crowds the busiest routes about as much as the official maps do; 0.4.1 spread the tickets out more, which is close to Calm on the slider.",
      "Build a full deck shows the same official figures as Map balance: the lowest and highest of the eight official maps.",
      "A page of the balance figures can go with a print run, or alone: the network, crossings, how it holds together, crowding and the routes by colour and length, as they stand at that version.",
      "The print dialog says how to save a run as a PDF, and the file is named after the map, its version, what it holds and the date.",
      "The print dialog chooses paper and sheets in one table, with a box of its own for the whole board on one big page, instead of a list for how it is split, a list for the paper and a box for Anniversary size, and it no longer repeats in words what the run comes to or how to set the browser's own print dialog.",
      "The Rules panel has Print the rules, for the rules alone on pages of their own.",
      "A damaged map file opens with what can be used, and says what was left out and why; a file that holds no map at all is refused with a reason, and the map you had stays as it was.",
      "A map kept in the browser that cannot be read is put aside untouched instead of being overwritten, and the editor starts afresh and says so.",
      "Start over is under Settings, on the Map page: it says what goes, offers to export the map first, asks before it does anything, and Undo brings the map back. The Clear map button at the foot of the tools is gone.",
      "On a computer each column scrolls on its own, so the map stays in view while you edit a stop or a route in a tall Properties panel.",
      "In smaller windows the map shrinks to the room there is instead of running in under the Properties column, a tablet no longer scrolls sideways, and on a phone every button in the header shows.",
      "Standing ticket cards have their points at the top, beside the cities, so the small map below is larger; lying cards keep the points in their corner.",
      "Settings show a stop type as the map draws it, beside its settings.",
      "In Safari, dragging a stop's name across the map no longer selects the text of the panels and hints around it.",
      "About tells the whole loop, from drawing to printing again with the next version number, and shows the editor, the ticket cards and Map balance as they are now.",
    ],
  },
  {
    version: "0.4.1",
    date: "2026-10-04",
    title: "Map balance you can act on, and routes drawn with less fuss",
    changes: [
      "Map balance can be expanded like the Tickets and Rules panels, and each route's room per wagon is marked OK, Too short or Roomy in a colour of its own.",
      "What the network section warns of comes with something to do: a button adds a second lane to a route that cuts the map in two, and another selects a stop no route reaches.",
      "Drawing a route between two stops that already have one still draws it, but says so, explains how to add a parallel route, and offers to turn it into one that follows the first route's shape and length.",
      "A new map starts with the playtest box in its top right corner, and printing puts it there on other maps too when the corner is free.",
      "A full deck of tickets is built on Generic, the average of the official maps, unless the map has chosen other rules; that goes for the example map too.",
      "The deck rules say ticket lengths in words, as how many of the tickets reach how far across the map, and explain the extra points some rules give the longest tickets.",
      "Help on hover waits a moment before it opens, so moving the pointer across the tools no longer flashes one help box after another; resting on something still shows its help.",
      "The note that everything is stored in the exported map file now sits with the figures above the map, in the same shape as they are.",
      "Your map is kept in the browser under a new, neutral name. A map kept under the old name is picked up the first time you open the editor, so nothing is lost.",
    ],
  },
  {
    version: "0.4.0",
    date: "2026-10-03",
    title: "Spreadsheets, boards that stand, and tickets with a map",
    changes: [
      "A board can stand as well as lie: choose it in Settings beside the board format, where a drawing shows the board and its ticket cards as you will get them. Everything on the map turns a quarter turn with it.",
      "Ticket cards lie or stand the way the board does, and every card carries a small map of the whole board with its two stops ringed and joined by a line, as on the real cards.",
      "Export the tickets, the routes, the stops or the distances between every two stops as a spreadsheet (CSV), from Export or from the Tickets panel.",
      "Import stops, routes and tickets from spreadsheets (CSV). Stops keep their positions; stops without one are laid out from the routes, ready to be dragged into place.",
      "Start a spreadsheet from a template: one each for stops, routes and tickets, under Import, with a guide to what every column means. Imported as they are, the three make a small map.",
      "Å, ä and ö come through in a spreadsheet saved however Excel saves it, and a name typed with a different kind of å still finds its stop.",
      "Map balance shows how the network holds together: dead ends, routes whose loss cuts the map in two, and corners reached through one or two stops, each beside what the official maps have. Edges and corners are described as character; only a route with one lane that cuts the map in two is a warning.",
      "Crowded routes are set against the official maps, which have 8 to 19 at a full table, instead of being called a fault. The Tickets button now just says Tickets; how many tickets the deck holds is shown with the other figures above the map.",
      "The example map's rules list the standard points for a claimed route by its length, 1 to 8.",
      "The frame round a printed map is drawn wholly inside the sheet; on some printers its left edge was cut off.",
      "A version number for the map: every print and export after a change gets the next one, one series for all of them. It is printed on every sheet as Version 8 with its date, on every ticket card as v8, and on the rules, and shown above the map. Exported files carry it in their names. Undo never takes it back.",
      "A playtest box on the map, ticked in the print dialog: a yellow box with the version, a line for the date played, and the players' names on the back of the sheet. It is placed where it covers least and moves like a note.",
      "Opening an older copy of the same map, with a lower version number, warns that its numbers would repeat and suggests a new name.",
      "The first print puts the whole board on one sheet of A4; the print dialog remembers what you choose after that.",
      "Drawing a route, its wagon spaces can be set at once: the Draw route tool fits them to the distance between the stops, or uses a number you choose, and right after drawing, − and + on the new route (or a digit key) change them without leaving the tool.",
      "A tick box among a tool's options is no longer set in capitals, and in a table that scrolls sideways the ticket names stay above the columns sliding under them.",
      "A reminder to export: the map lives only in this browser, so after a while of work without an export a note says so, and the header says when the map was last exported. Ask for it less often, or turn it off in Settings.",
      "Point at the crossings warning to see them: the routes that cross are marked on the map and every crossing is ringed. Crossings are now found on the lines as drawn, curves included.",
      "Two things have clearer names: Suggest a deck is now Build a full deck of tickets, under Add a deck in the Tickets panel, and the Analyze balance button is now Map balance, like the panel it opens.",
      "A logo of its own: two stops joined by a route of wagon spaces, in the header, on the About pages and in the browser tab. It used to be a bus.",
      "Print the whole board on one page as big as the board, at real size, for a large-format printer or to save as a PDF. The page is the board's own size, and the dialog says how big.",
      "The welcome guide is shorter, covers destination tickets, the rules and spreadsheets, and says nothing about how a print is laid out.",
    ],
  },
  {
    version: "0.3.0",
    date: "2026-10-02",
    title: "One print run for the board, the tickets and the rules",
    changes: [
      "The print dialog has a tick box for the board, one for the tickets and one for the rules. Tick any of them and they print in one run: the board, then the tickets as cut-out cards, then the rules.",
      "The dialog says how many sheets the cards take on the paper you chose, and offers only what there is to print: no cards from a deck without tickets, and no rules from a map without rules.",
      "Suggest a deck no longer counts a junction as a stop when it works out how many tickets to propose; a map with junctions now gets a slightly smaller suggested deck.",
      "The source code is public, under the MIT licence, with a link to it from the About page and the Help menu.",
    ],
  },
  {
    version: "0.2.0",
    date: "2026-10-01",
    title: "Rules, comparisons and a calmer workspace",
    changes: [
      "Write your map's rules in a new Rules panel: markdown with a toolbar, and stops and routes named by their names or picked by clicking on the map, shown the way the map shows them. The example map comes with example rules.",
      "Print the rules on pages of their own, after the board or on their own. The print dialog now starts by asking what to print.",
      "Save the board as a PNG picture from the Export menu.",
      "Map balance and Tickets open beside the map instead of over it. The column scrolls, can be dragged wider, and the whole map stays in view.",
      "Marks on the map are much clearer: a band under the route, the other routes fade, and pointing at a ticket shows its path at once. Click to keep a mark, and click again to let it go.",
      "Ticket lengths are set against the official decks and against your own rules, and colours and lengths against the seven classic maps, with a row of wagons for each colour.",
      "Compare two ticket decks side by side, figure by figure.",
      "Suggest a deck warns when the deck is too small to deal a full table, and no longer raises its size by itself.",
      "Every dialog scrolls in a small window, printing with a panel open no longer cuts the pages short, and Print deck waits for its dialog to close.",
      "A version number, and this page.",
    ],
  },
  {
    version: "0.1.0",
    date: "2026-09-22",
    title: "The first version",
    changes: [
      "Draw a board with a background, stops, routes and notes, with wagons at their real size.",
      "Destination tickets with suggested points, coverage and balance checks, and a suggested deck for the map you have drawn.",
      "Print the board in pieces or at full size on A4, A3, Letter and Tabloid, and the tickets as cards.",
      "Everything is saved in your browser, and can be exported to a file and imported again.",
    ],
  },
];

export const APP_VERSION = RELEASES[0].version;

// Whether a file was written by a newer editor than this one: a note for the person, never a lock (a file this build
// cannot follow is refused by the file's own version). The parts are compared as numbers, so 1.10.0 is newer than 1.9.0;
// a pre-release suffix is left out, and a version that is missing or not x.y.z says nothing.
export function newerEditor(fileVersion: unknown, own: string = APP_VERSION): boolean {
  const parts = (v: unknown): number[] | null => {
    const m = typeof v === "string" ? /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(v.trim()) : null;
    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
  };
  const theirs = parts(fileVersion);
  const mine = parts(own);
  if (!theirs || !mine) return false;
  for (let i = 0; i < 3; i++) if (theirs[i] !== mine[i]) return theirs[i] > mine[i];
  return false;
}
