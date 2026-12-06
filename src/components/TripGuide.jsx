// Guides a transit or scooter trip one step at a time. Walking steps run in the
// app's own walk mode; a ride step shows what to board or unlock, with a link to
// the operator or Google Maps for tickets and unlocking.
import { Btn, Sheet } from './Chrome.jsx';
import { IconExternal } from './Icons.jsx';
import { fmtDistance } from '../lib/format.js';

const clock = (t) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

export function TripGuide({ plan, onNext, onEnd, ...dock }) {
  const seg = plan.segs[plan.i];
  const last = plan.i === plan.segs.length - 1;
  if (!seg || seg.kind !== 'ride') return null;
  const scooter = seg.bike;
  const title = scooter ? `Unlock the ${seg.name}` : `Take the ${seg.line}`;
  const bits = scooter
    ? [`${seg.minutes} min ride${plan.rideM ? `, ${fmtDistance(plan.rideM)}` : ''}`, 'Bike-friendly route', 'Priced per minute in the app']
    : [seg.fromName && `Board at ${seg.fromName}`, seg.toName && `get off at ${seg.toName}`, seg.stops ? `${seg.stops} stops` : null, `${seg.minutes} min`, seg.departAt ? `leaves ${clock(seg.departAt)}` : null].filter(Boolean);
  return (
    <Sheet
      variant="card"
      collapsible
      label="Trip step"
      title={title}
      subtitle={`Step ${plan.i + 1} of ${plan.segs.length}`}
      trail={<button className="close-btn" onClick={onEnd} aria-label="End trip">×</button>}
      footer={(
        <div className="actions row">
          <a className="btn secondary" style={{ flex: '0 0 auto' }} href={seg.link} target="_blank" rel="noreferrer" aria-label={scooter ? `Open ${seg.line}` : 'Open in Google Maps'}><IconExternal width={18} height={18} /></a>
          <Btn onClick={onNext}>{last ? 'I’ve arrived' : scooter ? 'Done riding' : 'I’m off'}</Btn>
        </div>
      )}
      {...dock}
    >
      <p className="option-sub" style={{ margin: 0 }}>{bits.join(', ')}</p>
    </Sheet>
  );
}
