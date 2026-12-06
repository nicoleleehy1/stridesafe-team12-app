// Figma "Walking safety · Frame 3 style":
//   11 · Find a destination  (full-screen search, like Google Maps)
//   12 · Compare routes      (CompareRoutesSheet, map stays live above it)
import { useEffect, useRef, useState } from 'react';
import { fmtDistance, shortStreet } from '../lib/format.js';
import { haversine } from '../lib/geo.js';
import { recentPlaces, searchPlaces } from '../lib/geocode.js';
import { Btn, Row, Segmented, Sheet } from './Chrome.jsx';
import { IconBack, IconBus, IconClock, IconClose, IconDraw, IconExternal, IconHome, IconLocate, IconPin, IconUndo, IconWalk } from './Icons.jsx';
import { OtherWays } from './OtherWays.jsx';
import { IconCar, RideHail } from './RideHail.jsx';

const detail = (p) => [p.where, p.distanceM != null ? fmtDistance(p.distanceM) : null].filter(Boolean).join(', ');

// Debounced Photon search. Returns { results, state }.
export function usePlaceSearch(query, near) {
  const [results, setResults] = useState([]);
  const [state, setState] = useState('idle'); // idle | loading | ready | error
  useEffect(() => {
    if (query.trim().length < 2) {
      setResults([]);
      setState('idle');
      return undefined;
    }
    const ctrl = new AbortController();
    setState('loading');
    const t = setTimeout(() => {
      searchPlaces(query, near, { signal: ctrl.signal })
        .then((r) => {
          setResults(r);
          setState('ready');
        })
        .catch((err) => {
          if (err.name !== 'AbortError') setState('error');
        });
    }, 300);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);
  return { results, state };
}

/* 11 · Find a destination: one full-screen page with the field on top. */
export function FindDestinationSheet({ query, onQuery, near, from, usual, onPick, onChooseOnMap, onCancel }) {
  const input = useRef(null);
  useEffect(() => input.current?.focus(), []);
  const { results, state } = usePlaceSearch(query, near);
  const recents = [...(usual ? [usual] : []), ...recentPlaces().filter((p) => !usual || haversine(p.coord, usual.coord) > 40)]
    .slice(0, 6).map((p) => ({ ...p, distanceM: near ? Math.round(haversine(near, p.coord)) : null }));
  const searching = query.trim().length >= 2;
  return (
    <section className="page over search-page" role="dialog" aria-label="Find a destination">
      <div className="search-field" role="search">
        <button className="icon-btn" onClick={onCancel} aria-label="Back"><IconBack width={24} height={24} /></button>
        <input
          ref={input}
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Search San Francisco"
          aria-label="Search for a destination"
          enterKeyHint="search"
          inputMode="search"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
        />
        {query && <button className="close-btn" onClick={() => onQuery('')} aria-label="Clear search"><IconClose width={14} height={14} strokeWidth={2.4} /></button>}
      </div>
      {from && <p className="from-line"><span className="dot-from" />From {from}</p>}

      <div className="list">
        <Row icon={<IconPin width={18} height={18} />} title="Choose on map" onClick={onChooseOnMap} />
      </div>

      {searching && (
        <>
          <p className="section-label">Places</p>
          {state === 'loading' && !results.length && <div role="status" aria-label="Searching"><span className="skeleton skeleton-row" /><span className="skeleton skeleton-row" /><span className="skeleton skeleton-row" /></div>}
          {state === 'error' && <p className="sub" style={{ padding: '4px' }}>Search isn’t reachable right now. Try Choose on map.</p>}
          {state === 'ready' && !results.length && <p className="sub" style={{ padding: '4px' }}>No places in San Francisco match “{query.trim()}”.</p>}
          {results.length > 0 && (
            <div className="list">
              {results.map((p) => <Row key={p.id} icon={<IconPin width={18} height={18} />} title={p.name} sub={detail(p)} onClick={() => onPick(p)} />)}
            </div>
          )}
        </>
      )}
      {recents.length > 0 && (
        <>
          <p className="section-label">Recent</p>
          <div className="list">
            {recents.map((p) => (
              <Row key={p.id} icon={p.id === 'usual' ? <IconHome width={18} height={18} /> : <IconClock width={18} height={18} />} title={p.name} sub={detail(p)} onClick={() => onPick(p)} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

/* Choosing on the map: a hint bar instead of the page. */
export function PickOnMapBar({ onCancel }) {
  return (
    <div className="float hint-bar" role="status">
      <IconPin width={20} height={20} style={{ color: 'var(--accent-line)' }} />
      <span>Tap the map to set your destination</span>
      <button className="close-btn" onClick={onCancel} aria-label="Cancel"><IconClose width={14} height={14} strokeWidth={2.4} /></button>
    </div>
  );
}

// Plain-language reasons from the scoring plan; never a raw score.
function safetyLine(o) {
  return o.reasons?.length ? o.reasons.join(', ') : 'No reported issues';
}

/* 12 · Compare routes */
export function CompareRoutesSheet({ place, from, compare, selected, onSelect, onStart, onStartTrip, onChange, onDraw, onRecenter }) {
  const { options, state } = compare;
  const [way, setWay] = useState('walk');
  const [trip, setTrip] = useState(null);
  const [hail, setHail] = useState(null);
  const walkBest = options.find((o) => o.id === selected) || options[0];
  const leaving = way === 'other' && trip && trip.kind !== 'walk';
  const canStartTrip = leaving && onStartTrip && (trip.kind === 'scooter' ? trip.vehicleCoord : trip.legs.some((l) => l.mode !== 'walk'));
  const chosen = options.find((o) => o.id === selected);
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '0 12px 12px' }}>
        <button className="round-btn" onClick={onRecenter} aria-label="Recenter map"><IconLocate /></button>
      </div>
      <Sheet
        variant="panel"
        collapsible
        label="Compare routes"
        title={place.name}
        subtitle={place.where || undefined}
        trail={<button className="close-btn" onClick={onChange} aria-label="Change destination"><IconClose width={16} height={16} strokeWidth={2.4} /></button>}
        footer={(
          <div className="actions row">
            {way === 'walk' && onDraw && <Btn kind="secondary" onClick={onDraw} style={{ flex: '0 0 auto' }} aria-label="Draw your own route"><IconDraw width={20} height={20} /> Draw</Btn>}
            {canStartTrip ? (
              <>
                <a className="btn secondary" style={{ flex: '0 0 auto' }} href={trip.link} target="_blank" rel="noreferrer" aria-label={trip.kind === 'scooter' ? `Open ${trip.operator}` : 'Open in Google Maps'}>
                  <IconExternal width={18} height={18} />
                </a>
                <Btn onClick={() => onStartTrip(trip)}>Start trip</Btn>
              </>
            ) : leaving ? (
              <a className="btn primary" href={trip.link} target="_blank" rel="noreferrer">
                {trip.kind === 'scooter' ? `Open ${trip.operator}` : 'Open in Google Maps'} <IconExternal width={16} height={16} />
              </a>
            ) : way === 'ride' ? (
              hail ? <a className="btn primary" href={hail.link} target="_blank" rel="noreferrer">Open {hail.app === 'uber' ? 'Uber' : 'Lyft'} <IconExternal width={16} height={16} /></a> : <Btn disabled>Pick a ride</Btn>
            ) : way === 'other' ? (
              <Btn disabled>Pick a way to go</Btn>
            ) : (
              <Btn onClick={onStart} disabled={state === 'loading'}>Start walk</Btn>
            )}
          </div>
        )}
      >
        {from && (
          <div style={{ marginBottom: 12 }}>
            <Segmented
              label="How to get there"
              pills
              value={way}
              onChange={setWay}
              options={[
                { id: 'walk', label: 'Walk', icon: <IconWalk width={16} height={16} /> },
                { id: 'other', label: 'Transit', icon: <IconBus width={16} height={16} /> },
                { id: 'ride', label: 'Lyft or Uber', icon: <IconCar /> },
              ]}
            />
          </div>
        )}
        {way === 'walk' ? (
          <>
            {state === 'loading' && <div role="status" aria-label="Finding walking routes"><span className="skeleton skeleton-card" /><span className="skeleton skeleton-card" /></div>}
            {state === 'error' && <p className="warn" style={{ marginBottom: 8 }}>Walking directions aren’t available. You can still start a straight-line route.</p>}
            <div className="options" role="radiogroup" aria-label="Routes">
              {options.map((o) => (
                <button key={o.id} role="radio" aria-checked={selected === o.id} className={`option ${selected === o.id ? 'on' : ''}`} onClick={() => onSelect(o.id)}>
                  <span className="option-main">
                    <span className="option-time">{o.route.durationMin} min</span>
                    <span className="option-dist">{fmtDistance(o.route.distanceM)}</span>
                  </span>
                  <span className="option-sub">{o.via ? `Via ${shortStreet(o.via)}` : 'Walking route'}</span>
                  {o.reasons?.length > 0 && <span className="option-why">{safetyLine(o)}</span>}
                </button>
              ))}
            </div>
            
          </>
        ) : way === 'ride' ? (
          <RideHail from={from} to={place.coord} toName={place.name} selected={hail} onSelect={setHail} />
        ) : (
          <OtherWays
            from={from}
            to={place.coord}
            walk={walkBest ? { durationMin: walkBest.route.durationMin } : null}
            selected={trip?.id}
            onSelect={(t) => { setTrip(t); if (t.kind === 'walk') setWay('walk'); }}
          />
        )}
      </Sheet>
    </>
  );
}

/* Draw your own route: trace streets to walk, or mark blocked ones. */
export function DrawHintBar({ kind, onCancel }) {
  return (
    <div className="float hint-bar" role="status">
      <IconDraw width={20} height={20} />
      <span>{kind === 'avoid' ? 'Trace a street that’s blocked or that you’d rather skip' : 'Trace along the streets you want to walk'}</span>
      <button className="close-btn" onClick={onCancel} aria-label="Stop drawing"><IconClose width={14} height={14} strokeWidth={2.4} /></button>
    </div>
  );
}

export function DrawRouteSheet({ kind, onKind, count, snapping, onUndo, onClear, onMake, busy, error, onCancel }) {
  return (
    <Sheet
      variant="panel"
      title="Draw your route"
      subtitle={snapping ? 'Matching to streets…' : count ? `${count} line${count === 1 ? '' : 's'} drawn` : 'Trace on the map'}
      trail={<button className="close-btn" onClick={onCancel} aria-label="Cancel drawing"><IconClose width={16} height={16} strokeWidth={2.4} /></button>}
      footer={<Btn onClick={onMake} disabled={!count || busy || snapping}>{busy ? 'Building your route…' : 'Make my route'}</Btn>}
    >
      <Segmented
        label="What you’re drawing"
        value={kind}
        onChange={onKind}
        options={[
          { id: 'prefer', label: 'Go this way', icon: <span className="swatch prefer" /> },
          { id: 'avoid', label: 'Blocked', icon: <span className="swatch avoid" /> },
        ]}
      />
      <div className="draw-tools">
        <Btn kind="plain" className="small" onClick={onUndo} disabled={!count}><IconUndo width={18} height={18} /> Undo</Btn>
        <Btn kind="plain" className="small" onClick={onClear} disabled={!count}>Clear all</Btn>
      </div>
      {error && <p className="warn" style={{ marginTop: 8 }}>{error}</p>}
    </Sheet>
  );
}
