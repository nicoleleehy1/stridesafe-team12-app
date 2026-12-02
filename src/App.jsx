import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import MapView from './components/MapView.jsx';
import { BottomNav, RoundButtons, SearchPill, SideRail, TurnCard } from './components/Chrome.jsx';
import {
  AnalyzingSheet, ArrivedSheet, ConfirmSheet, DetourSheet, ListenPermissionSheet, ListeningSheet, MicOffSheet, NoticeSheet,
  PostedSheet, ReportChooser, ReviewSheet, SoundReportSheet, UsualWalkSheet, WalkingCard, LOW_CONFIDENCE,
} from './components/Sheets.jsx';
import { ActivitySheet, NearbyPage, SettingsSheet } from './components/ActivityView.jsx';
import { DEMO_COMMUTE } from './data/seed.js';
import { categoryInfo } from './data/categories.js';
import { callApi } from './lib/api.js';
import { ON_ROUTE_M } from './lib/hazards.js';
import { distanceToLine, haversine } from './lib/geo.js';
import { nextManeuver, streetNear } from './lib/format.js';
import { resizeImage, speak } from './lib/media.js';
import { placeName, usePlacesVersion } from './lib/places.js';
import {
  activeReports, addReport, confirmReport, dismissReport, ledgerStore, logEvent, removeReport, reportStore, settingsStore, useStore,
} from './lib/store.js';
import { useAdaptiveRoute } from './lib/useAdaptiveRoute.js';
import { makeVoiceConfirm, useAudioReporting } from './lib/useAudioReporting.js';
import { useWalk } from './lib/useWalk.js';

const CONFIRM_PROMPT_M = 45;

