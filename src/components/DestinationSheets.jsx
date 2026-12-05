// Figma "Walking safety · Frame 3 style":
//   11 · Find a destination  (DestinationQuery bar + FindDestinationSheet)
//   12 · Compare routes      (CompareRoutesSheet)
import { useEffect, useRef, useState } from 'react';
import iconBack from '../assets/figma/icon-back.svg';
import iconX from '../assets/figma/icon-x.svg';
import { fmtDistance, shortStreet } from '../lib/format.js';
import { haversine } from '../lib/geo.js';
import { recentPlaces, searchPlaces } from '../lib/geocode.js';
import { Btn } from './Chrome.jsx';
import { IconExternal, IconLocate, IconUndo } from './Icons.jsx';
import { OtherWays } from './OtherWays.jsx';

const detail = (p) => [p.where, p.distanceM != null ? fmtDistance(p.distanceM) : null].filter(Boolean).join(', ');

/* 11 · Destination query (top bar) */
export function DestinationQuery({ value, onChange, onBack }) {
  const input = useRef(null);
  useEffect(() => input.current?.focus(), []);
  return (
    <div className="dest-query" role="search">
      <button className="dest-icon" onClick={onBack} aria-label="Back"><img src={iconBack} width={22} height={22} alt="" /></button>
      <input
        ref={input}
        className="dest-input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Where to?"
        aria-label="Search for a destination"
        enterKeyHint="search"
        autoComplete="off"
      />
      <button className="dest-icon" onClick={() => onChange('')} aria-label="Clear search" style={{ visibility: value ? 'visible' : 'hidden' }}>
        <img src={iconX} width={22} height={22} alt="" />
      </button>
    </div>
  );
}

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

function PlaceRow({ place, onPick }) {
  return (
    <button className="place-row" onClick={() => onPick(place)}>
      <span className="place-name">{place.name}</span>
      {detail(place) && <span className="place-detail">{detail(place)}</span>}
    </button>
  );
}

/* 11 · Find a destination */
export function FindDestinationSheet({ query, near, usual, onPick, onChooseOnMap, onCancel }) {
  const { results, state } = usePlaceSearch(query, near);
  const recents = [...(usual ? [usual] : []), ...recentPlaces().filter((p) => !usual || haversine(p.coord, usual.coord) > 40)].slice(0, 5).map((p) => ({ ...p, distanceM: near ? Math.round(haversine(near, p.coord)) : null }));
  const searching = query.trim().length >= 2;
  return (
    <section className="dest-sheet" role="dialog" aria-label="Find a destination">
      <div className="dest-list">
        {searching && (
          <>
            <p className="cap">Places</p>
            {state === 'loading' && !results.length && <p className="place-detail">Searching…</p>}
            {state === 'error' && <p className="place-detail">Search isn’t reachable right now. Try “Choose on map”.</p>}
            {state === 'ready' && !results.length && <p className="place-detail">No places in San Francisco match “{query.trim()}”.</p>}
            {results.map((p) => <PlaceRow key={p.id} place={p} onPick={onPick} />)}
          </>
        )}
        {recents.length > 0 && (
          <>
            <p className="cap">Recent</p>
            {recents.map((p) => <PlaceRow key={p.id} place={p} onPick={onPick} />)}
          </>
        )}
        {!searching && !recents.length && <p className="place-detail">Search for a place in San Francisco, or choose a spot on the map.</p>}
      </div>
      <div className="dest-actions">
        <Btn kind="secondary" onClick={onChooseOnMap}>Choose on map</Btn>
        <Btn kind="link" onClick={onCancel}>Cancel</Btn>
      </div>
    </section>
  );
}

/* Choosing on the map: a hint bar instead of the sheet. */
export function PickOnMapBar({ onCancel }) {
  return (
    <div className="dest-query pick-hint" role="status">
      <span className="dest-input">Tap the map to set your destination</span>
      <button className="dest-icon" onClick={onCancel} aria-label="Cancel"><img src={iconX} width={22} height={22} alt="" /></button>
    </div>
  );
}

// Plain-language reasons from the scoring plan; never a raw score.
function safetyLine(o) {
  return o.reasons?.length ? o.reasons.join(', ') : 'no reported issues';
}

