import { useCallback, useEffect, useMemo, useState } from 'react';
import MapView from './components/MapView.jsx';
import { BottomNav, SideRail, TopBar } from './components/Chrome.jsx';
import { RerouteOffer, ReportDetail, ReportList, RoutePanel } from './components/RoutePanels.jsx';
import { DraftReview, ListenPanel, PhotoReport, ReportHome } from './components/ReportFlow.jsx';
import { ActivityView, SettingsSheet } from './components/ActivityView.jsx';
import { DEMO_COMMUTE } from './data/seed.js';
import { ON_ROUTE_M } from './lib/hazards.js';
import { distanceToLine } from './lib/geo.js';
import { activeReports, addReport, ledgerStore, reportStore, settingsStore, totalCost, useStore } from './lib/store.js';
import { useAdaptiveRoute } from './lib/useAdaptiveRoute.js';
import { makeVoiceConfirm, useAudioReporting } from './lib/useAudioReporting.js';
import { useWalk } from './lib/useWalk.js';
import { speak } from './lib/media.js';

export default function App() {
  const commute = DEMO_COMMUTE;
  const allReports = useStore(reportStore);
  const ledger = useStore(ledgerStore);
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

  const [tab, setTab] = useState('map');
  const [overlay, setOverlay] = useState(null); // route|alerts|nearby|report|photo|listen|activity|settings|log
  const [draft, setDraft] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [toast, setToast] = useState(null);
  const [recenterKey, setRecenterKey] = useState(0);
  const [online, setOnline] = useState(navigator.onLine);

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
    setTimeout(() => setToast((t) => (t === msg ? null : t)), 4500);
  }, []);

  const currentCoord = useCallback(() => walk.pos || commute.start.coord, [walk.pos, commute]);

  const audio = useAudioReporting({ getCoord: currentCoord, onDraft: setDraft, onNotice: notify });
  const voiceConfirm = useMemo(() => makeVoiceConfirm(), []);

  useEffect(() => {
    if (walk.arrived) {
      notify('You have arrived. Walk ended.');
      speak('You have arrived.');
    }
  }, [walk.arrived, notify]);

  const near = route.near;
  const onRouteAlerts = near.filter((r) => r.distanceM <= ON_ROUTE_M);
  const selected = selectedId ? near.find((r) => r.id === selectedId) || allReports.find((r) => r.id === selectedId) : null;

  const usualCoords = route.using === 'alt' || route.decision?.outcome === 'reroute' ? route.usual?.coords : null;
  const altPreview = route.offerOpen && route.decision?.outcome === 'reroute' ? route.alt?.coords : null;
  const markerReports = useMemo(
    () => reports.map((r) => (route.usual ? { ...r, distanceM: Math.round(distanceToLine(r.coord, route.usual.coords)) } : r)),
    [reports, route.usual],
  );

  function postDraft(final) {
    const report = addReport(final);
    setDraft(null);
    setOverlay(null);
    setTab('map');
    const onRoute = route.active && distanceToLine(report.coord, route.active.coords) <= ON_ROUTE_M;
    notify(onRoute ? 'Report posted. Rechecking your route…' : 'Report posted. Thanks for looking out for others.');
  }

  function openTab(t) {
    setTab(t);
    setSelectedId(null);
    if (t === 'map') setOverlay(null);
    if (t === 'report') setOverlay('report');
    if (t === 'activity') setOverlay('activity');
  }

  function startManual(extra = {}) {
    setDraft({ source: 'manual', category: 'other', severity: 2, coord: currentCoord(), aiGenerated: false, ...extra, ...(extra.photo ? { source: 'photo' } : {}) });
  }

  const listening = audio.state !== 'off';

  let sheet = null;
  if (draft) {
    sheet = (
      <DraftReview
        key={draft.photo || draft.description || draft.category}
        draft={draft}
        onPost={postDraft}
        onDiscard={() => {
          setDraft(null);
          notify('Draft discarded. Nothing was posted.');
        }}
        voiceConfirm={draft.source === 'audio' ? voiceConfirm : null}
      />
    );
  } else if (selected) {
    sheet = <ReportDetail report={selected} onClose={() => setSelectedId(null)} />;
  } else if (route.offerOpen) {
    sheet = <RerouteOffer route={route} onAccept={route.accept} onDecline={route.decline} onSelectReport={setSelectedId} />;
  } else if (overlay === 'route') {
    sheet = (
      <RoutePanel
        route={route}
        walk={walk}
        onClose={() => setOverlay(null)}
        onStartWalk={() => { walk.start(); setOverlay(null); speak(`Starting your walk to ${commute.end.label}.`); }}
        onStopWalk={walk.stop}
        onShowOffer={() => route.setOfferOpen(true)}
      />
    );
  } else if (overlay === 'alerts') {
    sheet = <ReportList title="On your route" reports={onRouteAlerts} onSelect={setSelectedId} onClose={() => setOverlay(null)} empty="Nothing reported on your route right now." />;
  } else if (overlay === 'nearby') {
    sheet = <ReportList title="Nearby reports" reports={near} onSelect={setSelectedId} onClose={() => setOverlay(null)} empty="No active reports within 150 m of your route." />;
  } else if (overlay === 'report') {
    sheet = (
      <ReportHome
        listening={listening}
        onPhoto={() => setOverlay('photo')}
        onListen={() => setOverlay('listen')}
        onManual={() => startManual()}
        onClose={() => openTab('map')}
      />
    );
  } else if (overlay === 'photo') {
    sheet = <PhotoReport coord={currentCoord()} onDraft={setDraft} onManual={startManual} onClose={() => setOverlay('report')} />;
  } else if (overlay === 'listen') {
    sheet = <ListenPanel audio={audio} onUploadClip={audio.uploadClip} onClose={() => setOverlay(tab === 'report' ? 'report' : null)} />;
  } else if (overlay === 'activity' || overlay === 'log') {
    sheet = <ActivityView initialTab={overlay === 'log' ? 'calls' : 'reports'} onSelectReport={setSelectedId} onClose={() => openTab('map')} />;
  } else if (overlay === 'settings') {
    sheet = <SettingsSheet onClose={() => setOverlay(null)} />;
  } else if (!walk.active && route.usual) {
    sheet = (
      <div className="start-card">
        <div>
          <div className="start-title">{commute.end.label}</div>
          <div className="muted small">
            {route.active.durationMin} min · {route.using === 'alt' ? 'safer route' : 'usual route'}
            {route.status === 'evaluating' ? ' · checking reports…' : ''}
          </div>
        </div>
        <button className="btn primary" onClick={() => { walk.start(); speak(`Starting your walk to ${commute.end.label}.`); }}>Start walk</button>
      </div>
    );
  }

  return (
    <div className="app">
      <MapView
        start={commute.start}
        end={commute.end}
        activeCoords={altPreview || route.active?.coords}
        usualCoords={usualCoords}
        zones={route.decision?.zones}
        reports={markerReports}
        user={walk.pos}
        selectedId={selectedId}
        onSelectReport={setSelectedId}
        recenterKey={recenterKey}
      />
      <TopBar
        minutesLeft={walk.active || walk.pos ? walk.minutesLeft : route.active?.durationMin}
        progress={walk.progress}
        walking={walk.active}
        cost={totalCost(ledger)}
        offline={!online}
        listening={listening}
        onLog={() => setOverlay('log')}
        onSettings={() => setOverlay('settings')}
        onListen={() => setOverlay('listen')}
        onRecenter={() => setRecenterKey((k) => k + 1)}
      />
      <SideRail panel={['route', 'alerts', 'nearby'].includes(overlay) ? overlay : null} onPanel={(p) => { setSelectedId(null); setOverlay(p); }} alertCount={onRouteAlerts.length} />
      {!online && <div className="offline-banner">Offline · showing your cached route. Reports will wait until you reconnect.</div>}
      {walk.gpsError && <div className="offline-banner">GPS: {walk.gpsError}</div>}
      <div className="sheet-layer">{sheet}</div>
      {toast && <div className="toast" role="status">{toast}</div>}
      <BottomNav tab={tab} onTab={openTab} />
    </div>
  );
}
