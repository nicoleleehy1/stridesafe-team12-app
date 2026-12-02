// Activity: your reports, the running cost of every model call, and the
// failure log the handout requires (what the model got wrong + how the UI
// handled it). Also the settings sheet.
import { useState } from 'react';
import { categoryInfo, SOURCE_LABEL } from '../data/categories.js';
import { fmtCost } from '../lib/api.js';
import { timeAgo } from '../lib/media.js';
import { failureStore, ledgerStore, reportStore, resetAll, settingsStore, totalCost, useStore } from '../lib/store.js';
import { Sheet } from './Chrome.jsx';

export function ActivityView({ onSelectReport, onClose, initialTab = 'reports' }) {
  const [tab, setTab] = useState(initialTab);
  const reports = useStore(reportStore);
  const ledger = useStore(ledgerStore);
  const failures = useStore(failureStore);
  const mine = reports.filter((r) => r.mine);
  return (
    <Sheet title="Activity" onClose={onClose} tall>
      <div className="seg tabs">
        <button className={tab === 'reports' ? 'on' : ''} onClick={() => setTab('reports')}>My reports</button>
        <button className={tab === 'calls' ? 'on' : ''} onClick={() => setTab('calls')}>AI calls</button>
        <button className={tab === 'failures' ? 'on' : ''} onClick={() => setTab('failures')}>Failure log</button>
      </div>

      {tab === 'reports' && (
        mine.length === 0 ? <p className="muted">You haven't posted any reports yet.</p> : (
          <ul className="report-list">
            {mine.map((r) => (
              <li key={r.id}>
                <button className="report-row" onClick={() => onSelectReport(r.id)}>
                  <span className="report-icon" style={{ '--c': categoryInfo(r.category).color }}>{categoryInfo(r.category).icon}</span>
                  <span className="report-text">
                    <strong>{r.title}</strong>
                    <span className="muted small">
                      {timeAgo(r.createdAt)} · {SOURCE_LABEL[r.source]}{r.aiGenerated ? ' · AI-drafted' : ''}
                      {r.expiresAt < Date.now() ? ' · expired' : ''}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )
      )}

      {tab === 'calls' && (
        <>
          <div className="cost-total">
            <span>Total AI cost on this device</span>
            <strong>{fmtCost(totalCost(ledger))}</strong>
          </div>
          {ledger.length === 0 ? <p className="muted">No model calls yet.</p> : (
            <table className="ledger">
              <thead><tr><th>Call</th><th>Model</th><th>Time</th><th>Cost</th></tr></thead>
              <tbody>
                {ledger.slice(0, 60).map((e) => (
                  <tr key={e.id} className={e.ok ? '' : 'fail'}>
                    <td>{e.op}<div className="tiny muted">{timeAgo(e.at)}</div></td>
                    <td className="tiny">{e.model ? e.model.split('/').pop() : e.error}</td>
                    <td>{e.latencyMs != null ? `${(e.latencyMs / 1000).toFixed(1)}s` : '—'}</td>
                    <td>{fmtCost(e.cost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}

      {tab === 'failures' && (
        failures.length === 0 ? <p className="muted">No failures logged yet. Timeouts, bad output and rejected text show up here.</p> : (
          <ul className="failure-list">
            {failures.map((f) => (
              <li key={f.id}>
                <div className="small"><strong>{f.callType}</strong> · <span className="muted">{timeAgo(f.at)}</span></div>
                <div className="small">What went wrong: {f.whatWasWrong}</div>
                <div className="small muted">How the app handled it: {f.howUiHandled}</div>
                {f.modelOutput && <code className="tiny">{f.modelOutput}</code>}
              </li>
            ))}
          </ul>
        )
      )}
    </Sheet>
  );
}

export function SettingsSheet({ onClose }) {
  const s = useStore(settingsStore);
  const set = (k, v) => settingsStore.set((st) => ({ ...st, [k]: v }));
  return (
    <Sheet title="Settings" onClose={onClose}>
      <label className="toggle-row">
        <span>Spoken alerts<span className="tiny muted block">Heads-ups are read aloud so you can keep your eyes on the street.</span></span>
        <input type="checkbox" checked={s.voice} onChange={(e) => set('voice', e.target.checked)} />
      </label>
      <label className="toggle-row">
        <span>Demo walk<span className="tiny muted block">Simulate walking the route instead of using GPS.</span></span>
        <input type="checkbox" checked={s.demoWalk} onChange={(e) => set('demoWalk', e.target.checked)} />
      </label>
      <label className="slider-row">
        <span>Longest detour I'll accept: <strong>+{s.maxDetourPct}%</strong></span>
        <input type="range" min="10" max="100" step="5" value={s.maxDetourPct} onChange={(e) => set('maxDetourPct', Number(e.target.value))} />
      </label>
      <button
        className="btn secondary wide"
        onClick={() => {
          if (window.confirm('Reset demo reports, AI cost ledger and failure log on this device?')) resetAll();
        }}
      >
        Reset demo data
      </button>
      <p className="tiny muted">
        Seeded reports and the commute are demo data. Audio clips are never stored. Report locations are rounded to about 20 m.
      </p>
    </Sheet>
  );
}
