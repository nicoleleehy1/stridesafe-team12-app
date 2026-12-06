// Alerts and rides as swipeable gallery cards, in the same style as Trending
// and Recent news: used by Explore ("Latest alerts", "Rides near you") and by
// the "On your route" sheet.
import { fmtDistance } from '../../lib/format.js';
import { timeAgo } from '../../lib/media.js';
import { BART_COLORS, minutesLabel } from '../../lib/useTransit.js';
import { groupOf } from '../../data/categories.js';
import { GroupIcon, IconBus, IconExternal, IconScooter, IconTrain } from '../Icons.jsx';
import { GI } from './GmIcons.jsx';

// Two card tones only: sodium yellow and the BART blue.
const YELLOW = '#fff0c2';
const BLUE = '#e0ecfb';
const tone = (i) => (i % 2 ? BLUE : YELLOW);

// BART and Muni wordmarks, drawn as badges.
export function BartLogo() {
  return (
    <span className="gm-logo bart" role="img" aria-label="BART">
      <svg viewBox="0 0 64 28" width="64" height="28" aria-hidden><rect width="64" height="28" rx="7" fill="#0099d8" /><text x="32" y="20" textAnchor="middle" fontFamily="Inter, Arial, sans-serif" fontWeight="800" fontSize="17" fill="#fff" letterSpacing=".5">BART</text></svg>
    </span>
  );
}
export function MuniLogo() {
  return (
    <span className="gm-logo muni" role="img" aria-label="Muni">
      <svg viewBox="0 0 64 28" width="64" height="28" aria-hidden><rect width="64" height="28" rx="14" fill="#bf0d3e" /><text x="32" y="20" textAnchor="middle" fontFamily="Inter, Arial, sans-serif" fontWeight="800" fontStyle="italic" fontSize="17" fill="#fff">Muni</text></svg>
    </span>
  );
}

export function AlertCard({ r, placeOf, onOpen, wide = false, i = 0 }) {
  const group = groupOf(r.category);
  const where = placeOf?.(r.coord) || 'San Francisco';
  return (
    <article className={`gm-alert ${wide ? 'wide' : ''}`} style={{ background: tone(i) }}>
      <button className="gm-trend-hit" onClick={() => onOpen(r.id)} aria-label={`${r.title}, ${where}`}>
        <div className="gm-alert-art">
          {r.photo ? <img src={r.photo} alt="" loading="lazy" /> : <GroupIcon group={group} size={54} strokeWidth={1.4} />}
          <span className="gm-alert-tag">{r.official ? 'City data' : 'Walker report'}</span>
        </div>
        <h3>{r.title}</h3>
        <p className="gm-sub">{where}</p>
        <p className="gm-sub">{r.createdAt ? timeAgo(r.createdAt) : ''}{r.distanceM != null ? `${r.createdAt ? ', ' : ''}${fmtDistance(r.distanceM)} from your walk` : ''}</p>
      </button>
    </article>
  );
}

export function AlertGallery({ items, placeOf, onOpen, wide }) {
  return (
    <div className="gm-hscroll snap" tabIndex={0} aria-label="Alerts">
      {items.map((r, i) => <AlertCard key={r.id} r={r} placeOf={placeOf} onOpen={onOpen} wide={wide} i={i} />)}
    </div>
  );
}

function Departures({ stop }) {
  if (!stop.lines.length) return <p className="gm-sub">{stop.error ? 'Live times unavailable' : 'No departures in the next 90 minutes'}</p>;
  return (
    <ul className="gm-deps">
      {stop.lines.slice(0, 3).map((l) => (
        <li key={`${l.line}-${l.toward}`}>
          {stop.agency === 'BA'
            ? <i className="gm-dot" style={{ background: BART_COLORS[l.line] || '#8a8a8a' }} aria-label={`${l.line} line`} />
            : <b className="gm-line">{l.line}</b>}
          <span>{l.toward}</span>
          <em className={l.minutes[0] <= 2 ? 'soon' : ''}>{minutesLabel(l.minutes)}</em>
        </li>
      ))}
    </ul>
  );
}

export function RideCards({ stops = [], scooters, status, onScooters }) {
  const ops = (scooters?.operators || []).filter((o) => o.count > 0);
  if (status === 'loading' && !stops.length) {
    return <div className="gm-hscroll"><div className="gm-skel" style={{ height: 200 }} /><div className="gm-skel" style={{ height: 200 }} /></div>;
  }
  if (!stops.length && !ops.length) return <p className="gm-empty">No BART, Muni or scooters close by right now.</p>;
  return (
    <div className="gm-hscroll snap" tabIndex={0} aria-label="Rides near you">
      {stops.map((s) => (
        <article key={`${s.agency}-${s.id}`} className="gm-ride" style={{ background: s.agency === 'BA' ? BLUE : YELLOW }}>
          {s.agency === 'BA' ? <BartLogo /> : <MuniLogo />}
          <small>{s.agency === 'BA' ? 'BART station' : 'Muni stop'}</small>
          <h3>{s.name}</h3>
          <p className="gm-sub">{fmtDistance(s.distanceM)} away</p>
          <Departures stop={s} />
        </article>
      ))}
      {ops.map((o, oi) => {
        const n = o.nearest[0];
        const kinds = Object.entries(o.kinds || {}).map(([k, c]) => `${c} ${k === 'scooter' ? (c === 1 ? 'scooter' : 'scooters') : (c === 1 ? 'e-bike' : 'e-bikes')}`).join(', ');
        return (
          <article key={o.id} className="gm-ride" style={{ background: tone(oi) }}>
            <span className="gm-ride-ico"><IconScooter width={26} height={26} /></span>
            <small>Scooters and e-bikes</small>
            <h3>{o.name}</h3>
            <p className="gm-sub">{kinds}</p>
            <p className="gm-sub">Nearest {fmtDistance(n.distanceM)}</p>
            <span className="gm-ride-btns">
              {onScooters && <button className="gm-btn-tonal small" onClick={onScooters}><GI n="pin" size={18} />Map</button>}
              <a className="gm-btn-tonal small" href={o.app} target="_blank" rel="noreferrer" aria-label={`Open ${o.name}`}><IconExternal width={16} height={16} />Unlock</a>
            </span>
          </article>
        );
      })}
    </div>
  );
}
