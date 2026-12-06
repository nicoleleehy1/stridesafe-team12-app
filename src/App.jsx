import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import MapView from './components/MapView.jsx';
import { BottomNav, RoundButtons, SearchPill, SideRail, TurnCard } from './components/Chrome.jsx';
import {
  AlertsSheet, AnalyzingSheet, ArrivedSheet, ConfirmSheet, DetourSheet, ListenPermissionSheet, ListeningSheet, MicOffSheet, NoticeSheet,
  PostedSheet, ReportChooser, ReviewSheet, SoundReportSheet, UsualWalkSheet, WalkingCard, LOW_CONFIDENCE,
} from './components/Sheets.jsx';
import { ProfilePage, SettingsSheet } from './components/ActivityView.jsx';
import { BriefPage } from './components/BriefPage.jsx';
import { CompareRoutesSheet, DrawHintBar, DrawRouteSheet, FindDestinationSheet, PickOnMapBar } from './components/DestinationSheets.jsx';
import { Welcome } from './components/Welcome.jsx';
import { DEMO_COMMUTE } from './data/seed.js';
import { categoryInfo } from './data/categories.js';
import { callApi } from './lib/api.js';
import { NEAR_ROUTE_M, ON_ROUTE_M } from './lib/hazards.js';
import { distanceToLine, haversine } from './lib/geo.js';
import { rememberPlace, reversePlace, SF_BBOX } from './lib/geocode.js';
import { avoidPolygons, preferWaypoints, touchesAvoided, traceShape } from './lib/drawnRoute.js';
import { useOfficialReports } from './lib/officialReports.js';
import { getDrawnRoute, snapToPaths } from './lib/routing.js';
import { isDark } from './lib/sun.js';
import { defaultOption, useRouteOptions } from './lib/useRouteOptions.js';
import { nextManeuver, streetNear } from './lib/format.js';
import { resizeImage, speak } from './lib/media.js';
import { placeName, usePlacesVersion } from './lib/places.js';
import {
  activeReports, addReport, confirmReport, dismissReport, ledgerStore, logEvent, logFailure, removeReport, reportStore, settingsStore, useStore,
} from './lib/store.js';
import { useAdaptiveRoute } from './lib/useAdaptiveRoute.js';
import { makeVoiceConfirm, useAudioReporting } from './lib/useAudioReporting.js';
import { useWalk } from './lib/useWalk.js';
import { RidesMapContext } from './lib/rides.js';
import { useScooters } from './lib/useTransit.js';
import { IconClose, IconScooter } from './components/Icons.jsx';
import { pushReport, pushVote, startSharing, undoShared } from './lib/sharedReports.js';
import { DeviceChrome } from './components/DeviceChrome.jsx';

const CONFIRM_PROMPT_M = 45;

const inSF = ([lng, lat]) => lng > SF_BBOX[0] && lng < SF_BBOX[2] && lat > SF_BBOX[1] && lat < SF_BBOX[3];

function savedCommute() {
  const d = settingsStore.get().destination;
  return d ? { id: `to-${d.coord.join(',')}`, name: `To ${d.label}`, start: d.start || DEMO_COMMUTE.start, end: { label: d.label, coord: d.coord } } : DEMO_COMMUTE;
}

