// The search screen (Google Maps "Choose place..."): a grey pill with back and
// mic over a grey list. Empty it shows saved and recent places and "Places
// nearby"; typing searches San Francisco.
import { useEffect, useRef, useState } from 'react';
import { recentPlaces, searchPlaces } from '../../lib/geocode.js';
import { GI } from './GmIcons.jsx';

function Row({ icon = 'pin', title, sub, onClick }) {
  return (
    <button className="gm-row" onClick={onClick}>
      <span className="gm-row-ico"><GI n={icon} size={26} /></span>
      <span className="gm-row-text"><b>{title}</b>{sub && <small>{sub}</small>}</span>
    </button>
  );
}

export function ChoosePlace({ placeholder = 'Search here', near, home, work, nearby = [], onPick, onBack, onChooseOnMap }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState([]);
  const [state, setState] = useState('idle');
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); }, []);

  useEffect(() => {
    if (q.trim().length < 2) { setHits([]); setState('idle'); return undefined; }
    const ctrl = new AbortController();
    setState('loading');
    const t = setTimeout(() => {
      searchPlaces(q, near, { signal: ctrl.signal }).then((r) => { setHits(r); setState('done'); }).catch((e) => { if (e.name !== 'AbortError') setState('error'); });
    }, 220);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q, near?.[0], near?.[1]]);

  function dictate() {
    const R = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!R) return;
    const r = new R();
    r.lang = 'en-US';
    r.onresult = (e) => setQ(e.results[0][0].transcript);
    r.start();
  }

  const recents = recentPlaces();
  const searching = q.trim().length >= 2;
  return (
    <div className="gm-search-screen" role="dialog" aria-label="Search">
      <div className="gm-search-top">
        <div className="gm-search-pill">
          <button onClick={onBack} aria-label="Back"><GI n="back" size={26} /></button>
          <input ref={ref} value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} aria-label="Search" autoComplete="off" />
          {q ? <button onClick={() => setQ('')} aria-label="Clear"><GI n="close" size={24} /></button> : <button onClick={dictate} aria-label="Speak"><GI n="mic" size={26} /></button>}
        </div>
      </div>
      <div className="gm-search-list">
        {searching ? (
          <>
            {hits.map((p) => <Row key={p.id} title={p.name} sub={p.where || 'San Francisco'} onClick={() => onPick(p)} />)}
            {state === 'loading' && !hits.length && <p className="gm-search-note">Searching…</p>}
            {state === 'done' && !hits.length && <p className="gm-search-note">No places found in San Francisco for “{q}”.</p>}
            {state === 'error' && <p className="gm-search-note">Search isn’t reachable right now.</p>}
          </>
        ) : (
          <>
            {(home || work) && (
              <>
                <h3>Saved</h3>
                {home && <Row icon="home" title="Home" sub={home.where} onClick={() => onPick({ ...home, name: 'Home' })} />}
                {work && <Row icon="work" title={work.name} sub={work.where} onClick={() => onPick({ ...work })} />}
              </>
            )}
            {recents.length > 0 && (
              <>
                <h3>Recent</h3>
                {recents.map((p) => <Row key={p.id} icon="history" title={p.name} sub={p.where} onClick={() => onPick(p)} />)}
              </>
            )}
            <h3>Places nearby</h3>
            {nearby.slice(0, 8).map((p) => <Row key={p.id} title={p.name} sub={p.address || p.about?.slice(0, 70) || 'San Francisco'} onClick={() => onPick(p)} />)}
            {onChooseOnMap && <Row icon="pin" title="Choose on map" sub="Drop a pin anywhere in San Francisco" onClick={onChooseOnMap} />}
          </>
        )}
      </div>
    </div>
  );
}
