// Feature 01 UI: the reroute offer ("After-dark route" card from the drafts),
// the route summary, and report lists / detail with confirm & clear.
import { categoryInfo, SOURCE_LABEL } from '../data/categories.js';
import { timeAgo, timeUntil } from '../lib/media.js';
import { confirmReport, dismissReport } from '../lib/store.js';
import { AiLabel, Sheet } from './Chrome.jsx';

// Streets the safer route uses that the usual one doesn't.
function viaStreets(alt, usual) {
  const fresh = alt.streets.filter((s) => !usual.streets.includes(s));
  return (fresh.length ? fresh : alt.streets).slice(0, 2);
}

export function RerouteOffer({ route, onAccept, onDecline, onSelectReport }) {
  const { decision, usual, alt } = route;
  if (!decision || !usual) return null;
  const extra = alt ? alt.durationMin - usual.durationMin : 0;
  const isReroute = decision.outcome === 'reroute';
  return (
    <section className="sheet offer" role="alertdialog" aria-label="Route change suggested">
      <div className="sheet-grip" />
      <div className="offer-head">
        <h2>{isReroute ? 'Safer route available' : 'Reported on your route'}</h2>
        {isReroute && <span className="chip lime">{extra > 0 ? `+${extra} min` : 'Same time'}</span>}
      </div>
      <p className="offer-why">
        {decision.explanation}
        <br />
        <AiLabel source={decision.source} model={decision.meta?.model} />
      </p>
      {isReroute && viaStreets(alt, usual).length > 0 && <p className="offer-via">Via {viaStreets(alt, usual).join(' and ')}</p>}
      {decision.outcome === 'too_long' && (
        <p className="offer-via">The detour would add {extra} min, more than your limit, so your usual route stays selected.</p>
      )}
      {decision.outcome === 'warn' && <p className="offer-via">No reasonable detour found, so stay alert on this stretch.</p>}

      <div className="evidence-row">
        {decision.evidence.slice(0, 3).map((r) => (
          <button key={r.id} className="evidence-chip" onClick={() => onSelectReport(r.id)}>
            <span>{categoryInfo(r.category).icon}</span>
            {categoryInfo(r.category).label} · {timeAgo(r.createdAt)}
            {r.confirmations ? ` · ${r.confirmations}✓` : ''}
          </button>
        ))}
      </div>

      {isReroute && (
        <div className="legend">
          <span><i className="swatch lime" /> Safer route · {alt.durationMin} min</span>
          <span><i className="swatch dashed" /> Usual route · {usual.durationMin} min</span>
        </div>
      )}
      <div className="btn-row">
        {isReroute ? (
          <>
            <button className="btn primary" onClick={onAccept}>Use safer route</button>
            <button className="btn secondary" onClick={onDecline}>Keep usual</button>
          </>
        ) : (
          <button className="btn secondary wide" onClick={onDecline}>Got it</button>
        )}
      </div>
    </section>
  );
}

export function RoutePanel({ route, walk, onClose, onStartWalk, onStopWalk, onShowOffer }) {
  const { usual, alt, using, decision, status, routeError } = route;
  const active = route.active;
  return (
    <Sheet title="Your commute" onClose={onClose}>
      {!usual ? (
        <p className="muted">Finding a walking route…</p>
      ) : (
        <>
          <div className="route-row">
            <div>
              <div className="route-name">{using === 'alt' ? 'Safer route' : 'Usual route'} · {active.durationMin} min</div>
              <div className="muted small">
                {(active.distanceM / 1000).toFixed(1)} km{active.streets.length ? ` via ${active.streets.slice(0, 3).join(', ')}` : ''}
                {active.approximate ? ' · approximate (routing offline)' : ''}
              </div>
            </div>
            {walk.active ? (
              <button className="btn secondary" onClick={onStopWalk}>End walk</button>
            ) : (
              <button className="btn primary" onClick={onStartWalk}>Start walk</button>
            )}
          </div>
          {routeError && <p className="warn small">Routing service unavailable: {routeError}</p>}
          <div className="status-line small">
            {status === 'evaluating' && 'Checking reports along your route…'}
            {status === 'ready' && decision && (
              <>
                {decision.nearCount} report{decision.nearCount === 1 ? '' : 's'} within 150 m ·{' '}
                {decision.outcome === 'clear' ? 'nothing strong enough to change your route' : `${decision.strongCount} zone${decision.strongCount === 1 ? '' : 's'} to avoid`}
              </>
            )}
          </div>
          {decision && decision.outcome !== 'clear' && (
            <button className="btn ghost wide" onClick={onShowOffer}>
              {using === 'alt' ? 'Compare with usual route' : 'Review route suggestion'}
            </button>
          )}
          {alt && using === 'alt' && (
            <button className="btn ghost wide" onClick={route.decline}>Switch back to usual route</button>
          )}
        </>
      )}
    </Sheet>
  );
}

export function ReportList({ title, reports, onSelect, onClose, empty }) {
  return (
    <Sheet title={title} onClose={onClose}>
      {reports.length === 0 ? (
        <p className="muted">{empty}</p>
      ) : (
        <ul className="report-list">
          {reports.map((r) => (
            <li key={r.id}>
              <button className="report-row" onClick={() => onSelect(r.id)}>
                <span className="report-icon" style={{ '--c': categoryInfo(r.category).color }}>{categoryInfo(r.category).icon}</span>
                <span className="report-text">
                  <strong>{r.title}</strong>
                  <span className="muted small">
                    {timeAgo(r.createdAt)} · {SOURCE_LABEL[r.source]}
                    {r.distanceM != null ? ` · ${r.distanceM} m from route` : ''}
                    {r.confirmations ? ` · ${r.confirmations} confirmed` : ''}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

export function ReportDetail({ report, onClose }) {
  if (!report) return null;
  const info = categoryInfo(report.category);
  return (
    <Sheet title={report.title} onClose={onClose}>
      <div className="detail-meta">
        <span className="chip" style={{ '--c': info.color }}>{info.icon} {info.label}</span>
        <span className="chip">Severity {report.severity}/3</span>
        <span className="chip">{timeAgo(report.createdAt)}</span>
      </div>
      {report.photo && <img className="detail-photo" src={report.photo} alt="Reported condition" />}
      {report.description && <p>{report.description}</p>}
      <p className="small muted">
        {SOURCE_LABEL[report.source]} · {report.confirmations} confirmation{report.confirmations === 1 ? '' : 's'}
        {report.dismissals ? ` · ${report.dismissals} said cleared` : ''} · expires in {timeUntil(report.expiresAt)}
        {report.seeded ? ' · seeded demo data' : ''}
      </p>
      {report.aiGenerated && (
        <p><AiLabel confidence={report.confidence} model={report.model} />{report.aiEdited ? <span className="small muted"> · edited by reporter</span> : null}</p>
      )}
      {!report.mine && (
        <div className="btn-row">
          <button className="btn primary" disabled={report.confirmedByMe} onClick={() => confirmReport(report.id)}>
            {report.confirmedByMe ? 'Confirmed' : 'Still there'}
          </button>
          <button className="btn secondary" disabled={report.dismissedByMe} onClick={() => { dismissReport(report.id); onClose(); }}>
            Cleared
          </button>
        </div>
      )}
      {report.mine && <p className="small muted">You posted this. Reporter identity is never shown to others.</p>}
    </Sheet>
  );
}
