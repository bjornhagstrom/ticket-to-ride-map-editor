"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { issueVersion, olderCopyWarning, playtestNote, versionStatus, type VersionBy } from "./map-version";
import { FilePlus, Menu as MenuIcon, Wrench, SlidersHorizontal, ZoomIn, ZoomOut, Maximize, Code, FileArchive, FileSpreadsheet, Grid3x3, MapPin, Route as RouteIcon, ScrollText, Sparkles, AlertTriangle, BarChart3, Crosshair, Settings2, Ticket as TicketIcon, Check, ChevronDown, ChevronUp, GripVertical, CircleDot, CircleHelp, Download, Image as ImageIcon, Layers3, Lightbulb, Link2, MapPinPlus, MousePointer2, Printer, Redo2, Ruler, StickyNote, Trash2, Undo2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { generatorFiles, generatorZip } from "./ttr-map-generator-export";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { MapArtwork, type Tool } from "./map-artwork";
import { AnalysisPanel, RebindTicketsDialog, StopDeletionList, StopTicketsDialog, SuggestionsPanel, SuggestTicketsDialog, TicketsPanel, WelcomeGuide } from "./map-dialogs";
import { TicketCoveragePanel, type CoverageSort, BackgroundImageProperties, BackgroundProperties, NoteProperties, RouteProperties, StopProperties, StylePicker } from "./map-properties";
import { PrintDialog, PrintPages, printTitle, type PrintParts } from "./map-print";
import { ImageStage } from "./map-image";
import { RulesPanel } from "./rules-panel";
import { MapFacts } from "./map-facts";
import { type TicketLengthsView } from "./ticket-lengths";
import { type DeckCompareView } from "./deck-compare";
import { DEFAULT_PRINT_CHOICE, isSafari, PRINT_CHOICE_KEY, PRINT_PROFILES, type PrintChoice, type PrintProfile, printPlan } from "./print-plan";
import { AiGuideDialog } from "./ai-guide";
import { useTicketSuggestion } from "./use-ticket-suggestion";
import { SettingsDialog, type StyleTarget } from "./map-styles";
import { plural } from "./plural";
import { isUnchangedBuiltIn } from "./built-in-maps";
import { rememberShippedFolds, reopenedByUpgrade, SAVED_BY_KEY, withClosedNotes } from "./closed-notes";
import { sharedStopNames, unevenDoubleRoutes } from "./map-analysis";
import { balanceRangesFor, connectionCount, fittingLength, bandsOf, bandCuts, mapDiameter, deckFigures, defaultStyle, deckRuleFor, TICKET_SUGGESTER, evaluateTicketDeck, suggestedDeckSize, ticketEndStopCount, type TicketStyle, autoPlaceLabels, turnAndTidy, tidyNames, labelledStops, setupBalance, stopCoverage, ticketBand, type TicketBand, reviewTickets, ticketPointsPerSpace, ticketCoverage, type RouteSuggestion, labelCovers, labelAngleOptions, routeSamplePoints, colourLengthTable, crossings as crossingList, networkShape, SHAPE_OFFICIAL, buildAdjacency, networkStats, routeSpacing, shortestPath, suggestRoutes } from "./map-analysis";
import { canvasPoint, canvasPointRaw, pointsFor, samePair, stopById } from "./map-geometry";
import { dragShape, translateShape, circlePoints, rectanglePoints, insertNextTo, shapeAt } from "./background-shapes";
import { REPO_URL, newerEditor } from "./version";
import { RouteLogo } from "./logo";
import { ACTION_GAP_MS, countChange, EXPORT_REMINDER_KEY, exportAge, exported, forNewMap, freshReminder, isDue, isLastStep, later, lessOften, readReminder, stop as stopReminding, turnOn, type ExportReminder } from "./export-reminder";
import { boardOf, keepNoteOnBoard, orientationOf, type Orientation } from "./board";
import { distancesCsv, routesCsv, stopsCsv, templatesZip, ticketsCsv } from "./csv-export";
import { decodeCsvFile, madeByImport, orientationOffer, readCsvImport, type CsvImport } from "./csv-import";
import { planRebind, applyRebind, stopKeyOf, type RebindGroup } from "./ticket-rebind";
import { APP_VERSION, fileNameBase, applyBoard, applyBoardPreset, gameForPreset, type BoardChoice, moveLegacyStorage, repairMap, cloneForHistory, cloneMap, formatTimestamp, GUIDE_SEEN_KEY, HISTORY_LIMIT, MAX_IMAGE_WARN_BYTES, normalizeBackgroundFile, normalizeNetworkFile, normalizeTicketFile, defaultDeckName, buildTicketFile, readMapFile, writeMapFile, mapPayload, networkPayload, readBackgroundImage, MAP_HINT_KEY, MAP_HINT_X_KEY } from "./map-storage";
import { boardDefinition, hasPanelProfile, wagonOf, W, tensionOf, problemMap, colorLabels, defaultTicketSet, DEFAULT_PLAYERS, DEFAULT_WAGONS_PER_PLAYER, IMAGE_KEEP_ON_BOARD, type Ticket, type StopTypeStyle, type WagonStyle, ticketsInSet, type TicketSet, emptyMap, initialMap, type LineStyle, DEFAULT_END_GAP_MM, type BackgroundImage, type BackgroundShape, type BackgroundType, type MapData, type Point, type Route, type RouteType, type RouteTypeStyle, routeColors, STORAGE_KEY, type Stop, type StopSize, stopSizeMeta, type StopSymbol, stopSymbolMeta, type StopType } from "./map-data";

type MeasureResult = { from: string; to: string; distance: number; routeIds: string[] } | { from: string; to: string; unreachable: true };
/** The deck that is open, remembered in this browser (by its id) so that a reload comes back to it. */
const ACTIVE_DECK_KEY = "ttr-active-deck";
const TEXT_INPUT_TYPES = new Set(["text", "number", "search", "email", "url", "tel", "password"]);
const COALESCE_MS = 1200;
// What the Object box of Draw background offers: the three kinds the file has, and a rectangle and a circle, which are drawn by dragging and kept as areas.
type BackgroundDraw = BackgroundType | "rectangle" | "circle";
type Danger = "import-map" | "reset" | "delete" | "load-blank" | "load-example" | "load-problems" | "import-background" | "import-network" | "import-image" | "import-csv" | null;
type PendingImport = { kind: "background"; background: BackgroundShape[]; backgroundImage?: BackgroundImage } | { kind: "network"; stops: Stop[]; routes: Route[]; lineStyles: LineStyle[]; routeTypeStyles: RouteTypeStyle[]; stopTypeStyles: StopTypeStyle[]; wagonStyles: WagonStyle[]; tickets: Ticket[] } | { kind: "map"; map: MapData } | { kind: "image"; image: BackgroundImage } | { kind: "csv"; result: CsvImport };
// Snapshots are geometry-only (see cloneForHistory), so a deep stack stays in the low megabytes
// even for a large map. Kept in memory for the session only, never written to local storage.

const readHintOpen = () => {
  try { return window.localStorage.getItem(MAP_HINT_KEY) !== "closed"; } catch { return true; }
};
const readHintOffset = () => {
  try { const x = Number(window.localStorage.getItem(MAP_HINT_X_KEY)); return Number.isFinite(x) ? x : 0; } catch { return 0; }
};

const NO_CHOICES = new Map<string, string | null>();
const RIGHT_WIDTH_KEY = "ttr-right-column-width";
const PRINT_RULES_KEY = "ttr-print-rules";
const PRINT_PARTS_KEY = "ttr-print-parts";
const ZOOM_BAR_KEY = "ttr-zoom-bar";
const RIGHT_WIDTH_DEFAULT = 400, RIGHT_WIDTH_MIN = 320, RIGHT_WIDTH_MAX = 900, RIGHT_WIDTH_WIDE = 720;

export function MapEditor() {
  const [data, setData] = useState<MapData>(emptyMap);
  const [ready, setReady] = useState(false);
  // After a spreadsheet import: the board turned the other way, offered when the stops would have clearly more room on it (the owner, 2026-11-24).
  const turnOfferRef = useRef<(NonNullable<ReturnType<typeof orientationOffer>> & { base: CsvImport }) | null>(null);
  const [turnOffer, setTurnOffer] = useState<(NonNullable<ReturnType<typeof orientationOffer>> & { base: CsvImport }) | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [showAiGuide, setShowAiGuide] = useState(false);
  const [saved, setSaved] = useState(true);
  const [tool, setTool] = useState<Tool>("select");
  const [stopType, setStopType] = useState<StopType>("city");
  const [stopSize, setStopSize] = useState<StopSize>("medium");
  const [routeType, setRouteType] = useState<RouteType>("city");
  const [routeColor, setRouteColor] = useState("neutral");
  // Wagon spaces for the next route drawn: fitted to the distance, or a number chosen in the tool.
  const [routeLength, setRouteLength] = useState<"fit" | number>("fit");
  // The route just drawn, with − and + on the map (and digit keys) to set its wagon spaces at once.
  const [justDrawn, setJustDrawn] = useState<string | null>(null);
  const justDrawnRoute = justDrawn && tool === "route" ? data.routes.find((route) => route.id === justDrawn) : undefined;
  const [routeCurved, setRouteCurved] = useState(true);
  const [routeLineStyle, setRouteLineStyle] = useState<string | undefined>(undefined);
  const [stopSymbol, setStopSymbol] = useState<StopSymbol>("none");
  const [stopLetter, setStopLetter] = useState("");
  const [backgroundType, setBackgroundType] = useState<BackgroundDraw>("area");
  const [backgroundFill, setBackgroundFill] = useState("#b8ddea");
  const [backgroundStroke, setBackgroundStroke] = useState("#4f8394");
  const [draftPoints, setDraftPoints] = useState<Point[]>([]);
  const [routeStart, setRouteStart] = useState<string | null>(null);
  const [showStyles, setShowStyles] = useState(false);
  const [styleTarget, setStyleTarget] = useState<StyleTarget>({ kind: "stop" });
  const [routeHintOpen, setRouteHintOpen] = useState(readHintOpen);
  const [linkParallel, setLinkParallel] = useState(true);
  // Collapsing the help is a lasting preference, not a per-selection one: reopening it on the next
  // route you click would defeat the point of hiding it.
  const [routeHintX, setRouteHintX] = useState(readHintOffset);
  const moveRouteHint = (value: number) => {
    setRouteHintX(value);
    try { window.localStorage.setItem(MAP_HINT_X_KEY, String(Math.round(value))); } catch { /* private mode */ }
  };
  const toggleRouteHint = () => setRouteHintOpen((open) => {
    try { window.localStorage.setItem(MAP_HINT_KEY, open ? "closed" : "open"); } catch { /* private mode */ }
    return !open;
  });
  // How the board is printed is chosen per run and kept in this browser, never in the map.
  const [printChoice, setPrintChoice] = useState<PrintChoice>(DEFAULT_PRINT_CHOICE);
  const [showPrint, setShowPrint] = useState(false);
  const [printRequest, setPrintRequest] = useState(0);
  const [makingImage, setMakingImage] = useState(false);
  // The rules text is a panel in the right column. Whether it prints after the board is a choice made
  // at the print dialog, kept in this browser like the other print choices.
  const [showRules, setShowRules] = useState(false);
  // The rules panel asks for stops to be clicked on the map; the map hands the click to it.
  // The reminder to export: read once, kept in this browser. Changes less than a moment apart count as
  // one action, so typing a name or building a deck is one change, not dozens.
  const [reminder, setReminder] = useState<ExportReminder>(freshReminder);
  const reminderLoaded = useRef(false);
  const lastChangeAt = useRef(0);
  const [clock, setClock] = useState(() => new Date());
  useEffect(() => { queueMicrotask(() => { try { setReminder(readReminder(localStorage.getItem(EXPORT_REMINDER_KEY))); } catch { /* storage blocked: start fresh */ } reminderLoaded.current = true; }); const timer = window.setInterval(() => setClock(new Date()), 60000); return () => window.clearInterval(timer); }, []);
  useEffect(() => { if (!reminderLoaded.current) return; try { localStorage.setItem(EXPORT_REMINDER_KEY, JSON.stringify(reminder)); } catch { /* not remembered, still shown */ } }, [reminder]);
  const noteChange = () => { changeSerialRef.current += 1; const now = Date.now(); if (now - lastChangeAt.current > ACTION_GAP_MS) setReminder(countChange); lastChangeAt.current = now; };
  const rulesPickRef = useRef<{ stop: (stopId: string) => boolean; cancel: () => boolean } | null>(null);
  const [rulesPicking, setRulesPicking] = useState(false);
  // What a print run holds is ticked in the print dialog and kept in this browser, like the other print
  // choices. An earlier build kept one word for the board and the rules; it still means what it meant.
  const [printParts, setPrintParts] = useState<PrintParts>({ board: true, tickets: false, rules: true, playtest: true });
  useEffect(() => { queueMicrotask(() => { try {
    const stored = localStorage.getItem(PRINT_PARTS_KEY);
    if (stored) { const parsed = JSON.parse(stored) as Partial<PrintParts>; setPrintParts({ board: Boolean(parsed.board), tickets: Boolean(parsed.tickets), rules: Boolean(parsed.rules), playtest: parsed.playtest !== false, balance: Boolean(parsed.balance) }); return; }
    const old = localStorage.getItem(PRINT_RULES_KEY);
    if (old === "off" || old === "board") setPrintParts({ board: true, tickets: false, rules: false, playtest: true });
    else if (old === "rules") setPrintParts({ board: false, tickets: false, rules: true, playtest: true });
    else if (old === "on" || old === "both") setPrintParts({ board: true, tickets: false, rules: true, playtest: true });
  } catch { /* keep the default */ } }); }, []);
  const choosePrintParts = (parts: PrintParts) => { setPrintParts(parts); try { localStorage.setItem(PRINT_PARTS_KEY, JSON.stringify(parts)); } catch { /* not remembered, still used */ } };
  // How wide the right column is while Map balance is open; the left edge of the column is its handle.
  const [rightWidth, setRightWidth] = useState(RIGHT_WIDTH_DEFAULT);
  const resizeRight = (width: number) => {
    const next = Math.round(Math.min(Math.max(width, RIGHT_WIDTH_MIN), Math.max(RIGHT_WIDTH_MIN, Math.min(RIGHT_WIDTH_MAX, window.innerWidth - 246 - 320))));
    setRightWidth(next);
    try { localStorage.setItem(RIGHT_WIDTH_KEY, String(next)); } catch { /* not remembered, still used */ }
  };
  const resetRight = () => { setRightWidth(RIGHT_WIDTH_DEFAULT); try { localStorage.removeItem(RIGHT_WIDTH_KEY); } catch { /* nothing to forget */ } };
  useEffect(() => { queueMicrotask(() => { try { const stored = Number(localStorage.getItem(RIGHT_WIDTH_KEY)); if (stored > 0) setRightWidth(Math.min(Math.max(stored, RIGHT_WIDTH_MIN), RIGHT_WIDTH_MAX)); } catch { /* keep the default */ } }); }, []);
  // Safari gets shorter sheets: its first print layout has less room (docs/PRINTING.md). Found after
  // mounting, so the server-rendered page and the first client render agree.
  const [printProfile, setPrintProfile] = useState<PrintProfile>(PRINT_PROFILES.standard);
  useEffect(() => { queueMicrotask(() => { if (isSafari(navigator.userAgent)) setPrintProfile(PRINT_PROFILES.safari); }); }, []);
  const [measureStart, setMeasureStart] = useState<string | null>(null);
  const [ticketStart, setTicketStart] = useState<string | null>(null);
  const [selectedTicket, setSelectedTicket] = useState<string | null>(null);
  // The ticket row under the pointer: its path is marked on the map before anything is clicked.
  const [hoveredTicket, setHoveredTicket] = useState<string | null>(null);
  const [showTickets, setShowTickets] = useState(false);
  const [ticketSetId, setTicketSetId] = useState(defaultTicketSet.id);
  // "deck" is the Print deck button in the Tickets panel: just the cards, whatever is ticked in the print dialog.
  const [printScope, setPrintScope] = useState<"map" | "deck" | "rules">("map");
  const [pickTo, setPickTo] = useState<Point | null>(null);
  const [hoveredStop, setHoveredStop] = useState<string | null>(null);
  const [coverageSort, setCoverageSort] = useState<CoverageSort>({ column: "stop", descending: false });
  const [onlyUncovered, setOnlyUncovered] = useState(false);
  const [stopTicketView, setStopTicketView] = useState<{ stopId: string; band?: TicketBand } | null>(null);
  const [showSuggest, setShowSuggest] = useState(false);
  const [bottleneckTable, setBottleneckTable] = useState<number | null>(null);
  const [bottleneckRoutes, setBottleneckRoutes] = useState<Set<string>>(new Set());
  const [suggestStyle, setSuggestStyle] = useState<TicketStyle | null>(null);
  const [suggestSize, setSuggestSize] = useState<number | null>(null);
  const [suggestKeep, setSuggestKeep] = useState(false);
  const [suggestSeed, setSuggestSeed] = useState(1);
  const [suggestName, setSuggestName] = useState("");
  const [suggestDefaultName, setSuggestDefaultName] = useState("");
  const [measureResult, setMeasureResult] = useState<MeasureResult | null>(null);
  const [showAnalysis, setShowAnalysis] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  // What the row under the pointer in Map balance is about, marked on the map while it is pointed at.
  const [balanceRoutes, setBalanceRoutes] = useState<Set<string> | null>(null);
  const [balanceStop, setBalanceStop] = useState<string | null>(null);
  // What a click in Map balance has pinned on the map: it stays marked until the same thing is clicked again.
  const [pin, setPin] = useState<{ key: string; routes: string[] | null; stop: string | null } | null>(null);
  const pinnedRoutes = useMemo(() => (pin?.routes ? new Set(pin.routes) : null), [pin]);
  const togglePin = (key: string, routes: string[] | null, stop: string | null) => setPin((current) => (current?.key === key ? null : { key, routes, stop }));
  const closeAnalysis = () => { setShowAnalysis(false); setBalanceRoutes(null); setBalanceStop(null); setPin(null); setBottleneckRoutes(new Set()); };
  // The right column holds one panel at a time: Map balance, Suggest routes or Tickets.
  // The suggested route the pointer is on, drawn on the map while it is there.
  const [hoveredSuggestion, setHoveredSuggestion] = useState<RouteSuggestion | null>(null);
  const openTickets = () => { closeAnalysis(); setShowSuggestions(false); setHoveredSuggestion(null); setShowRules(false); setShowTickets(true); };
  const openRules = () => { closeAnalysis(); setShowSuggestions(false); setHoveredSuggestion(null); setShowTickets(false); setShowRules(true); };
  const widePanel = showAnalysis || showTickets || showRules;
  // On a phone the tools and the properties are sheets from a bar at the foot of the screen, so the map comes first (CSS shows
  // them so below 721 px; on a wide screen this state does nothing). A panel opened from the tools shows in the properties' sheet,
  // and a dialog has the screen to itself.
  const [phoneSheet, setPhoneSheet] = useState<"tools" | "properties" | null>(null);
  // Which panel is open, by name: another one opened while one is already open is a change too.
  const panelOpen = showAnalysis ? "balance" : showTickets ? "tickets" : showRules ? "rules" : showSuggestions ? "suggestions" : "";
  const [wasPanelOpen, setWasPanelOpen] = useState(panelOpen);
  if (panelOpen !== wasPanelOpen) { setWasPanelOpen(panelOpen); if (panelOpen) setPhoneSheet("properties"); }
  // Focus follows the sheets, on a phone only: into a sheet when it opens, and back to the bar's button when it shuts and focus was
  // left in what is out of sight. (A hidden button keeps the focus otherwise, and the next Tab goes somewhere unseen.)
  const toolsSheetRef = useRef<HTMLElement>(null);
  const propertiesSheetRef = useRef<HTMLElement>(null);
  const toolsBarButtonRef = useRef<HTMLButtonElement>(null);
  const propertiesBarButtonRef = useRef<HTMLButtonElement>(null);
  const lastSheet = useRef<"tools" | "properties" | null>(null);
  useEffect(() => {
    const was = lastSheet.current;
    lastSheet.current = phoneSheet;
    if (typeof window === "undefined" || !window.matchMedia("(max-width: 720px)").matches) return;
    if (phoneSheet === "tools") toolsSheetRef.current?.focus({ preventScroll: true });
    else if (phoneSheet === "properties") propertiesSheetRef.current?.focus({ preventScroll: true });
    else if (was) {
      const active = document.activeElement;
      if (!active || active === document.body || active.closest(".tools-panel, .properties")) (was === "tools" ? toolsBarButtonRef : propertiesBarButtonRef).current?.focus({ preventScroll: true });
    }
  }, [phoneSheet]);
  // Zoom (docs/PROPOSAL-ZOOM.md, the owner's answers of 2026-10-18): a view only. One factor on every screen, from the whole map in the area it is in (1) to
  // eight times that; the canvas is drawn that many times as wide (--map-zoom multiplies its width rules, editor-additions.css) and the area scrolls. Nothing
  // in the map, its file or its print changes, and a map that is opened, started or loaded is whole. Handles keep their size on the screen (--handle-scale).
  const mapWrapRef = useRef<HTMLElement>(null);
  const [mapZoom, setMapZoom] = useState(1);
  const zoomRef = useRef(1);
  const ZOOM_MAX = 8, ZOOM_STEP = 1.4;
  // The zoom set on the page at once, keeping the map point under `at` (a point of the screen; the middle of what is in view when none is given) where it is.
  // `held` is the point of the map, as shares of its width and height, to keep under `at`; a pinch gives the one it began on, so a step the edge held back is made up later.
  const applyZoom = (z: number, at?: { x: number; y: number }, held?: { fx: number; fy: number }) => {
    const next = Math.min(ZOOM_MAX, Math.max(1, z));
    const wrap = mapWrapRef.current, canvas = wrap?.querySelector<SVGElement>(".map-canvas");
    if (wrap && canvas) {
      const box = wrap.getBoundingClientRect(), r = canvas.getBoundingClientRect();
      const point = at ?? { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      const fx = held ? held.fx : (point.x - r.left) / r.width, fy = held ? held.fy : (point.y - r.top) / r.height;
      wrap.style.setProperty("--map-zoom", String(next));
      const after = canvas.getBoundingClientRect();
      wrap.scrollLeft += after.left + fx * after.width - point.x;
      wrap.scrollTop += after.top + fy * after.height - point.y;
    }
    zoomRef.current = next;
    return next;
  };
  const zoomTo = (z: number, at?: { x: number; y: number }) => setMapZoom(applyZoom(z, at));
  const zoomBy = (factor: number) => zoomTo(zoomRef.current * factor);
  const resetZoom = () => { mapWrapRef.current?.style.setProperty("--map-zoom", "1"); zoomRef.current = 1; setMapZoom(1); };
  const zoomToRef = useRef(zoomTo), applyZoomRef = useRef(applyZoom);
  useEffect(() => { zoomToRef.current = zoomTo; applyZoomRef.current = applyZoom; });
  // The zoom bar can be dragged out of the way; its place is kept in this browser (the zoom itself is not).
  const [zoomBarAt, setZoomBarAt] = useState({ x: 0, y: 0 });
  useEffect(() => { queueMicrotask(() => { try { const at = JSON.parse(localStorage.getItem(ZOOM_BAR_KEY) || "null"); if (at && Number.isFinite(at.x) && Number.isFinite(at.y)) setZoomBarAt({ x: at.x, y: at.y }); } catch { /* where it was first */ } }); }, []);
  // A place kept from a bigger window, or a column that has grown since, is brought back inside the area whenever its size changes.
  useEffect(() => {
    const wrap = mapWrapRef.current;
    if (!wrap || typeof ResizeObserver === "undefined") return;
    const fit = () => {
      const bar = wrap.querySelector<HTMLElement>(".zoom-bar");
      if (!bar) return;
      const b = bar.getBoundingClientRect(), w = wrap.getBoundingClientRect(), edge = 8;
      // The area is hidden (being printed): nothing to fit to, and the bar is left where it is (the zoom review of 1.8.0: it ended in a corner).
      if (!w.width || !w.height || !b.width) return;
      const dx = b.left < w.left + edge ? w.left + edge - b.left : b.right > w.right - edge ? w.right - edge - b.right : 0;
      const dy = b.top < w.top + edge ? w.top + edge - b.top : b.bottom > w.bottom - edge ? w.bottom - edge - b.bottom : 0;
      if (dx || dy) setZoomBarAt((at) => ({ x: Math.round(at.x + dx), y: Math.round(at.y + dy) }));
    };
    const observer = new ResizeObserver(fit);
    observer.observe(wrap);
    fit();
    return () => observer.disconnect();
  }, [zoomBarAt.x, zoomBarAt.y]);
  // Moved from the keyboard too: the arrow keys on the grip, 20 px a press.
  const nudgeZoomBar = (event: React.KeyboardEvent<HTMLElement>) => {
    const step = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[event.key as "ArrowLeft"];
    if (!step) return;
    event.preventDefault();
    const at = { x: zoomBarAt.x + step[0], y: zoomBarAt.y + step[1] };
    setZoomBarAt(at); try { localStorage.setItem(ZOOM_BAR_KEY, JSON.stringify(at)); } catch { /* not kept */ }
  };
  const dragZoomBar = (event: React.PointerEvent<HTMLElement>) => {
    const grip = event.currentTarget, bar = grip.closest<HTMLElement>(".zoom-bar"), wrap = mapWrapRef.current;
    if (!bar || !wrap) return;
    event.preventDefault(); event.stopPropagation();
    grip.setPointerCapture(event.pointerId);
    // The press gives the grip the focus too, which preventDefault took away, so the arrow keys move the bar after it (the visitor test of 1.8.0).
    grip.focus();
    const start = { x: event.clientX, y: event.clientY, at: { ...zoomBarAt } };
    // As far as the area's edges, measured from where the bar is now.
    const b = bar.getBoundingClientRect(), w = wrap.getBoundingClientRect(), edge = 8;
    const range = { x: [w.left + edge - b.left, w.right - edge - b.right], y: [w.top + edge - b.top, w.bottom - edge - b.bottom] };
    let at = start.at;
    const move = (e: PointerEvent) => { at = { x: Math.round(start.at.x + Math.min(range.x[1], Math.max(range.x[0], e.clientX - start.x))), y: Math.round(start.at.y + Math.min(range.y[1], Math.max(range.y[0], e.clientY - start.y))) }; bar.style.transform = `translate(${at.x}px, ${at.y}px)`; };
    const up = () => { grip.removeEventListener("pointermove", move); grip.removeEventListener("pointerup", up); grip.removeEventListener("pointercancel", up); setZoomBarAt(at); try { localStorage.setItem(ZOOM_BAR_KEY, JSON.stringify(at)); } catch { /* not kept */ } };
    grip.addEventListener("pointermove", move); grip.addEventListener("pointerup", up); grip.addEventListener("pointercancel", up);
  };
  useEffect(() => {
    const wrap = mapWrapRef.current;
    if (!wrap) return;
    const pointers = new Map<number, { x: number; y: number }>();
    let gesture: { dist: number; zoom: number; fx: number; fy: number } | null = null;
    const phone = () => window.matchMedia("(max-width: 720px)").matches;
    const two = () => { const [a, b] = [...pointers.values()]; return { mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, dist: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; };
    // The first two fingers are a pair; the baseline is taken again whenever the pair changes, so a third finger or one lifted does not jump the zoom.
    const rebase = () => {
      const c = wrap.querySelector<SVGElement>(".map-canvas");
      if (pointers.size < 2 || !c) { gesture = null; return; }
      const { mid, dist } = two(), r = c.getBoundingClientRect();
      gesture = { dist, zoom: zoomRef.current, fx: (mid.x - r.left) / r.width, fy: (mid.y - r.top) / r.height };
    };
    // Moving about: Space held with the pointer over the map and a drag, or a drag with the middle button. Neither places anything.
    let pan: { id: number; x: number; y: number; left: number; top: number } | null = null;
    let space = false, over = false, spaceOnControl = false;
    const typing = (target: EventTarget | null) => { const el = target as HTMLElement | null; return Boolean(el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName))); };
    const down = (event: PointerEvent) => {
      // Space held while a button had the focus (just clicked) was left to the button; a press on the map with it held is a hand after all: the button
      // loses the focus, so letting go of Space does not press it.
      if (event.pointerType === "mouse" && event.button === 0 && !space && spaceOnControl) { (document.activeElement as HTMLElement | null)?.blur(); space = true; wrap.classList.add("pan-ready"); }
      if (event.pointerType === "mouse" && (event.button === 1 || (space && event.button === 0))) {
        pan = { id: event.pointerId, x: event.clientX, y: event.clientY, left: wrap.scrollLeft, top: wrap.scrollTop };
        try { wrap.setPointerCapture(event.pointerId); } catch { /* the drag still works while the pointer stays over the map */ }
        wrap.classList.add("panning");
        event.preventDefault(); event.stopPropagation();
        return;
      }
      if (!phone()) return;
      // A new touch that is the primary one starts afresh: a finger whose end was never seen is not still down.
      if (event.isPrimary) { pointers.clear(); gesture = null; }
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      // A second finger belongs to the pinch: it places nothing, whatever tool is chosen.
      if (!event.isPrimary) event.stopPropagation();
      if (pointers.size >= 2) rebase();
    };
    const move = (event: PointerEvent) => {
      if (pan && event.pointerId === pan.id) { wrap.scrollLeft = pan.left - (event.clientX - pan.x); wrap.scrollTop = pan.top - (event.clientY - pan.y); event.stopPropagation(); return; }
      if (!pointers.has(event.pointerId)) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (!gesture || pointers.size < 2) return;
      const { mid, dist } = two();
      applyZoomRef.current(gesture.zoom * dist / gesture.dist, mid, gesture);
      event.preventDefault();
    };
    const up = (event: PointerEvent) => {
      if (pan && event.pointerId === pan.id) { pan = null; wrap.classList.remove("panning"); event.stopPropagation(); return; }
      pointers.delete(event.pointerId);
      if (!gesture) return;
      if (pointers.size < 2) { gesture = null; setMapZoom(zoomRef.current); } else rebase();
    };
    // The zoom is set on the page at once; the state (the bar's figure) follows once a frame, so a burst of wheel steps does not draw the editor again for each.
    let frame = 0;
    const commitSoon = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; setMapZoom(zoomRef.current); }); };
    // Ctrl or Cmd and the wheel, and a pinch on a trackpad (Chrome and Firefox send it as Ctrl and the wheel), zoom about the pointer; the wheel alone scrolls.
    const wheel = (event: WheelEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
      applyZoomRef.current(zoomRef.current * Math.exp(-event.deltaY * unit * 0.0015), { x: event.clientX, y: event.clientY });
      commitSoon();
    };
    // Safari sends a trackpad pinch as gesture events.
    let gestureZoom = 1;
    const gestureStart = (event: Event) => { if (phone()) return; event.preventDefault(); gestureZoom = zoomRef.current; };
    // On a phone the fingers are already followed as pointers (iOS sends both), so the gesture events are for a Mac's trackpad only.
    const gestureChange = (event: Event) => { if (phone()) return; event.preventDefault(); const g = event as unknown as { scale: number; clientX: number; clientY: number }; applyZoomRef.current(gestureZoom * g.scale, { x: g.clientX, y: g.clientY }); commitSoon(); };
    const middleDown = (event: MouseEvent) => { if (event.button === 1) event.preventDefault(); };
    const enter = () => { over = true; };
    const leave = () => { over = false; };
    // Space is the hand only when it is not someone else's: not in a field, not on a focused button, link, box or switch (Space presses those), not in a dialog.
    const control = () => { const el = document.activeElement as HTMLElement | null; return Boolean(el && el !== document.body && !el.closest(".map-canvas") && el.matches("button, a[href], summary, [role=button], [role=checkbox], [role=switch], [role=radio], [role=tab], [role=menuitem], [role=option], [role=slider]")); };
    const keyDown = (event: KeyboardEvent) => {
      if (event.key !== " ") return;
      // Held down, the key repeats; the repeats must not scroll the map a page at a time.
      if (space) { event.preventDefault(); return; }
      if (!over || typing(event.target) || document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return;
      if (control()) { spaceOnControl = true; return; }
      space = true; wrap.classList.add("pan-ready"); event.preventDefault();
    };
    const keyUp = (event: KeyboardEvent) => { if (event.key === " ") spaceOnControl = false; if (event.key === " " && space) { space = false; wrap.classList.remove("pan-ready"); event.preventDefault(); } };
    const blur = () => { space = false; spaceOnControl = false; pan = null; wrap.classList.remove("pan-ready", "panning"); };
    wrap.addEventListener("pointerdown", down, true);
    wrap.addEventListener("pointermove", move, true);
    wrap.addEventListener("pointerup", up, true);
    wrap.addEventListener("pointercancel", up, true);
    wrap.addEventListener("wheel", wheel, { passive: false });
    wrap.addEventListener("gesturestart", gestureStart);
    wrap.addEventListener("gesturechange", gestureChange);
    wrap.addEventListener("mousedown", middleDown);
    wrap.addEventListener("pointerenter", enter);
    wrap.addEventListener("pointerleave", leave);
    window.addEventListener("keydown", keyDown);
    window.addEventListener("keyup", keyUp);
    window.addEventListener("blur", blur);
    return () => {
      wrap.removeEventListener("pointerdown", down, true); wrap.removeEventListener("pointermove", move, true); wrap.removeEventListener("pointerup", up, true); wrap.removeEventListener("pointercancel", up, true);
      wrap.removeEventListener("wheel", wheel); wrap.removeEventListener("gesturestart", gestureStart); wrap.removeEventListener("gesturechange", gestureChange); wrap.removeEventListener("mousedown", middleDown);
      wrap.removeEventListener("pointerenter", enter); wrap.removeEventListener("pointerleave", leave);
      window.removeEventListener("keydown", keyDown); window.removeEventListener("keyup", keyUp); window.removeEventListener("blur", blur);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  // The cross in a sheet's corner: shuts the sheet, and a panel open in it (Map balance, Tickets, Rules, Suggest routes) as its Done button does.
  const closePhoneSheet = () => {
    if (phoneSheet === "properties" && panelOpen) { closeAnalysis(); setShowTickets(false); setShowRules(false); setShowSuggestions(false); setHoveredSuggestion(null); }
    setPhoneSheet(null);
  };
  // The phone's header: Help, Import, Print map and Export are in a menu, the facts of the map in a row under the header that can be folded.
  const phone = useSyncExternalStore((notify) => { const list = window.matchMedia("(max-width: 720px)"); list.addEventListener("change", notify); return () => list.removeEventListener("change", notify); }, () => window.matchMedia("(max-width: 720px)").matches, () => false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [statusFolded, setStatusFolded] = useState(false);
  useEffect(() => { queueMicrotask(() => { try { if (localStorage.getItem("ttr-status-folded") === "1") setStatusFolded(true); } catch { /* storage blocked: the row starts open */ } }); }, []);
  const foldStatus = (folded: boolean) => { setStatusFolded(folded); try { localStorage.setItem("ttr-status-folded", folded ? "1" : "0"); } catch { /* a convenience only */ } };
  useEffect(() => {
    if (!menuOpen) return;
    // Touching anywhere but the header or what a menu of it opens shuts it; so does Escape, with the focus back on the button.
    const outside = (event: PointerEvent) => { const target = event.target as HTMLElement | null; if (target && !target.closest(".topbar, [role=\"menu\"], [data-radix-popper-content-wrapper]")) setMenuOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape" && !document.querySelector("[role=\"menu\"]")) { setMenuOpen(false); menuButtonRef.current?.focus({ preventScroll: true }); } };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside, true); document.removeEventListener("keydown", escape); };
  }, [menuOpen]);
  // The room a sheet fills on a phone: from the foot of the header to the top of the bar at the foot, worked out here from the page itself
  // (the header's height changes with the width, the bar's with its buttons), so that it is right on any screen and when the screen turns.
  useEffect(() => {
    const header = document.querySelector(".topbar");
    const bar = document.querySelector(".phone-bar");
    if (!header) return;
    const set = () => {
      const top = header.getBoundingClientRect();
      document.documentElement.style.setProperty("--phone-top", `${top.top + window.scrollY + top.height}px`);
      if (bar && bar.getBoundingClientRect().height > 0) document.documentElement.style.setProperty("--phone-bar", `${bar.getBoundingClientRect().height}px`);
    };
    set();
    const observer = new ResizeObserver(set);
    observer.observe(header);
    if (bar) observer.observe(bar);
    window.addEventListener("resize", set);
    return () => { observer.disconnect(); window.removeEventListener("resize", set); };
  }, []);
  // Escape shuts the sheet that is open on a phone (the focus goes back to the bar's button by the effect above), unless a dialog or a menu has it.
  useEffect(() => {
    if (!phoneSheet) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !window.matchMedia("(max-width: 720px)").matches) return;
      if (document.querySelector("[role=\"dialog\"], [role=\"alertdialog\"], [role=\"menu\"]")) return;
      event.preventDefault();
      closePhoneSheet();
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  });
  const [wasStylesOpen, setWasStylesOpen] = useState(showStyles);
  if (showStyles !== wasStylesOpen) { setWasStylesOpen(showStyles); if (showStyles) setPhoneSheet(null); }
  const [selectedStop, setSelectedStop] = useState<string | null>(null);
  const [selectedRoute, setSelectedRoute] = useState<string | null>(null);
  const [selectedBackground, setSelectedBackground] = useState<string | null>(null);
  const [imageSelected, setImageSelected] = useState(false);
  const [selectedNote, setSelectedNote] = useState<string | null>(null);
  const [past, setPast] = useState<MapData[]>([]);
  const [future, setFuture] = useState<MapData[]>([]);
  const [danger, setDanger] = useState<Danger>(null);
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);
  const dragStopRef = useRef<string | null>(null);
  // A stop whose name is being turned round it with the pointer.
  const dragStopLabelRef = useRef<string | null>(null);
  const dragWaypointRef = useRef<{ routeId: string; index: number; grabOffset: Point } | null>(null);
  const dragBackgroundPointRef = useRef<{ shapeId: string; index: number } | null>(null);
  const dragBackgroundLabelRef = useRef<string | null>(null);
  // A whole shape being dragged: where the pointer was, and the shape as it was then, so that the move is always from the start and not a sum of steps.
  const dragBackgroundShapeRef = useRef<{ id: string; start: Point; original: BackgroundShape } | null>(null);
  // Where a press on the shape being edited began: let go without a drag, it puts in a point there.
  const pressPointRef = useRef<{ point: Point; clientX: number; clientY: number } | null>(null);
  // A press that moves less than this many screen pixels before it is let go is a click (a hand on a trackpad is never quite still).
  const CLICK_SLACK_PX = 4;
  // A rectangle or a circle being dragged out.
  const drawShapeRef = useRef<{ kind: "rectangle" | "circle"; start: Point; end: Point } | null>(null);
  const dragImageRef = useRef<{ mode: "move"; offsetX: number; offsetY: number } | { mode: "scale" | "rotate" } | null>(null);
  const dragNoteRef = useRef<{ id: string; mode: "move"; offsetX: number; offsetY: number } | { id: string; mode: "resize" } | null>(null);
  const dragSnapshotRef = useRef<MapData | null>(null);
  const draggedRef = useRef(false);
  const undoRef = useRef<() => void>(() => {});
  // Set by Import → Tickets only for the file chooser it opens: that file gives its tickets and nothing else.
  const ticketsOnlyRef = useRef(false);
  // How many changes the person has made, for a notice's Undo to tell whether anything came after what it names.
  const changeSerialRef = useRef(0);
  const cancelPickRef = useRef<() => void>(() => {});
  const endDrawingRef = useRef<() => unknown>(() => null);
  // Going to Select & move from wherever a click leads there ends the drawing on the way.
  const leaveDrawTool = () => { endDrawingRef.current(); setTool("select"); };
  const deleteByKeyRef = useRef<() => boolean>(() => false);
  const lengthKeyRef = useRef<(event: KeyboardEvent) => boolean>(() => false);
  const redoRef = useRef<() => void>(() => {});
  const fileRef = useRef<HTMLInputElement>(null);
  const imageFileRef = useRef<HTMLInputElement>(null);
  // Import → Open files…: one chooser for every kind the editor opens, so that no file is greyed out in it (the owner, 2026-11-24).
  const anyFileRef = useRef<HTMLInputElement>(null);
  // The board as it lies or stands; wagons are always measured against the lying board's width, the
  // same number of millimetres per map unit either way.
  const format = boardOf(data);
  // The same box for a route being edited: the selected one in Select & move. It goes with the selection.
  const editedRoute = tool === "select" && selectedRoute ? data.routes.find((route) => route.id === selectedRoute) : undefined;
  const chipRoute = justDrawnRoute ?? editedRoute;
  // Where its − and + go. A route just drawn: above the middle of the route. A route being edited has + and bend handles on one side of
  // each stretch, so the box goes on the other side of its middle stretch, far enough out to clear the line.
  // The handles keep their size on a computer when zoomed, so their distance from what they belong to shrinks with them (the zoom review of 1.8.0:
  // at eight times the + sat 150 px from its line).
  const handleScale = phone ? 1 : 1 / mapZoom;
  // Half a wagon space across, in map units: the box with − and + never comes nearer the route than that, or it covers the spaces.
  const halfSpace = wagonOf(data).width / (boardDefinition(data).widthMm / W) / 2 + 1;
  const chipAt = (() => {
    if (!chipRoute) return null;
    const points = pointsFor(data, chipRoute);
    if (points.length < 2) return null;
    if (justDrawnRoute) {
      const middle = points.length === 2 ? { x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 } : points[Math.floor(points.length / 2)];
      return { x: middle.x, y: Math.max(24, middle.y - Math.max(30 * handleScale, halfSpace + 4 + 17 * handleScale)) };
    }
    const index = Math.floor((points.length - 1) / 2), from = points[index], to = points[index + 1];
    const dx = to.x - from.x, dy = to.y - from.y, length = Math.hypot(dx, dy) || 1;
    const normal = { x: dy / length, y: -dx / length };
    const reach = (58 * Math.abs(normal.x) + 17 * Math.abs(normal.y)) * handleScale + Math.max(26 * handleScale, halfSpace + 4);
    const x = (from.x + to.x) / 2 + normal.x * reach, y = (from.y + to.y) / 2 + normal.y * reach;
    return { x: Math.max(62, Math.min(format.width - 62, x)), y: Math.max(24, Math.min(format.height - 24, y)) };
  })();
  const holdSaveRef = useRef(false);
  // Tickets that name stops an import replaced, waiting for the person to say what became of them.
  const [rebind, setRebind] = useState<{ groups: RebindGroup[]; ticketIds: Set<string>; stopKey: string; choices: Map<string, string | null> } | null>(null);

  useEffect(() => { queueMicrotask(() => {
    let stored: string | null = null;
    try { moveLegacyStorage(localStorage); stored = localStorage.getItem(STORAGE_KEY); } catch { /* storage blocked: start fresh */ }
    if (stored) {
      try {
        const { map, repairs } = repairMap(JSON.parse(stored));
        let savedBy: string | null = null; try { savedBy = localStorage.getItem(SAVED_BY_KEY); } catch { /* unknown: the notes stay as they are */ }
        setData(reopenedByUpgrade(map, savedBy)); localStorage.setItem(GUIDE_SEEN_KEY, "1");
        // The deck that was open when the page was left, if the map still has it.
        try { const deck = localStorage.getItem(ACTIVE_DECK_KEY); if (deck && map.ticketSets.some((set) => set.id === deck)) setTicketSetId(deck); } catch { /* not remembered */ }
        if (repairs.length) toast.warning(`Your map opened, but not all of it could be used. ${repairs.join(" ")}`, { duration: 20000 });
      } catch {
        // A map that cannot be read at all is put aside word for word, never overwritten, so it can
        // still be rescued; the editor starts afresh and says so.
        let putAside = true;
        try { localStorage.setItem(`${STORAGE_KEY}-unreadable-${formatTimestamp()}`, stored); } catch { putAside = false; }
        // With no room for the copy the original must stay where it is: nothing is saved until the person
        // changes the map, so the empty map does not replace it at once.
        if (!putAside) holdSaveRef.current = true;
        toast.error(putAside
          ? "The map kept in this browser could not be read. It has been put aside, untouched, and the editor starts afresh. Export your maps to keep copies."
          : "The map kept in this browser could not be read, and there is no room to put a copy aside. It is left where it is and stays until you change something on the map; the editor starts afresh. Free some room, or reload to try again.", { duration: 30000 });
        if (!localStorage.getItem(GUIDE_SEEN_KEY)) setShowGuide(true);
      }
    } else { try { if (!localStorage.getItem(GUIDE_SEEN_KEY)) setShowGuide(true); } catch { /* storage blocked */ } }
    setReady(true);
  }); }, []);
  // What the person has folded of the notes the editor ships is remembered from the map itself, so a fold taken back with Undo, or by the button in Properties, is forgotten as well.
  useEffect(() => { if (ready) rememberShippedFolds(data.notes); }, [ready, data.notes]);
  useEffect(() => { if (!ready) return; try { localStorage.setItem(ACTIVE_DECK_KEY, ticketSetId); } catch { /* not remembered */ } }, [ready, ticketSetId]);
  useEffect(() => { if (!ready) return; if (holdSaveRef.current) { if (data === emptyMap) return; holdSaveRef.current = false; } localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); try { localStorage.setItem(SAVED_BY_KEY, APP_VERSION); } catch { /* not remembered */ } const timer = window.setTimeout(() => setSaved(true), 0); return () => window.clearTimeout(timer); }, [data, ready]);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (lengthKeyRef.current(event)) return;
      // + and − zoom (the owner, 2026-10-18); Ctrl/Cmd with them stay the browser's own page zoom.
      if ((event.key === "+" || event.key === "=" || event.key === "-") && !event.metaKey && !event.ctrlKey && !event.altKey) {
        const field = event.target as HTMLElement | null;
        if (field && (field.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(field.tagName))) return;
        if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return;
        event.preventDefault(); zoomToRef.current(zoomRef.current * (event.key === "-" ? 1 / ZOOM_STEP : ZOOM_STEP)); return;
      }
      if (event.key === "Escape") { const target = event.target as HTMLElement | null; if (target?.tagName === "TEXTAREA") { target.blur(); return; } cancelPickRef.current(); return; }
      // Delete (Backspace on a Mac, where the key called Delete sends it) takes away what is selected: a stop, a route, a background shape, a note or the image. Not while a field takes text, or a box is open.
      if ((event.key === "Delete" || event.key === "Backspace") && !event.metaKey && !event.ctrlKey && !event.altKey) {
        const field = event.target as HTMLElement | null;
        if (field && (field.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(field.tagName))) return;
        if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return;
        // Only with the focus on the page, on the map, or on a plain button (which has no business of its own with the key, as a button the person has just pressed in Properties; Safari puts the focus on the panel itself then): a row of tickets or a link has.
        if (field && field !== document.body && !field.closest(".map-canvas") && !((field.tagName === "BUTTON" || field.matches("aside.properties")) && !field.closest(".tickets-panel, .balance-panel"))) return;
        if (deleteByKeyRef.current()) event.preventDefault();
        return;
      }
      if (!(event.metaKey || event.ctrlKey)) return;
      const key = event.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      const target = event.target as HTMLElement | null;
      // Not behind a question or a menu: the map would change under it, and Cancel would not take that back (Codex, 2026-11-22). Nor the browser's own
      // undo, which in Chromium takes back the last typing in a field behind the question, the map's name say, unless a field of the question has the focus.
      if (document.querySelector('[role="alertdialog"], [role="menu"]')) { if (!(target && (target.isContentEditable || ["INPUT", "TEXTAREA"].includes(target.tagName)))) event.preventDefault(); return; }
      // Leave the browser's own text undo alone while typing in a field of text. A colour, a slider, a box to tick or a list has no text to undo, so Ctrl+Z there is the map's.
      if (target && (target.isContentEditable || target.tagName === "TEXTAREA" || (target.tagName === "INPUT" && TEXT_INPUT_TYPES.has((target as HTMLInputElement).type)))) return;
      event.preventDefault();
      if (key === "y" || event.shiftKey) redoRef.current(); else undoRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // A second finger is a pinch: a shape being dragged or drawn by the first is let go where it is, and a rectangle or a circle half drawn is not made.
  useEffect(() => {
    const onSecondFinger = (event: PointerEvent) => {
      if (event.isPrimary) return;
      dragBackgroundShapeRef.current = null;
      if (drawShapeRef.current) { drawShapeRef.current = null; setDraftPoints([]); }
    };
    window.addEventListener("pointerdown", onSecondFinger, true);
    return () => window.removeEventListener("pointerdown", onSecondFinger, true);
  }, []);

  // Wagons are measured against the board the map is for. Printing smaller or larger scales them
  // with everything else.
  const scaleWidthMm = boardDefinition(data).widthMm;
  const crossings = useMemo(() => crossingList(data), [data]);
  // Pointing at the crossings card marks every route that crosses another and rings where they cross.
  const [crossingHover, setCrossingHover] = useState(false);
  const crossingRoutes = useMemo(() => new Set(crossings.flatMap(({ a, b }) => [a.id, b.id])), [crossings]);
  const showCrossings = crossingHover && crossings.length > 0;
  // Routes drawn too short to hold their own wagons at real component size.
  const spacing = useMemo(() => routeSpacing(data, scaleWidthMm), [data, scaleWidthMm]);
  // The deck the editor is currently working in. Derived rather than corrected in an effect, so a
  // freshly imported or loaded map always lands on a deck that exists.
  const activeTicketSet = data.ticketSets.find((set) => set.id === ticketSetId) ?? data.ticketSets[0];
  const ticketsHere = ticketsInSet(data, activeTicketSet.id);
  // What is ticked, less what there is nothing to print of: a deck with no tickets has no cards, and a map with
  // no rules text has no rules.
  // On one page the size of the board nothing else fits: the tickets and the rules are printed apart.
  const onePageRun = printChoice.split === "page" && printParts.board;
  const printPartsNow: PrintParts = { board: printParts.board, tickets: printParts.tickets && ticketsHere.length > 0 && !onePageRun, rules: printParts.rules && Boolean(data.rules?.trim()) && !onePageRun, playtest: printParts.playtest, balance: Boolean(printParts.balance) && !onePageRun };
  // The rules or the deck alone are never printed on a page the size of the board (that choice is for the board).
  const runParts: PrintParts = printScope === "deck" ? { board: false, tickets: true, rules: false, playtest: false } : printScope === "rules" ? { board: false, tickets: false, rules: true, playtest: false } : printPartsNow;
  // The map's version, worked out from a deferred copy so dragging a stop never waits for it.
  const deferredData = useDeferredValue(data);
  const versionNow = useMemo(() => versionStatus(deferredData), [deferredData]);
  const ticketReviews = useMemo(() => reviewTickets(data, activeTicketSet.id), [data, activeTicketSet.id]);
  const ticketRate = useMemo(() => ticketPointsPerSpace(ticketReviews), [ticketReviews]);
  const ticketDiameter = useMemo(() => mapDiameter(data), [data]);
  const coverageRows = useMemo(() => stopCoverage(data, activeTicketSet.id), [data, activeTicketSet.id]);
  const setup = useMemo(() => setupBalance(data, activeTicketSet.id), [data, activeTicketSet.id]);
  // Crowding is read at a table the designer chooses, inside the range the map is built for.
  const playerRange = data.players ?? DEFAULT_PLAYERS;
  const atTable = Math.min(playerRange.max, Math.max(playerRange.min, bottleneckTable ?? playerRange.max));
  const deckReport = useMemo(() => evaluateTicketDeck(data, { setId: activeTicketSet.id, atTable, pointsAudit: true }), [data, activeTicketSet.id, atTable]);
  // The figures set against the official maps are read at a full table, whatever table the crowding
  // section is looking at.
  const fullTableReport = useMemo(() => (atTable === playerRange.max ? deckReport : evaluateTicketDeck(data, { setId: activeTicketSet.id, atTable: playerRange.max })), [atTable, playerRange.max, deckReport, data, activeTicketSet.id]);
  // The suggester runs on the whole map, so it only needs to be asked again when the map, the deck
  // or one of the dialog's own choices changes.
  const suggestChoice = suggestStyle ?? defaultStyle(data, activeTicketSet.id);
  const currentDeckReport = useMemo(() => evaluateTicketDeck(data, { style: suggestChoice, setId: activeTicketSet.id }), [data, suggestChoice, activeTicketSet.id]);
  // The deck's lengths against the official decks, and against the map's own rules when it has chosen some.
  const lengthsView = useMemo((): TicketLengthsView => { const rule = deckRuleFor(data, suggestChoice); const smallRules = rule.id === "small" || rule.basedOn === "small"; return { counts: currentDeckReport.bins, regular: currentDeckReport.regular, reach: currentDeckReport.reach, skipped: currentDeckReport.skipped, long: currentDeckReport.long, official: smallRules ? TICKET_SUGGESTER.styles.small.bins : TICKET_SUGGESTER.styles.generic.bins, officialLabel: smallRules ? "Small official maps" : undefined, reachWhy: `${Math.round(rule.lengthCap * 100)} % of ${data.wagonsPerPlayer ?? DEFAULT_WAGONS_PER_PLAYER} wagons`, own: rule.custom ? { label: rule.label, bins: rule.bins } : null }; }, [data, suggestChoice, currentDeckReport]);
  // This deck against another, when the map has more than one: only worked out while the Tickets panel is open.
  const [compareSetId, setCompareSetId] = useState<string | null>(null);
  const compareOthers = data.ticketSets.filter((set) => set.id !== activeTicketSet.id);
  const compareOtherId = compareOthers.find((set) => set.id === compareSetId)?.id ?? compareOthers[0]?.id ?? null;
  const compareView = useMemo((): DeckCompareView | null => {
    if (!showTickets || !compareOtherId) return null;
    const other = data.ticketSets.find((set) => set.id === compareOtherId);
    if (!other) return null;
    return {
      others: data.ticketSets.filter((set) => set.id !== activeTicketSet.id).map((set) => ({ id: set.id, label: set.label })),
      otherId: compareOtherId,
      onOther: setCompareSetId,
      a: { label: activeTicketSet.label, figures: deckFigures(data, activeTicketSet.id, deckReport) },
      b: { label: other.label, figures: deckFigures(data, other.id, evaluateTicketDeck(data, { setId: other.id, atTable, pointsAudit: true })) },
    };
  }, [showTickets, data, activeTicketSet, compareOtherId, deckReport, atTable]);
  const suggestDefaultSize = useMemo(() => {
    // By the stops a ticket can end at, as the suggester does: a junction is not one.
    const size = suggestedDeckSize(data, suggestChoice, ticketEndStopCount(data) || data.stops.length);
    return size.regular + size.long;
  }, [data, suggestChoice]);
  const { suggestion, busy: suggestBusy, error: suggestError } = useTicketSuggestion(showSuggest, data, {
    style: suggestChoice,
    tension: tensionOf(data),
    seed: suggestSeed,
    deckSize: suggestSize ?? suggestDefaultSize,
    setId: activeTicketSet.id,
    keep: suggestKeep ? ticketsInSet(data, activeTicketSet.id).map((ticket) => ticket.id) : [],
  });
  // Either into a deck of its own, named by the person, or over the one being worked on.
  const applySuggestion = (mode: "new" | "replace", id: string) => {
    if (!suggestion?.tickets.length) return;
    const target = mode === "replace" ? activeTicketSet.id : id;
    const label = suggestName.trim() || suggestDefaultName;
    change((draft) => {
      if (mode === "new") draft.ticketSets.push({ id: target, label });
      else draft.tickets = draft.tickets.filter((ticket) => (ticket.set ?? draft.ticketSets[0].id) !== target);
      // Kept tickets come back with their own ids; in a deck of its own beside the old one each is a ticket of its own, with an id of its
      // own (fable, 2026-11-22: two tickets under one id, and the reload dropped the new deck's copies).
      const taken = new Set(draft.tickets.map((ticket) => ticket.id));
      suggestion.tickets.forEach((ticket, index) => {
        let id = ticket.id;
        for (let n = 0; taken.has(id); n++) id = `t-${Date.now().toString(36)}-${index}-${n}`;
        taken.add(id);
        draft.tickets.push({ ...ticket, id, set: target });
      });
      return draft;
    });
    setTicketSetId(target);
    setSelectedTicket(null);
    setShowSuggest(false);
    openTickets();
    toast.success(`${plural(suggestion.tickets.length, "ticket")} built into ${mode === "replace" ? activeTicketSet.label : label}.`);
  };
  // The Tickets panel stays under the dialog, so backing out leaves it as it was.
  const openSuggest = () => { setSuggestStyle(null); setSuggestSize(null); setSuggestSeed(1); setSuggestName(""); setSuggestDefaultName(defaultDeckName(data.name)); setShowSuggest(true); };
  // The tickets behind one number in the coverage panel.
  const viewedStopTickets = useMemo(() => {
    if (!stopTicketView) return [];
    return ticketReviews
      .filter((review) => (review.ticket.a === stopTicketView.stopId || review.ticket.b === stopTicketView.stopId)
        && (!stopTicketView.band || ticketBand(review.distance, ticketDiameter, bandsOf(data)) === stopTicketView.band))
      .map((review) => ({
        id: review.ticket.id,
        other: stopById(data, review.ticket.a === stopTicketView.stopId ? review.ticket.b : review.ticket.a)?.name ?? "—",
        distance: review.distance,
        points: review.ticket.points,
        deck: activeTicketSet.label,
      }));
  }, [stopTicketView, ticketReviews, data, ticketDiameter, activeTicketSet.label]);
  const highlightRoutes = useMemo(() => new Set((hoveredTicket ?? selectedTicket) ? ticketReviews.find((review) => review.ticket.id === (hoveredTicket ?? selectedTicket))?.routeIds ?? [] : []), [hoveredTicket, selectedTicket, ticketReviews]);
  const routeSamples = useMemo(() => routeSamplePoints(data), [data]);
  const sharedNames = useMemo(() => sharedStopNames(data), [data.stops]); // eslint-disable-line react-hooks/exhaustive-deps
  const unevenDoubles = useMemo(() => unevenDoubleRoutes(data), [data.stops, data.routes, data.routeTypeStyles]); // eslint-disable-line react-hooks/exhaustive-deps
  const coveredNames = useMemo(() => labelledStops(data).filter((stop) => labelCovers(data, stop, routeSamples)), [data, routeSamples]);

  const adjacency = useMemo(() => buildAdjacency(data), [data]);
  // All three two-click tools wait on a first stop the same way, so they share one pending state and
  // one set of map feedback.
  const pendingStop = tool === "ticket" ? ticketStart : tool === "measure" ? measureStart : tool === "route" ? routeStart : null;
  const previewTarget = pendingStop && hoveredStop && hoveredStop !== pendingStop ? hoveredStop : null;
  const preview = useMemo(() => {
    if (!previewTarget || !pendingStop || tool === "route") return null;
    const path = shortestPath(adjacency, pendingStop, previewTarget);
    const from = stopById(data, pendingStop)?.name ?? "";
    const to = stopById(data, previewTarget)?.name ?? "";
    if (!path) return { routes: new Set<string>(), label: `${from} → ${to} · not connected` };
    const worth = tool === "ticket" ? `${Math.max(1, Math.round(path.distance * ticketRate))} points` : `${path.distance} spaces`;
    return { routes: new Set(path.routeIds), label: `${from} → ${to} · ${worth}` };
  }, [previewTarget, pendingStop, tool, adjacency, data, ticketRate]);
  // While anything is marked on the map, the other routes step back so the marked ones are seen at once.
  const hasMarks = showCrossings || highlightRoutes.size > 0 || Boolean(balanceRoutes?.size) || Boolean(pinnedRoutes?.size) || Boolean(preview?.routes.size) || (showAnalysis && bottleneckRoutes.size > 0);
  const cancelPick = () => { setTicketStart(null); setMeasureStart(null); setRouteStart(null); setHoveredStop(null); setPickTo(null); };
  const stats = useMemo(() => networkStats(data), [data]);
  const colourTable = useMemo(() => colourLengthTable(data), [data]);
  const avgHubDegree = data.stops.length ? Array.from(stats.hubDegree.values()).reduce((sum, value) => sum + value, 0) / data.stops.length : 0;
  const shape = useMemo(() => networkShape(data), [data]);
  const shapeCard = useMemo(() => {
    const few = (items: string[]) => `${items.slice(0, 3).join(", ")}${items.length > 3 ? ` and ${items.length - 3} more` : ""}`;
    const cuts = shape.bridges.filter((bridge) => bridge.lanes === 1).map((bridge) => `${bridge.a.name}–${bridge.b.name}`);
    if (shape.unconnected.length) { const n = shape.unconnected.map((stop) => stop.name); return { warn: true, title: `${n.length} stop${n.length === 1 ? "" : "s"} with no route`, line: few(n), all: n }; }
    if (cuts.length) return { warn: true, title: `${cuts.length} route${cuts.length === 1 ? " cuts" : "s cut"} the map in two`, line: `${few(cuts)}, with one lane`, all: cuts };
    if (shape.deadEnds.length) { const n = shape.deadEnds.map((stop) => stop.name); return { warn: false, title: `${n.length} dead end${n.length === 1 ? "" : "s"}`, line: few(n), all: n }; }
    // Nothing to say about a network that has no routes.
    if (!data.routes.length) return { warn: false, title: "No routes yet", line: "Nothing to read about the network", all: [] as string[] };
    return { warn: false, title: "Well connected", line: `avg hub degree ${avgHubDegree.toFixed(1)}`, all: [] as string[] };
  }, [shape, avgHubDegree, data.routes.length]);
  const suggestions = useMemo(() => suggestRoutes(data, stats, colourTable), [data, stats, colourTable]);
  const selectedS = data.stops.find((stop) => stop.id === selectedStop);
  // For the selected stop: is its name on a route, which bearings are clear, and which is best.
  const selectedLabelState = useMemo(() => {
    if (!selectedS) return { covers: false, clear: [] as number[], best: 0 };
    const options = labelAngleOptions(data, selectedS, routeSamples);
    const clear = options.filter((option) => option.overlap === 0).map((option) => option.angle);
    const best = [...options].sort((a, b) => a.overlap - b.overlap)[0]?.angle ?? 0;
    return { covers: labelCovers(data, selectedS, routeSamples), clear, best };
  }, [data, routeSamples, selectedS]);
  // Tickets that name the selected stop, from every deck, so the panel shows what depends on it.
  // Kept deck by deck: two decks being compared often name the same stop, and a flat list makes
  // them look like one deck with duplicates.
  const stopTickets = selectedS ? data.ticketSets.map((set) => ({
    id: set.id,
    label: set.label,
    tickets: ticketsInSet(data, set.id)
      .filter((ticket) => ticket.a === selectedS.id || ticket.b === selectedS.id)
      .map((ticket) => ({ id: ticket.id, other: stopById(data, ticket.a === selectedS.id ? ticket.b : ticket.a)?.name ?? "—", points: ticket.points })),
  })).filter((deck) => deck.tickets.length || data.ticketSets.length === 1) : [];
  const litTicket = selectedTicket ? data.tickets.find((ticket) => ticket.id === selectedTicket) : undefined;
  // A deck can be given any name at all, so the button that carries it has to be able to cut it off.
  // How many tickets the deck holds is shown with the other map figures above the map; with more than
  // one deck it names the deck, cut short if long, with the whole name on hover.
  const ticketCount = plural(ticketsHere.length, "ticket");
  const ticketCountLabel = data.ticketSets.length > 1 ? `${ticketCount} in ${activeTicketSet.label}` : ticketCount;
  const startTicketFrom = (stopId: string) => { setShowTickets(false); setSelectedTicket(null); enterTool("ticket"); setTicketStart(stopId); };
  const openTicket = (ticketId: string) => { const ticket = data.tickets.find((item) => item.id === ticketId); if (!ticket) return; setTicketSetId(ticket.set ?? data.ticketSets[0].id); setSelectedTicket(ticketId); openTickets(); };
  const selectedR = data.routes.find((route) => route.id === selectedRoute);
  // Put the shape hint on whichever edge of the board the selected route is furthest from,
  // so it never covers the bend points you are about to drag.
  const selectedRouteHasSlots = Boolean(selectedR) && !(data.routeTypeStyles.find((style) => style.id === selectedR?.type)?.infrastructure ?? false);
  // Whichever object is selected gets the same box, on whichever edge of the board it is furthest
  // from, so it never covers what you are editing.
  const hint = (() => {
    const above = (y: number) => y > format.height / 2;
    if (selectedR) {
      const points = pointsFor(data, selectedR);
      const atTop = points.length ? above(points.reduce((sum, point) => sum + point.y, 0) / points.length) : false;
      return { atTop, title: "Editing this route", body: <>Click a <b>+</b> to add a bend point anywhere along it · drag a bend point to move it · <b>double-click a bend point to remove it</b> · routes are smooth curves by default: untick <b>Draw as a smooth curve</b> under Properties for straight segments between the bends{selectedRouteHasSlots ? <> · <b>click a wagon space to mark it as needing a locomotive</b>, and click it again to clear it</> : null}</> };
    }
    if (selectedS) return { atTop: above(selectedS.y), title: "Editing this stop", body: <>Drag the stop to move it, and every route into it follows · <b>hold Shift to drag it even when its position is locked</b> · <b>drag its name round the stop</b> to move it clear of a route, and <b>Lock name</b> under Properties to keep it there · with the Draw route tool, click this stop and then another to connect them</> };
    return null;
  })();
  const selectedB = data.background.find((shape) => shape.id === selectedBackground);
  const selectedN = data.notes.find((note) => note.id === selectedNote);
  // `key` names a run of changes that are one to the person, such as a slider being moved or a colour being picked: changes with the same key within a moment of each other are one step of Undo.
  const change = (fn: (draft: MapData) => MapData, key?: string) => { noteChange(); applyChange(fn, key); };
  const lastKeyRef = useRef<{ key: string; at: number } | null>(null);
  const lastSnapshotOfRef = useRef<MapData | null>(null);
  const applyChange = (fn: (draft: MapData) => MapData, key?: string) => {
    const now = Date.now();
    const sameRun = key !== undefined && lastKeyRef.current !== null && lastKeyRef.current.key === key && now - lastKeyRef.current.at < COALESCE_MS;
    lastKeyRef.current = key === undefined ? null : { key, at: now };
    // React may run this function twice on the same state (always, in development): the snapshot for Undo is taken once for a state, whichever time it is.
    setData((previous) => { if (!sameRun && lastSnapshotOfRef.current !== previous) { lastSnapshotOfRef.current = previous; setPast((history) => [...history, cloneForHistory(previous)].slice(-HISTORY_LIMIT)); } setFuture([]); setSaved(false); return fn(cloneMap(previous)); });
  };
  const pushHistory = (snapshot: MapData) => { lastKeyRef.current = null; noteChange(); setPast((history) => [...history, snapshot].slice(-HISTORY_LIMIT)); setFuture([]); setSaved(false); };
  const beginDrag = () => { dragSnapshotRef.current = cloneForHistory(data); draggedRef.current = false; };
  // An area or a line is drawn into the map itself: the first click makes the shape, every click after adds a point, and each is saved at once and is a step of Undo. Its points can be moved while
  // it is drawn. `drawingId` is the shape being drawn; Escape lets it go, Finish shape or leaving the tool ends the drawing, and a shape with too few points to be one is then dropped.
  const [drawingId, setDrawingId] = useState<string | null>(null);
  // The shape made by this drawing, not one that was already there and is being edited: only it may be cut down below the points a shape needs, since it is dropped if it ends so.
  const freshDrawingRef = useRef<string | null>(null);
  const minimumPoints = (type: string) => (type === "line" ? 2 : 3);
  // The marked point: the one that was clicked, or the one just put in beside it. The next click puts its point beside it, on the side of the neighbour the click is nearer.
  const [activePoint, setActivePoint] = useState<{ shapeId: string; index: number } | null>(null);
  const addDrawingPoint = (point: Point) => {
    const marked = activePoint && selectedBackground === activePoint.shapeId ? data.background.find((shape) => shape.id === activePoint.shapeId && !shape.locked && shape.type !== "label") : undefined;
    if (marked && activePoint) {
      const placed = insertNextTo(marked.points, activePoint.index, point, marked.type === "area");
      change((draft) => { const shape = draft.background.find((item) => item.id === marked.id); if (shape) shape.points = placed.points; return draft; });
      setActivePoint({ shapeId: marked.id, index: placed.index });
      return;
    }
    const existing = drawingId ? data.background.find((shape) => shape.id === drawingId && !shape.locked && shape.type !== "label") : undefined;
    if (existing) { change((draft) => { draft.background.find((shape) => shape.id === existing.id)?.points.push(point); return draft; }); return; }
    const id = `bg-${Date.now()}`;
    const shape: BackgroundShape = { id, type: backgroundType === "line" ? "line" : "area", label: "", points: [point], fill: backgroundFill, stroke: backgroundStroke, opacity: .65, strokeWidth: 3 };
    change((draft) => { draft.background.push(shape); return draft; });
    freshDrawingRef.current = id;
    setDrawingId(id); setSelectedBackground(id); setSelectedStop(null); setSelectedRoute(null);
  };
  // A double click on a point takes it away, unless that leaves too few for the shape (while it is being drawn it may go to none).
  const removeBackgroundPoint = (shapeId: string, index: number) => {
    const shape = data.background.find((item) => item.id === shapeId);
    if (!shape || index >= shape.points.length) return;
    const drawing = shapeId === freshDrawingRef.current;
    if (shape.points.length <= minimumPoints(shape.type) && !drawing) return;
    if (shape.points.length === 1) { dropDrawing(shapeId); setSelectedBackground(null); setDrawingId(null); setActivePoint(null); return; }
    change((draft) => { draft.background.find((item) => item.id === shapeId)?.points.splice(index, 1); return draft; });
    if (activePoint?.shapeId === shapeId) setActivePoint({ shapeId, index: Math.max(0, Math.min(index, shape.points.length - 2)) });
  };
  const dropDrawing = (id: string) => change((draft) => { draft.background = draft.background.filter((shape) => shape.id !== id); return draft; });
  // The drawing is over: what has enough points stays (and is selected), what has not goes.
  const endDrawing = () => {
    setActivePoint(null);
    const id = drawingId; const fresh = id !== null && freshDrawingRef.current === id; freshDrawingRef.current = null;
    if (!id) return null;
    setDrawingId(null);
    const shape = data.background.find((item) => item.id === id);
    if (!shape) return null;
    // Only the shape made by this drawing can be too small to keep; one that was there before is never taken away by ending its editing.
    if (fresh && shape.points.length < minimumPoints(shape.type)) { dropDrawing(id); setSelectedBackground(null); return null; }
    setSelectedBackground(id); return id;
  };
  const finishBackground = () => { endDrawing(); };
  // Cancel lets go of the shape just drawn; a shape that was there before is only let go of, as by Esc.
  const cancelDrawing = () => { const id = drawingId; if (!id) return; const fresh = freshDrawingRef.current === id; if (!fresh) { endDrawing(); return; } freshDrawingRef.current = null; setDrawingId(null); setActivePoint(null); setSelectedBackground(null); if (data.background.some((shape) => shape.id === id)) dropDrawing(id); };
  // Leaving the tool (enterTool ends the drawing); and after Undo or Redo the shape that is being drawn is the selected one again.
  const reselectDrawing = () => { if (drawingId && tool === "background") setSelectedBackground(drawingId); };
  const clearSelection = () => { setSelectedStop(null); setSelectedRoute(null); setSelectedBackground(null); setImageSelected(false); setSelectedNote(null); };
  const chooseImage = () => { setImageSelected(true); setSelectedStop(null); setSelectedRoute(null); setSelectedBackground(null); setSelectedNote(null); leaveDrawTool(); };
  const chooseNote = (id: string) => { setSelectedNote(id); setSelectedStop(null); setSelectedRoute(null); setSelectedBackground(null); setImageSelected(false); leaveDrawTool(); };
  // Going to a tool, whoever asks. A click on the tool row goes through selectTool instead, which
  // lets a tool go when it is already the current one.
  const enterTool = (next: Tool) => {
    if (next !== "background") endDrawingRef.current();
    setTool(next);
    cancelPick();
    setDraftPoints([]);
    if (next === "measure") setMeasureResult(null);
    if (next !== "select") clearSelection();
  };
  const selectTool = (next: Tool) => enterTool(next === tool ? "select" : next);
  // A version number, once handed out, is on paper or in a file: undo and redo never take it back. Of the two records the one further on is kept,
  // so Undo after Start over or an import brings the map back with its own number (the visitor test of 1.8.3: it came back with none).
  const keepVersion = (snapshot: MapData): MapData => ({ ...snapshot, mapVersion: (snapshot.mapVersion?.number ?? 0) > (data.mapVersion?.number ?? 0) ? snapshot.mapVersion : data.mapVersion });
  const undoIfUnchanged = (expected: number) => { if (changeSerialRef.current === expected) undoRef.current(); else toast.info("The map has changed since: use Undo in the toolbar, which undoes the last change first."); };
  const undo = () => { const previous = past.at(-1); if (!previous) return; setTurnOffer(null); lastKeyRef.current = null; changeSerialRef.current += 1; setFuture((items) => [cloneForHistory(data), ...items]); setData(keepVersion(previous)); setPast((items) => items.slice(0, -1)); clearSelection(); reselectDrawing(); };
  const redo = () => { const next = future[0]; if (!next) return; lastKeyRef.current = null; changeSerialRef.current += 1; setPast((items) => [...items, cloneForHistory(data)]); setData(keepVersion(next)); setFuture((items) => items.slice(1)); clearSelection(); reselectDrawing(); };
  // Wagon spaces of one route, with any locomotive spaces beyond the new end let go.
  const setLengthOf = (routeId: string, length: number) => change((draft) => { const route = draft.routes.find((item) => item.id === routeId); if (route) { route.length = Math.max(1, length); route.locomotiveSlots = route.locomotiveSlots?.filter((index) => index < route.length); if (!route.locomotiveSlots?.length) route.locomotiveSlots = undefined; } return draft; });
  useEffect(() => { lengthKeyRef.current = (event: KeyboardEvent) => {
    // Only while the box for the route just drawn is shown (Draw route), and not behind a box that is open (Codex, 2026-11-22: a digit after leaving
    // the tool, or on a dialog's button, changed the last route).
    if (!justDrawn || tool !== "route") return false;
    if (event.key === "Escape") { setJustDrawn(null); return false; }
    if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return false;
    const target = event.target as HTMLElement | null;
    if (!/^[1-9]$/.test(event.key) || event.metaKey || event.ctrlKey || event.altKey || (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)))) return false;
    event.preventDefault(); setLengthOf(justDrawn, Number(event.key)); return true;
  }; });
  useEffect(() => { undoRef.current = undo; redoRef.current = redo; endDrawingRef.current = endDrawing; cancelPickRef.current = () => {
    // Picking a stop for the rules text is the innermost thing: Escape ends it before anything else.
    if (rulesPickRef.current?.cancel()) return;
    // An open dialog owns Escape: the first press closes it, a later one clears what it lit up.
    if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
    // A rectangle or a circle being dragged out, or an area or a line being drawn, is let go before anything else.
    if (drawShapeRef.current) { drawShapeRef.current = null; setDraftPoints([]); return; }
    // Escape in Draw background ends the editing of the shape being drawn or edited; with none, it goes back to Select & move.
    if (tool === "background") { if (drawingId) endDrawing(); else leaveDrawTool(); return; }
    // Then the side panels, which hold Escape the same way; then a pick in progress; then the ticket.
    if (showAnalysis) closeAnalysis();
    else if (showSuggestions) { setShowSuggestions(false); setHoveredSuggestion(null); }
    else if (showTickets) setShowTickets(false);
    else if (showRules) setShowRules(false);
    else if (pendingStop) cancelPick(); else if (tool !== "select" && !justDrawnRoute) leaveDrawTool(); else setSelectedTicket(null);
  }; });
  // Ticket cards print on their own paper, so the print tree swaps to them, prints, and swaps back.
  useEffect(() => { queueMicrotask(() => { try { const stored = localStorage.getItem(PRINT_CHOICE_KEY); if (stored) setPrintChoice(JSON.parse(stored)); } catch { /* keep the default */ } }); }, []);
  // The ticket cards: small (50 × 36 mm) or standard, remembered in this browser; until chosen a board with a profile (a small board) prints small cards.
  const [cardsChoice, setCardsChoice] = useState<"small" | "standard" | null>(null);
  useEffect(() => { queueMicrotask(() => { try { const stored = localStorage.getItem("ttr-print-cards"); if (stored === "small" || stored === "standard") setCardsChoice(stored); } catch { /* the automatic choice stands */ } }); }, []);
  const smallCards = cardsChoice ? cardsChoice === "small" : hasPanelProfile(data);
  const chooseCards = (small: boolean) => { const next = small ? "small" : "standard"; setCardsChoice(next); try { localStorage.setItem("ttr-print-cards", next); } catch { /* not remembered, still used */ } };
  const choosePrint = (choice: PrintChoice) => { setPrintChoice(choice); try { localStorage.setItem(PRINT_CHOICE_KEY, JSON.stringify(choice)); } catch { /* not remembered, still used */ } };
  // The dialog closes first, and print() waits until it has finished animating out and the page is no
  // longer locked for scrolling. Safari lays out its first preview the moment print() is called: with
  // the lock still on (body overflow hidden) it spilled sheets onto a second page, and came right only
  // when a setting in its dialog made it lay the page out again. Waiting is capped, so a dialog that
  // never leaves cannot stop the print.
  useEffect(() => {
    if (!printRequest) return;
    let frame = 0;
    const started = performance.now();
    const settled = () => !document.querySelector('[role="dialog"]') && !document.body.hasAttribute("data-scroll-locked") && getComputedStyle(document.body).overflow !== "hidden";
    // The ticket cards print on their own paper: the print tree has swapped to them, and needs two frames
    // for the styles applied after the swap, on top of waiting for the dialog.
    const frames = runParts.tickets ? 2 : 1;
    let seen = 0;
    const wait = () => {
      seen += 1;
      if ((seen >= frames && settled()) || performance.now() - started > 1500) {
        // The page's title names the saved PDF: the map, its version, what the run holds, the date.
        const title = document.title;
        document.title = printTitle(data, runParts, new Date());
        const restore = () => { document.title = title; window.removeEventListener("afterprint", restore); };
        window.addEventListener("afterprint", restore);
        window.print();
        restore();
        setPrintScope("map");
        return;
      }
      frame = requestAnimationFrame(wait);
    };
    frame = requestAnimationFrame(wait);
    return () => cancelAnimationFrame(frame);
    // printScope is read when the request arrives, not a reason to start the wait again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [printRequest]);

  // Something that would be lost by replacing the map: anything but one of the editor's own maps as it came (an empty map with its
  // rules, board or styles changed is the person's work too). Memoised: it copies and repairs the whole map, image included.
  const hasContent = useMemo(() => !isUnchangedBuiltIn(data), [data]);
  const dismissGuide = () => { try { localStorage.setItem(GUIDE_SEEN_KEY, "1"); } catch { /* ignore unavailable storage */ } setShowGuide(false); };
  const applyGuideChoice = (map: MapData) => {
    resetZoom();
    change(() => withClosedNotes(cloneMap(map)));
    setReminder(forNewMap);
    clearSelection();
    setDraftPoints([]);
    leaveDrawTool();
    dismissGuide();
    setDanger(null);
    // An empty map has nothing to look at, and the board format decides everything drawn on it, so
    // that is where a new map starts.
    if (!map.stops.length && !map.routes.length) openStyles({ kind: "map" });
  };
  const chooseFromGuide = (kind: "blank" | "example" | "problems") => {
    if (hasContent) { setDanger(kind === "blank" ? "load-blank" : kind === "problems" ? "load-problems" : "load-example"); return; }
    applyGuideChoice(kind === "blank" ? emptyMap : kind === "problems" ? problemMap : initialMap);
  };

  // `replacing`: a route drawn between the same stops that becomes this lane instead, in the same step of Undo (Codex, 2026-11-22: it took two).
  const addParallelRoute = (routeId: string, replacing?: string) => {
    const id = `r-${Date.now()}`;
    change((draft) => {
      if (replacing) draft.routes = draft.routes.filter((route) => route.id !== replacing);
      const source = draft.routes.find((item) => item.id === routeId);
      if (!source) return draft;
      const siblings = draft.routes.filter((item) => samePair(item, source));
      const used = new Set(siblings.map((item) => item.color));
      const colour = Object.keys(routeColors).find((key) => key !== "neutral" && !used.has(key)) ?? source.color;
      draft.routes.push({ ...source, id, color: colour, points: source.points?.map((point) => ({ ...point })) });
      return draft;
    });
    setSelectedRoute(id);
  };
  const chooseStop = (id: string) => {
    if (tool === "route") {
      if (!routeStart) { setRouteStart(id); setPickTo(null); setJustDrawn(null); return; }
      if (routeStart === id) { setRouteStart(null); return; }
      const from = stopById(data, routeStart), to = stopById(data, id);
      const length = routeLength === "fit" ? fittingLength(from && to ? Math.hypot(from.x - to.x, from.y - to.y) : 0, scaleWidthMm, wagonOf(data)) : routeLength;
      const routeId = `r-${Date.now()}`;
      // Two stops that already have a route: it is drawn all the same, since there can be a reason for
      // it, but a second lane is usually meant, so the editor says how to add one and offers to.
      const existing = data.routes.find((route) => samePair(route, { a: routeStart, b: id } as Route));
      change((draft) => { draft.routes.push({ id: routeId, a: routeStart, b: id, length, type: routeType, color: routeColor, lineStyle: routeLineStyle, curved: routeCurved ? undefined : false }); return draft; });
      setRouteStart(null);
      setJustDrawn(routeId);
      if (existing) toast.warning(`${from?.name ?? "These stops"} and ${to?.name ?? "this stop"} already have a route between them. For a double route, select it and choose Add parallel route under Properties: the new lane follows its shape and length, in a colour of its own.`, {
        duration: 15000,
        action: { label: "Make it a parallel route instead", onClick: () => { setJustDrawn(null); addParallelRoute(existing.id, routeId); } },
      });
      return;
    }
    if (tool === "ticket") {
      if (!ticketStart) { setTicketStart(id); setPickTo(null); return; }
      if (ticketStart === id) { setTicketStart(null); return; }
      const path = shortestPath(adjacency, ticketStart, id);
      const points = path ? Math.max(1, Math.round(path.distance * ticketRate)) : 1;
      const ticketId = `t-${Date.now()}`;
      change((draft) => { draft.tickets.push({ id: ticketId, a: ticketStart, b: id, points, set: activeTicketSet.id }); return draft; });
      setTicketStart(null);
      setSelectedTicket(ticketId);
      if (!path) toast.warning(`${stopById(data, ticketStart)?.name} and ${stopById(data, id)?.name} are not connected. The ticket is added, but nobody can complete it yet.`);
      return;
    }
    if (tool === "measure") {
      if (!measureStart) { setMeasureStart(id); setMeasureResult(null); setPickTo(null); return; }
      if (measureStart === id) { setMeasureStart(null); return; }
      const path = shortestPath(adjacency, measureStart, id);
      setMeasureResult(path ? { from: measureStart, to: id, distance: path.distance, routeIds: path.routeIds } : { from: measureStart, to: id, unreachable: true });
      setMeasureStart(null);
      return;
    }
    setSelectedStop(id); setSelectedRoute(null); setSelectedBackground(null);
  };
  // A click on a shape in Draw background (nothing being edited): it is the one being edited now. Shift and drag moves it instead.
  const editBackgroundShape = (shapeId: string, clientX: number, clientY: number, shift: boolean) => {
    if (shapeId !== drawingId) endDrawing();
    setSelectedBackground(shapeId); setSelectedStop(null); setSelectedRoute(null);
    if (shift) { startShapeMove(shapeId, clientX, clientY); return; }
    // A label has no points to edit and a locked shape keeps its geometry: a click only selects them.
    const shape = data.background.find((item) => item.id === shapeId);
    if (!shape || shape.locked || shape.type === "label") return;
    setDrawingId(shapeId); setActivePoint(null);
  };
  const startShapeMove = (shapeId: string, clientX: number, clientY: number) => {
    const svg = document.querySelector<SVGSVGElement>(".map-canvas"); const original = data.background.find((shape) => shape.id === shapeId);
    if (!svg || !original) return;
    beginDrag(); dragBackgroundShapeRef.current = { id: shapeId, start: canvasPointRaw(svg, clientX, clientY, format.height, format.width), original };
  };
  const onCanvasDown = (event: React.PointerEvent<SVGSVGElement>) => {
    const target = event.target as SVGElement;
    if (target !== event.currentTarget && !target.classList.contains("map-bg") && !(tool === "background" && event.altKey && target.closest(".background-object"))) return;
    const point = canvasPoint(event.currentTarget, event.clientX, event.clientY, format.height, format.width);
    if (tool === "stop") {
      change((draft) => { draft.stops.push({ id: `s-${Date.now()}`, name: "New stop", type: stopType, size: stopSize, symbol: stopSymbol, letter: stopSymbol === "letter" ? stopLetter || "A" : undefined, ...point }); return draft; });
      return;
    }
    if (tool === "background") {
      // In this tool the shapes take no clicks, but Shift and drag moves one, locked or not.
      if (event.shiftKey) {
        const hit = shapeAt(data.background, canvasPointRaw(event.currentTarget, event.clientX, event.clientY, format.height, format.width));
        if (hit) {
          if (hit.id !== drawingId) endDrawing();
          setSelectedBackground(hit.id); setSelectedStop(null); setSelectedRoute(null);
          startShapeMove(hit.id, event.clientX, event.clientY);
          return;
        }
      }
      // The shape being edited takes no clicks of its own: a press on it and a drag moves it, as with Shift; a press and a release without a drag puts in a point (when the pointer is let go). With Alt the press is not taken here: it starts a new rectangle or circle, or adds a point as any click does.
      if (!event.altKey && drawingId) {
        const editing = data.background.find((shape) => shape.id === drawingId && !shape.locked && shape.type !== "label");
        if (editing && shapeAt([editing], canvasPointRaw(event.currentTarget, event.clientX, event.clientY, format.height, format.width))) {
          pressPointRef.current = { point, clientX: event.clientX, clientY: event.clientY };
          startShapeMove(editing.id, event.clientX, event.clientY);
          return;
        }
      }
      if (backgroundType === "rectangle" || backgroundType === "circle") {
        drawShapeRef.current = { kind: backgroundType, start: point, end: point };
        return;
      }
      if (backgroundType === "label") {
        const id = `bg-${Date.now()}`;
        change((draft) => { draft.background.push({ id, type: "label", label: "Label", points: [point], fill: "#000000", stroke: backgroundStroke, opacity: 1, strokeWidth: 0 }); return draft; });
        setSelectedBackground(id);
      } else addDrawingPoint(point);
      return;
    }
    if (tool === "note") {
      const id = `note-${Date.now()}`;
      const width = 220, height = 110;
      change((draft) => { draft.notes.push({ id, x: point.x - width / 2, y: point.y - height / 2, width, height, text: "Evaluation note" }); return draft; });
      chooseNote(id);
      return;
    }
    clearSelection();
  };
  const onCanvasMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const point = canvasPoint(event.currentTarget, event.clientX, event.clientY, format.height, format.width);
    if (pendingStop) setPickTo(point);
    // Hold the pointer once a drag is under way, so it keeps reporting after it leaves the board.
    if (dragging() && !event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.setPointerCapture(event.pointerId);
    if (drawShapeRef.current) {
      const draw = drawShapeRef.current;
      draw.end = point;
      setDraftPoints((draw.kind === "rectangle" ? rectanglePoints(draw.start, point) : circlePoints(draw.start, point)));
      return;
    }
    if (dragBackgroundShapeRef.current) {
      const target = dragBackgroundShapeRef.current;
      // Still within a click's slack of where the press began: nothing moves yet.
      const press = pressPointRef.current;
      if (press && Math.hypot(event.clientX - press.clientX, event.clientY - press.clientY) < CLICK_SLACK_PX) return;
      const free = canvasPointRaw(event.currentTarget, event.clientX, event.clientY, format.height, format.width);
      // Like a background image, a shape keeps a corner of itself on the board, so it cannot be dropped where nothing could select it again.
      const xs = target.original.points.map((q) => q.x), ys = target.original.points.map((q) => q.y);
      const dx = Math.max(IMAGE_KEEP_ON_BOARD - Math.max(...xs), Math.min(format.width - IMAGE_KEEP_ON_BOARD - Math.min(...xs), free.x - target.start.x));
      const dy = Math.max(IMAGE_KEEP_ON_BOARD - Math.max(...ys), Math.min(format.height - IMAGE_KEEP_ON_BOARD - Math.min(...ys), free.y - target.start.y));
      if (Math.abs(dx) + Math.abs(dy) > 0.5) draggedRef.current = true;
      setData((current) => ({ ...current, background: current.background.map((shape) => shape.id === target.id ? translateShape(target.original, dx, dy) : shape) }));
      setSaved(false); return;
    }
    if (dragNoteRef.current || dragImageRef.current || dragBackgroundLabelRef.current || dragBackgroundPointRef.current || dragWaypointRef.current || dragStopRef.current || dragStopLabelRef.current) draggedRef.current = true;
    if (dragNoteRef.current) {
      const drag = dragNoteRef.current;
      const free = canvasPointRaw(event.currentTarget, event.clientX, event.clientY, format.height, format.width);
      setData((current) => ({
        ...current,
        notes: current.notes.map((note) => {
          if (note.id !== drag.id) return note;
          // Moved by the spot grabbed, by the raw pointer (the margin the stops keep would hold a note off the edge), and kept whole on the board.
          if (drag.mode === "move") { const tall = note.collapsed ? 26 : note.height; return { ...note, x: Math.max(0, Math.min(format.width - note.width, free.x - drag.offsetX)), y: Math.max(0, Math.min(format.height - tall, free.y - drag.offsetY)) }; }
          return { ...note, width: Math.max(90, point.x - note.x), height: Math.max(50, point.y - note.y) };
        }),
      }));
      setSaved(false); return;
    }
    if (dragImageRef.current) {
      const drag = dragImageRef.current;
      // A background image is placed against the board's edges, and may hang over them, so it moves
      // and scales by the raw pointer. Only a corner of it has to stay on the board, so it cannot be
      // dragged out of reach.
      const free = canvasPointRaw(event.currentTarget, event.clientX, event.clientY, format.height, format.width);
      setData((current) => {
        const img = current.backgroundImage;
        if (!img) return current;
        if (drag.mode === "move") return { ...current, backgroundImage: {
          ...img,
          x: Math.max(IMAGE_KEEP_ON_BOARD - img.width, Math.min(format.width - IMAGE_KEEP_ON_BOARD, free.x - drag.offsetX)),
          y: Math.max(IMAGE_KEEP_ON_BOARD - img.height, Math.min(format.height - IMAGE_KEEP_ON_BOARD, free.y - drag.offsetY)),
        } };
        if (drag.mode === "scale") return { ...current, backgroundImage: { ...img, width: Math.max(20, free.x - img.x), height: Math.max(20, free.y - img.y) } };
        const cx = img.x + img.width / 2, cy = img.y + img.height / 2;
        const rotation = Math.atan2(point.y - cy, point.x - cx) * 180 / Math.PI + 90;
        return { ...current, backgroundImage: { ...img, rotation } };
      });
      setSaved(false); return;
    }
    if (dragBackgroundLabelRef.current) {
      const shapeId = dragBackgroundLabelRef.current;
      setData((current) => ({ ...current, background: current.background.map((shape) => shape.id === shapeId ? { ...shape, labelPoint: point } : shape) }));
      setSaved(false); return;
    }
    if (dragBackgroundPointRef.current) {
      const target = dragBackgroundPointRef.current;
      setData((current) => ({ ...current, background: current.background.map((shape) => shape.id === target.shapeId ? { ...shape, points: shape.points.map((item, index) => index === target.index ? point : item) } : shape) }));
      setSaved(false); return;
    }
    if (dragWaypointRef.current) {
      const target = dragWaypointRef.current;
      setData((current) => {
        const placed = { x: point.x - target.grabOffset.x, y: point.y - target.grabOffset.y };
      const dragged = current.routes.find((route) => route.id === target.routeId);
        const linked = new Set((dragged && linkParallel ? current.routes.filter((route) => samePair(route, dragged)) : dragged ? [dragged] : []).map((route) => route.id));
        return { ...current, routes: current.routes.map((route) => linked.has(route.id) && (route.points?.length ?? 0) > target.index ? { ...route, points: (route.points ?? []).map((item, index) => index === target.index ? placed : item) } : route) };
      });
      setSaved(false); return;
    }
    if (dragStopLabelRef.current) {
      // The name goes where the pointer is, seen from the stop, to the whole degree. The stop itself
      // stays put, locked or not: the lock is about its position, not its name.
      const stopId = dragStopLabelRef.current;
      setData((current) => ({ ...current, stops: current.stops.map((stop) => {
        if (stop.id !== stopId) return stop;
        const angle = Math.round(Math.atan2(point.y - stop.y, point.x - stop.x) * 180 / Math.PI + 360) % 360;
        return { ...stop, labelAngle: angle };
      }) }));
      setSaved(false); return;
    }
    if (!dragStopRef.current) return;
    setData((current) => ({ ...current, stops: current.stops.map((stop) => stop.id === dragStopRef.current ? { ...stop, ...point } : stop) }));
    setSaved(false);
  };
  const dragging = () => Boolean(drawShapeRef.current || dragBackgroundShapeRef.current || dragNoteRef.current || dragImageRef.current || dragBackgroundLabelRef.current || dragBackgroundPointRef.current || dragWaypointRef.current || dragStopRef.current || dragStopLabelRef.current);
  const stopDragging = () => {
    // Only a drag that actually moved something becomes an undo step — a plain click to select
    // sets the same refs and should not fill the history with no-ops.
    if (draggedRef.current && dragSnapshotRef.current) pushHistory(dragSnapshotRef.current);
    const press = pressPointRef.current, moved = draggedRef.current;
    pressPointRef.current = null;
    dragSnapshotRef.current = null;
    draggedRef.current = false;
    dragBackgroundShapeRef.current = null;
    if (press && !moved) addDrawingPoint(press.point);
    // A rectangle or a circle is made when the pointer is let go, if it was dragged far enough to be one.
    const drawn = drawShapeRef.current;
    drawShapeRef.current = null;
    if (drawn) {
      const points = dragShape(drawn.kind, drawn.start, drawn.end);
      setDraftPoints([]);
      if (points) {
        const id = `bg-${Date.now()}`;
        const shape: BackgroundShape = { id, type: "area", label: "", points, fill: backgroundFill, stroke: backgroundStroke, opacity: .65, strokeWidth: 3 };
        change((draft) => { draft.background.push(shape); return draft; });
        setSelectedBackground(id); setSelectedStop(null); setSelectedRoute(null);
      }
    }
    dragStopRef.current = null; dragStopLabelRef.current = null; dragWaypointRef.current = null; dragBackgroundPointRef.current = null; dragBackgroundLabelRef.current = null; dragImageRef.current = null; dragNoteRef.current = null;
  };
  const stopTicketCount = selectedStop ? data.tickets.filter((ticket) => ticket.a === selectedStop || ticket.b === selectedStop).length : 0;
  const deleteSelected = () => {
    // A stop's tickets go with it, in every deck: a ticket to a stop that is gone cannot be played, and
    // would be left out as damage the next time the map is opened. Said on screen, with Undo.
    const goneStop = selectedStop ? data.stops.find((stop) => stop.id === selectedStop) : null;
    const serialAfter = changeSerialRef.current + 1;
    const endingHere = goneStop ? data.routes.filter((route) => route.a === goneStop.id || route.b === goneStop.id).length : 0;
    if (goneStop && stopTicketCount) toast(`${goneStop.name} is deleted, with ${endingHere ? `${plural(endingHere, "route")} that ended there and ` : ""}${plural(stopTicketCount, "ticket")} that named it.`, { duration: 15000, action: { label: "Undo", onClick: () => undoIfUnchanged(serialAfter) } });
    change((draft) => {
      if (imageSelected) draft.backgroundImage = undefined;
      if (selectedNote) draft.notes = draft.notes.filter((note) => note.id !== selectedNote);
      if (selectedBackground) draft.background = draft.background.filter((shape) => shape.id !== selectedBackground);
      if (selectedRoute) draft.routes = draft.routes.filter((route) => route.id !== selectedRoute);
      if (selectedStop) { draft.stops = draft.stops.filter((stop) => stop.id !== selectedStop); draft.routes = draft.routes.filter((route) => route.a !== selectedStop && route.b !== selectedStop); draft.tickets = draft.tickets.filter((ticket) => ticket.a !== selectedStop && ticket.b !== selectedStop); }
      return draft;
    });
    if (selectedBackground && selectedBackground === drawingId) { setDrawingId(null); setActivePoint(null); freshDrawingRef.current = null; }
    clearSelection(); setDanger(null);
  };
  // The Delete key: what is selected goes at once, with a word on screen and Undo; true if something was selected.
  const deleteByKey = () => {
    if (dragging()) return false;
    const what = selectedStop ? "stop" : selectedRoute ? "route" : selectedBackground ? "shape" : selectedNote ? "note" : imageSelected ? "image" : null;
    if (!what) return false;
    const serialAfter = changeSerialRef.current + 1;
    const withTickets = Boolean(selectedStop && stopTicketCount);
    const goneRoutes = selectedStop ? data.routes.filter((route) => route.a === selectedStop || route.b === selectedStop).length : 0;
    const goneName = selectedStop ? data.stops.find((stop) => stop.id === selectedStop)?.name : undefined;
    deleteSelected();
    if (!withTickets) toast(selectedStop ? `${goneName ?? "The stop"} is deleted${goneRoutes ? `, with ${plural(goneRoutes, "route")} that ended there` : ""}.` : `The ${what} is deleted.`, { duration: 8000, action: { label: "Undo", onClick: () => undoIfUnchanged(serialAfter) } });
    return true;
  };
  useEffect(() => { deleteByKeyRef.current = deleteByKey; });
  const toggleLocomotiveSlot = (routeId: string, index: number) => {
    change((draft) => {
      const route = draft.routes.find((item) => item.id === routeId);
      if (!route) return draft;
      const slots = new Set(route.locomotiveSlots ?? []);
      if (slots.has(index)) slots.delete(index); else slots.add(index);
      route.locomotiveSlots = [...slots].sort((a, b) => a - b);
      return draft;
    });
  };

  // A classic double route: a second line between the same two stops, in a colour that pair does
  // not use yet. Both lines are drawn side by side automatically by parallelPoints.
  // Bending one line of a double route normally has to move the other with it, or the two stop
  // being parallel the moment you shape them. Unticking the link is how you split them up.
  const bendTargets = (draft: MapData, routeId: string) => {
    const route = draft.routes.find((item) => item.id === routeId);
    if (!route) return [];
    if (!linkParallel) return [route];
    return draft.routes.filter((item) => samePair(item, route));
  };
  const straightenRoute = (routeId: string) => change((draft) => { for (const route of bendTargets(draft, routeId)) route.points = undefined; return draft; });
  const applyRouteCurve = (routeId: string, curved: boolean) => change((draft) => { for (const route of bendTargets(draft, routeId)) route.curved = curved ? undefined : false; return draft; });
  const tidyLabels = () => {
    const { placed, unresolved, locked } = autoPlaceLabels(data);
    const lockedNote = locked.length ? ` ${locked.length} locked name${locked.length === 1 ? " was" : "s were"} left as ${locked.length === 1 ? "it is" : "they are"}: ${locked.map((id) => stopById(data, id)?.name).filter(Boolean).slice(0, 4).join(", ")}.` : "";
    if (!placed.size && !unresolved.length) { toast.success(locked.length ? `Nothing else to move.${lockedNote}` : "Every stop name is already clear of the routes."); return; }
    if (placed.size) change((draft) => { for (const stop of draft.stops) { const angle = placed.get(stop.id); if (angle !== undefined) stop.labelAngle = angle; } return draft; });
    const onRoute = coveredNames.length;
    const moved = `Moved ${placed.size} name${placed.size === 1 ? "" : "s"}, clear of the routes and of each other${placed.size > onRoute ? ` (${onRoute} sat on a route; the others moved to make room)` : ""}`;
    if (unresolved.length) {
      const names = unresolved.map((id) => stopById(data, id)?.name).filter(Boolean);
      toast.warning(`${moved}. ${unresolved.length} could not be placed: ${names.slice(0, 4).join(", ")}${names.length > 4 ? ` and ${names.length - 4} more` : ""}. Move the stop, bend the route away, or set those by hand.`);
    } else toast.success(`${moved}.${lockedNote}`);
  };
  const lockAllStops = (locked: boolean) => change((draft) => { for (const stop of draft.stops) stop.locked = locked || undefined; return draft; });
  const lockAllNames = (locked: boolean) => change((draft) => { for (const stop of draft.stops) stop.labelLocked = locked || undefined; return draft; });
  const insertRouteBend = (routeId: string, index: number, point: Point) => change((draft) => { for (const route of bendTargets(draft, routeId)) { const points = [...(route.points ?? [])]; points.splice(index, 0, { ...point }); route.points = points; } return draft; });
  const removeRouteBend = (routeId: string, index: number) => change((draft) => { for (const route of bendTargets(draft, routeId)) { if (!route.points) continue; const points = route.points.filter((_, item) => item !== index); route.points = points.length ? points : undefined; } return draft; });
  const fewerWagons = () => { if (chipRoute && chipRoute.length > 1) setLengthOf(chipRoute.id, chipRoute.length - 1); };
  const moreWagons = () => { if (chipRoute) setLengthOf(chipRoute.id, chipRoute.length + 1); };
  const addSuggestedRoute = (suggestion: RouteSuggestion) => change((draft) => { draft.routes.push({ id: `r-${Date.now()}`, a: suggestion.a, b: suggestion.b, length: suggestion.suggestedLength, type: routeType, color: suggestion.suggestedColor }); return draft; });
  const openStyles = (target: StyleTarget) => { setStyleTarget(target); setShowStyles(true); };
  // The number for this print or export: the same if nothing changed since the last one, the next if
  // it did. Written straight to the map, outside the undo history.
  const issue = (by: VersionBy, base: MapData = data) => { const result = issueVersion(base, by, new Date()); if (result.data !== data) setData(result.data); return result; };
  const download = (blob: Blob, filenameBase: string, extension: string) => { const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = `${fileNameBase(filenameBase)}-${formatTimestamp()}.${extension}`; link.click(); URL.revokeObjectURL(url); };
  const downloadJson = (payload: unknown, filenameBase: string) => download(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }), filenameBase, "json");
  // A template keeps its plain name, with no time stamp: it is a form to fill in, not a copy of this map.
  const downloadTemplates = () => { const url = URL.createObjectURL(new Blob([templatesZip() as BlobPart], { type: "application/zip" })); const link = document.createElement("a"); link.href = url; link.download = "spreadsheet-templates.zip"; link.click(); URL.revokeObjectURL(url); toast.success("Saved spreadsheet-templates.zip: a template for stops, routes and tickets, and the guide to every column."); };
  const downloadCsv = (text: string, filenameBase: string) => download(new Blob([text], { type: "text/csv;charset=utf-8" }), filenameBase, "csv");
  const saveImage = (blob: Blob) => { setMakingImage(false); const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = `${fileNameBase(`${data.name}${data.mapVersion ? ` v${data.mapVersion.number}` : ""}`)}-${formatTimestamp()}.png`; document.body.append(link); link.click(); link.remove(); URL.revokeObjectURL(url); };
  const exportMap = () => { const { data: d, number } = issue("export"); downloadJson(writeMapFile("map", mapPayload(d), d), `${d.name} v${number}`); setReminder((r) => exported(r, new Date())); setClock(new Date()); };
  const exportBackground = () => { const { number } = issue("export"); downloadJson(writeMapFile("background", { format: data.format, ...(data.panelMm ? { panelMm: data.panelMm } : {}), ...(data.orientation === "portrait" ? { orientation: "portrait" } : {}), background: data.background, backgroundImage: data.backgroundImage }, data), `${data.name} v${number} background`); };
  const exportNetwork = () => { const { number } = issue("export"); downloadJson(writeMapFile("network", networkPayload(data), data), `${data.name} v${number} network`); };
  const exportTickets = (scope: "set" | "all") => { const { number } = issue("export"); const ids = scope === "all" ? data.ticketSets.map((set) => set.id) : [activeTicketSet.id]; downloadJson(writeMapFile("tickets", buildTicketFile(data, ids), data), `${data.name} v${number} ${scope === "all" ? "tickets" : activeTicketSet.label}`); };
  const exportTicketsCsv = (scope: "set" | "all") => { const { number } = issue("export"); downloadCsv(ticketsCsv(data, scope === "all" ? data.ticketSets.map((set) => set.id) : [activeTicketSet.id]), `${data.name} v${number} ${scope === "all" ? "tickets" : activeTicketSet.label}`); };
  // For ttr-map-generator, the open source tool later in the production chain: one zip with its text files,
  // the positions and a script that makes its own graph file of them (docs/TTR-MAP-GENERATOR.md).
  const exportGenerator = () => { const { number } = issue("export"); download(new Blob([generatorZip(data) as BlobPart], { type: "application/zip" }), `${data.name} v${number} ttr-map-generator`, "zip"); toast.success("A zip for ttr-map-generator is saved.", { description: generatorFiles(data).notes.join(" ") }); };
  const exportCsv = (text: (d: MapData) => string, what: string) => { const { number } = issue("export"); downloadCsv(text(data), `${data.name} v${number} ${what}`); };
  const printRules = () => { issue("print"); setPrintScope("rules"); setPrintRequest((count) => count + 1); };
  const printTickets = () => { setShowTickets(false); issue("print"); setPrintScope("deck"); setPrintRequest((count) => count + 1); };
  // The board's print run: the playtest box is put on the map first if asked for and not there yet (an
  // ordinary change, so it can be undone or moved), then the run gets its number.
  const printRun = () => {
    setShowPrint(false);
    let next = data;
    if (printPartsNow.board && printParts.playtest && !data.notes.some((note) => note.kind === "playtest")) {
      next = { ...cloneMap(data), notes: [...data.notes, playtestNote(data)] };
      noteChange();
      setPast((history) => [...history, cloneForHistory(data)].slice(-HISTORY_LIMIT)); setFuture([]); setSaved(false);
    }
    const result = issueVersion(next, "print", new Date());
    if (result.data !== data) setData(result.data);
    setPrintRequest((count) => count + 1);
  };
  // A map opened from a file: it is safe in that file, so counting changes starts again; and it is another map, so the last export was not its own.
  const applyMapImport = (incoming: MapData) => {
    resetZoom();
    change(() => incoming);
    setTurnOffer(null); turnOfferRef.current = null;
    setReminder(forNewMap);
    clearSelection(); setDanger(null); setPendingImport(null);
  };
  // What is selected on the map while a panel holds the column in place of its Properties: named, so the person is not left looking for them.
  const behindPanel = selectedStop ? data.stops.find((stop) => stop.id === selectedStop)?.name : selectedRoute ? (() => { const route = data.routes.find((item) => item.id === selectedRoute); return route ? `${stopById(data, route.a)?.name ?? "a stop"} – ${stopById(data, route.b)?.name ?? "a stop"}` : undefined; })() : selectedBackground ? `the shape ${data.background.find((shape) => shape.id === selectedBackground)?.label || ""}`.trim() : selectedNote ? "the note" : imageSelected ? "the background image" : undefined;
  const startOver = () => { setTurnOffer(null); turnOfferRef.current = null; resetZoom(); change(() => withClosedNotes(cloneMap(emptyMap))); setReminder(forNewMap); clearSelection(); setDanger(null); };
  const applyBackgroundImport = (background: BackgroundShape[], backgroundImage?: BackgroundImage) => { change((draft) => ({ ...draft, background, backgroundImage })); clearSelection(); setDanger(null); setPendingImport(null); };
  const applyNetworkImport = (stops: Stop[], routes: Route[], lineStyles: LineStyle[], routeTypeStyles: RouteTypeStyle[], stopTypeStyles: StopTypeStyle[], wagonStyles: WagonStyle[], tickets: Ticket[]) => {
    change((draft) => {
      // Styles the file brought are added where this map has none by that id, so an imported
      // network keeps its junctions and tunnels without overwriting styles already set up here.
      const mergeStyles = <T extends { id: string }>(mine: T[], theirs: T[]) => [...mine, ...theirs.filter((style) => !mine.some((item) => item.id === style.id))];
      const next = { ...draft, stops, routes, lineStyles, routeTypeStyles,
        stopTypeStyles: mergeStyles(draft.stopTypeStyles, stopTypeStyles),
        wagonStyles: mergeStyles(draft.wagonStyles ?? [], wagonStyles) };
      // Tickets that came with the network go into the deck being worked on, under ids of their own: the file
      // carries every deck's tickets with the ids they have here, and two tickets must never share one.
      if (tickets.length) next.tickets = [...draft.tickets.filter((ticket) => (ticket.set ?? draft.ticketSets[0].id) !== activeTicketSet.id), ...ticketsOnTheMap(tickets, stops).map((ticket, index) => ({ ...ticket, id: `t-${Date.now()}-${index}`, set: activeTicketSet.id }))];
      return next;
    });
    clearSelection(); setDanger(null); setPendingImport(null);
    // A map file's network takes the place of an offer made for a spreadsheet import, as another spreadsheet import does.
    setTurnOffer(null); turnOfferRef.current = null;
    if (tickets.length) toast.success(`${plural(tickets.length, "ticket")} came with the network and went into ${activeTicketSet.label}.`);
    // The tickets of the decks that stay may name stops that are gone or now mean something else: ask.
    askAboutTickets(stops, data.tickets.filter((ticket) => (ticket.set ?? data.ticketSets[0].id) !== activeTicketSet.id || !tickets.length));
  };
  // The tickets whose two stops are both among `stops`.
  const ticketsOnTheMap = (list: Ticket[], stops: Stop[]) => { const ids = new Set(stops.map((stop) => stop.id)); return list.filter((ticket) => ids.has(ticket.a) && ids.has(ticket.b)); };
  // After an import that replaced the stops: the tickets that stay, and which of their stops have gone or
  // changed meaning, put to the person (RebindTicketsDialog). Nothing is asked when all is as it was.
  const askAboutTickets = (stops: Stop[], kept: Ticket[]) => {
    const groups = planRebind(data.stops, stops, kept);
    if (!groups.length) { setRebind(null); return; }
    setRebind({ groups, ticketIds: new Set(kept.map((ticket) => ticket.id)), stopKey: stopKeyOf(stops), choices: new Map(groups.map((group) => [group.oldId, group.suggested])) });
  };
  const applyRebindChoices = (choices: Map<string, string | null>) => {
    if (!rebind) return;
    const result = applyRebind(data.tickets.filter((ticket) => rebind.ticketIds.has(ticket.id)), choices);
    const after = new Map(result.tickets.map((ticket) => [ticket.id, ticket]));
    // Not a history step of its own: Undo then takes the whole import back, not just the question's answer, so
    // no state is left with tickets naming stops that are gone.
    setData((previous) => ({ ...previous, tickets: previous.tickets.flatMap((ticket) => (rebind.ticketIds.has(ticket.id) ? (after.has(ticket.id) ? [after.get(ticket.id)!] : []) : [ticket])) }));
    setSaved(false);
    setRebind(null);
    const expected = changeSerialRef.current;
    toast.success(`${result.moved} ticket${result.moved === 1 ? "" : "s"} moved to other stops, ${result.removed} removed.`, { action: { label: "Undo the import", onClick: () => undoIfUnchanged(expected) } });
  };
  // Spreadsheets: stops and routes replace the network, tickets always arrive as new decks.
  // The board turned for the stops just imported: stood up or laid down, with the stops and bends read for that board as the files say. One step of Undo.
  const acceptTurn = (offer: NonNullable<ReturnType<typeof orientationOffer>> & { base: CsvImport }) => {
    // Only over the map the import made: its stops, by id and in order, are the ones the offer was read for; anything else is left as it is.
    if (!madeByImport(data, offer.base)) { setTurnOffer(null); toast.warning("The map has changed since the import, so the board was not turned."); return; }
    change((draft) => {
      // Only the board turns: the background, its picture and the notes stay as they are, north up like the stops (the review of 1.9.0: turning them
      // with the board left a picture of the land on its side). A note is kept on the board.
      const turned: MapData = { ...draft };
      if (offer.to === "portrait") turned.orientation = "portrait"; else delete turned.orientation;
      const board = boardOf(turned);
      turned.notes = draft.notes.map((note) => keepNoteOnBoard(note, board));
      const read = offer.result;
      turned.stops = draft.stops.map((stop, index) => { const there = read.stops[index]; return there && there.name === stop.name ? { ...stop, x: there.x, y: there.y } : stop; });
      turned.routes = draft.routes.map((route, index) => { const there = read.routes[index]; if (!there || there.length !== route.length) return route; const { points: _points, ...rest } = route; void _points; return there.points ? { ...rest, points: there.points } : rest; });
      // Names that end up on a route are moved clear in the same step, as turning the board in Settings does.
      return tidyNames({ ...turned, stops: turned.stops.map(({ labelAngle: _angle, ...stop }) => { void _angle; return stop; }) }).data;
    });
    setDraftPoints([]); clearSelection();
    setTurnOffer(null);
  };
  const applyCsvImport = (result: CsvImport) => {
    // The offer belongs to the import it was made for: one read while another was open is not offered for the other.
    // Any import that is made takes the place of an offer made for another (Codex on 1.9.0: one shown could outlive a later import and turn it).
    const offer = turnOfferRef.current; turnOfferRef.current = null;
    setTurnOffer(offer && offer.base === result && result.network ? offer : null);
    change((draft) => ({ ...draft, ...(result.network ? { stops: result.stops, routes: result.routes } : {}), ticketSets: [...draft.ticketSets, ...result.sets], tickets: [...draft.tickets, ...result.tickets] }));
    if (result.network) clearSelection();
    if (result.network) askAboutTickets(result.stops, data.tickets);
    setDanger(null); setPendingImport(null);
    if (result.sets.length) { setTicketSetId(result.sets[0].id); if (!result.network) openTickets(); }
    // Said as what the files held: stops alone keep the map's routes, routes alone keep its stops.
    const ticketsToo = result.tickets.length ? ` and ${plural(result.tickets.length, "ticket")}` : "";
    const read = result.part === "stops" ? `${plural(result.stops.length, "stop")}${ticketsToo}, keeping ${plural(result.keptRoutes, "route")} of the map between them`
      : result.part === "routes" ? `${plural(result.routes.length, "route")}${ticketsToo}, keeping the map's stops`
      : [result.network && plural(result.stops.length, "stop"), result.network && plural(result.routes.length, "route"), result.tickets.length && plural(result.tickets.length, "ticket")].filter(Boolean).join(", ");
    const said = result.warnings.join(" ");
    if (result.warnings.length) toast.warning(`Imported ${read}. ${said}`, { duration: 12000 }); else toast.success(`Imported ${read}.`);
  };
  // Import → Open files…: each file is told by its type or name. One kind at a time: a map file, spreadsheets (several together), or a picture.
  const openFiles = async (list: FileList | null) => {
    const files = [...(list ?? [])];
    if (!files.length) return;
    // By the name's ending first, as a person names a file: a picture, a map file (.json), a spreadsheet (.csv, .tsv: always one, even if its
    // header starts with a brace; Codex on 1.9.0). Only a file with another ending or none is told by its type, then by what it starts with.
    const kindOf = async (file: File) => {
      if (/\.(png|jpe?g|webp)$/i.test(file.name)) return "picture";
      if (/\.json$/i.test(file.name)) return "map";
      if (/\.(csv|tsv)$/i.test(file.name)) return "sheet";
      if (file.type.startsWith("image/")) return "picture";
      if (file.type === "application/json") return "map";
      // A spreadsheet's own type wins over what it starts with (Codex on 1.9.0: places.txt of type text/csv with a brace in its header).
      if (/^text\/(csv|tab-separated-values)$/i.test(file.type)) return "sheet";
      const head = (await file.slice(0, 65536).text()).replace(/^\uFEFF/, "").trimStart();
      return head.startsWith("{") ? "map" : "sheet";
    };
    const kinds = new Set(await Promise.all(files.map(kindOf)));
    if (kinds.size > 1) { toast.error("Choose one kind of file at a time: a map file, spreadsheets, or a background picture."); return; }
    const kind = [...kinds][0];
    if (kind !== "sheet" && files.length > 1) { toast.error(kind === "map" ? "Choose one map file at a time." : "Choose one picture at a time."); return; }
    if (showGuide) dismissGuide();
    ticketsOnlyRef.current = false;
    if (kind === "sheet") await importCsv(files);
    else if (kind === "map") importMap(files[0]);
    else {
      // A picture told by its name may come with no type (Codex on 1.9.0): it is given the type its ending says.
      const file = files[0];
      const typed = file.type.startsWith("image/") ? file : new File([file], file.name, { type: /\.png$/i.test(file.name) ? "image/png" : /\.webp$/i.test(file.name) ? "image/webp" : "image/jpeg" });
      await importBackgroundImage(typed);
    }
  };
  const importCsv = async (list: FileList | File[] | null) => {
    if (!list?.length) return;
    const files = await Promise.all([...list].map(async (file) => ({ name: file.name, ...decodeCsvFile(new Uint8Array(await file.arrayBuffer())) })));
    const result = readCsvImport(files, data);
    // Asked once the import is made: would the board turned the other way give the stops clearly more room (the owner, 2026-11-24)?
    const offerFor = orientationOffer(files, data, result);
    turnOfferRef.current = offerFor ? { ...offerFor, base: result } : null;
    // Nothing read of what the files hold is nothing to import: a route file with no route in it does not clear the map's routes (Codex on 1.9.0).
    const readNothing = !result.tickets.length && (result.part === "routes" ? !result.routes.length : result.part === "stops" ? !result.stops.length : result.part === "both" ? !result.stops.length && !result.routes.length : true);
    if (readNothing) { toast.error(result.warnings.join(" ") || "Nothing in those files could be read."); return; }
    // Asked first when the import replaces something the map has: stops alone replace the stops, routes alone the routes, both the network.
    const replaces = result.part === "stops" ? data.stops.length > 0 : result.part === "routes" ? data.routes.length > 0 : data.stops.length > 0 || data.routes.length > 0;
    if (result.network && replaces) { setPendingImport({ kind: "csv", result }); setDanger("import-csv"); }
    else applyCsvImport(result);
  };
  const applyImageImport = (image: BackgroundImage) => { change((draft) => ({ ...draft, backgroundImage: image })); chooseImage(); setDanger(null); setPendingImport(null); };
  const importMap = (file?: File, ticketsOnly = false) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = readMapFile(JSON.parse(String(reader.result)));
        const raw = parsed.payload as Record<string, never>;
        // A file from a newer editor opens, but may hold things this one does not know: say so, and what to do.
        if (newerEditor(parsed.app?.version)) toast.warning(`This file was written by a newer version of the editor (${parsed.app?.version}; this one is ${APP_VERSION}). Some of what it holds may be missing or changed here. Reload the page to get the newest version.`, { duration: 20000 });
        if (parsed.kind === "background" && !ticketsOnly) {
          const { background, backgroundImage, pictureLeftOut } = normalizeBackgroundFile(raw, format);
          if (pictureLeftOut) toast.warning("The picture in this background file was left out: its data is not a picture the editor can show. The shapes are taken in.", { duration: 20000 });
          if (data.background.length || data.backgroundImage) { setPendingImport({ kind: "background", background, backgroundImage }); setDanger("import-background"); }
          else applyBackgroundImport(background, backgroundImage);
          return;
        }
        if (parsed.kind === "tickets" || ticketsOnly) {
          // Tickets only: a whole map file or a network file gives its decks and tickets, matched to this map's stops
          // by id and then by name; its stops, routes and everything else are left where they are.
          let fromFile: unknown = raw;
          if (parsed.kind !== "tickets") {
            const rawStops = Array.isArray((raw as Record<string, unknown>).stops) ? ((raw as Record<string, unknown>).stops as { id?: string; name?: string }[]) : [];
            const nameOf = new Map(rawStops.map((stop) => [stop?.id, stop?.name]));
            const rawTickets = Array.isArray((raw as Record<string, unknown>).tickets) ? ((raw as Record<string, unknown>).tickets as { a?: string; b?: string }[]) : [];
            if (!rawTickets.length) { toast.error("That file has no tickets in it."); return; }
            fromFile = { kind: "tickets", map: "", sets: (raw as Record<string, unknown>).ticketSets, tickets: rawTickets.map((ticket) => ({ ...ticket, aName: nameOf.get(ticket?.a), bName: nameOf.get(ticket?.b) })) };
          }
          const { sets, tickets, dropped } = normalizeTicketFile(fromFile, data);
          if (!tickets.length) { toast.error(dropped ? `None of the ${dropped} tickets in the file match a stop in this map.` : "That ticket file is empty."); return; }
          change((draft) => ({ ...draft, ticketSets: [...draft.ticketSets, ...sets], tickets: [...draft.tickets, ...tickets] }));
          setTicketSetId(sets[0].id);
          openTickets();
          toast.success(`${!ticketsOnly && parsed.kind === "tickets" ? "That file holds tickets only, so the map is as it was and the tickets came as decks. " : ""}${tickets.length} ticket${tickets.length === 1 ? "" : "s"} imported as ${sets.map((set) => set.label).join(", ")}.${dropped ? ` ${dropped} skipped: no matching stop.` : ""}`);
          return;
        }
        if (parsed.kind === "network") {
          const { stops, routes, lineStyles, routeTypeStyles, stopTypeStyles, wagonStyles, tickets } = normalizeNetworkFile(raw, format);
          if (data.stops.length || data.routes.length) { setPendingImport({ kind: "network", stops, routes, lineStyles, routeTypeStyles, stopTypeStyles, wagonStyles, tickets }); setDanger("import-network"); }
          else applyNetworkImport(stops, routes, lineStyles, routeTypeStyles, stopTypeStyles, wagonStyles, tickets);
          return;
        }
        const { map: repaired, repairs } = repairMap(raw);
        // Notes the editor ships and the person folded stay folded; those whose text is newer than the editor that wrote the file are open.
        const incoming = reopenedByUpgrade(withClosedNotes(repaired), parsed.app?.version);
        // Damaged parts are left out and said, so nothing goes missing without a word.
        if (repairs.length) toast.warning(`The map opened, but not all of it could be used. ${repairs.join(" ")}`, { duration: 20000 });
        // An older copy of this same map would hand out numbers already on paper: say so, and suggest a name.
        const older = olderCopyWarning(data, incoming);
        if (older) toast.warning(older, { duration: 20000 });
        if (hasContent) { setPendingImport({ kind: "map", map: incoming }); setDanger("import-map"); return; }
        applyMapImport(incoming);
      } catch (error) {
        // A file from a newer build says so in its own words; anything else is simply not ours.
        // A file from a newer build, or one that holds no map, says so in its own words; a file that is
        // not JSON at all is simply not ours.
        toast.error(error instanceof Error && /newer version|not a map/i.test(error.message) ? error.message : "The file could not be read as a map project: it is not a map file, or it is damaged.");
      }
    };
    reader.readAsText(file);
  };
  const importBackgroundImage = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) { window.alert("Please choose a PNG, JPEG or WebP image."); return; }
    if (file.size > MAX_IMAGE_WARN_BYTES) toast.warning(`This image is about ${(file.size / (1024 * 1024)).toFixed(1)} MB. The saved map file will be large.`);
    try {
      const { dataUrl, naturalWidth, naturalHeight } = await readBackgroundImage(file);
      const scale = Math.min((format.width * 0.9) / naturalWidth, (format.height * 0.9) / naturalHeight, 1);
      const width = naturalWidth * scale;
      const height = naturalHeight * scale;
      const image: BackgroundImage = { dataUrl, naturalWidth, naturalHeight, x: (format.width - width) / 2, y: (format.height - height) / 2, width, height, rotation: 0, opacity: 1, crop: { top: 0, right: 0, bottom: 0, left: 0 } };
      if (data.backgroundImage) { setPendingImport({ kind: "image", image }); setDanger("import-image"); }
      else applyImageImport(image);
    } catch { window.alert("The image could not be read."); }
  };
  // Standing a board up or laying it down turns everything on it a quarter turn, as one undoable step.
  const changeOrientation = (next: Orientation) => {
    if (next === format.orientation) return;
    // The names that end up on a route after the turn are moved clear in the same step, as the button does; Undo takes both back.
    const turned = turnAndTidy(data, next);
    change(() => turned.data);
    setDraftPoints([]);
    clearSelection();
    if (turned.moved) toast.success(`Turned the board, and moved ${turned.moved} name${turned.moved === 1 ? "" : "s"} clear of the routes.`);
    if (turned.unresolved.length) toast.warning(`${turned.unresolved.length} name${turned.unresolved.length === 1 ? " is" : "s are"} still on a route after the turn: ${turned.unresolved.map((id) => stopById(data, id)?.name).filter(Boolean).slice(0, 4).join(", ")}${turned.unresolved.length > 4 ? ` and ${turned.unresolved.length - 4} more` : ""}. Use Move names clear, or move the stop or bend the route.`);
  };
  // A board from the list in Settings, or the odd one from Custom size: one step, and what is on the map moves with it.
  // A board that turns the map (standing instead of lying, or the other way) moves the names that end up on a route clear of it in the same step, as turning the board does; Undo takes both back.
  const changeBoard = (make: (draft: MapData) => MapData) => {
    const next = make(cloneMap(data));
    const turned = orientationOf(next) !== orientationOf(data);
    const tidied = turned ? tidyNames(next) : { data: next, moved: 0, unresolved: [] as string[] };
    change(() => tidied.data); setDraftPoints([]); clearSelection();
    if (tidied.moved) toast.success(`Moved ${tidied.moved} name${tidied.moved === 1 ? "" : "s"} clear of the routes after the board was turned.`);
    if (tidied.unresolved.length) toast.warning(`${tidied.unresolved.length} name${tidied.unresolved.length === 1 ? " is" : "s are"} still on a route: ${tidied.unresolved.map((id) => stopById(next, id)?.name).filter(Boolean).slice(0, 4).join(", ")}. Move the stop or bend the route.`);
  };
  const choosePreset = (id: string) => {
    const game = gameForPreset(data, id);
    changeBoard((draft) => applyBoardPreset(draft, id));
    // The board brings its game with it; say so, so the numbers in Settings are not a surprise.
    if (game) toast.info(`The game follows the board: ${game.wagonsPerPlayer} wagons a player${game.players ? `, ${game.players.min} to ${game.players.max} players` : ", the standard table"}, ${game.startingTickets} tickets dealt and at least ${game.keptTickets} kept. You can change it in Settings.`);
  };
  const applyBoardChoice = (choice: BoardChoice) => { changeBoard((draft) => applyBoard(draft, choice)); };

  // Help on hover waits a moment, and each one waits afresh: the pointer passing over the tools on its
  // way somewhere opens nothing, and resting on one opens its help.
  const saveState = <span className={cn("save-state", isDue(reminder) && "needs-export")}>{isDue(reminder) ? <AlertTriangle /> : <Check />}{saved ? `Saved in this browser · ${exportAge(reminder.lastExport, clock)}` : "Saving…"}</span>;
  // The facts of the map: over the map's top edge on a wide screen, in a row of their own under the header on a phone.
  const statusChips = <MapFacts data={data} format={format} version={versionNow} ticketCount={ticketCount} ticketCountLabel={ticketCountLabel} setLabel={activeTicketSet.label} />;
  return <TooltipProvider delayDuration={700} skipDelayDuration={0} disableHoverableContent><main className="app-shell">
    <header className="topbar">
      <div className="brand"><RouteLogo className="brand-mark" /><div><p>Ticket to Ride</p><h1>Map prototypes – Print and draw</h1></div></div>
      <div className="map-title"><Label htmlFor="map-name" className="sr-only">Map name</Label><Input id="map-name" value={data.name} onChange={(event) => change((draft) => ({ ...draft, name: event.target.value }), "map-name")} />{!phone && saveState}{phone && <>
        <Button variant="ghost" size="icon" aria-label="Undo" title="Undo" disabled={!past.length} onClick={undo}><Undo2 /></Button>
        <Button variant="ghost" size="icon" aria-label="Redo" title="Redo" disabled={!future.length} onClick={redo}><Redo2 /></Button>
        <Button ref={menuButtonRef} id="phone-menu" variant={menuOpen ? "default" : "outline"} size="icon" aria-label="Menu: Help, Import, Print, Export" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}><MenuIcon /></Button></>}</div>
      <div className={cn("header-actions", menuOpen && "open")} onClick={(event) => { if (phone && (event.target as HTMLElement).closest("button") && !(event.target as HTMLElement).closest("[aria-haspopup=\"menu\"]")) setMenuOpen(false); }}><DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size="sm"><CircleHelp />Help</Button></DropdownMenuTrigger><DropdownMenuContent align="start"><DropdownMenuItem onClick={() => setShowGuide(true)}><CircleHelp />Getting started</DropdownMenuItem><DropdownMenuItem onClick={() => setShowAiGuide(true)}><Sparkles />Build a map with AI…</DropdownMenuItem><DropdownMenuItem asChild><a href="./about"><RouteLogo className="menu-logo" />About Map prototypes</a></DropdownMenuItem><DropdownMenuItem asChild><a href="./whats-new"><Sparkles />What&apos;s new</a></DropdownMenuItem><DropdownMenuItem asChild><a href={REPO_URL} target="_blank" rel="noopener noreferrer"><Code />Source code on GitHub</a></DropdownMenuItem><DropdownMenuLabel className="version-label">Version {APP_VERSION}</DropdownMenuLabel></DropdownMenuContent></DropdownMenu>{!phone && <><Button variant="ghost" size="icon" aria-label="Undo" title="Undo (Ctrl/Cmd+Z)" disabled={!past.length} onClick={undo}><Undo2 /></Button><Button variant="ghost" size="icon" aria-label="Redo" title="Redo (Ctrl/Cmd+Shift+Z)" disabled={!future.length} onClick={redo}><Redo2 /></Button></>}<DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size="sm"><Upload />Import</Button></DropdownMenuTrigger><DropdownMenuContent align="start" className="import-menu"><DropdownMenuItem onClick={() => anyFileRef.current?.click()}><Upload /><span>Open files…<small className="menu-note">A map file, spreadsheets (CSV) or a background picture</small></span></DropdownMenuItem><DropdownMenuItem onClick={() => { ticketsOnlyRef.current = true; fileRef.current?.click(); }}><TicketIcon />Tickets only, from a map file…</DropdownMenuItem><DropdownMenuItem onClick={downloadTemplates}><Download />Templates to fill in (.zip)</DropdownMenuItem><DropdownMenuItem asChild><a href={`${REPO_URL}/blob/main/docs/CSV.md`} target="_blank" rel="noopener noreferrer"><FileSpreadsheet />Spreadsheet column guide ↗</a></DropdownMenuItem><DropdownMenuSeparator /><DropdownMenuItem onClick={() => setDanger("reset")}><FilePlus />New empty map…</DropdownMenuItem></DropdownMenuContent></DropdownMenu><input ref={anyFileRef} hidden type="file" multiple accept=".json,application/json,.csv,.tsv,.txt,text/csv,text/plain,.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp" onChange={(event) => { void openFiles(event.target.files); event.target.value = ""; }} /><input ref={fileRef} hidden type="file" accept="application/json" onChange={(event) => { if (showGuide && event.target.files?.[0]) dismissGuide(); importMap(event.target.files?.[0], ticketsOnlyRef.current); ticketsOnlyRef.current = false; event.target.value = ""; }} /><input ref={imageFileRef} hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => { importBackgroundImage(event.target.files?.[0]); event.target.value = ""; }} /><Button variant="outline" size="sm" onClick={() => setShowPrint(true)}><Printer />Print map</Button><DropdownMenu><DropdownMenuTrigger asChild><Button size="sm"><Download />Export</Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onClick={exportMap}><Download />Full map</DropdownMenuItem><DropdownMenuItem onClick={() => { issue("image"); setMakingImage(true); }}><ImageIcon />Map as image (PNG)</DropdownMenuItem><DropdownMenuItem onClick={exportBackground}><Layers3 />Background only</DropdownMenuItem><DropdownMenuItem onClick={exportNetwork}><Link2 />Network only</DropdownMenuItem><DropdownMenuItem onClick={() => exportTickets("all")}><TicketIcon />Tickets only</DropdownMenuItem><DropdownMenuSub><DropdownMenuSubTrigger><FileSpreadsheet />Spreadsheet (CSV)</DropdownMenuSubTrigger><DropdownMenuSubContent><DropdownMenuItem onClick={() => exportTicketsCsv("all")}><TicketIcon />Tickets</DropdownMenuItem><DropdownMenuItem onClick={() => exportCsv(routesCsv, "routes")}><RouteIcon />Routes</DropdownMenuItem><DropdownMenuItem onClick={() => exportCsv(stopsCsv, "stops")}><MapPin />Stops</DropdownMenuItem><DropdownMenuItem onClick={() => exportCsv(distancesCsv, "distances")}><Grid3x3 />Distances between stops</DropdownMenuItem><DropdownMenuSeparator /><DropdownMenuItem onClick={downloadTemplates}><FileArchive />Templates to fill in (.zip)</DropdownMenuItem></DropdownMenuSubContent></DropdownMenuSub><DropdownMenuItem onClick={exportGenerator}><FileArchive />For ttr-map-generator (zip)</DropdownMenuItem></DropdownMenuContent></DropdownMenu></div>
    </header>
    <div className={cn("workspace", widePanel && "showing-balance")} style={{ "--right-width": `${rightWidth}px`, "--map-ratio": format.width / format.height } as React.CSSProperties}>
      {widePanel && <div className="column-resizer" role="separator" aria-orientation="vertical" aria-label="Resize the right column" aria-valuenow={rightWidth} aria-valuemin={RIGHT_WIDTH_MIN} aria-valuemax={RIGHT_WIDTH_MAX} tabIndex={0} title="Drag to resize, double-click to reset"
        onPointerDown={(event) => { event.preventDefault(); const startX = event.clientX, startWidth = rightWidth; const el = event.currentTarget; el.setPointerCapture(event.pointerId); const move = (e: PointerEvent) => resizeRight(startWidth + startX - e.clientX); const done = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", done); el.removeEventListener("pointercancel", done); }; el.addEventListener("pointermove", move); el.addEventListener("pointerup", done); el.addEventListener("pointercancel", done); }}
        onDoubleClick={resetRight}
        onKeyDown={(event) => { if (event.key === "ArrowLeft") { event.preventDefault(); resizeRight(rightWidth + 24); } else if (event.key === "ArrowRight") { event.preventDefault(); resizeRight(rightWidth - 24); } }} />}
      <aside ref={toolsSheetRef} tabIndex={-1} aria-label="Tools" className={cn("tools-panel panel", phoneSheet === "tools" && "phone-open")}>
        <div className="phone-sheet-bar"><Button type="button" variant="ghost" size="icon" className="phone-sheet-close" aria-label="Close the tools" onClick={closePhoneSheet}><X /></Button></div>
        <div className="panel-heading"><span>Tools</span><small>Work directly on the map</small></div>
        <div className="tool-row">{toolDefinitions.map((item) => <ToolButton key={item.id} active={tool === item.id} icon={item.icon} title={item.title} note={item.note} onClick={() => { selectTool(item.id); setPhoneSheet(null); }} />)}</div>
        <div className="tool-panel">
          {tool === "route" && <p className="tool-status">{routeStart ? `Start: ${stopById(data, routeStart)?.name} · now click the destination stop` : "Click two stops to connect them."}</p>}
          {tool === "ticket" && <p className="tool-status">{ticketStart ? `From ${stopById(data, ticketStart)?.name} · now click the other end` : `Click two stops to make a ticket for ${activeTicketSet.label}. ${ticketsHere.length} so far.`}</p>}
          {tool === "measure" && <p className="tool-status">{measureStart ? `From ${stopById(data, measureStart)?.name} · now click the destination stop` : measureResult ? ("unreachable" in measureResult ? `${stopById(data, measureResult.from)?.name} → ${stopById(data, measureResult.to)?.name}: no connected path` : `${stopById(data, measureResult.from)?.name} → ${stopById(data, measureResult.to)?.name}: ${measureResult.distance} wagon spaces`) : "Click two stops for the shortest path."}</p>}
          {tool === "stop" && <div className="tool-options"><div className="grid-two"><div><Label>Stop type</Label><NativeSelect value={stopType} onChange={(event) => setStopType(event.target.value as StopType)}>{data.stopTypeStyles.map((meta) => <NativeSelectOption key={meta.id} value={meta.id}>{meta.label}</NativeSelectOption>)}</NativeSelect></div><div><Label>Stop size</Label><NativeSelect value={stopSize} onChange={(event) => setStopSize(event.target.value as StopSize)}>{Object.entries(stopSizeMeta).map(([key, meta]) => <NativeSelectOption key={key} value={key}>{meta.label}</NativeSelectOption>)}</NativeSelect></div></div><div className="grid-two"><div><Label>Symbol</Label><NativeSelect value={stopSymbol} onChange={(event) => setStopSymbol(event.target.value as StopSymbol)}>{Object.entries(stopSymbolMeta).map(([key, meta]) => <NativeSelectOption key={key} value={key}>{meta.label}</NativeSelectOption>)}</NativeSelect></div>{stopSymbol === "letter" && <div><Label>Letter</Label><Input maxLength={2} value={stopLetter} onChange={(event) => setStopLetter(event.target.value)} /></div>}</div></div>}
          {tool === "route" && <div className="tool-options"><StylePicker label="Route type" value={routeType} styles={data.routeTypeStyles} placeholder="" onChange={(id) => id && setRouteType(id)} onEdit={() => openStyles({ kind: "route", id: routeType })} /><div><Label htmlFor="route-length-choice">Wagon spaces</Label><NativeSelect id="route-length-choice" aria-label="Wagon spaces for new routes" value={String(routeLength)} onChange={(event) => setRouteLength(event.target.value === "fit" ? "fit" : Number(event.target.value))}><NativeSelectOption value="fit">Fit the distance</NativeSelectOption>{[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <NativeSelectOption key={n} value={String(n)}>{n}</NativeSelectOption>)}</NativeSelect><p className="helper">Fit the distance gives 1 to 8 spaces; a line longer than 8 spaces is roomy: put a stop part of the way.</p></div><label className="checkbox-row"><input type="checkbox" checked={routeCurved} onChange={(event) => setRouteCurved(event.target.checked)} />Draw as a smooth curve</label><div><Label>Colour</Label><NativeSelect value={routeColor} onChange={(event) => setRouteColor(event.target.value)}>{Object.keys(routeColors).map((key) => <NativeSelectOption key={key} value={key}>{colorLabels[key]}</NativeSelectOption>)}</NativeSelect></div></div>}
          {tool === "background" && <div className="tool-options background-tools"><div className="image-import-row"><Label>Background image</Label><div className="image-import-buttons"><Button size="sm" variant="outline" onClick={() => imageFileRef.current?.click()}><ImageIcon />{data.backgroundImage ? "Replace image" : "Import image"}</Button>{data.backgroundImage && <Button size="sm" variant="ghost" onClick={() => { chooseImage(); setDanger("delete"); }}><Trash2 />Remove</Button>}</div></div><Label>Object</Label><NativeSelect value={backgroundType} onChange={(event) => { endDrawing(); setBackgroundType(event.target.value as BackgroundDraw); setDraftPoints([]); }}><NativeSelectOption value="area">Area</NativeSelectOption><NativeSelectOption value="line">Line</NativeSelectOption><NativeSelectOption value="label">Label</NativeSelectOption><NativeSelectOption value="rectangle">Rectangle</NativeSelectOption><NativeSelectOption value="circle">Circle</NativeSelectOption></NativeSelect>{backgroundType !== "label" && <><div className="colour-row"><label>Fill <input type="color" value={backgroundFill} onChange={(event) => setBackgroundFill(event.target.value)} disabled={backgroundType === "line"} /></label><label>Outline <input type="color" value={backgroundStroke} onChange={(event) => setBackgroundStroke(event.target.value)} /></label></div>{backgroundType === "rectangle" || backgroundType === "circle" ? <p className="helper">{backgroundType === "rectangle" ? "Drag from one corner to the opposite one." : "Drag from the middle out to the edge."} Afterwards the shape can be dragged, made larger or smaller, and its points moved.</p> : null}{backgroundType !== "rectangle" && backgroundType !== "circle" && <div className="draft-actions"><Button size="sm" disabled={!drawingId || (data.background.find((shape) => shape.id === drawingId)?.points.length ?? 0) < minimumPoints(backgroundType)} onClick={finishBackground}>Finish shape</Button><Button size="sm" variant="ghost" disabled={!drawingId} onClick={cancelDrawing}>Cancel</Button></div>}</>}<ul className="helper background-tips"><li>Click a shape to edit it, or click the map to start a new one of the kind above; <strong>Alt</strong> (<strong>Option</strong> ⌥ on a Mac) and click starts a new one on top of a shape.</li><li>While a shape is edited it is drawn larger. Each click adds a point, saved at once; Ctrl/Cmd+Z takes back the last.</li><li>Click a point to mark it: the next point goes beside it, on the side of the neighbour you click nearer. Drag a point to move it; double-click one to remove it.</li><li>Drag the shape being edited to move all of it; a click on it, without a drag, puts in a point. <strong>Shift</strong> and drag moves any shape, also when its geometry is locked.</li><li>Properties has <strong>Smaller</strong> and <strong>Larger</strong>.</li><li><strong>Esc</strong> ends the editing of the shape; <strong>Esc</strong> again goes back to Select &amp; move.</li></ul></div>}
        </div>
        {isDue(reminder) && <div className="crossing-card has-warning export-reminder" role="status">
          <div className="crossing-icon"><AlertTriangle /></div>
          <div>
            <strong>Export a copy of your map</strong>
            <p>Your map is only saved in this browser. Export a copy now and then so you don&apos;t lose it.</p>
            <div className="export-reminder-buttons">
              <Button size="sm" onClick={exportMap}><Download />Export map</Button>
              <Button size="sm" variant="ghost" onClick={() => setReminder(later)}>Later</Button>
              {isLastStep(reminder)
                ? <Button size="sm" variant="ghost" onClick={() => setReminder(stopReminding)}>Don&apos;t remind me again</Button>
                : <Button size="sm" variant="ghost" onClick={() => setReminder(lessOften)}>Remind me less often</Button>}
            </div>
          </div>
        </div>}
        {coveredNames.length > 0 && <Tooltip><TooltipTrigger asChild>
          <div className="crossing-card has-warning name-card" tabIndex={0}>
            <div className="crossing-icon"><AlertTriangle /></div>
            <div>
              <strong>{coveredNames.length} stop name{coveredNames.length === 1 ? "" : "s"} on a route</strong>
              <p>{coveredNames.slice(0, 3).map((stop) => stop.name).join(", ")}{coveredNames.length > 3 ? ` and ${coveredNames.length - 3} more` : ""}</p>
              <Button variant="outline" size="sm" onClick={tidyLabels}><Crosshair />Move {coveredNames.length} name{coveredNames.length === 1 ? "" : "s"} clear</Button>
            </div>
          </div>
        </TooltipTrigger><TooltipContent side="right" className="balance-tooltip">
          <p>A stop&apos;s name is drawn over a route line, which is hard to read in print.</p>
          <p>The button turns each name around its own stop, away from the routes and away from the other names. Stops with the fewest clear positions are placed first, and a name that already sits well is left alone.</p>
          <p>Any that cannot be placed are named afterwards, so you can move the stop, bend the route away, or set those by hand with <strong>Name on the map</strong>.</p>
        </TooltipContent></Tooltip>}
        <Tooltip><TooltipTrigger asChild>
          <div className={cn("crossing-card", crossings.length && "has-warning")} tabIndex={0} onPointerEnter={() => setCrossingHover(true)} onPointerLeave={() => setCrossingHover(false)} onFocus={() => setCrossingHover(true)} onBlur={() => setCrossingHover(false)}><div className="crossing-icon">{crossings.length ? <AlertTriangle /> : <Check />}</div><div><strong>{crossings.length ? `${crossings.length} crossing${crossings.length === 1 ? "" : "s"}` : data.routes.length < 2 ? "No routes to cross" : "No crossings"}</strong><p>{crossings.length ? "between buildable routes" : data.routes.length < 2 ? "Two routes are needed to cross" : "The route network is geometrically clean"}</p></div></div>
        </TooltipTrigger><TooltipContent side="bottom" align="start" className="balance-tooltip crossing-tooltip">
          {/* Below the card, in the left column: to the right it would cover the crossings it marks. */}
          <p><strong>Crossings</strong> are places where two buildable routes pass over each other without meeting at a stop.</p>
          <p>Aim for zero. On a printed board a crossing is ambiguous: players can&apos;t tell which line a marked wagon space belongs to, and it usually means the geometry needs a stop at the junction or a route routed around.</p>
          <p>Point at this card to see them: the crossing routes are marked on the map and every crossing is ringed.</p>
          <p>Drag a stop, or add a bend point to a selected route, to pull the lines apart. Pre-built infrastructure routes are ignored here, since those are drawn as continuous lines that nobody claims.</p>
        </TooltipContent></Tooltip>
        {data.stops.length > 0 && <Tooltip><TooltipTrigger asChild>
          {/* How the network holds together. A warning only for what the official maps never have: a stop
              with no route, or a route with one lane whose loss cuts the map in two. A dead end is described. */}
          <div className={cn("crossing-card shape-card", shapeCard.warn && "has-warning")} tabIndex={0}><div className="crossing-icon">{shapeCard.warn ? <AlertTriangle /> : shapeCard.all.length ? <CircleDot /> : <Check />}</div><div><strong>{shapeCard.title}</strong><p>{shapeCard.line}</p></div></div>
        </TooltipTrigger><TooltipContent side="right" className="balance-tooltip">
          {shapeCard.all.length > 0 && <p><strong>{shapeCard.title}:</strong> {shapeCard.all.join(", ")}</p>}
          <p>A stop with no route cannot be reached. A route with one lane whose loss cuts the map in two lets a single claim shut part of the map off; none of the {SHAPE_OFFICIAL.maps} official maps has one.</p>
          <p>A dead end, or a corner reached through one or two stops, is character rather than a fault: Edinburgh in Europe is a dead end behind a double route, and {SHAPE_OFFICIAL.mapsWithCorners} of the {SHAPE_OFFICIAL.maps} official maps have corners, such as Iberia. Map balance lists them all.</p>
          <p><strong>Hub degree</strong> is a stop&apos;s direct neighbours plus the routes touching it; across a whole map {balanceRangesFor(data).small ? "the small official maps" : "the official maps"} average {balanceRangesFor(data).ranges.hubDegree[0]}–{balanceRangesFor(data).ranges.hubDegree[1]}. This map: {avgHubDegree.toFixed(1)}.</p>
        </TooltipContent></Tooltip>}
        <Button variant="outline" size="sm" className="analyze-button" onClick={() => openStyles({ kind: "map" })}><Settings2 />Settings</Button>
        {data.stops.length > 0 && <Button variant="outline" size="sm" className="analyze-button" onClick={() => { setShowSuggestions(false); setHoveredSuggestion(null); setShowTickets(false); setShowRules(false); setShowAnalysis(true); }}><BarChart3 />Map balance</Button>}
        <Button variant="outline" size="sm" className="analyze-button" title={`Tickets · ${activeTicketSet.label}`} onClick={openTickets}><TicketIcon /><span className="button-label">Tickets</span></Button>
        <Button variant="outline" size="sm" className="analyze-button" onClick={openRules}><ScrollText />Rules</Button>
        {data.stops.length > 1 && <Button variant="outline" size="sm" className="analyze-button" onClick={() => { closeAnalysis(); setShowTickets(false); setShowRules(false); setShowSuggestions(true); }}><Lightbulb />Suggest routes</Button>}
        {(sharedNames.length > 0 || unevenDoubles.length > 0) && <div className="crossing-card has-warning" role="status"><div className="crossing-icon"><AlertTriangle /></div><div>
          {sharedNames.length > 0 && <><strong>{sharedNames.length === 1 ? "Two stops share a name" : `${sharedNames.length} names are shared`}</strong><p>{sharedNames.slice(0, 3).map((entry) => `${entry.name} (${entry.count} stops)`).join(", ")}{sharedNames.length > 3 ? ` and ${sharedNames.length - 3} more` : ""}. Tickets and rules links find the first one.</p></>}
          {unevenDoubles.length > 0 && <><strong>{plural(unevenDoubles.length, "double route")} with lanes of different lengths</strong><p>{unevenDoubles.slice(0, 3).map((entry) => `${entry.a} – ${entry.b} (${entry.lengths.join(" and ")})`).join(", ")}{unevenDoubles.length > 3 ? ` and ${unevenDoubles.length - 3} more` : ""}. In the game both lanes are as long as each other.</p></>}
        </div></div>}
        <div className="legend"><p className="eyebrow">Stop types</p>{data.stopTypeStyles.map((meta) => <button type="button" key={meta.id} className="legend-item" title={`Edit the ${meta.label} stop type`} onClick={() => openStyles({ kind: "stop", id: meta.id })}><i style={{ backgroundColor: meta.fill, borderColor: meta.stroke }} />{meta.label}</button>)}</div>
      </aside>
      {phone && <div className={cn("phone-status", statusFolded && "folded")}>
        <Button type="button" id="phone-status-toggle" variant="ghost" size="icon" aria-expanded={!statusFolded} aria-label={statusFolded ? "Show the facts about the map" : "Fold away the facts about the map"} onClick={() => foldStatus(!statusFolded)}>{statusFolded ? <ChevronDown /> : <ChevronUp />}</Button>
        {!statusFolded ? <div className="map-status" tabIndex={0} role="region" aria-label="Facts about the map">{saveState}{statusChips}</div> : <span className="phone-status-folded">Facts about the map</span>}
      </div>}
      <section ref={mapWrapRef} className="map-wrap" style={{ "--map-zoom": mapZoom } as React.CSSProperties} onPointerDownCapture={() => setPhoneSheet(null)}>
        {/* Kept in view however far the map is zoomed and moved, at the top: the facts of the map and a lit ticket. */}
        {!phone ? <div className="map-dock map-dock-top">{litTicket && <div className="highlight-chip"><TicketIcon /><span>{stopById(data, litTicket.a)?.name} → {stopById(data, litTicket.b)?.name}</span><Button variant="ghost" size="icon" aria-label="Stop showing this ticket" onClick={() => setSelectedTicket(null)}><X /></Button></div>}<div className="map-status">{statusChips}</div></div> : litTicket && <div className="highlight-chip"><TicketIcon /><span>{stopById(data, litTicket.a)?.name} → {stopById(data, litTicket.b)?.name}</span><Button variant="ghost" size="icon" aria-label="Stop showing this ticket" onClick={() => setSelectedTicket(null)}><X /></Button></div>}
        {hint && hint.atTop && <MapHint atTop title={hint.title} open={routeHintOpen} onToggle={toggleRouteHint} offsetX={routeHintX} onOffsetChange={moveRouteHint}>{hint.body}</MapHint>}
        <svg className={cn("map-canvas", format.orientation === "portrait" && "standing", `tool-${tool}`, drawingId && "is-editing", hasMarks && "has-marks", rulesPicking && "picking-rules")} style={{ aspectRatio: `${format.width} / ${format.height}` }} viewBox={`0 0 ${format.width} ${format.height}`} onPointerDown={onCanvasDown} onPointerMove={onCanvasMove} onPointerUp={stopDragging} onPointerCancel={stopDragging}>
          <MapArtwork handleScale={handleScale} data={data} tool={tool} highlightRoutes={highlightRoutes} scaleWidthMm={scaleWidthMm} selectedRoute={selectedRoute} selectedStop={selectedStop} selectedBackground={selectedBackground} imageSelected={imageSelected} selectedNote={selectedNote} bottleneckRoutes={showAnalysis ? bottleneckRoutes : undefined} pendingStop={pendingStop} pickTo={pickTo} previewRoutes={balanceRoutes ?? pinnedRoutes ?? (showCrossings ? crossingRoutes : preview?.routes)} crossingMarks={showCrossings ? crossings.map(({ at }) => at) : undefined} previewStop={balanceStop ?? pin?.stop ?? null} previewLabel={preview?.label ?? null} onStopHover={setHoveredStop} draft={{ type: backgroundType === "line" ? "line" : "area", points: draftPoints, fill: backgroundFill, stroke: backgroundStroke, dots: backgroundType !== "rectangle" && backgroundType !== "circle" }} onRoute={(id) => { setSelectedRoute(id); setSelectedStop(null); setSelectedBackground(null); setSelectedNote(null); leaveDrawTool(); }} onRouteSlot={toggleLocomotiveSlot} onRouteBendInsert={insertRouteBend} onRouteBendRemove={removeRouteBend} onStop={(id, shiftHeld) => { if (rulesPickRef.current?.stop(id)) return; chooseStop(id); if (tool === "select" && (shiftHeld || !stopById(data, id)?.locked)) { beginDrag(); dragStopRef.current = id; } }} onWaypoint={(routeId, index, grabOffset) => { beginDrag(); dragWaypointRef.current = { routeId, index, grabOffset }; }} onBackground={(id) => { setSelectedBackground(id); setSelectedRoute(null); setSelectedStop(null); setSelectedNote(null); leaveDrawTool(); }} onBackgroundPoint={(shapeId, index) => { beginDrag(); dragBackgroundPointRef.current = { shapeId, index }; setActivePoint({ shapeId, index }); }} activePoint={activePoint} onBackgroundPointRemove={removeBackgroundPoint} editingBackground={tool === "background" ? drawingId : null} onBackgroundEdit={editBackgroundShape} onBackgroundLabel={(shapeId) => { beginDrag(); dragBackgroundLabelRef.current = shapeId; }} onBackgroundMove={(shapeId, clientX, clientY) => startShapeMove(shapeId, clientX, clientY)} onImageSelect={chooseImage} onImageMove={(point) => { chooseImage(); const img = data.backgroundImage; if (img) { beginDrag(); dragImageRef.current = { mode: "move", offsetX: point.x - img.x, offsetY: point.y - img.y }; } }} onImageScale={() => { beginDrag(); dragImageRef.current = { mode: "scale" }; }} onImageRotate={() => { beginDrag(); dragImageRef.current = { mode: "rotate" }; }} suggestionPreview={hoveredSuggestion ? (() => { const a = stopById(data, hoveredSuggestion.a), b = stopById(data, hoveredSuggestion.b); return a && b ? { a, b } : undefined; })() : undefined} onStopLabel={(id, shiftHeld) => { if (rulesPickRef.current?.stop(id)) return; chooseStop(id); if (shiftHeld || !stopById(data, id)?.labelLocked) { beginDrag(); dragStopLabelRef.current = id; } }} onNoteSelect={chooseNote} onNoteMove={(id, point) => { chooseNote(id); const note = data.notes.find((item) => item.id === id); if (note) { beginDrag(); dragNoteRef.current = { id, mode: "move", offsetX: point.x - note.x, offsetY: point.y - note.y }; } }} onNoteResize={(id) => { beginDrag(); dragNoteRef.current = { id, mode: "resize" }; }} onNoteToggle={(id) => { change((draft) => { const target = draft.notes.find((item) => item.id === id); if (target) target.collapsed = !target.collapsed || undefined; return draft; }); }} />
          {/* The route just drawn, or the one being edited: − and + to set its wagon spaces. */}
          {chipAt && chipRoute && <g className="length-chip" transform={`translate(${chipAt.x},${chipAt.y})`} onPointerDown={(event) => event.stopPropagation()}><g className="handle-size">
            <rect x={-58} y={-17} width={116} height={34} rx={17} />
            <g role="button" aria-label="Fewer wagon spaces" aria-disabled={chipRoute.length <= 1} className="length-chip-button" transform="translate(-39,0)" onClick={fewerWagons}><circle r={13} /><text y={5}>−</text></g>
            <text className="length-chip-count" y={6}>{chipRoute.length}</text>
            <g role="button" aria-label="More wagon spaces" className="length-chip-button" transform="translate(39,0)" onClick={moreWagons}><circle r={13} /><text y={5}>+</text></g>
            <title>{justDrawnRoute ? "Wagon spaces on the route just drawn: − and +, or a digit key. Esc puts this away." : "Wagon spaces on the selected route: − and +."}</title>
          </g></g>}
        </svg>
        {hint && !hint.atTop && <MapHint atTop={false} title={hint.title} open={routeHintOpen} onToggle={toggleRouteHint} offsetX={routeHintX} onOffsetChange={moveRouteHint}>{hint.body}</MapHint>}
        {/* Under the map where there is room for it, and at the foot of the area, over the map, when the map is larger than the area. */}
        {!phone && <div className="map-dock map-dock-bottom"><div className="zoom-bar" role="toolbar" aria-label="Zoom" style={{ transform: `translate(${zoomBarAt.x}px, ${zoomBarAt.y}px)` }}>
          <button type="button" className="zoom-bar-grip" aria-label="Move the zoom bar: drag it, or use the arrow keys" title="Drag to move the zoom bar out of the way" onPointerDown={dragZoomBar} onKeyDown={nudgeZoomBar}><GripVertical /></button>
          <Button type="button" id="zoom-out" variant="outline" size="icon" aria-label="Zoom out" title="Zoom out (−)" onClick={() => zoomBy(1 / ZOOM_STEP)}><ZoomOut /></Button>
          <Button type="button" id="zoom-fit" variant="outline" size="icon" aria-label="Show the whole map" title="Show the whole map" onClick={() => zoomTo(1)}><Maximize /></Button>
          <Button type="button" id="zoom-in" variant="outline" size="icon" aria-label="Zoom in" title="Zoom in (+, or Ctrl/Cmd and the wheel; Space and a drag moves about)" onClick={() => zoomBy(ZOOM_STEP)}><ZoomIn /></Button>
          <span className="zoom-bar-value">{Math.round(mapZoom * 100)} %</span>
        </div></div>}
      </section>
      <aside ref={propertiesSheetRef} tabIndex={-1} aria-label="Properties" className={cn("properties panel", showSuggestions && "showing-suggestions", widePanel && "showing-balance", phoneSheet === "properties" && "phone-open")}>
        <div className="phone-sheet-bar"><Button type="button" variant="ghost" size="icon" className="phone-sheet-close" aria-label="Close the properties" onClick={closePhoneSheet}><X /></Button></div>
        {showAnalysis && <AnalysisPanel behind={behindPanel} official={{ players: playerRange.max, crowded: fullTableReport.bottlenecks.length, connections: connectionCount(data), loadRatio: fullTableReport.loadRatio, unusedPct: fullTableReport.unusedPct, maxPerStop: fullTableReport.maxPerStop }} wide={rightWidth >= RIGHT_WIDTH_WIDE} onToggleWide={() => (rightWidth >= RIGHT_WIDTH_WIDE ? resetRight() : resizeRight(RIGHT_WIDTH_WIDE))} onAddParallel={addParallelRoute} lengthView={lengthsView} setup={setup} bottlenecks={deckReport.bottlenecks} atTable={atTable} onAtTable={(count) => { setBottleneckTable(count); setBottleneckRoutes(new Set()); }} onShowBottleneck={(routeIds) => setBottleneckRoutes((current) => (routeIds.length === current.size && routeIds.every((id) => current.has(id)) ? new Set() : new Set(routeIds)))} bottleneckShown={bottleneckRoutes} pinKey={pin?.key ?? null} onPin={togglePin} onClose={closeAnalysis} onPreviewRoutes={(routeIds) => setBalanceRoutes(routeIds ? new Set(routeIds) : null)} onPreviewStop={setBalanceStop} data={data} stats={stats} colourTable={colourTable} spacing={spacing} scaleWidthMm={scaleWidthMm} onSelectRoute={(routeId) => { closeAnalysis(); setSelectedRoute(routeId); setSelectedStop(null); setSelectedBackground(null); setSelectedNote(null); setImageSelected(false); leaveDrawTool(); }} onSelectStop={(stopId) => { closeAnalysis(); setSelectedStop(stopId); setSelectedRoute(null); setSelectedBackground(null); setSelectedNote(null); setImageSelected(false); leaveDrawTool(); }}  />}
        {showTickets && <TicketsPanel behind={behindPanel} compare={compareView} onHoverTicket={setHoveredTicket} lengthView={lengthsView} wide={rightWidth >= RIGHT_WIDTH_WIDE} onToggleWide={() => (rightWidth >= RIGHT_WIDTH_WIDE ? resetRight() : resizeRight(RIGHT_WIDTH_WIDE))} onClose={() => setShowTickets(false)} data={data} reviews={ticketReviews} coverage={ticketCoverage(data, activeTicketSet.id)} rate={ticketRate} selected={selectedTicket} activeSet={activeTicketSet} onSelect={setSelectedTicket}
          onSelectSet={(setId) => { setTicketSetId(setId); setSelectedTicket(null); }}
          onAddSet={() => { const id = `ts-${Date.now()}`; change((draft) => { draft.ticketSets.push({ id, label: nextDeckLabel(draft.ticketSets) }); return draft; }); setTicketSetId(id); setSelectedTicket(null); }}
          onDuplicateSet={() => { const id = `ts-${Date.now()}`; const stamp = Date.now(); change((draft) => { draft.ticketSets.push({ id, label: nextDeckLabel(draft.ticketSets, `${activeTicketSet.label} copy`) }); ticketsInSet(draft, activeTicketSet.id).forEach((ticket, index) => draft.tickets.push({ ...ticket, id: `t-${stamp}-${index}`, set: id })); return draft; }); setTicketSetId(id); setSelectedTicket(null); }}
          onRenameSet={(label) => change((draft) => { const set = draft.ticketSets.find((item) => item.id === activeTicketSet.id); if (set) set.label = label; return draft; })}
          onDeleteSet={() => { if (data.ticketSets.length < 2) return; const gone = activeTicketSet.id; change((draft) => { const first = draft.ticketSets[0].id; draft.tickets = draft.tickets.filter((ticket) => (ticket.set ?? first) !== gone); draft.ticketSets = draft.ticketSets.filter((set) => set.id !== gone); return draft; }); setTicketSetId(data.ticketSets.find((set) => set.id !== gone)!.id); setSelectedTicket(null); }}
          onExport={exportTickets} onExportCsv={exportTicketsCsv} onImport={() => { ticketsOnlyRef.current = true; fileRef.current?.click(); }} onPrint={printTickets} onStartFrom={startTicketFrom} onSuggest={openSuggest}
          onUpdate={(ticketId, values) => change((draft) => { const ticket = draft.tickets.find((item) => item.id === ticketId); if (ticket) Object.assign(ticket, { ...values, long: values.long === false ? undefined : values.long ?? ticket.long }); return draft; })}
          onDelete={(ticketId) => { change((draft) => { draft.tickets = draft.tickets.filter((item) => item.id !== ticketId); return draft; }); setSelectedTicket((current) => current === ticketId ? null : current); }}  />}
        {showRules && <RulesPanel onPrint={printRules} pickRef={rulesPickRef} onPicking={setRulesPicking} data={data} wide={rightWidth >= RIGHT_WIDTH_WIDE} onToggleWide={() => (rightWidth >= RIGHT_WIDTH_WIDE ? resetRight() : resizeRight(RIGHT_WIDTH_WIDE))} onClose={() => setShowRules(false)} onChange={(text) => change((draft) => ({ ...draft, rules: text.trim() ? text : undefined }))} hover={{ stop: setBalanceStop, routes: (ids) => setBalanceRoutes(ids ? new Set(ids) : null) }} />}
        {showSuggestions && <SuggestionsPanel suggestions={suggestions} onAdd={addSuggestedRoute} onHover={setHoveredSuggestion} onClose={() => { setShowSuggestions(false); setHoveredSuggestion(null); }} />}
        <div className="panel-heading"><span>{tool === "ticket" ? "Ticket coverage" : "Properties"}</span><small title={tool === "ticket" ? activeTicketSet.label : undefined}>{tool === "ticket" ? `${activeTicketSet.label} · ${ticketsHere.length} ticket${ticketsHere.length === 1 ? "" : "s"}` : imageSelected ? "Background image selected" : selectedN ? "Note selected" : selectedB ? "Background object selected" : selectedR ? "Route selected" : selectedS ? "Stop selected" : "Select an object on the map"}</small></div>
        {tool === "ticket" && <TicketCoveragePanel rows={coverageRows} deck={activeTicketSet.label} cuts={bandCuts(ticketDiameter, bandsOf(data))} onEditMix={() => openStyles({ kind: "ticket" })} sort={coverageSort} onSort={setCoverageSort} onlyUncovered={onlyUncovered} onOnlyUncovered={setOnlyUncovered} onOpen={(stopId, band) => setStopTicketView({ stopId, band })} />}
        {tool !== "ticket" && !imageSelected && !selectedN && !selectedB && !selectedR && !selectedS && <div className="empty-state"><CircleDot /><p>Edit names, types, colours, geometry and route length here.</p></div>}
        {selectedN && <NoteProperties note={selectedN} change={change} onDelete={() => setDanger("delete")} />}
        {imageSelected && data.backgroundImage && <BackgroundImageProperties image={data.backgroundImage} formatHeight={format.height} formatWidth={format.width} change={change} onDelete={() => setDanger("delete")} />}
        {selectedB && <BackgroundProperties key={selectedB.id} shape={selectedB} change={change} onDelete={() => setDanger("delete")} />}
        {selectedS && <StopProperties stop={selectedS} change={change} onDelete={() => setDanger("delete")} labelState={selectedLabelState} stopTypeStyles={data.stopTypeStyles} onEditStyles={openStyles} mapEndGapMm={data.endGapMm ?? DEFAULT_END_GAP_MM} allLocked={data.stops.length > 0 && data.stops.every((item) => item.locked)} onLockAll={lockAllStops} allNamesLocked={data.stops.length > 0 && data.stops.every((item) => item.labelLocked)} onLockAllNames={lockAllNames} tickets={stopTickets} onOpenTicket={openTicket} />}
        {selectedR && <RouteProperties route={selectedR} stops={data.stops} routes={data.routes} routeTypeStyles={data.routeTypeStyles} change={change} onDelete={() => setDanger("delete")} onAddParallel={addParallelRoute} onEditStyles={openStyles} onStraighten={straightenRoute} onSetCurved={applyRouteCurve} linkParallel={linkParallel} onLinkParallel={setLinkParallel} />}
      </aside>
      <nav className="phone-bar" aria-label="Tools and properties">
        <Button type="button" ref={toolsBarButtonRef} id="phone-tools" variant={phoneSheet === "tools" ? "default" : "outline"} aria-expanded={phoneSheet === "tools"} onClick={() => setPhoneSheet(phoneSheet === "tools" ? null : "tools")}><Wrench />Tools</Button>
        <Button type="button" ref={propertiesBarButtonRef} id="phone-properties" variant={phoneSheet === "properties" ? "default" : "outline"} aria-expanded={phoneSheet === "properties"} onClick={() => setPhoneSheet(phoneSheet === "properties" ? null : "properties")}><SlidersHorizontal />Properties{(selectedStop || selectedRoute || selectedBackground || imageSelected || selectedNote) && <span className="phone-dot" role="img" aria-label="something is selected" />}</Button>
        <div className="phone-zoom" role="group" aria-label="Zoom the map">
          <Button type="button" id="phone-zoom-out" variant="outline" aria-label="Zoom out" onClick={() => zoomBy(1 / ZOOM_STEP)}><ZoomOut /></Button>
          <Button type="button" id="phone-zoom-fit" variant="outline" aria-label="Show the whole map" onClick={() => zoomTo(1)}><Maximize /></Button>
          <Button type="button" id="phone-zoom-in" variant="outline" aria-label="Zoom in" onClick={() => zoomBy(ZOOM_STEP)}><ZoomIn /></Button>
        </div>
      </nav>
    </div>
    <AlertDialog open={danger !== null} onOpenChange={(open) => { if (!open) { setDanger(null); setPendingImport(null); } }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{danger === "import-map" ? "Replace the current map with the one in the file?" : danger === "reset" ? "Start over with an empty map?" : danger === "load-blank" ? "Replace the current map with a blank one?" : danger === "load-example" ? "Replace the current map with the example?" : danger === "load-problems" ? "Replace the current map with the example with problems?" : danger === "import-background" ? "Replace the background?" : danger === "import-network" ? "Replace stops and routes?" : danger === "import-image" ? "Replace the background image?" : danger === "import-csv" ? (pendingImport?.kind === "csv" && pendingImport.result.part === "stops" ? "Replace the stops?" : pendingImport?.kind === "csv" && pendingImport.result.part === "routes" ? "Replace the routes?" : "Replace stops and routes?") : (selectedStop && data.stops.find((stop) => stop.id === selectedStop) ? `Delete ${data.stops.find((stop) => stop.id === selectedStop)!.name}?` : "Delete the selected object?")}</AlertDialogTitle><AlertDialogDescription asChild><div>{danger === "import-map" ? "The map in the file replaces this one, with its stops, routes, tickets and decks, rules, notes and background. Undo brings this one back until you close the page; export first to keep a copy." : danger === "reset" ? "Everything on this map is removed from this browser: its stops, routes, tickets and decks, rules, notes and background. An empty map takes its place. Undo brings it back until you close the page; export first to keep a copy." : danger === "load-blank" ? "Your current background objects, stops and routes will be replaced with a blank map. Export the map first if you want to keep your work." : danger === "load-example" ? "Your current background objects, stops and routes will be replaced with the neutral example map. Export the map first if you want to keep your work." : danger === "load-problems" ? "Your current background objects, stops and routes will be replaced with the example map that has two problems on purpose, a crossing and a dead end, to show how the warnings look. Export the map first if you want to keep your work." : danger === "import-background" ? "The imported background, including any background image, will replace the current one. Stops and routes are kept as they are." : danger === "import-network" ? "The imported stops and routes will replace the current network, and any tickets in the file replace the deck you are working in. Background objects are kept as they are." : danger === "import-image" ? "The new image will replace the current background image." : danger === "import-csv" ? (pendingImport?.kind === "csv" && pendingImport.result.part === "stops" ? `The ${plural(pendingImport.result.stops.length, "stop")} in the spreadsheet will replace the map's stops. The map's routes between stops the file has are kept${pendingImport.result.droppedRoutes ? `; ${plural(pendingImport.result.droppedRoutes, "route ends", "routes end")} at a stop the file does not have and will be left out` : ""}.${pendingImport.result.tickets.length ? " Tickets in it arrive as new decks, beside the ones you have." : ""} Undo brings it all back.` : pendingImport?.kind === "csv" && pendingImport.result.part === "routes" ? `The ${plural(pendingImport.result.routes.length, "route")} in the spreadsheet will replace the map's routes. The map's stops are kept where they are.${pendingImport.result.tickets.length ? " Tickets in it arrive as new decks, beside the ones you have." : ""} Undo brings it all back.` : (pendingImport?.kind === "csv" ? `The ${plural(pendingImport.result.stops.length, "stop")} and ${plural(pendingImport.result.routes.length, "route")} in the spreadsheets will replace the current network. Tickets in them arrive as new decks, beside the ones you have. Background objects are kept as they are.` : "")) : selectedStop ? <StopDeletionList data={data} stopId={selectedStop} /> : "The selected object will be deleted."}</div></AlertDialogDescription></AlertDialogHeader><AlertDialogFooter>{(danger === "reset" || danger === "import-map") && <Button variant="outline" onClick={exportMap}><Download />Export first</Button>}<AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => { if (danger === "reset") startOver(); else if (danger === "import-map" && pendingImport?.kind === "map") applyMapImport(pendingImport.map); else if (danger === "load-blank") applyGuideChoice(emptyMap); else if (danger === "load-example") applyGuideChoice(initialMap); else if (danger === "load-problems") applyGuideChoice(problemMap); else if (danger === "import-background" && pendingImport?.kind === "background") applyBackgroundImport(pendingImport.background, pendingImport.backgroundImage); else if (danger === "import-network" && pendingImport?.kind === "network") applyNetworkImport(pendingImport.stops, pendingImport.routes, pendingImport.lineStyles, pendingImport.routeTypeStyles, pendingImport.stopTypeStyles, pendingImport.wagonStyles, pendingImport.tickets); else if (danger === "import-image" && pendingImport?.kind === "image") applyImageImport(pendingImport.image); else if (danger === "import-csv" && pendingImport?.kind === "csv") applyCsvImport(pendingImport.result); else deleteSelected(); }}>{danger === "reset" ? "Start over" : "Continue"}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <StopTicketsDialog open={stopTicketView !== null} onOpenChange={(open) => { if (!open) setStopTicketView(null); }}
      stopName={stopTicketView ? stopById(data, stopTicketView.stopId)?.name ?? "" : ""} band={stopTicketView?.band ?? null} tickets={viewedStopTickets}
      onOpen={(ticketId) => { setStopTicketView(null); openTicket(ticketId); }} />
    <SuggestTicketsDialog open={showSuggest} onOpenChange={setShowSuggest} data={data} current={currentDeckReport} suggestion={suggestion}
      style={suggestChoice} onStyle={(value) => { setSuggestStyle(value); setSuggestSize(null); }}
      tension={tensionOf(data)} onTension={(level) => change((draft) => { draft.deckTension = level; return draft; })}
      wagons={data.wagonsPerPlayer ?? DEFAULT_WAGONS_PER_PLAYER} onWagons={(value) => change((draft) => { draft.wagonsPerPlayer = value; return draft; })}
      deckSize={suggestSize ?? suggestDefaultSize} onDeckSize={setSuggestSize}
      keepExisting={suggestKeep} onKeepExisting={setSuggestKeep}
      busy={suggestBusy} error={suggestError} deckName={suggestName} defaultName={suggestDefaultName} onDeckName={setSuggestName} currentDeck={activeTicketSet.label} currentCounts={{ tickets: ticketsInSet(data, activeTicketSet.id).length, long: ticketsInSet(data, activeTicketSet.id).filter((ticket) => ticket.long).length }}
      onShuffle={() => setSuggestSeed((seed) => seed + 1)} onApply={(mode) => applySuggestion(mode, `ts-${Date.now()}`)} />
    <WelcomeGuide open={showGuide} onOpenChange={(open) => !open && dismissGuide()} onChooseBlank={() => chooseFromGuide("blank")} onChooseExample={() => chooseFromGuide("example")} onChooseProblems={() => chooseFromGuide("problems")} onChooseFile={() => { ticketsOnlyRef.current = false; anyFileRef.current?.click(); }} />
    <SettingsDialog onStartOver={() => { setShowStyles(false); if (hasContent) setDanger("reset"); else startOver(); }} onExport={exportMap} open={showStyles} onOpenChange={setShowStyles} target={styleTarget} onTarget={setStyleTarget} data={data} change={change} onChoosePreset={choosePreset} onApplyBoard={applyBoardChoice} onChangeOrientation={changeOrientation} exportReminder={{ on: !reminder.off, onChange: (on) => setReminder((r) => (on ? turnOn(r) : stopReminding(r))) }} defaults={{ stopType, setStopType, stopSize, setStopSize: (value) => setStopSize(value as StopSize), routeType, setRouteType, routeColor, setRouteColor, routeCurved, setRouteCurved, routeLineStyle, setRouteLineStyle, linkParallel, setLinkParallel }} />
    <PrintPages data={data} smallCards={smallCards} plan={printPlan(data, (printScope !== "map" || !printParts.board) && printChoice.split === "page" ? { ...printChoice, split: "panel" } : printChoice, printProfile, format.orientation)} parts={runParts} setId={activeTicketSet.id} />
    {makingImage && <ImageStage data={data} onDone={saveImage} onFail={() => setMakingImage(false)} />}
    {/* After the ticket question, never beside it: two modal dialogs at once hide each other from a screen reader. */}<AlertDialog open={turnOffer !== null && rebind === null} onOpenChange={(open) => { if (!open) setTurnOffer(null); }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>{turnOffer?.to === "portrait" ? "Stand the board up?" : "Lay the board down?"}</AlertDialogTitle><AlertDialogDescription>{turnOffer ? `These stops have about ${Math.round((turnOffer.gain - 1) * 100)} % more room on a ${turnOffer.to === "portrait" ? "standing" : "lying"} board. North stays at the top: the stops are placed for that board as the files say, and the background and notes stay as they are. Undo brings the board back as it was.` : ""}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>Keep the board as it is</AlertDialogCancel><AlertDialogAction onClick={() => { if (turnOffer) acceptTurn(turnOffer); }}>{turnOffer?.to === "portrait" ? "Stand it up" : "Lay it down"}</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
    <AiGuideDialog open={showAiGuide} onOpenChange={setShowAiGuide} map={data} mapName={data.name} onImport={() => anyFileRef.current?.click()} />
    <RebindTicketsDialog open={rebind !== null && stopKeyOf(data.stops) === rebind.stopKey} groups={rebind?.groups ?? []} stops={data.stops} choices={rebind?.choices ?? NO_CHOICES}
      onChoice={(oldId, value) => setRebind((current) => current && { ...current, choices: new Map(current.choices).set(oldId, value) })}
      onApply={() => rebind && applyRebindChoices(rebind.choices)}
      onRemoveAll={() => rebind && applyRebindChoices(new Map(rebind.groups.map((group) => [group.oldId, null])))}
      onUndoImport={() => { setRebind(null); setTurnOffer(null); undoRef.current(); }} />
    <PrintDialog open={showPrint} onOpenChange={setShowPrint} format={data} cards={{ small: smallCards, onChange: chooseCards }} orientation={format.orientation} profile={printProfile} choice={printChoice} onChoice={choosePrint} parts={{ value: printPartsNow, onChange: choosePrintParts, rulesWritten: Boolean(data.rules?.trim()), ticketCount: ticketsHere.length, deckLabel: activeTicketSet.label }} version={versionNow} onPrint={printRun} />
  </main></TooltipProvider>;
}

const toolDefinitions: Array<{ id: Tool; icon: React.ReactNode; title: string; note: string }> = [
  { id: "select", icon: <MousePointer2 />, title: "Select & move", note: "Click anything on the map to select it, then edit it in the Properties panel or drag it somewhere else." },
  { id: "stop", icon: <MapPinPlus />, title: "Add stop", note: "Click the map to place a stop, using the type, size and symbol set below." },
  { id: "route", icon: <Link2 />, title: "Draw route", note: "Click two stops to connect them, using the route type, colour and special-rule style set below." },
  { id: "background", icon: <Layers3 />, title: "Draw background", note: "Draw areas, rectangles, circles, boundaries and labels behind the network, or import a background map image." },
  { id: "note", icon: <StickyNote />, title: "Add note", note: "Click the map to drop an evaluation note. Notes are saved with the map and show on screen, in print and in the PNG, but they are not part of the game." },
  { id: "ticket", icon: <TicketIcon />, title: "Add ticket", note: "Click two stops to make a destination ticket between them. The points are suggested from the shortest path and from what this map's other tickets are worth." },
  { id: "measure", icon: <Ruler />, title: "Measure distance", note: "Click two stops to see the shortest path between them, counted in wagon spaces rather than straight-line distance." },
];

// A zero-height sticky slot so the hint stays in view even when the board is taller than the
// window, without pushing the canvas around when a route is selected.
function MapHint({ atTop, title, open, onToggle, offsetX, onOffsetChange, children }: { atTop: boolean; title: string; open: boolean; onToggle: () => void; offsetX: number; onOffsetChange: (value: number) => void; children: React.ReactNode }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ pointerId: number; startX: number; startOffset: number } | null>(null);
  // Only the grip is draggable; the rest of the box stays click-through so the map underneath
  // keeps working.
  const grip = {
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startOffset: offsetX };
    },
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      const box = boxRef.current;
      const scrollport = box?.parentElement?.parentElement;
      const limit = box && scrollport ? Math.max(0, (scrollport.clientWidth - box.offsetWidth) / 2 - 6) : 0;
      onOffsetChange(Math.max(-limit, Math.min(limit, drag.startOffset + event.clientX - drag.startX)));
    },
    onPointerUp: (event: React.PointerEvent<HTMLElement>) => {
      if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null;
    },
  };
  // The collapsed bar can be parked further out than the expanded box fits, so re-clamp whenever
  // the box changes size or the window does.
  useEffect(() => {
    const clamp = () => {
      const box = boxRef.current;
      const scrollport = box?.parentElement?.parentElement;
      if (!box || !scrollport) return;
      const limit = Math.max(0, (scrollport.clientWidth - box.offsetWidth) / 2 - 6);
      if (Math.abs(offsetX) > limit) onOffsetChange(Math.max(-limit, Math.min(limit, offsetX)));
    };
    clamp();
    window.addEventListener("resize", clamp);
    return () => window.removeEventListener("resize", clamp);
  }, [open, offsetX, onOffsetChange]);
  const shift = { transform: `translateX(${offsetX}px)` };
  return <div className={cn("map-hint-slot", atTop && "at-top", !open && "collapsed")}>
    {open
      ? <div className="map-hint" ref={boxRef} style={shift}>
        <span className="map-hint-grip" title="Drag to move the box sideways" {...grip}><GripVertical /></span>
        <button type="button" className="map-hint-toggle" onClick={onToggle} aria-label="Collapse the help"><ChevronDown /></button>
        <strong>{title}</strong>
        <span>{children}</span>
      </div>
      : <div className="map-hint-bar" ref={boxRef} style={shift}>
        <span className="map-hint-grip" title="Drag to move the bar sideways" {...grip}><GripVertical /></span>
        <button type="button" onClick={onToggle}><ChevronUp />{title} · show the shortcuts</button>
      </div>}
  </div>;
}

function ToolButton({ active, icon, title, note, onClick }: { active: boolean; icon: React.ReactNode; title: string; note: string; onClick: () => void }) {
  return <Tooltip><TooltipTrigger asChild>
    <button type="button" className={cn("tool-button", active && "active")} onClick={onClick} aria-label={title} aria-pressed={active}>{icon}</button>
  </TooltipTrigger><TooltipContent side="bottom" sideOffset={6} className="tool-tooltip"><strong>{title}</strong><span>{note}</span></TooltipContent></Tooltip>;
}

// A fresh deck name that does not clash with the ones already in the map.
function nextDeckLabel(sets: TicketSet[], base = "Deck"): string {
  const used = new Set(sets.map((set) => set.label.trim().toLowerCase()));
  if (!used.has(base.toLowerCase())) return base;
  let attempt = 2;
  while (used.has(`${base} ${attempt}`.toLowerCase())) attempt += 1;
  return `${base} ${attempt}`;
}
