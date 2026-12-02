// 10 · Walk activity (with the AI cost ledger and failure log the course
// requires), Nearby alerts page, and the full-screen walk settings.
import { useState } from 'react';
import iconBack from '../assets/figma/icon-back.svg';
import { categoryInfo, groupOf, GROUPS } from '../data/categories.js';
import { fmtCost } from '../lib/api.js';
import { fmtDistance } from '../lib/format.js';
import { timeAgo } from '../lib/media.js';
import { eventStore, failureStore, ledgerStore, resetAll, settingsStore, totalCost, useStore } from '../lib/store.js';
import { Btn, Sheet } from './Chrome.jsx';
import { GroupIcon, IconPin } from './Icons.jsx';

const TONIGHT_MS = 12 * 3600 * 1000;

export function ActivitySheet({ onClose }) {
  const [view, setView] = useState('walk');
  const events = useStore(eventStore);
  const ledger = useStore(ledgerStore);
  const failures = useStore(failureStore);
  const tonight = events.filter((e) => Date.now() - e.at < TONIGHT_MS);
  const posted = tonight.filter((e) => /posted/i.test(e.title)).length;
  const changes = tonight.filter((e) => /route updated/i.test(e.title)).length;
  const costTonight = totalCost(ledger.filter((e) => Date.now() - e.at < TONIGHT_MS));

  return (
    <Sheet label="Walk activity">
      <h2>{view === 'walk' ? 'Walk activity' : view === 'calls' ? 'AI calls' : 'Failure log'}</h2>
      {view === 'walk' && (
        <>
          <p className="cap">Tonight: {posted} report{posted === 1 ? '' : 's'} posted, {changes} route change{changes === 1 ? '' : 's'}</p>
          <div className="gap-m" />
          {tonight.length === 0 ? <p className="sub">Nothing yet tonight.</p> : tonight.slice(0, 12).map((e) => (
            <div className="event" key={e.id}>
              <p className="event-title">{e.title}</p>
              <p className="cap">{e.detail}{e.detail ? ', ' : ''}{timeAgo(e.at)}</p>
            </div>
          ))}
          <div className="gap-m" />
          <div className="row-between">
            <p className="cap">AI usage tonight: {fmtCost(costTonight)}</p>
            <span>
              <Btn kind="link" className="small" onClick={() => setView('calls')}>AI calls</Btn>
              <Btn kind="link" className="small" onClick={() => setView('failures')}>Failure log</Btn>
            </span>
          </div>
        </>
      )}
      {view === 'calls' && (
        <>
          <p className="cap">Total on this device: {fmtCost(totalCost(ledger))}</p>
          <div className="gap-s" />
          {ledger.length === 0 ? <p className="sub">No model calls yet.</p> : (
            <table className="ledger">
              <thead><tr><th>Call</th><th>Model</th><th>Time</th><th>Cost</th></tr></thead>
              <tbody>
                {ledger.slice(0, 50).map((e) => (
                  <tr key={e.id} className={e.ok ? '' : 'fail'}>
                    <td>{e.op}<div className="cap">{timeAgo(e.at)}</div></td>
                    <td>{e.model ? e.model.split('/').pop() : e.error}</td>
                    <td>{e.latencyMs != null ? `${(e.latencyMs / 1000).toFixed(1)}s` : '—'}</td>
                    <td>{fmtCost(e.cost)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
      {view === 'failures' && (
        failures.length === 0 ? <p className="sub">No failures yet. Timeouts, bad output and rejected text appear here.</p> : failures.slice(0, 40).map((f) => (
          <div className="failure" key={f.id}>
            <strong>{f.callType} <span className="muted">{timeAgo(f.at)}</span></strong>
            <span>What went wrong: {f.whatWasWrong}</span>
            <span className="muted">How the app handled it: {f.howUiHandled}</span>
            {f.modelOutput && <code>{f.modelOutput}</code>}
          </div>
        ))
      )}
      <div className="actions">
        {view === 'walk' ? <Btn onClick={onClose}>Back to map</Btn> : <Btn kind="secondary" onClick={() => setView('walk')}>Back to activity</Btn>}
      </div>
    </Sheet>
  );
}

const URGENT = new Set(['emergency_activity', 'loud_disturbance']);
const RECENT_MS = 24 * 3600 * 1000;

function AlertCard({ r, placeOf, onSelect, showGroup = false }) {
  const info = categoryInfo(r.category);
  const urgent = URGENT.has(r.category) && r.severity >= 2;
  const group = groupOf(r.category);
  return (
    <button className="alert-card" onClick={() => onSelect(r.id)}>
      <span className={`alert-tile ${urgent ? 'urgent' : ''}`}><GroupIcon group={group} size={18} /></span>
      <span>
        <div className="alert-title">{r.title}</div>
        <div className="alert-street">{placeOf(r.coord)}</div>
        <div className="alert-meta">
          {[
            showGroup ? GROUPS[group].label : urgent ? 'Urgent' : 'Caution',
            r.distanceM != null ? `${fmtDistance(r.distanceM)} from route` : null,
            timeAgo(r.createdAt),
            r.official ? 'DataSF' : null,
            r.confirmations ? `${r.confirmations} confirmed` : null,
          ].filter(Boolean).join(', ')}
        </div>
      </span>
    </button>
  );
}

// Nearby alerts: "Recent news" (the last 24 hours, newest first) and
// "All alerts" (grouped by type, nearest first within each group).
export function NearbyPage({ reports, placeOf, onSelect, rail }) {
  const [tab, setTab] = useState('recent');
  const now = Date.now();
  const recent = reports.filter((r) => now - r.createdAt <= RECENT_MS).sort((a, b) => b.createdAt - a.createdAt);
  const groups = Object.keys(GROUPS)
    .map((g) => ({ g, items: reports.filter((r) => groupOf(r.category) === g).sort((a, b) => (a.distanceM ?? 0) - (b.distanceM ?? 0)) }))
    .filter((x) => x.items.length);
  return (
    <div className="page" role="region" aria-label="Nearby alerts">
      <div className="page-head">
        <h1>Nearby alerts</h1>
        <div className="loc-line"><IconPin width={14} height={14} /> Within 0.5 mi of your route</div>
        <div className="chips" role="tablist">
          <button role="tab" aria-selected={tab === 'recent'} className={`chip sm ${tab === 'recent' ? 'on' : ''}`} onClick={() => setTab('recent')}>Recent news</button>
          <button role="tab" aria-selected={tab === 'all'} className={`chip sm ${tab === 'all' ? 'on' : ''}`} onClick={() => setTab('all')}>All alerts</button>
        </div>
      </div>
      {rail}
      {tab === 'recent' ? (
        <>
          <div className="list-meta"><span>{recent.length} in the last 24 hours</span><span>Newest first</span></div>
          {recent.length === 0 && <p className="sub">Nothing new near your route in the last 24 hours.</p>}
          {recent.map((r) => <AlertCard key={r.id} r={r} placeOf={placeOf} onSelect={onSelect} showGroup />)}
        </>
      ) : (
        <>
          <div className="list-meta"><span>{reports.length} nearby alert{reports.length === 1 ? '' : 's'}</span><span>Nearest first</span></div>
          {groups.map(({ g, items }) => (
            <section key={g} aria-label={GROUPS[g].label}>
              <h2 className="group-head"><GroupIcon group={g} size={16} /> {GROUPS[g].label} <span className="count">{items.length}</span></h2>
              {items.map((r) => <AlertCard key={r.id} r={r} placeOf={placeOf} onSelect={onSelect} />)}
            </section>
          ))}
        </>
      )}
      <p className="page-foot">Community reports and DataSF city data. Seeded reports are demo data, not live emergency data.</p>
    </div>
  );
}

export function SettingsSheet({ onClose }) {
  const s = useStore(settingsStore);
  const set = (k, v) => settingsStore.set((st) => ({ ...st, [k]: v }));
  return (
    <section className="screen" role="dialog" aria-label="Walk settings">
      <header className="screen-head">
        <button className="dest-icon" onClick={onClose} aria-label="Back"><img src={iconBack} width={22} height={22} alt="" /></button>
        <h1>Walk settings</h1>
      </header>
      <div className="setting-row">
        <span className="body">Spoken alerts<br /><span className="cap">Heads-ups are read aloud so your eyes stay on the street.</span></span>
        <input className="toggle" type="checkbox" checked={s.voice} onChange={(e) => set('voice', e.target.checked)} />
      </div>
      <div className="setting-row">
        <span className="body">Demo walk<br /><span className="cap">Move along the route at 10× instead of using GPS.</span></span>
        <input className="toggle" type="checkbox" checked={s.demoWalk} onChange={(e) => set('demoWalk', e.target.checked)} />
      </div>
      <div className="setting-row">
        <span className="body">Live city data<br /><span className="cap">Recent SFPD dispatched calls and open 311 street cases from DataSF count as reports.</span></span>
        <input className="toggle" type="checkbox" checked={s.cityData !== false} onChange={(e) => set('cityData', e.target.checked)} />
      </div>
      <div className="setting-row">
        <span className="body">Map view<br /><span className="cap">3D blocks or a flat 2D map (easier to read at a glance).</span></span>
        <span className="seg" style={{ width: 120 }}>
          {['2d', '3d'].map((m) => (
            <button key={m} className={`chip sm ${(s.mapMode || '3d') === m ? 'on' : ''}`} onClick={() => set('mapMode', m)}>{m.toUpperCase()}</button>
          ))}
        </span>
      </div>
      <div className="setting-row" style={{ display: 'block' }}>
        <span className="body">Longest detour I’ll take: +{s.maxDetourPct}%</span>
        <input className="range" type="range" min="10" max="100" step="5" value={s.maxDetourPct} onChange={(e) => set('maxDetourPct', Number(e.target.value))} />
      </div>
      <p className="cap" style={{ marginTop: 12 }}>The usual commute is a demo route (office near Van Ness → Powell St BART). Tap the search bar on the map to walk somewhere else.</p>
      <div className="actions">
        <Btn kind="secondary" onClick={() => { if (window.confirm('Reset demo reports, activity, AI cost ledger and failure log on this device?')) resetAll(); }}>Reset demo data</Btn>
      </div>
    </section>
  );
}