export default function App() {
  const commute = DEMO_COMMUTE;
  const allReports = useStore(reportStore);
  useStore(ledgerStore);
  const settings = useStore(settingsStore);

  // Re-filter expiries once a minute.
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 60000);
    return () => clearInterval(id);
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const reports = useMemo(() => activeReports(allReports), [allReports, tick]);

  const route = useAdaptiveRoute(commute, reports);
  const walk = useWalk(route.active?.coords, { demo: settings.demoWalk });

  // sheet = an explicit screen the user opened; null shows the default for the mode.
  const [sheet, setSheet] = useState(null);
  const [panel, setPanel] = useState('main'); // rail: main | alerts | nearby
  const [tab, setTab] = useState('map'); // nav: map | report | profile
  const [toast, setToast] = useState(null);
  const [recenterKey, setRecenterKey] = useState(0);
  const [online, setOnline] = useState(navigator.onLine);
  const [arrived, setArrived] = useState(false);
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
    logEvent('Route updated', `${via ? `Via ${via} · ` : ''}${extra > 0 ? `${extra} minutes longer` : 'same time'}`);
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
    logEvent(`${categoryInfo(report.category).label} report posted`, placeOf(report.coord));
    setSheet({ type: 'posted', report });
  }
  function undo(report) {
    removeReport(report.id);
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
  const markerReports = useMemo(
    () => reports.map((r) => (route.usual ? { ...r, distanceM: Math.round(distanceToLine(r.coord, route.usual.coords)) } : r)),
    [reports, route.usual],
  );
  const showingOffer = route.offerOpen && !sheet;
  const altPreview = showingOffer && route.decision?.outcome === 'reroute' ? route.alt?.coords : null;
  const showUsual = route.using === 'alt' || altPreview;
  const maneuver = walk.active ? nextManeuver(route.active, walk.alongM) : null;
  const selectedId = sheet?.type === 'confirm' ? sheet.id : null;
  const selectedReport = selectedId ? allReports.find((r) => r.id === selectedId) : null;

  function onRail(p) {
    setPanel(p);
    setSheet(p === 'alerts' ? { type: 'alerts' } : null);
  }
  function onTab(t) {
    setTab(t);
    setPanel('main');
    if (t === 'map') setSheet(null);
    if (t === 'report') setSheet({ type: 'chooser' });
    if (t === 'profile') setSheet({ type: 'activity' });
  }
  function closeSheet() {
    setSheet(null);
    setTab('map');
    if (panel === 'alerts') setPanel('main');
  }

  /* ---------- which sheet ---------- */
  let content = null;
  let dim = true;
  const s = sheet;
  if (s?.type === 'permission') {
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
    content = (
      <NoticeSheet
        reason={s.reason}
        photo={s.photo}
        initial={s.draft.aiGenerated && s.draft.category !== 'other' ? s.draft.category : null}
        onContinue={(category) => setSheet({ type: 'review', draft: { ...s.draft, category, title: categoryInfo(category).label, aiEdited: s.draft.aiGenerated } })}
        onCancel={() => { if (s.draft.source === 'audio') logEvent('Sound check dismissed', 'Nothing posted'); closeSheet(); }}
      />
    );
  } else if (s?.type === 'sound') {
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
        onStill={() => { confirmReport(selectedReport.id); logEvent('Confirmed a report', selectedReport.title); notify('Thanks. The report stays up.'); closeSheet(); }}
        onFixed={() => { dismissReport(selectedReport.id); logEvent('Marked a report fixed', selectedReport.title); notify('Thanks. Marked as fixed.'); closeSheet(); }}
        onSkip={closeSheet}
      />
    );
  } else if (s?.type === 'alerts') {
    content = (
      <section className="sheet" role="dialog" aria-label="Alerts on your route">
        <div className="handle" />
        <button className="sheet-close" onClick={closeSheet} aria-label="Close">×</button>
        <h2>On your route</h2>
        {onRoute.length === 0 ? <p className="sub">Nothing reported on your route right now.</p> : onRoute.map((r) => (
          <button key={r.id} className="alert-card" onClick={() => setSheet({ type: 'confirm', id: r.id })}>
            <span className="alert-tile">{categoryInfo(r.category).icon}</span>
            <span><div className="alert-title">{r.title}</div><div className="alert-street">{placeOf(r.coord)}</div></span>
          </button>
        ))}
      </section>
    );
  } else if (s?.type === 'activity') {
    content = <ActivitySheet onClose={closeSheet} />;
  } else if (s?.type === 'settings') {
    content = <SettingsSheet onClose={closeSheet} />;
  } else if (showingOffer) {
    content = <DetourSheet route={route} placeOf={placeOf} onAccept={acceptDetour} onDecline={route.decline} />;
  } else if (arrived) {
    content = <ArrivedSheet commute={commute} onDone={() => { setArrived(false); }} onActivity={() => setSheet({ type: 'activity' })} />;
  } else if (walk.active && panel !== 'nearby') {
    dim = false;
    content = <WalkingCard walk={walk} route={route} commute={commute} onReport={() => setSheet({ type: 'chooser' })} onEnd={() => endWalk()} />;
  } else if (panel === 'nearby') {
    content = null;
  } else {
    dim = false;
    content = <UsualWalkSheet commute={commute} route={route.active} status={route.status} onStart={startWalk} onEdit={() => setSheet({ type: 'settings' })} />;
  }

  const showNav = !walk.active && panel !== 'nearby' ? !content || !dim || ['chooser', 'activity', 'settings'].includes(s?.type) : panel === 'nearby';
  const rail = <SideRail panel={s?.type === 'alerts' ? 'alerts' : panel} onPanel={onRail} alertCount={onRoute.length} low={walk.active} />;

  return (
    <div className="app">
      <MapView
        start={commute.start}
        end={commute.end}
        activeCoords={altPreview || route.active?.coords}
        usualCoords={showUsual ? route.usual?.coords : null}
        routeLabel={route.using === 'alt' || altPreview ? 'Safer route' : null}
        zones={route.decision?.zones}
        reports={markerReports}
        labelIds={avoidedIds}
        user={walk.pos}
        selectedId={selectedId}
        onSelectReport={(id) => setSheet({ type: 'confirm', id })}
        recenterKey={recenterKey}
        follow={walk.active}
      />
      {content && dim && <div className="map-dim" />}

      {walk.active ? <TurnCard maneuver={maneuver} /> : panel !== 'nearby' && <SearchPill destination={commute.end.label} onClick={() => setSheet({ type: 'settings' })} />}
      {panel !== 'nearby' && rail}
      {panel !== 'nearby' && (
        <RoundButtons
          high={false}
          listening={listening}
          onSettings={() => setSheet({ type: 'settings' })}
          onListen={() => setSheet(listening ? { type: 'listening' } : settings.listenPref === null ? { type: 'permission' } : { type: 'listening' })}
          onRecenter={() => setRecenterKey((k) => k + 1)}
        />
      )}
      {!online && <div className="banner">Offline · showing your saved route. New reports will wait until you reconnect.</div>}
      {walk.gpsError && <div className="banner">Location: {walk.gpsError}</div>}

      {panel === 'nearby' && (
        <NearbyPage reports={markerReports} placeOf={placeOf} onSelect={(id) => { setPanel('main'); setSheet({ type: 'confirm', id }); }} rail={rail} />
      )}

      <div className={`sheet-layer ${showNav && content ? 'above-nav' : ''}`}>{content}</div>
      {toast && <div className="toast" role="status">{toast}</div>}
      {showNav && <BottomNav tab={tab} onTab={onTab} />}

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
    </div>
  );
}
