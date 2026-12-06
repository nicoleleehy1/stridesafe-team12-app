// "Other ways": transit and shared scooter trips next to the walk, ranked by
// what matters most right now (safest, fastest or cheapest). The app plans;
// tickets and unlocking happen in Google Maps or the operator's own app.
import { useMemo, useState } from 'react';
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
    out.push('priced per minute in the app');
  } else out.push('free');
  return out.join(', ');
}

export function OtherWays({ from, to, walk, selected, onSelect }) {
  const [priority, setPriority] = useState('safest');
  const { status, trips, error } = useTrips(from, to);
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
      <p className="cap" style={{ margin: '8px 2px 10px' }}>{current.hint}</p>
      {status === 'loading' && <p className="sub" style={{ marginBottom: 8 }}><span className="spinner" />Checking buses, trains and scooters…</p>}
      {status === 'error' && <p className="warn" style={{ marginBottom: 8 }}>Transit and scooter options aren’t reachable right now ({error}).</p>}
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