/* 12 · Compare routes */
export function CompareRoutesSheet({ place, from, compare, selected, onSelect, onStart, onChange, onDraw, onRecenter }) {
  const { options, state } = compare;
  const [way, setWay] = useState('walk');
  const [trip, setTrip] = useState(null);
  const walkBest = options.find((o) => o.id === selected) || options[0];
  const leaving = way === 'other' && trip && trip.kind !== 'walk';
  return (
    <>
      <button className="round-btn compare-recenter" onClick={onRecenter} aria-label="Recenter map"><IconLocate /></button>
      <section className="dest-sheet compare" role="dialog" aria-label="Compare routes">
        <div className="compare-details">
          <h2 className="compare-title">{place.name}</h2>
          {from && (
            <div className="seg ways" role="tablist" aria-label="How to get there">
              <button role="tab" aria-selected={way === 'walk'} className={`chip ${way === 'walk' ? 'on' : ''}`} onClick={() => setWay('walk')}>Walk</button>
              <button role="tab" aria-selected={way === 'other'} className={`chip ${way === 'other' ? 'on' : ''}`} onClick={() => setWay('other')}>Transit and scooters</button>
            </div>
          )}
          {way === 'walk' ? (
            <>
              <p className="sub">{place.where ? `Walking to ${place.where}` : 'Walking'}</p>
              {state === 'loading' && <p className="sub"><span className="spinner" />Finding walking routes…</p>}
              {state === 'error' && <p className="warn">Walking directions aren’t reachable right now. You can still start with a straight-line route marked approximate.</p>}
              <div className="compare-options" role="radiogroup" aria-label="Routes">
                {options.map((o) => (
                  <button
                    key={o.id}
                    role="radio"
                    aria-checked={selected === o.id}
                    className={`route-option ${selected === o.id ? 'on' : ''}`}
                    onClick={() => onSelect(o.id)}
                  >
                    <span className="route-main">{o.route.durationMin} min, {fmtDistance(o.route.distanceM)}</span>
                    <span className="route-sub">
                      {o.via ? `Via ${shortStreet(o.via)}` : 'Walking route'}
                      {o.tags.length ? `, ${o.tags.join(', ')}` : ''}
                    </span>
                    <span className="route-sub">{safetyLine(o)}</span>
                  </button>
                ))}
              </div>
              {compare.sourcesNote && <p className="cap compare-note">{compare.sourcesNote}</p>}
            </>
          ) : (
            <OtherWays
              from={from}
              to={place.coord}
              walk={walkBest ? { durationMin: walkBest.route.durationMin } : null}
              selected={trip?.id}
              onSelect={(t) => { setTrip(t); if (t.kind === 'walk') setWay('walk'); }}
            />
          )}
        </div>
        <div className="dest-actions">
          {leaving ? (
            <a className="btn primary" href={trip.link} target="_blank" rel="noreferrer">
              {trip.kind === 'scooter' ? `Open ${trip.operator}` : 'Open in Google Maps'} <IconExternal width={16} height={16} />
            </a>
          ) : way === 'other' ? (
            <Btn disabled>Pick a way to go</Btn>
          ) : (
            <Btn onClick={onStart} disabled={state === 'loading'}>Start walk</Btn>
          )}
          {way === 'walk' && onDraw && <Btn kind="secondary" onClick={onDraw}>Draw your own route</Btn>}
          <Btn kind="link" onClick={onChange}>Change destination</Btn>
        </div>
      </section>
    </>
  );
}

/* Draw your own route: trace streets to walk, or mark blocked ones. */
export function DrawHintBar({ kind, onCancel }) {
  return (
    <div className="dest-query pick-hint" role="status">
      <span className="dest-input">
        {kind === 'avoid' ? 'Trace a street that’s blocked or that you’d rather skip' : 'Trace along the streets you want to walk'}
      </span>
      <button className="dest-icon" onClick={onCancel} aria-label="Stop drawing"><img src={iconX} width={22} height={22} alt="" /></button>
    </div>
  );
}

export function DrawRouteSheet({ kind, onKind, count, snapping, onUndo, onClear, onMake, busy, error, onCancel }) {
  return (
    <section className="sheet draw-sheet" role="dialog" aria-label="Draw your route">
      <h2>Draw your route</h2>
      <div className="seg draw-kinds" role="radiogroup" aria-label="What you’re drawing">
        <button role="radio" aria-checked={kind === 'prefer'} className={`chip ${kind === 'prefer' ? 'on' : ''}`} onClick={() => onKind('prefer')}>
          <span className="swatch prefer" /> Go this way
        </button>
        <button role="radio" aria-checked={kind === 'avoid'} className={`chip ${kind === 'avoid' ? 'on' : ''}`} onClick={() => onKind('avoid')}>
          <span className="swatch avoid" /> Blocked
        </button>
      </div>
      <div className="draw-tools">
        <button className="btn link" onClick={onUndo} disabled={!count}><IconUndo width={18} height={18} /> Undo</button>
        <button className="btn link" onClick={onClear} disabled={!count}>Clear all</button>
        <span className="cap">{snapping ? 'Matching to streets…' : count ? `${count} line${count === 1 ? '' : 's'} drawn` : 'Nothing drawn yet'}</span>
      </div>
      {error && <p className="warn">{error}</p>}
      <div className="actions">
        <Btn onClick={onMake} disabled={!count || busy || snapping}>{busy ? 'Building your route…' : 'Make my route'}</Btn>
        <Btn kind="link" onClick={onCancel}>Cancel</Btn>
      </div>
    </section>
  );
}
