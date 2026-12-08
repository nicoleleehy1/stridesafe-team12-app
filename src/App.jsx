import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import MapView from './components/MapView.jsx';
import { BottomNav, SearchPill, SideRail, TurnCard } from './components/Chrome.jsx';
import {
  AlertsSheet, AnalyzingSheet, ArrivedSheet, ConfirmSheet, DetourSheet, ListenPermissionSheet, ListeningSheet, MicOffSheet, NoticeSheet,
  PostedSheet, ReportChooser, ReviewSheet, SafetySheet, SoundReportSheet, UsualWalkSheet, WalkingCard, LOW_CONFIDENCE,
} from './components/Sheets.jsx';
import { ProfilePage, SettingsSheet } from './components/ActivityView.jsx';
import { CompareRoutesSheet, DrawHintBar, DrawRouteSheet, FindDestinationSheet, PickOnMapBar } from './components/DestinationSheets.jsx';
import { Welcome } from './components/Welcome.jsx';
import { DEMO_COMMUTE } from './data/seed.js';
import { categoryInfo } from './data/categories.js';
import { callApi } from './lib/api.js';
import { NEAR_ROUTE_M, ON_ROUTE_M } from './lib/hazards.js';
import { bboxOf, distanceToLine, haversine } from './lib/geo.js';
import { rememberPlace, reversePlace, SF_BBOX } from './lib/geocode.js';
import { avoidPolygons, preferWaypoints, touchesAvoided, traceShape } from './lib/drawnRoute.js';
import { useOfficialReports } from './lib/officialReports.js';
import { getBikeRoute, getDrawnRoute, getWalkingRoute, snapToPaths } from './lib/routing.js';
import { isDark } from './lib/sun.js';
import { defaultOption, useRouteOptions } from './lib/useRouteOptions.js';
import { nextManeuver, streetNear } from './lib/format.js';
import { resizeImage, speak } from './lib/media.js';
import { placeName, usePlacesVersion } from './lib/places.js';
import {
  activeReports, addReport, confirmReport, dismissReport, eventStore, ledgerStore, logEvent, logFailure, removeReport, reportStore, settingsStore, useStore,
} from './lib/store.js';
import { useAdaptiveRoute } from './lib/useAdaptiveRoute.js';
import { makeVoiceConfirm, useAudioReporting } from './lib/useAudioReporting.js';
import { classifyPhrase, useTriggerWords } from './lib/triggerWords.js';
import { useWalk } from './lib/useWalk.js';
import { RidesMapContext } from './lib/rides.js';
import { useScooters, useTransit } from './lib/useTransit.js';
import { buildSegments } from './lib/tripPlan.js';
import { TripGuide } from './components/TripGuide.jsx';
import { IconClose, IconScooter } from './components/Icons.jsx';
import { pushReport, pushVote, startSharing, undoShared } from './lib/sharedReports.js';
import { DeviceChrome } from './components/DeviceChrome.jsx';
import { AskMaps } from './components/gm/AskMaps.jsx';
import { ChoosePlace } from './components/gm/ChoosePlace.jsx';
import { ContributeBody, ContributeHead } from './components/gm/ContributePage.jsx';
import { ExploreBody } from './components/gm/Explore.jsx';
import { GmChips, GmNav, GmSearchPill, LayersCard, MapFabs } from './components/gm/GmChrome.jsx';
import { GI } from './components/gm/GmIcons.jsx';
import { GmSheet } from './components/gm/GmSheet.jsx';
import { PlaceBody, PlaceHead } from './components/gm/PlaceSheet.jsx';
import { ReviewComposer } from './components/gm/ReviewComposer.jsx';
import { TrendingBody, TrendingHead } from './components/gm/Trending.jsx';
import { YouBody, YouHead, YouTrail } from './components/gm/YouPage.jsx';
import { TransitNearby } from './components/TransitNearby.jsx';
import { useAreaName } from './lib/gm/area.js';
import { iconForPlace, PIN_ICON, useNews, usePlaces } from './lib/gm/explore.js';
import { addReview, isSaved, saveTrip, savedStore, setHomeWork, setName, togglePlace, useSaved } from './lib/gm/saved.js';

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
  const saved = useSaved();
  // Where the walker is: real GPS if they allow it and are in San Francisco, otherwise the demo office.
  const [userLoc, setUserLoc] = useState(null);
  const [located, setLocated] = useState(false);
  useEffect(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (p) => { const c = [p.coords.longitude, p.coords.latitude]; if (inSF(c)) { setUserLoc(c); setLocated(true); } },
      () => {},
      { timeout: 8000, maximumAge: 120000 },
    );
  }, []);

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
  const [tripPlan, setTripPlan] = useState(null); // {trip, segs, i, rideCoords, rideM, dest}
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

  const currentCoord = useCallback(() => walk.pos || userLoc || commute.start.coord, [walk.pos, userLoc, commute]);

  /* ---------- feature 02: audio ---------- */
  const onAudioDraft = useCallback((draft) => {
    if (draft.confidence < LOW_CONFIDENCE) {
      setSheet({ type: 'notice', draft, reason: 'The sound wasn’t clear enough to label. Choose what you heard.' });
    } else setSheet({ type: 'sound', draft });
  }, []);
  const audio = useAudioReporting({ getCoord: currentCoord, onDraft: onAudioDraft, onNotice: notify });
  const voiceConfirm = useMemo(() => makeVoiceConfirm(), []);
  const listening = audio.state !== 'off';

  // Trigger phrases ("help", "I'm scared", "reroute me") while sound detection is on.
  const onPhrase = useCallback(({ kind, heard }) => {
    logEvent('Trigger phrase heard', kind === 'danger' ? 'Danger phrase' : 'Reroute request');
    speak(kind === 'danger' ? 'Are you okay? I can find a safer way or call 911.' : 'Looking for a safer way.');
    setSheet({ type: 'safety', kind, heard });
  }, []);
  useTriggerWords({ active: listening, onHeard: onPhrase });
  const simulatePhrase = useCallback((text) => { const kind = classifyPhrase(text); if (kind) onPhrase({ kind, heard: text }); }, [onPhrase]);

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

  /* ---------- guided transit / scooter trips ---------- */
  async function runSegment(plan, i) {
    const seg = plan.segs[i];
    if (!seg) { finishTrip(plan); return; }
    if (seg.kind === 'walk') {
      try {
        const r = await getWalkingRoute(seg.from, seg.to);
        setTripPlan({ ...plan, i, rideCoords: null });
        setCommute({ id: `trip-${Date.now()}`, name: `To ${seg.label}`, start: { label: 'Start', coord: seg.from }, end: { label: seg.label, coord: seg.to }, route: r });
        setArrived(false);
        setPendingStart(true);
      } catch (err) {
        notify('Couldn’t plan that walk. Open the trip in its app instead.');
        setTripPlan(null);
      }
      return;
    }
    let coords = seg.toCoord && seg.fromCoord ? [seg.fromCoord, seg.toCoord] : null;
    let rideM = null;
    if (seg.bike) {
      const known = plan.trip.bikeRoute;
      try {
        const r = known || await getBikeRoute(seg.fromCoord, seg.toCoord);
        coords = r.coords; rideM = r.distanceM;
      } catch { /* straight line is fine */ }
    }
    setTripPlan({ ...plan, i, rideCoords: coords, rideM });
    setArrived(false);
    speak(seg.bike ? `Unlock the ${seg.name}.` : `Take the ${seg.line}.`);
  }
  function finishTrip(plan) {
    setTripPlan(null);
    setCommute((c) => ({ ...c, end: { label: plan.dest.name, coord: plan.dest.coord } }));
    setArrived(true);
    logEvent('Arrived', plan.dest.name);
  }
  function startTrip(trip) {
    const plan = { trip, segs: buildSegments(trip, { from: find.start.coord, to: find.place.coord, toName: find.place.name }), i: 0, dest: { name: find.place.name, coord: find.place.coord } };
    rememberPlace(find.place);
    logEvent('Trip started', `To ${find.place.name}`);
    setFind(null);
    runSegment(plan, 0);
  }
  function tripNext() {
    if (!tripPlan) return;
    const next = tripPlan.i + 1;
    if (next >= tripPlan.segs.length) finishTrip(tripPlan);
    else runSegment(tripPlan, next);
  }

  function endWalk(reason = 'Walk ended') {
    setTripPlan(null);
    walk.stop();
    audio.stop();
    logEvent(reason, commute.end.label);
  }
  useEffect(() => {
    if (walk.arrived && walk.active === false && !arrived && tripPlan) {
      audio.stop();
      tripNext();
      return;
    }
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
  const showingOffer = route.offerOpen && !sheet && walk.active;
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

  /* ---------- Google Maps style shell: Explore, place, search, Ask Maps ---------- */
  const SF_CENTER = [-122.4394, 37.7649];
  const [basemap, setBasemap] = useState('standard');
  const [layersOpen, setLayersOpen] = useState(false);
  const [showReports, setShowReports] = useState(true);
  const [mapView, setMapView] = useState(null); // live camera {center, zoom, bounds}
  const [viewReq, setViewReq] = useState(null); // moves the camera: {key, center|bounds, zoom, padBottom}
  const [exSnap, setExSnap] = useState(1);
  const [placeSnap, setPlaceSnap] = useState(1);
  const [chip, setChip] = useState(null); // home | work | bart | bus | scooters | late
  const [place, setPlace] = useState(null);
  const [trending, setTrending] = useState(false);
  const [searching, setSearching] = useState(null); // {mode: 'search' | 'home' | 'work', listen?}
  const [ask, setAsk] = useState(null); // {initial}
  const [review, setReview] = useState(null);
  const [youSub, setYouSub] = useState(null);
  const [chipSnap, setChipSnap] = useState(0);
  const here = userLoc || DEMO_COMMUTE.start.coord;
  const center = mapView?.center || SF_CENTER;
  const areaName = useAreaName(mapView);
  const news = useNews();
  const trendQ = usePlaces(center, 'trending', here);
  const sightQ = usePlaces(center, 'sights', here);
  const lateQ = usePlaces(chip === 'late' ? center : null, 'late', here);
  const transitQ = useTransit(here);
  const scooterQ = useScooters(here);
  const wiki = trendQ.source === 'wikipedia';
  const trendingPlaces = wiki ? trendQ.places.slice(0, 6) : trendQ.places;
  const sights = wiki ? { ...trendQ, places: trendQ.places.slice(6, 14) } : sightQ;
  const flyTo = (coord, zoom = 15.6, padBottom = 280) => setViewReq({ key: Date.now(), center: coord, zoom, padBottom });
  const fitTo = (coords, padBottom = 480) => {
    if (!coords.length) return;
    setViewReq({ key: Date.now(), bounds: bboxOf(coords), padBottom, zoom: 15 });
  };

  function openPlace(p, { remember = true } = {}) {
    if (remember && p.source !== 'google' && p.source !== 'wikipedia') rememberPlace(p);
    setSearching(null); setTrending(false); setChip(null); setAsk(null); setTab('map'); setPanel('main'); setWelcome(false);
    setPlace(p);
    setPlaceSnap(1);
    flyTo(p.coord, 16, 480);
  }
  function closePlace() { setPlace(null); }
  const startPoint = () => (userLoc ? { label: 'Your location', coord: userLoc } : DEMO_COMMUTE.start);
  function placeDirections(auto = false) {
    const p = place;
    if (!p) return;
    rememberPlace({ id: p.id, name: p.name, where: p.where || p.address || '', coord: p.coord });
    setPlace(null);
    setFind({ step: 'compare', start: startPoint(), place: { id: p.id, name: p.name, where: p.where || p.address || '', coord: p.coord }, selected: null, autostart: auto });
  }
  async function share(p) {
    const url = `https://www.openstreetmap.org/?mlat=${p.coord[1]}&mlon=${p.coord[0]}#map=17/${p.coord[1]}/${p.coord[0]}`;
    try {
      if (navigator.share) await navigator.share({ title: p.name, url });
      else { await navigator.clipboard.writeText(url); notify('Link copied.'); }
    } catch { /* cancelled */ }
  }
  function pickChip(id) {
    if (chip === id) { setChip(null); setShowRides(false); return; }
    setPlace(null); setTrending(false);
    if (id === 'home' || id === 'work') {
      const h = id === 'home' ? saved.home : saved.work;
      if (!h) { setSearching({ mode: id }); return; }
      setChip(null);
      openPlace({ ...h, id: `saved-${id}`, name: h.name }, { remember: false });
      return;
    }
    setChip(id);
    setChipSnap(0);
    if (id === 'scooters') { setShowRides(true); setViewReq({ key: Date.now(), center: here, zoom: 16, padBottom: 480 }); }
    else { setShowRides(false); if (id === 'bart' || id === 'bus') flyTo(here, 14.8, 480); }
  }
  function closeChip() { setChip(null); setShowRides(false); }
  function openTrending() {
    setPlace(null); setChip(null);
    setTrending(true);
    setChipSnap(0);
    const pts = [...trendingPlaces.map((p) => p.coord), ...news.items.filter((n) => n.place).map((n) => n.place.coord)];
    fitTo(pts, 480);
  }
  function submitSearchPick(p) {
    const mode = searching?.mode;
    if (mode === 'home' || mode === 'work') {
      setHomeWork(mode, p);
      setSearching(null);
      notify(`${mode === 'home' ? 'Home' : 'Office'} set to ${p.name}.`);
      const h = savedStore.get()[mode];
      openPlace({ ...h, id: `saved-${mode}`, name: h.name }, { remember: false });
      return;
    }
    openPlace(p);
  }
  function showAskRoute(t) {
    setAsk(null);
    setTab('map');
    setFind({ step: 'compare', start: { label: t.from.name, coord: t.from.coord }, place: t.to, selected: null });
  }
  const askCtx = {
    home: saved.home, work: saved.work, here: { coord: here, name: 'Your location' }, area: areaName,
    reports: scoringReports, signals: official.signals, dark, maxDetourPct: settings.maxDetourPct,
  };
  const myReports = allReports.filter((r) => r.mine);
  const confirmedCount = useStore(eventStore).filter((e) => /confirmed a report/i.test(e.title)).length;
  const nearbyAll = markerReports;
  const poiList = useMemo(() => {
    const pins = [];
    const rated = (list, tone) => list.map((p) => ({ id: p.id, coord: p.coord, name: p.name, rating: p.rating ?? null, icon: iconForPlace(p), tone, label: p.rating == null ? p.name : null }));
    if (trending) {
      pins.push(...rated(trendingPlaces, 'red'));
      news.items.filter((n) => n.place).forEach((n) => pins.push({ id: n.id, coord: n.place.coord, name: n.title, icon: PIN_ICON.news, tone: 'dark', label: null }));
    } else if (chip === 'late') pins.push(...rated(lateQ.places, 'red'));
    else if (chip === 'bart' || chip === 'bus') {
      for (const s of transitQ.stops) {
        const isBart = s.agency === 'BA';
        if ((chip === 'bart') === isBart) pins.push({ id: `stop-${s.agency}-${s.id}`, coord: s.coord, name: s.name, icon: isBart ? PIN_ICON.train : PIN_ICON.bus, tone: isBart ? 'blue' : 'blue', label: s.name });
      }
    }
    return pins;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trending, chip, trendingPlaces, news.items, lateQ.places, transitQ.stops]);
  // Once the nearest stops are known, frame them together with you.
  useEffect(() => {
    if (chip !== 'bart' && chip !== 'bus') return;
    const pts = transitQ.stops.filter((s) => (chip === 'bart') === (s.agency === 'BA')).map((s) => s.coord);
    if (pts.length) fitTo([here, ...pts], 480);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chip, transitQ.stops.length]);
  const latestAlerts = useMemo(
    () => [...markerReports].sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0)).slice(0, 10),
    [markerReports],
  );
  function onPoi(id) {
    const p = [...trendingPlaces, ...lateQ.places].find((x) => x.id === id);
    if (p) { openPlace(p, { remember: false }); return; }
    const n = news.items.find((x) => x.id === id);
    if (n) window.open(n.link, '_blank', 'noopener');
  }
  // "Start" on a place: pick the best route and begin once it is ready.
  useEffect(() => {
    if (find?.autostart && find.step === 'compare' && find.selected && compare.state === 'ready' && compare.options.length) startFromCompare();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [find?.autostart, find?.step, find?.selected, compare.state, compare.options.length]);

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
    if (t === 'report' || t === 'profile') setSheet(null);
    setPlace(null); setTrending(false); setChip(null); setSearching(null); setAsk(null); setReview(null); setYouSub(null); setLayersOpen(false);
  }
  function closeSheet() {
    setSheet(null);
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
      <ChoosePlace
        placeholder="Where to?"
        near={find.start.coord}
        home={saved.home}
        work={saved.work}
        nearby={[...trendingPlaces, ...sights.places]}
        onPick={pickPlace}
        onChooseOnMap={() => setFind((f) => ({ ...f, step: 'pick' }))}
        onBack={() => setFind(null)}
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
        onStartTrip={startTrip}
        onChange={() => setFind((f) => ({ ...f, step: 'search', place: null, selected: null, drawn: null, strokes: [] }))}
        onDraw={() => openDraw()}
        onRecenter={() => setRecenterKey((k) => k + 1)}
        saved={saved.trips.some((t) => t.id === `${find.start.coord.join(',')}>${find.place.coord.join(',')}`)}
        onSave={() => {
          const o = selectedOption || compare.options[0];
          if (!o) return;
          saveTrip({ from: { name: find.start.label, coord: find.start.coord }, to: { id: find.place.id, name: find.place.name, where: find.place.where, coord: find.place.coord }, minutes: o.route.durationMin, via: o.via || '' });
          notify('Route saved to You.');
        }}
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
    content = <ListeningSheet audio={audio} onUploadClip={audio.uploadClip} onClose={closeSheet} onSimulatePhrase={simulatePhrase} />;
  } else if (s?.type === 'safety') {
    const canReroute = Boolean(route.alt) && route.using !== 'alt';
    content = (
      <SafetySheet
        kind={s.kind}
        heard={s.heard}
        canReroute={canReroute}
        rerouted={route.using === 'alt'}
        onReroute={() => { acceptDetour(); }}
        onClose={closeSheet}
      />
    );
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
  } else if (tab === 'profile' || tab === 'report' || panel === 'nearby') {
    content = null; // full pages below
  } else if (showingOffer) {
    // Mid-walk a detour needs an answer, so it can't be shrunk.
    layer = 'dock';
    content = <DetourSheet route={route} placeOf={placeOf} onAccept={acceptDetour} onDecline={route.decline} collapsible={!walk.active} {...dockProps} />;
  } else if (tripPlan && tripPlan.segs[tripPlan.i]?.kind === 'ride' && !walk.active && !pendingStart) {
    layer = 'dock';
    content = <TripGuide plan={tripPlan} onNext={tripNext} onEnd={() => setTripPlan(null)} {...dockProps} />;
  } else if (arrived) {
    layer = 'dock';
    content = <ArrivedSheet commute={commute} onDone={() => { setArrived(false); }} onActivity={() => { setArrived(false); setTab('profile'); }} />;
  } else if (walk.active) {
    layer = 'dock';
    content = <WalkingCard walk={walk} route={route} commute={commute} onReport={() => setSheet({ type: 'chooser' })} onEnd={() => endWalk()} {...dockProps} />;
  } else {
    content = null; // idle: the Explore sheet is the home screen
  }

  const finding = Boolean(find);
  const modal = content && layer === 'modal';
  // A modal sheet takes the tab bar's place; the bar comes back when it closes.
  const gmOverlay = Boolean(ask || searching || review || youSub);
  const showNav = !screen && !finding && !modal && !gmOverlay;
  const onMapScreen = !finding && tab === 'map' && panel !== 'nearby';
  // Idle Explore: nothing is walking, being compared or answered.
  const gmMode = onMapScreen && !walk.active && !arrived && !pendingStart && !tripPlan && !sheet && !showingOffer;
  const exploring = !(walk.active || arrived || pendingStart || tripPlan || (find && find.step !== 'search' && find.step !== 'pick'));
  const rideVehicles = showRides && onMapScreen ? rides.data?.vehicles || [] : null;
  const others = compare.options.filter((o) => o.id !== find?.selected);
  const rideSeg = tripPlan && tripPlan.segs[tripPlan.i]?.kind === 'ride' && !walk.active ? tripPlan.segs[tripPlan.i] : null;
  const mapStart = rideSeg ? { label: rideSeg.fromName, coord: rideSeg.fromCoord } : comparing ? find.start : commute.start;
  const mapEnd = rideSeg ? { label: rideSeg.toName || tripPlan.dest.name, coord: rideSeg.toCoord } : comparing ? { label: find.place.name, coord: find.place.coord } : commute.end;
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
        start={exploring ? { ...mapStart, hidden: true } : mapStart}
        end={exploring ? { ...mapEnd, hidden: true } : mapEnd}
        basemap={basemap}
        explore={exploring}
        view={viewReq}
        onView={setMapView}
        pois={poiList}
        onPoi={onPoi}
        pin={place ? { coord: place.coord } : null}
        activeCoords={exploring ? null : rideSeg ? tripPlan.rideCoords : drawingStep ? null : find?.step === 'compare' ? selectedOption?.route.coords : altPreview || route.active?.coords}
        usualCoords={exploring ? null : drawingStep ? compare.options.find((o) => o.id === 'opt-0')?.route.coords : find?.step === 'compare' ? others[0]?.route.coords : showUsual ? route.usual?.coords : null}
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
        reports={showReports ? markerReports : []}
        labelIds={avoidedIds}
        user={walk.pos || userLoc || DEMO_COMMUTE.start.coord}
        selectedId={selectedId}
        onSelectReport={(id) => setSheet({ type: 'confirm', id })}
        recenterKey={recenterKey}
        follow={walk.active}
        hold={drawingStep || (find?.step === 'compare' && find.selected === 'opt-drawn')}
        mode={exploring ? (settings.mapMode || '2d') : (settings.mapMode || '3d')}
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
      {onMapScreen && walk.active && <TurnCard maneuver={maneuver} />}
      {onMapScreen && (walk.active || arrived || pendingStart || tripPlan) && <SideRail panel={s?.type === 'alerts' ? 'alerts' : panel} onPanel={onRail} alertCount={onRoute.length} low={walk.active} />}
      {onMapScreen && (walk.active || arrived || pendingStart || tripPlan) && (
        <MapFabs
          route
          located
          listening={listening}
          onListen={openSound}
          onSettings={() => setSheet({ type: 'settings' })}
          onLocate={() => setRecenterKey((k) => k + 1)}
          onAlerts={() => setShowReports((v) => !v)}
          alertsOn={showReports}
        />
      )}
      {rideVehicles && !gmMode && (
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

      {youSub === 'activity' && (
        <div className="gm-overlay">
          <button className="gm-back" onClick={() => setYouSub(null)}><GI n="back" size={24} />You</button>
          <ProfilePage onSettings={() => { setYouSub(null); setSheet({ type: 'settings' }); }} />
        </div>
      )}

      {/* ---- Google Maps style shell ---- */}
      {gmMode && !gmOverlay && (
        <>
          <div className="gm-top">
            <GmSearchPill
              name={saved.name}
              onSearch={() => setSearching({ mode: 'search' })}
              onMic={() => setSearching({ mode: 'search', listen: true })}
              onAsk={() => setAsk({})}
              onProfile={() => onTab('profile')}
            />
            <GmChips
              active={chip}
              onPick={pickChip}
              chips={[
                { id: 'home', label: 'Home', icon: 'home' },
                { id: 'work', label: saved.work?.kind || 'Office', icon: 'work' },
                { id: 'bart', label: 'BART', icon: 'train' },
                { id: 'bus', label: 'Bus', icon: 'bus' },
                { id: 'scooters', label: 'Scooters', icon: 'scooter' },
                { id: 'late', label: 'Open late', icon: 'restaurant' },
              ]}
            />
          </div>
          <MapFabs
            located={located}
            onLayers={() => setLayersOpen((o) => !o)}
            onLocate={() => { setRecenterKey((k) => k + 1); }}
            onSettings={() => setSheet({ type: 'settings' })}
            onAlerts={() => setShowReports((v) => !v)}
            alertsOn={showReports}
          />
          {layersOpen && (
            <LayersCard
              basemap={basemap}
              onBasemap={(b) => { setBasemap(b); setLayersOpen(false); }}
              mode={settings.mapMode || '2d'}
              onMode={(m) => settingsStore.set((x) => ({ ...x, mapMode: m }))}
              showReports={showReports}
              onShowReports={setShowReports}
              onClose={() => setLayersOpen(false)}
            />
          )}

          {place ? (
            <GmSheet key="place" snaps={['min', 'half', 'full']} snap={placeSnap} onSnap={setPlaceSnap} label={place.name}
              {...PlaceHead({ place, saved: isSaved(saved, place), onSave: () => togglePlace(place), onShare: () => share(place), onClose: closePlace })}>
              <PlaceBody
                place={place}
                from={here}
                nearby={allReports}
                reviews={saved.reviews}
                onDirections={() => placeDirections(false)}
                onStart={() => placeDirections(true)}
                onAsk={() => setAsk({ initial: `Is it safe to walk to ${place.name} right now?` })}
                onShare={() => share(place)}
                onReview={() => setReview(place)}
                onReport={() => { setTab('report'); setPlace(null); }}
              />
            </GmSheet>
          ) : trending ? (
            <GmSheet key="trend" snaps={['half', 'full']} snap={chipSnap} onSnap={setChipSnap} label="Trending on Maps"
              head={<TrendingHead />}
              trail={<button className="gm-circle" onClick={() => setTrending(false)} aria-label="Close"><GI n="close" size={24} /></button>}>
              <TrendingBody
                places={trendingPlaces}
                news={news.items}
                saved={(p) => isSaved(saved, p)}
                onSave={togglePlace}
                onPlace={(p) => openPlace(p, { remember: false })}
                onNews={(n) => window.open(n.link, '_blank', 'noopener')}
              />
            </GmSheet>
          ) : chip ? (
            <GmSheet key={`chip-${chip}`} snaps={['half', 'full']} snap={chipSnap} onSnap={setChipSnap} label="Nearby"
              head={<h1 className="gm-title">{{ bart: 'BART near you', bus: 'Muni near you', scooters: 'Scooters near you', late: 'Open late' }[chip]}</h1>}
              trail={<button className="gm-circle" onClick={closeChip} aria-label="Close"><GI n="close" size={24} /></button>}>
              {chip === 'late' ? (
                lateQ.status === 'loading' ? <p className="gm-empty">Looking for places that are open now…</p> : (
                  <TrendingBody places={lateQ.places} news={[]} saved={(p) => isSaved(saved, p)} onSave={togglePlace} onPlace={(p) => openPlace(p, { remember: false })} onNews={() => {}} />
                )
              ) : (
                <TransitNearby coord={here} only={chip === 'bus' ? 'muni' : chip} bare />
              )}
            </GmSheet>
          ) : (
            <GmSheet key="explore" snaps={['min', 'peek', 'full']} snap={exSnap} onSnap={setExSnap} label="Explore"
              head={<h1 className="gm-area">{areaName}</h1>}>
              <ExploreBody
                name={saved.name}
                trending={{ ...trendQ, places: trendingPlaces }}
                sights={sights}
                news={news}
                usual={{ name: commute.name, sub: `${route.usual ? `${route.usual.durationMin} min walk` : 'Your usual walk'}${route.decision?.outcome === 'reroute' ? ', safer route ready' : ''}` }}
                onAsk={(prompt) => setAsk({ initial: prompt })}
                onPlace={(p) => openPlace(p, { remember: false })}
                onSeeTrending={openTrending}
                onSeeAllSights={() => { setExSnap(2); }}
                alerts={latestAlerts}
                placeOf={placeOf}
                rides={{ stops: transitQ.stops, scooters: scooterQ.data, status: transitQ.status }}
                onAlert={(id) => setSheet({ type: 'confirm', id })}
                onScooters={() => pickChip('scooters')}
                onOpenLate={() => pickChip('late')}
                onStartUsual={startWalk}
              />
            </GmSheet>
          )}
        </>
      )}

      {tab === 'profile' && !finding && !modal && !gmOverlay && panel !== 'nearby' && (
        <GmSheet key="you" snaps={['full']} label="You" head={<YouHead />} trail={<YouTrail onAlerts={() => { setTab('map'); setSheet({ type: 'alerts' }); }} count={onRoute.length} />}>
          <YouBody
            saved={saved}
            alertCount={onRoute.length}
            onPlace={(p) => { setTab('map'); openPlace(p, { remember: false }); }}
            onTrip={(t) => { setTab('map'); setFind({ step: 'compare', start: t.from, place: t.to, selected: null }); }}
            onHomeWork={(k) => { setTab('map'); pickChip(k); }}
            onActivity={() => setYouSub('activity')}
            onSettings={() => setSheet({ type: 'settings' })}
            onName={() => { const n = window.prompt('Your name', saved.name || ''); if (n != null) setName(n); }}
          />
        </GmSheet>
      )}
      {tab === 'report' && !finding && !modal && !gmOverlay && panel !== 'nearby' && (
        <GmSheet key="contribute" snaps={['full']} label="Contribute" head={<ContributeHead />}>
          <ContributeBody
            name={saved.name}
            mine={myReports}
            confirmed={confirmedCount}
            reviews={saved.reviews.length}
            listening={listening}
            onPhoto={openCamera}
            onPostPhoto={openCamera}
            onSound={() => setSheet(listening ? { type: 'listening' } : { type: 'permission' })}
            onDescribe={() => setSheet({ type: 'notice', draft: { source: 'manual', coord: currentCoord(), aiGenerated: false } })}
            onStreet={() => setSheet({ type: 'notice', reason: 'Pick what changed on this street.', draft: { source: 'manual', coord: currentCoord(), aiGenerated: false } })}
            onReview={() => setReview(place || { id: 'review-here', name: areaName || 'San Francisco', coord: here })}
            onListen={openSound}
            onProfile={() => onTab('profile')}
          />
        </GmSheet>
      )}

      {ask && (
        <AskMaps
          name={saved.name}
          ctx={askCtx}
          initial={ask.initial}
          onClose={() => setAsk(null)}
          onRoute={showAskRoute}
          onNearby={(c) => { setAsk(null); setTab('map'); pickChip(c === 'open_late' ? 'late' : c); }}
          onReport={() => { setAsk(null); setTab('report'); }}
          onNeed={(k) => { setAsk(null); setSearching({ mode: k }); }}
        />
      )}
      {searching && (
        <ChoosePlace
          placeholder={searching.mode === 'home' ? 'Set your home' : searching.mode === 'work' ? 'Set your office' : 'Search here'}
          near={here}
          home={searching.mode === 'search' ? saved.home : null}
          work={searching.mode === 'search' ? saved.work : null}
          nearby={[...trendingPlaces, ...sights.places]}
          autoListen={searching.listen}
          onPick={submitSearchPick}
          onBack={() => setSearching(null)}
        />
      )}
      {review && (
        <ReviewComposer
          place={review}
          choices={[...(place ? [place] : []), ...saved.places, review].filter((p, i, a) => a.findIndex((q) => q.id === p.id) === i)}
          name={saved.name}
          onPlace={setReview}
          onClose={() => setReview(null)}
          onPost={(r) => { addReview(r); setReview(null); notify('Review saved on this device.'); }}
        />
      )}

      <div className={`sheet-layer ${layer} ${showNav ? '' : 'no-nav'}`} key={layer}>{content}</div>
      {screen}
      {toast && <div className="toast" role="status">{toast}</div>}
      {showNav && <GmNav tab={panel === 'nearby' ? null : tab} onTab={onTab} />}
      {welcome && !walk.active && (
        <Welcome
          dark={theme === 'dark'}
          onFind={(q) => { setWelcome(false); setSearching({ mode: 'search', q }); }}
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
