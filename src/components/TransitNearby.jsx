// "Rides near you": the nearest BART station and Muni stops with live
// departures from 511, then shared scooters and e-bikes from the operators'
// public feeds. Used in the brief.
import { OperatorLogo, OPERATOR_LOGOS } from './OperatorLogo.jsx';
import { fmtDistance } from '../lib/format.js';
import { BART_COLORS, minutesLabel, useScooters, useTransit } from '../lib/useTransit.js';
import { useShowRidesOnMap } from '../lib/rides.js';
import { IconBus, IconExternal, IconScooter, IconTrain } from './Icons.jsx';

function LineBadge({ stop, line }) {
  const color = stop.agency === 'BA' ? BART_COLORS[line.line] : null;
  return stop.agency === 'BA'
    ? <span className="line-badge bart" style={{ '--line': color || '#8a8a8a' }} aria-label={`${line.line} line`} />
    : <span className="line-badge muni">{line.line}</span>;
}

function Scooters({ coord }) {
  const { data } = useScooters(coord);
  const showOnMap = useShowRidesOnMap();
  const ops = (data?.operators || []).filter((o) => o.count > 0);
  if (!data) return null;
  return (
    <article className="transit-stop">
      <header>
        <span className="transit-icon scoot"><IconScooter width={18} height={18} /></span>
        <span className="transit-name">
          <strong>Scooters and e-bikes</strong>
          <span>Within {fmtDistance(data.withinM)}, unlock in the operator’s app</span>
        </span>
      </header>
      {ops.length ? (
        <ul>
          {ops.map((o) => {
            const n = o.nearest[0];
            const kinds = Object.entries(o.kinds || {})
              .map(([k, c]) => `${c} ${k === 'scooter' ? (c === 1 ? 'scooter' : 'scooters') : (c === 1 ? 'e-bike' : 'e-bikes')}`)
              .join(', ');
            return (
              <li key={o.id}>
                {OPERATOR_LOGOS[o.id] ? <OperatorLogo id={o.id} name={o.name} height={20} /> : <span className="line-badge muni op">{o.name}</span>}
                <span className="transit-toward">{kinds}, nearest {fmtDistance(n.distanceM)}</span>
                <a className="transit-open" href={o.app} target="_blank" rel="noreferrer" aria-label={`Open ${o.name}`}><IconExternal width={16} height={16} /></a>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="transit-none">None parked close by right now</p>
      )}
      {ops.length > 0 && showOnMap && (
        <button className="transit-map-btn" onClick={showOnMap}>See where they are on the map</button>
      )}
    </article>
  );
}

export function TransitNearby({ coord, only = null, bare = false }) {
  const { status, stops, error } = useTransit(coord);
  if (status === 'idle') return null;
  // One block per system, like the scooters block: all BART stations together, all Muni stops together.
  const groups = [
    { id: 'bart', title: 'BART', noun: 'station', stops: stops.filter((s) => s.agency === 'BA') },
    { id: 'muni', title: 'Muni', noun: 'stop', stops: stops.filter((s) => s.agency !== 'BA') },
  ].filter((g) => g.stops.length && (!only || only === g.id));
  return (
    <section aria-label="Rides near you" className={bare ? 'gm-transit' : ''}>
      {!bare && <h2 className="brief-section">Rides near you <span>live from 511</span></h2>}
      {status === 'loading' && <div role="status" aria-label="Checking the next trains and buses"><span className="skeleton skeleton-card" /><span className="skeleton skeleton-card" /></div>}
      {status === 'error' && !stops.length && <p className="brief-empty">Live times aren’t available right now ({error}).</p>}
      {status !== 'loading' && !stops.length && status !== 'error' && only !== 'scooters' && <p className="brief-empty">No BART or Muni stops within a short walk.</p>}
      <div className="transit-list">
        {groups.map((g) => (
          <article key={g.id} className="transit-stop">
            <header>
              <span className={`transit-icon ${g.id}`}>
                {g.id === 'bart' ? <IconTrain width={18} height={18} /> : <IconBus width={18} height={18} />}
              </span>
              <span className="transit-name">
                <strong>{g.title}</strong>
                <span>{g.stops.length} {g.noun}{g.stops.length === 1 ? '' : 's'} nearby</span>
              </span>
            </header>
            <ul>
              {g.stops.flatMap((s) => [
                <li key={`${s.agency}-${s.id}`} className="transit-stop-head">
                  <span className="transit-toward">{s.name}</span>
                  <span className="transit-mins">{fmtDistance(s.distanceM)} away</span>
                </li>,
                ...(s.lines.length ? s.lines.map((l) => (
                  <li key={`${s.id}-${l.line}-${l.toward}`}>
                    <LineBadge stop={s} line={l} />
                    <span className="transit-toward">{l.toward}</span>
                    <span className={`transit-mins ${l.minutes[0] <= 2 ? 'soon' : ''}`}>{minutesLabel(l.minutes)}</span>
                  </li>
                )) : [
                  <li key={`${s.id}-none`} className="transit-none-row">{s.error ? 'Live times unavailable' : 'No departures in the next 90 minutes'}</li>,
                ]),
              ])}
            </ul>
          </article>
        ))}
        {(!only || only === 'scooters') && <Scooters coord={coord} />}
      </div>
    </section>
  );
}
