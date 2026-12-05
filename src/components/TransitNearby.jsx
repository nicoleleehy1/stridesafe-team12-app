// "Rides near you": the nearest BART station and Muni stops with live
// departures from 511. Used in the brief.
import { fmtDistance } from '../lib/format.js';
import { BART_COLORS, minutesLabel, useTransit } from '../lib/useTransit.js';
import { IconBus, IconTrain } from './Icons.jsx';

function LineBadge({ stop, line }) {
  const color = stop.agency === 'BA' ? BART_COLORS[line.line] : null;
  return stop.agency === 'BA'
    ? <span className="line-badge bart" style={{ '--line': color || '#8a8a8a' }} aria-label={`${line.line} line`} />
    : <span className="line-badge muni">{line.line}</span>;
}

export function TransitNearby({ coord }) {
  const { status, stops, error } = useTransit(coord);
  if (status === 'idle') return null;
  return (
    <section aria-label="Rides near you">
      <h2 className="brief-section">Rides near you <span>live from 511</span></h2>
      {status === 'loading' && <p className="brief-empty">Checking the next trains and buses…</p>}
      {status === 'error' && !stops.length && <p className="brief-empty">Live times aren’t available right now ({error}).</p>}
      {status !== 'loading' && !stops.length && status !== 'error' && <p className="brief-empty">No BART or Muni stops within a short walk.</p>}
      <div className="transit-list">
        {stops.map((s) => (
          <article key={`${s.agency}-${s.id}`} className="transit-stop">
            <header>
              <span className={`transit-icon ${s.agency === 'BA' ? 'bart' : 'muni'}`}>
                {s.agency === 'BA' ? <IconTrain width={18} height={18} /> : <IconBus width={18} height={18} />}
              </span>
              <span className="transit-name">
                <strong>{s.name}</strong>
                <span>{s.label}, {fmtDistance(s.distanceM)} away</span>
              </span>
            </header>
            {s.lines.length ? (
              <ul>
                {s.lines.map((l) => (
                  <li key={`${l.line}-${l.toward}`}>
                    <LineBadge stop={s} line={l} />
                    <span className="transit-toward">{l.toward}</span>
                    <span className={`transit-mins ${l.minutes[0] <= 2 ? 'soon' : ''}`}>{minutesLabel(l.minutes)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="transit-none">{s.error ? 'Live times unavailable' : 'No departures in the next 90 minutes'}</p>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