export default function App() {
  const [commute, setCommute] = useState(savedCommute);
  const allReports = useStore(reportStore);
  useStore(ledgerStore);
  const settings = useStore(settingsStore);

  // Shared reports from other walkers (Supabase), live.
  useEffect(() => startSharing(), []);

  // Re-filter expiries once a minute.
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 60000);
    return () => clearInterval(id);
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const reports = useMemo(() => activeReports(allReports), [allReports, tick]);

  // Scoring plan: lighting only matters after sunset (dark_s is 0 by day).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const dark = useMemo(() => isDark(new Date(), commute.start.coord), [tick, commute]);
  const scoringReports = useMemo(
    () => (dark ? reports : reports.filter((r) => categoryInfo(r.category).family !== 'lighting')),
    [reports, dark],
  );
  const route = useAdaptiveRoute(commute, scoringReports);
  // Appearance follows the sun unless the walker picked one in Settings.
  const theme = settings.theme === 'light' || settings.theme === 'dark' ? settings.theme : dark ? 'dark' : 'light';

  /* ---------- Figma 11 / 12: find a destination, compare routes ---------- */
  // find = null | { step: 'search' | 'pick' | 'compare' | 'draw', query, start, place, selected,
  //                strokes, kind, drawn }  (draw: the walker traces streets to prefer or avoid)
  const [find, setFind] = useState(null);
  const [pendingStart, setPendingStart] = useState(false);
  // Live DataSF reports around the current walk and any destination being compared.
  const official = useOfficialReports(
    [route.usual?.coords, find?.place ? [find.start.coord, find.place.coord] : null],
    { enabled: settings.cityData !== false },
  );
  const comparing = find?.step === 'compare' || find?.step === 'draw';
  const compare = useRouteOptions(comparing ? find.start.coord : null, comparing ? find.place.coord : null, scoringReports, {
    signals: official.signals, dark, maxDetourPct: settings.maxDetourPct, drawn: find?.drawn,
  });
  const selectedOption = compare.options.find((o) => o.id === find?.selected) || null;
  useEffect(() => {
    if (find?.step === 'compare' && !find.selected && compare.options.length) {
      setFind((f) => f && { ...f, selected: defaultOption(compare.options) });
    }
  }, [find, compare.options]);

  const walk = useWalk(route.active?.coords, { demo: settings.demoWalk });

  // sheet = an explicit screen the user opened; null shows the default for the mode.
  const [sheet, setSheet] = useState(null);
  const [panel, setPanel] = useState('main'); // rail: main | alerts | nearby
  const [tab, setTab] = useState('map'); // nav: map | report | profile
  const [toast, setToast] = useState(null);
  const [recenterKey, setRecenterKey] = useState(0);
  const [online, setOnline] = useState(navigator.onLine);
  const [arrived, setArrived] = useState(false);
  // The docked card (usual walk, walking, detour offer) can be shrunk to its header by
  // dragging it down; the Map tab opens it again.
  const [tucked, setTucked] = useState(false);
  // Scooter and e-bike pins on the map, opened from "Rides near you" in the brief.
  const [showRides, setShowRides] = useState(false);
  useEffect(() => setTucked(false), [commute, walk.active]);
  // The San Francisco welcome screen opens each new session.
  const [welcome, setWelcome] = useState(() => {
    try { return !sessionStorage.getItem('am_welcomed'); } catch { return false; }
  });
  useEffect(() => {
    if (!welcome) try { sessionStorage.setItem('am_welcomed', '1'); } catch { /* private mode */ }
  }, [welcome]);
  const promptedRef = useRef(new Set());
  const photoInput = useRef(null);
  const photoJob = useRef(0);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  const notify = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast((t) => (t === msg ? null : t)), 4000);
  }, []);

  const placesVersion = usePlacesVersion();
  const placeOf = useCallback((coord) => {
    const named = placeName(coord);
    if (named) return named;
    const s = streetNear(route.active || route.usual, coord);
    if (!s) return 'Near your route';
    return s.startsWith('near ') ? `Near ${s.slice(5)}` : s;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.active, route.usual, placesVersion]);

  const currentCoord = useCallback(() => walk.pos || commute.start.coord, [walk.pos, commute]);

  /* ---------- feature 02: audio ---------- */
  const onAudioDraft = useCallback((draft) => {
    if (draft.confidence < LOW_CONFIDENCE) {
      setSheet({ type: 'notice', draft, reason: 'The sound wasn’t clear enough to label. Choose what you heard.' });
    } else setSheet({ type: 'sound', draft });
  }, []);
  const audio = useAudioReporting({ getCoord: currentCoord, onDraft: onAudioDraft, onNotice: notify });
  const voiceConfirm = useMemo(() => makeVoiceConfirm(), []);
  const listening = audio.state !== 'off';

  async function turnOnListening() {
    settingsStore.set((s) => ({ ...s, listenPref: 'on' }));
    const ok = await audio.start();
    if (!ok) setSheet({ type: 'micoff' });
    else {
      setSheet(null);
      notify('Listening for loud sounds');
    }
  }

  /* ---------- walk lifecycle ---------- */
  function startWalk() {
    setArrived(false);
    setPanel('main');
    walk.start();
    logEvent('Walk started', `To ${commute.end.label}`);
    speak(`Starting your walk to ${commute.end.label}.`);
    if (settings.listenPref === null) setSheet({ type: 'permission' });
    else if (settings.listenPref === 'on' && !listening) audio.start();
    else setSheet(null);
  }
  function openFind(query = '') {
    setSheet(null);
    setPanel('main');
    setTab('map');
    setWelcome(false);
    setFind({ step: 'search', query, start: DEMO_COMMUTE.start, place: null, selected: null });
    if (!settings.demoWalk && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (p) => {
          const coord = [p.coords.longitude, p.coords.latitude];
          if (inSF(coord)) setFind((f) => f && { ...f, start: { label: 'Your location', coord } });
        },
        () => {},
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
      );
    }
  }
  function pickPlace(place) {
    setFind((f) => f && { ...f, step: 'compare', place, selected: null });
  }
  async function pickOnMap(coord) {
    if (!inSF(coord)) {
      notify('Choose a spot in San Francisco. City data only covers SF.');
      return;
    }
    setFind((f) => f && { ...f, step: 'compare', place: { id: 'pending', name: 'Dropped pin', where: '', coord }, selected: null });
    const named = await reversePlace(coord, find?.start.coord);
    setFind((f) => (f?.place?.coord === coord ? { ...f, place: named } : f));
  }
  /* ---------- draw your own route ---------- */
  function openDraw(from = find) {
    setSheet(null);
    setPanel('main');
    setFind({ ...from, step: 'draw', strokes: from.strokes || [], kind: from.kind || 'prefer', busy: false, error: null });
  }
  function drawFromCommute() {
    openDraw({ query: '', start: commute.start, place: { id: 'commute', name: commute.end.label, where: '', coord: commute.end.coord }, selected: null });
  }
  // Each traced line is snapped onto streets and paths before it counts, so a
  // drawing can't cut through buildings. Until the snap returns it shows faded.
  const strokeSeq = useRef(0);
  async function addStroke(raw) {
    const id = ++strokeSeq.current;
    setFind((f) => f && { ...f, strokes: [...f.strokes, { ...raw, id, snapping: true }], error: null });
    try {
      const points = await snapToPaths(traceShape(raw.points));
      setFind((f) => f && { ...f, strokes: f.strokes.map((st) => (st.id === id ? { ...st, points, snapping: false } : st)) });
    } catch (err) {
      logFailure({ callType: 'Routing', whatWasWrong: `Snapping a drawn line failed: ${err.message}`, howUiHandled: 'Removed the line and asked the walker to trace along a street.' });
      setFind((f) => f && {
        ...f,
        strokes: f.strokes.filter((st) => st.id !== id),
        error: 'That line doesn’t follow a street or path. Trace along a street on the map.',
      });
    }
  }

  async function makeDrawnRoute() {
    const f = find;
    const from = f.start.coord;
    const to = f.place.coord;
    setFind((x) => x && { ...x, busy: true, error: null });
    try {
      const drawn = await getDrawnRoute(from, to, preferWaypoints(f.strokes, from, to), avoidPolygons(f.strokes));
      const blocked = f.strokes.filter((st) => st.kind === 'avoid').length;
      logEvent('Drew a route', `${drawn.durationMin} min${blocked ? `, around ${blocked} blocked street${blocked === 1 ? '' : 's'}` : ''}`);
      setFind((x) => x && { ...x, step: 'compare', drawn, selected: 'opt-drawn', busy: false });
      if (touchesAvoided(drawn, f.strokes)) notify('There was no way fully around one of the blocked streets. Check the route before you go.');
    } catch (err) {
      logFailure({ callType: 'Routing', whatWasWrong: `Drawn route failed: ${err.message}`, howUiHandled: 'Kept the drawing and asked the walker to adjust it.' });
      setFind((x) => x && { ...x, busy: false, error: 'No walking route fits that drawing. Try tracing closer to the streets, or remove a blocked line.' });
    }
  }

  function startFromCompare() {
    const place = find.place;
    const chosen = selectedOption || compare.options[0];
    rememberPlace(place);
    const isUsual = haversine(place.coord, DEMO_COMMUTE.end.coord) < 40 && find.start === DEMO_COMMUTE.start;
    settingsStore.set((x) => ({ ...x, destination: isUsual ? null : { label: place.name, coord: place.coord, start: find.start } }));
    setCommute({
      id: isUsual ? DEMO_COMMUTE.id : `to-${place.coord.join(',')}`,
      name: isUsual ? DEMO_COMMUTE.name : `To ${place.name}`,
      start: find.start,
      end: { label: place.name, coord: place.coord },
      route: chosen?.route,
    });
    logEvent('Destination set', `${place.name}${chosen?.via ? `, via ${chosen.via}` : ''}`);
    setFind(null);
    setPendingStart(true);
  }
  // Start once the chosen route is in place.
  useEffect(() => {
    if (pendingStart && route.usual && (!commute.route || route.usual === commute.route)) {
      setPendingStart(false);
      startWalk();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingStart, route.usual, commute]);

  function endWalk(reason = 'Walk ended') {
    walk.stop();
    audio.stop();
    logEvent(reason, commute.end.label);
  }
  useEffect(() => {
    if (walk.arrived && walk.active === false && !arrived) {
      setArrived(true);
      audio.stop();
      logEvent('Arrived', commute.end.label);
      speak('You have arrived.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walk.arrived, walk.active]);

  /* ---------- feature 01: detour accept / decline ---------- */
  function acceptDetour() {
    const extra = route.alt.durationMin - route.usual.durationMin;
    const via = route.alt.streets.find((s) => !route.usual.streets.includes(s));
    route.accept();
    logEvent('Route updated', `${via ? `Via ${via}, ` : ''}${extra > 0 ? `${extra} minutes longer` : 'same time'}`);
    speak('Route updated.');
  }

  /* ---------- feature 03: photo ---------- */
  async function handlePhoto(file) {
    if (!file) return;
    const job = ++photoJob.current;
    let image;
    try {
      image = await resizeImage(file);
    } catch (err) {
      notify(err.message);
      return;
    }
    const coord = currentCoord();
    setSheet({ type: 'analyzing', photo: image, coord });
    try {
      const data = await callApi(
        'analyze-photo',
        { image, lat: coord[1], lng: coord[0], time: new Date().toISOString() },
        { timeoutMs: 30000, onFailHandled: 'Kept the photo and offered "Describe it myself".' },
      );
      if (job !== photoJob.current) return;
      const r = data.result;
      const draft = {
        source: 'photo', photo: image, coord, aiGenerated: true, model: data.meta?.model,
        category: r.category === 'none' ? 'other' : r.category, severity: r.severity, title: r.title,
        description: r.description, confidence: r.category === 'none' ? Math.min(r.confidence, 0.4) : r.confidence,
        noHazard: r.category === 'none',
      };
      if (draft.confidence < LOW_CONFIDENCE && !draft.noHazard) {
        setSheet({ type: 'notice', draft, photo: image, reason: 'The photo is too dark or unclear to identify. Choose a type to continue.' });
      } else setSheet({ type: 'review', draft });
    } catch (err) {
      if (job !== photoJob.current) return;
      setSheet({ type: 'analyzing', photo: image, coord, failed: true, message: err.message });
    }
  }
  const openCamera = () => photoInput.current?.click();

  /* ---------- posting ---------- */
  function post(draft) {
    const report = addReport(draft);
    pushReport(report);
    logEvent(`${categoryInfo(report.category).label} report posted`, placeOf(report.coord));
    setSheet({ type: 'posted', report });
  }
  function undo(report) {
    removeReport(report.id);
    undoShared(report.id);
    logEvent('Report undone', report.title);
    setSheet(null);
    notify('Report removed.');
  }

  /* ---------- feature 01 support: "Still there?" prompts while walking ---------- */
  useEffect(() => {
    if (!walk.active || !walk.pos || sheet || route.offerOpen) return;
    const hit = reports.find((r) => !r.mine && !r.confirmedByMe && !r.dismissedByMe && !promptedRef.current.has(r.id)
      && haversine(r.coord, walk.pos) < CONFIRM_PROMPT_M && Date.now() - r.createdAt > 30 * 60000);
    if (hit) {
      promptedRef.current.add(hit.id);
      setSheet({ type: 'confirm', id: hit.id, prompt: true });
    }
  }, [walk.pos, walk.active, reports, sheet, route.offerOpen]);

  /* ---------- derived view state ---------- */
  const near = route.near;
  const onRoute = near.filter((r) => r.distanceM <= ON_ROUTE_M);
  // Label only the freshest report of each avoided zone ("Reported danger").
  const avoidedIds = useMemo(() => {
    const ev = [...(route.decision?.evidence || [])].sort((a, b) => b.createdAt - a.createdAt);
    return new Set(ev.slice(0, 1).map((r) => r.id));
  }, [route.decision]);
  // City data is dense (dozens of 311 cases per square mile), so the map and
  // Nearby list only show official reports close to the routes on screen.
  const lines = useMemo(
    () => (comparing ? compare.options.map((o) => o.route.coords) : [route.usual?.coords, route.alt?.coords]).filter(Boolean),
    [find?.step, compare.options, route.usual, route.alt],
  );
  const markerReports = useMemo(
    () => reports
      .map((r) => (lines.length ? { ...r, distanceM: Math.round(Math.min(...lines.map((c) => distanceToLine(r.coord, c)))) } : r))
      .filter((r) => !r.official || (r.distanceM != null && r.distanceM <= NEAR_ROUTE_M)),
    [reports, lines],
  );
  const showingOffer = route.offerOpen && !sheet;
  const altPreview = showingOffer && route.decision?.outcome === 'reroute' ? route.alt?.coords : null;
  const showUsual = route.using === 'alt' || altPreview;
  const maneuver = walk.active ? nextManeuver(route.active, walk.alongM) : null;
  const selectedId = sheet?.type === 'confirm' ? sheet.id : null;
  const selectedReport = selectedId ? allReports.find((r) => r.id === selectedId) : null;
  const rides = useScooters(currentCoord(), { enabled: showRides });
  const showRidesOnMap = useCallback(() => {
    setShowRides(true);
    setPanel('main');
    setTab('map');
    setSheet(null);
    setTucked(true);
  }, []);

  function onRail(p) {
    setPanel(p);
    setTab('map');
    setSheet(p === 'alerts' ? { type: 'alerts' } : null);
  }
  function onTab(t) {
    setTab(t);
    setPanel('main');
    if (t === 'map') {
      setSheet(null);
      setTucked(false);
    }
    if (t === 'report') setSheet({ type: 'chooser' });
    if (t === 'profile') setSheet(null);
  }
  function closeSheet() {
    setSheet(null);
    if (tab === 'report') setTab('map');
    if (panel === 'alerts') setPanel('main');
  }
  const openSound = () => setSheet(listening ? { type: 'listening' } : settings.listenPref === null ? { type: 'permission' } : { type: 'listening' });

  /* ---------- which sheet ----------
     layer "modal": dims the map and takes the tab bar's place.
     layer "dock":  a card floating above the tab bar (home, walking, detour).
     layer "panel": full width, map stays live (compare routes, draw). */
  let content = null;
  let layer = 'modal';
  let screen = null;
  // What tapping the dimmed map does: closes the sheet the way its own Cancel/Close would.
  let dismiss = closeSheet;
  const s = sheet;
  const dockProps = { collapsed: tucked, onCollapsedChange: setTucked };
  if (find?.step === 'search') {
    screen = (
      <FindDestinationSheet
        query={find.query}
        onQuery={(q) => setFind((f) => ({ ...f, query: q }))}
        near={find.start.coord}
        from={find.start.label}
        usual={commute.id === DEMO_COMMUTE.id ? null : { id: 'usual', name: DEMO_COMMUTE.end.label, where: 'Usual walk', coord: DEMO_COMMUTE.end.coord }}
        onPick={pickPlace}
        onChooseOnMap={() => setFind((f) => ({ ...f, step: 'pick' }))}
        onCancel={() => setFind(null)}
      />
    );
  } else if (find?.step === 'pick') {
    content = null;
  } else if (find?.step === 'compare') {
    layer = 'panel';
    content = (
      <CompareRoutesSheet
        place={find.place}
        from={find.start?.coord}
        compare={{ ...compare, sourcesNote: officialNote(official, dark) }}
        selected={find.selected}
        onSelect={(id) => setFind((f) => ({ ...f, selected: id }))}
        onStart={startFromCompare}
        onChange={() => setFind((f) => ({ ...f, step: 'search', place: null, selected: null, drawn: null, strokes: [] }))}
        onDraw={() => openDraw()}
        onRecenter={() => setRecenterKey((k) => k + 1)}
      />
    );
  } else if (find?.step === 'draw') {
    layer = 'panel'; // the map is the canvas
    content = (
      <DrawRouteSheet
        kind={find.kind}
        onKind={(kind) => setFind((f) => ({ ...f, kind }))}
        count={find.strokes.length}
        snapping={find.strokes.some((st) => st.snapping)}
        onUndo={() => setFind((f) => ({ ...f, strokes: f.strokes.slice(0, -1), error: null }))}
        onClear={() => setFind((f) => ({ ...f, strokes: [], error: null }))}
        onMake={makeDrawnRoute}
        busy={find.busy}
        error={find.error}
        onCancel={() => setFind((f) => (f.place.id === 'commute' && !f.drawn ? null : { ...f, step: 'compare' }))}
      />
    );
  } else if (s?.type === 'permission') {
    content = <ListenPermissionSheet onAllow={turnOnListening} onNotNow={() => { settingsStore.set((x) => ({ ...x, listenPref: 'off' })); setSheet(null); }} />;
  } else if (s?.type === 'micoff') {
    content = <MicOffSheet message={audio.error} onRetry={turnOnListening} onContinue={() => setSheet(null)} />;
  } else if (s?.type === 'listening') {
    content = <ListeningSheet audio={audio} onUploadClip={audio.uploadClip} onClose={closeSheet} />;
  } else if (s?.type === 'chooser') {
    content = (
      <ReportChooser
        listening={listening}
        onPhoto={openCamera}
        onManual={() => setSheet({ type: 'notice', draft: { source: 'manual', coord: currentCoord(), aiGenerated: false } })}
        onListen={() => setSheet(listening ? { type: 'listening' } : { type: 'permission' })}
        onClose={closeSheet}
      />
    );
  } else if (s?.type === 'analyzing') {
    dismiss = () => { photoJob.current++; closeSheet(); };
    content = (
      <AnalyzingSheet
        photo={s.photo}
        failed={s.failed}
        message={s.message}
        onManual={() => { photoJob.current++; setSheet({ type: 'notice', photo: s.photo, draft: { source: 'photo', photo: s.photo, coord: s.coord, aiGenerated: false } }); }}
        onRetry={openCamera}
        onCancel={() => { photoJob.current++; closeSheet(); }}
      />
    );
  } else if (s?.type === 'notice') {
    dismiss = () => { if (s.draft.source === 'audio') logEvent('Sound check dismissed', 'Nothing posted'); closeSheet(); };
    content = (
      <NoticeSheet
        reason={s.reason}
        photo={s.photo}
        initial={s.draft.aiGenerated && s.draft.category !== 'other' ? s.draft.category : null}
        onContinue={(category) => setSheet({ type: 'review', draft: { ...s.draft, category, title: categoryInfo(category).label, aiEdited: s.draft.aiGenerated } })}
        onCancel={dismiss}
      />
    );
  } else if (s?.type === 'sound') {
    dismiss = () => { logEvent('Sound check dismissed', 'Nothing posted'); closeSheet(); };
    content = (
      <SoundReportSheet
        draft={s.draft}
        place={placeOf(s.draft.coord)}
        voiceConfirm={voiceConfirm}
        onPost={post}
        onEdit={() => setSheet({ type: 'review', draft: s.draft })}
        onNotNow={() => { logEvent('Sound check dismissed', 'Nothing posted'); setSheet(null); }}
      />
    );
  } else if (s?.type === 'review') {
    content = <ReviewSheet key={s.draft.category + (s.draft.photo || '')} draft={s.draft} place={placeOf(s.draft.coord)} onPost={post} onCancel={closeSheet} onRetake={s.draft.photo ? openCamera : null} />;
  } else if (s?.type === 'posted') {
    content = <PostedSheet report={s.report} place={placeOf(s.report.coord)} walking={walk.active} onBack={closeSheet} onUndo={() => undo(s.report)} />;
  } else if (s?.type === 'confirm' && selectedReport) {
    content = (
      <ConfirmSheet
        report={selectedReport}
        place={placeOf(selectedReport.coord)}
        prompt={s.prompt}
        onStill={() => { confirmReport(selectedReport.id); pushVote(selectedReport.id, 'still'); logEvent('Confirmed a report', selectedReport.title); notify('Thanks. The report stays up.'); closeSheet(); }}
        onFixed={() => { dismissReport(selectedReport.id); pushVote(selectedReport.id, 'cleared'); logEvent('Marked a report fixed', selectedReport.title); notify('Thanks. Marked as fixed.'); closeSheet(); }}
        onSkip={closeSheet}
      />
    );
  } else if (s?.type === 'alerts') {
    content = <AlertsSheet items={onRoute} placeOf={placeOf} onSelect={(id) => setSheet({ type: 'confirm', id })} onClose={closeSheet} />;
  } else if (s?.type === 'settings') {
    screen = <SettingsSheet onClose={closeSheet} onSound={openSound} listening={listening} />; // a full screen, not a sheet
  } else if (tab === 'profile' || panel === 'nearby') {
    content = null; // full pages below
  } else if (showingOffer) {
    // Mid-walk a detour needs an answer, so it can't be shrunk.
    layer = 'dock';
    content = <DetourSheet route={route} placeOf={placeOf} onAccept={acceptDetour} onDecline={route.decline} collapsible={!walk.active} {...dockProps} />;
  } else if (arrived) {
    layer = 'dock';
    content = <ArrivedSheet commute={commute} onDone={() => { setArrived(false); }} onActivity={() => { setArrived(false); setTab('profile'); }} />;
  } else if (walk.active) {
    layer = 'dock';
    content = <WalkingCard walk={walk} route={route} commute={commute} onReport={() => setSheet({ type: 'chooser' })} onEnd={() => endWalk()} {...dockProps} />;
  } else {
    layer = 'dock';
    content = <UsualWalkSheet commute={commute} usual={commute.id === DEMO_COMMUTE.id} route={route.active} status={route.status} onStart={startWalk} onEdit={() => setSheet({ type: 'settings' })} onDraw={drawFromCommute} {...dockProps} />;
  }

  const finding = Boolean(find);
  const modal = content && layer === 'modal';
  // A modal sheet takes the tab bar's place; the bar comes back when it closes.
  const showNav = !screen && !finding && !modal;
  const onMapScreen = !finding && tab !== 'profile' && panel !== 'nearby';
  const rideVehicles = showRides && onMapScreen ? rides.data?.vehicles || [] : null;
  const others = compare.options.filter((o) => o.id !== find?.selected);
  const mapStart = comparing ? find.start : commute.start;
  const mapEnd = comparing ? { label: find.place.name, coord: find.place.coord } : commute.end;
  const drawingStep = find?.step === 'draw';
  // The normal (direct) route is light yellow; any detour or safer route is amber.
  const routeTone = find?.step === 'compare'
    ? (selectedOption && selectedOption.id !== 'opt-0' ? 'detour' : 'normal')
    : route.using === 'alt' || altPreview ? 'detour' : 'normal';
  // Police calls in the last 12 hours within ~300 m of the walk, for the brief.
  const recentCalls = useMemo(() => {
    const line = route.active?.coords || route.usual?.coords;
    if (!line) return 0;
    const since = Date.now() - 12 * 3600 * 1000;
    return official.signals.filter((x) => x.kind === 'dispatch' && x.at >= since && distanceToLine(x.coord, line) <= 300).length;
  }, [official.signals, route.active, route.usual]);

  return (
    <RidesMapContext.Provider value={showRidesOnMap}>
    <div className="device">
    <div className="app" data-theme={theme}>
      <MapView
        start={mapStart}
        end={mapEnd}
        activeCoords={drawingStep ? null : find?.step === 'compare' ? selectedOption?.route.coords : altPreview || route.active?.coords}
        usualCoords={drawingStep ? compare.options.find((o) => o.id === 'opt-0')?.route.coords : find?.step === 'compare' ? others[0]?.route.coords : showUsual ? route.usual?.coords : null}
        routeLabel={find?.step === 'compare' || drawingStep ? null : route.using === 'alt' || altPreview ? 'Safer route' : null}
        routeTone={routeTone}
        zones={find ? null : route.decision?.zones}
        onMapPick={find?.step === 'pick' ? pickOnMap : null}
        drawing={drawingStep ? {
          kind: find.kind,
          strokes: find.strokes,
          onStroke: addStroke,
        } : null}
        padBottom={find?.step === 'compare' ? 470 : drawingStep ? 300 : walk.active ? 230 : 360}
        reports={markerReports}
        labelIds={avoidedIds}
        user={walk.pos}
        selectedId={selectedId}
        onSelectReport={(id) => setSheet({ type: 'confirm', id })}
        recenterKey={recenterKey}
        follow={walk.active}
        mode={settings.mapMode || '3d'}
        theme={theme}
        vehicles={rideVehicles}
      />
      {modal && (
        <div
          className={`map-dim ${dismiss ? 'tappable' : ''}`}
          onClick={dismiss || undefined}
          aria-hidden="true"
        />
      )}

      {drawingStep && <DrawHintBar kind={find.kind} onCancel={() => setFind(null)} />}
      {find?.step === 'pick' && <PickOnMapBar onCancel={() => setFind((f) => ({ ...f, step: 'search' }))} />}
      {onMapScreen && (walk.active ? <TurnCard maneuver={maneuver} /> : <SearchPill destination={commute.end.label} usual={commute.id === DEMO_COMMUTE.id} onClick={() => openFind()} />)}
      {onMapScreen && <SideRail panel={s?.type === 'alerts' ? 'alerts' : panel} onPanel={onRail} alertCount={onRoute.length} low={walk.active} />}
      {onMapScreen && (
        <RoundButtons
          low={walk.active}
          listening={listening}
          onSettings={() => setSheet({ type: 'settings' })}
          onListen={openSound}
          onRecenter={() => setRecenterKey((k) => k + 1)}
        />
      )}
      {rideVehicles && (
        <div className="float rides-chip" role="status">
          <IconScooter width={18} height={18} />
          <span>
            {rides.status === 'loading' && !rides.data ? 'Finding scooters and e-bikes…'
              : rideVehicles.length ? `${ridesCount(rideVehicles)} nearby, tap one to unlock` : 'No scooters or e-bikes parked close by'}
          </span>
          <button onClick={() => setShowRides(false)} aria-label="Hide scooters and e-bikes"><IconClose width={14} height={14} strokeWidth={2.4} /></button>
        </div>
      )}
      {onMapScreen && !online && <div className="banner">You’re offline, so this is your saved route. New reports will wait until you reconnect.</div>}
      {onMapScreen && walk.gpsError && <div className="banner">Location: {walk.gpsError}</div>}

      {panel === 'nearby' && !finding && (
        <BriefPage
          reports={markerReports}
          recentCalls={recentCalls}
          destination={commute.end.label}
          here={currentCoord()}
          placeOf={placeOf}
          onSelect={(id) => setSheet({ type: 'confirm', id })}
          onClose={() => setPanel('main')}
        />
      )}
      {tab === 'profile' && !finding && panel !== 'nearby' && (
        <ProfilePage onSettings={() => setSheet({ type: 'settings' })} />
      )}

      <div className={`sheet-layer ${layer} ${showNav ? '' : 'no-nav'}`} key={layer}>{content}</div>
      {screen}
      {toast && <div className="toast" role="status">{toast}</div>}
      {showNav && <BottomNav tab={panel === 'nearby' ? null : tab} onTab={onTab} />}
      {welcome && !walk.active && (
        <Welcome
          dark={theme === 'dark'}
          onFind={(q) => openFind(q)}
          onSkip={() => setWelcome(false)}
        />
      )}

      <input
        ref={photoInput}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => {
          handlePhoto(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <DeviceChrome />
    </div>
    </div>
    </RidesMapContext.Provider>
  );
}

// "3 scooters and 2 e-bikes" for the map chip.
function ridesCount(vehicles) {
  const s = vehicles.filter((v) => v.kind === 'scooter').length;
  const b = vehicles.length - s;
  const parts = [s && `${s} scooter${s === 1 ? '' : 's'}`, b && `${b} e-bike${b === 1 ? '' : 's'}`].filter(Boolean);
  return parts.join(' and ');
}

function officialNote(official, dark) {
  if (official.state === 'error') return 'City data (DataSF) is unreachable right now: comparing walker reports only.';
  if (!official.fetchedAt) return 'Loading city data from DataSF…';
  const mins = Math.round((Date.now() - official.fetchedAt) / 60000);
  return `Scored on streetlight outages${dark ? '' : ' (after sunset)'}, closures, walker reports and police data from DataSF. Updated ${mins < 1 ? 'just now' : `${mins} min ago`}.`;
}
