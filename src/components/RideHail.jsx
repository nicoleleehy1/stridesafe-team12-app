// Lyft and Uber next to walking and transit: estimated fare ranges for the trip,
// then a hand-off to the app with pickup and drop-off filled in. Estimates use
// typical San Francisco rates; the live quote is in the app.
import { useEffect, useMemo, useState } from 'react';
import { fmtDistance } from '../lib/format.js';
import { getDriveSummary } from '../lib/routing.js';
import { busyFactor, estimate, money, PRODUCTS, rideLink } from '../lib/rideHail.js';

export const IconCar = (p) => (
  <svg viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden {...p}>
    <path d="M5 16V11l1.6-4.2A2 2 0 0 1 8.5 5.5h7a2 2 0 0 1 1.9 1.3L19 11v5" /><path d="M3.5 16h17v2.5h-3V16M6.5 16v2.5h-3" /><circle cx="8" cy="13.5" r=".7" /><circle cx="16" cy="13.5" r=".7" />
  </svg>
);

export function RideHail({ from, to, toName, selected, onSelect }) {
  const [drive, setDrive] = useState({ status: 'loading' });
  useEffect(() => {
    if (!from || !to) return undefined;
    let off = false;
    setDrive({ status: 'loading' });
    getDriveSummary(from, to).then((d) => !off && setDrive({ status: 'ready', ...d })).catch((e) => !off && setDrive({ status: 'error', error: e.message }));
    return () => { off = true; };
  }, [from?.[0], from?.[1], to?.[0], to?.[1]]);

  const rows = useMemo(() => (drive.status === 'ready'
    ? PRODUCTS.map((p) => ({ p, est: estimate(p, drive), link: rideLink(p, from, to, toName) })).sort((a, b) => a.est.low - b.est.low)
    : []), [drive, from, to, toName]);
  const busy = busyFactor();

  return (
    <div className="other-ways">
      {drive.status === 'loading' && <div role="status" aria-label="Estimating fares"><span className="skeleton skeleton-card" /><span className="skeleton skeleton-card" /></div>}
      {drive.status === 'error' && <p className="warn" style={{ marginBottom: 8 }}>Couldn’t estimate the drive right now ({drive.error}). You can still open Uber or Lyft.</p>}
      {drive.status === 'ready' && (
        <p className="option-sub" style={{ margin: '0 0 8px' }}>{drive.durationMin} min drive, {fmtDistance(drive.distanceM)}</p>
      )}
      <div className="options" role="radiogroup" aria-label="Ride options">
        {rows.map(({ p, est, link }, i) => (
          <button key={p.id} role="radio" aria-checked={selected?.id === p.id} className={`option ${selected?.id === p.id ? 'on' : ''}`} onClick={() => onSelect({ id: p.id, name: p.name, app: p.app, link })}>
            <span className="option-main">
              <span className="option-time">{money(est)}</span>
              {i === 0 ? <span className="pill-tag">Lowest</span> : <span className="option-dist">{p.seats} seats</span>}
            </span>
            <span className="option-sub">{p.name}</span>
            <span className="option-sub">Estimate, final price in the {p.app === 'uber' ? 'Uber' : 'Lyft'} app</span>
          </button>
        ))}
      </div>
      {drive.status === 'ready' && <p className="option-sub" style={{ marginTop: 10 }}>Estimates use typical San Francisco rates and aren’t live quotes.{busy.note ? ` ${busy.note}.` : ''}</p>}
      {drive.status === 'error' && (
        <div className="options" style={{ marginTop: 8 }}>
          {PRODUCTS.filter((p) => p.id === 'uberx' || p.id === 'lyft').map((p) => (
            <button key={p.id} role="radio" aria-checked={selected?.id === p.id} className={`option ${selected?.id === p.id ? 'on' : ''}`} onClick={() => onSelect({ id: p.id, name: p.name, app: p.app, link: rideLink(p, from, to, toName) })}>
              <span className="option-sub">{p.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
