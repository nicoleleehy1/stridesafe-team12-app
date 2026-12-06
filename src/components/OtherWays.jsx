// "Other ways": transit and shared scooter trips next to the walk, ranked by
// what matters most right now (safest, fastest or cheapest). The app plans;
// tickets and unlocking happen in Google Maps or the operator's own app.
import { useEffect, useMemo, useState } from 'react';
import { getBikeRoute } from '../lib/routing.js';
import { fmtDistance } from '../lib/format.js';
import { exposureMin, rankTrips } from '../../api/_lib/trips.js';
import { useTrips } from '../lib/useTransit.js';
import { IconBus, IconScooter, IconTrain } from './Icons.jsx';
import { Segmented } from './Chrome.jsx';

const PRIORITIES = [
  { id: 'safest', label: 'Safest', hint: 'Least time walking or waiting outside' },
  { id: 'fastest', label: 'Fastest', hint: 'Soonest arrival' },
  { id: 'cheapest', label: 'Cheapest', hint: 'Lowest fare' },
];

const clock = (t) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

function Leg({ leg }) {
  if (leg.mode === 'walk') return <span className="leg walk">Walk {leg.minutes}</span>;
  const Icon = leg.mode === 'rail' || leg.mode === 'tram' ? IconTrain : leg.mode === 'bus' ? IconBus : IconScooter;
  const style = leg.color ? { background: leg.color, color: leg.textColor || '#fff' } : undefined;
  return (
    <span className="leg ride" style={style}>
      <Icon width={14} height={14} />
      {leg.line}
    </span>
  );
}

function tripTitle(t) {
  if (t.kind === 'walk') return 'Walk the whole way';
  if (t.kind === 'scooter') return `${t.operator} ${t.legs[1].mode === 'scooter' ? 'scooter' : 'e-bike'}`;
  const rides = t.legs.filter((l) => l.mode !== 'walk');
  return rides.length > 1 ? `${rides.length} rides, ${t.transfers} transfer${t.transfers === 1 ? '' : 's'}` : rides[0].name || rides[0].line;
}

function tripLine(t) {
  const out = [`${Math.round(exposureMin(t))} min outside`];
  if (t.kind === 'transit') {
    const first = t.legs.find((l) => l.mode !== 'walk');
    if (first?.departAt) out.push(`${first.line} leaves ${clock(first.departAt)}`);
    if (t.fareUsd != null) out.push(`$${t.fareUsd.toFixed(2)}`);
  } else if (t.kind === 'scooter') {
    out.push(t.bikeRoute ? `bike-friendly route, ${fmtDistance(t.bikeRoute.distanceM)}, priced per minute in the app` : 'priced per minute in the app');
  } else out.push('free');
  return out.join(', ');
}

// Scooters and e-bikes are routed like bikes (bike lanes and quieter streets,
// not the car route), so their ride time comes from a bicycle route.
function useBikeRoutes(trips, to) {
  const [bike, setBike] = useState({});
  const key = trips.filter((t) => t.kind === 'scooter').map((t) => `${t.id}:${t.vehicleCoord}`).join('|');
  useEffect(() => {
    let off = false;
    trips.filter((t) => t.kind === 'scooter' && t.vehicleCoord).forEach((t) => {
      getBikeRoute(t.vehicleCoord, to).then((r) => { if (!off) setBike((b) => ({ ...b, [t.id]: r })); }).catch(() => {});
    });
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, to?.[0], to?.[1]]);
  return useMemo(() => trips.map((t) => {
    const r = bike[t.id];
    if (!r) return t;
    const rideMin = Math.max(1, r.durationMin) + 1;
    const legs = t.legs.map((l, i) => (i === 1 ? { ...l, minutes: rideMin } : l));
    return { ...t, legs, rideMin, durationMin: t.walkMin + rideMin, arriveAt: (t.leaveAt || Date.now()) + (t.walkMin + rideMin) * 60000, bikeRoute: r };
  }), [trips, bike]);
}

export function OtherWays({ from, to, walk, selected, onSelect }) {
  const [priority, setPriority] = useState('safest');
  const { status, trips: rawTrips, error } = useTrips(from, to);
  const trips = useBikeRoutes(rawTrips, to);
  const ranked = useMemo(() => {
    const walkTrip = walk
      ? { id: 'walk', kind: 'walk', legs: [{ mode: 'walk', minutes: walk.durationMin }], durationMin: walk.durationMin, walkMin: walk.durationMin, waitMin: 0, fareUsd: 0, arriveAt: Date.now() + walk.durationMin * 60000 }
      : null;
    return rankTrips([...(walkTrip ? [walkTrip] : []), ...trips], priority);
  }, [trips, walk, priority]);
  const current = PRIORITIES.find((p) => p.id === priority);

  return (
    <div className="other-ways">
      <Segmented label="What matters most" value={priority} onChange={setPriority} options={PRIORITIES} />
      {status === 'loading' && <div role="status" aria-label="Checking transit"><span className="skeleton skeleton-card" /><span className="skeleton skeleton-card" /></div>}
      {status === 'error' && <p className="warn" style={{ marginBottom: 8 }}>Transit options aren’t available ({error}).</p>}
      <div className="options" role="radiogroup" aria-label="Ways to go">
        {ranked.map((t, i) => (
          <button key={t.id} role="radio" aria-checked={selected === t.id} className={`option ${selected === t.id ? 'on' : ''}`} onClick={() => onSelect(t)}>
            <span className="option-main">
              <span className="option-time">{t.durationMin} min</span>
              {i === 0 ? <span className="pill-tag">{current.label}</span> : t.arriveAt ? <span className="option-dist">Arrive {clock(t.arriveAt)}</span> : null}
            </span>
            <span className="option-sub">{tripTitle(t)}{i === 0 && t.arriveAt ? `, arrive ${clock(t.arriveAt)}` : ''}</span>
            <span className="legs">{t.legs.map((l, j) => <Leg key={j} leg={l} />)}</span>
            <span className="option-sub">{tripLine(t)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
