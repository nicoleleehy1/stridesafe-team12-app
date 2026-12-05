// "You" tab: tonight's walk activity, with the AI cost ledger and failure log
// the course requires, plus the way into settings. Settings is a full screen
// in the iOS grouped-list style.
import { useState } from 'react';
import { fmtCost } from '../lib/api.js';
import { timeAgo } from '../lib/media.js';
import { eventStore, failureStore, ledgerStore, resetAll, settingsStore, totalCost, useStore } from '../lib/store.js';
import { Btn, PageTop, Row, Segmented } from './Chrome.jsx';
import {
  IconCube, IconGear, IconLocate, IconMic, IconRoute, IconSpeaker, IconSun, IconTrash, IconWarnCircle, IconWalk,
} from './Icons.jsx';

const TONIGHT_MS = 12 * 3600 * 1000;

export function ProfilePage({ onSettings, onSound, listening }) {
  const [view, setView] = useState('walk');
  const events = useStore(eventStore);
  const ledger = useStore(ledgerStore);
  const failures = useStore(failureStore);
  const tonight = events.filter((e) => Date.now() - e.at < TONIGHT_MS);
  const posted = tonight.filter((e) => /posted/i.test(e.title)).length;
  const changes = tonight.filter((e) => /route updated/i.test(e.title)).length;
  const costTonight = totalCost(ledger.filter((e) => Date.now() - e.at < TONIGHT_MS));

  return (
    <section className="page" aria-label="You">
      <div className="page-top" style={{ justifyContent: 'flex-end' }}>
        <button className="back-btn" onClick={onSettings} aria-label="Settings"><IconGear width={24} height={24} /></button>
      </div>
      <h1 className="large-title">Tonight</h1>
      <p className="page-sub">Your walks, reports and the AI behind them</p>

      <div className="stats">
        <div className="stat"><b>{posted}</b><span>Reports posted</span></div>
        <div className="stat"><b>{changes}</b><span>Route changes</span></div>
        <div className="stat"><b>{fmtCost(costTonight)}</b><span>AI usage</span></div>
      </div>

      <div style={{ margin: '16px 0 12px' }}>
        <Segmented
          label="Activity views"
          value={view}
          onChange={setView}
          options={[{ id: 'walk', label: 'Activity' }, { id: 'calls', label: 'AI calls' }, { id: 'failures', label: 'Failure log' }]}
        />
      </div>

      {view === 'walk' && (
        tonight.length === 0 ? <p className="page-foot" style={{ marginTop: 12 }}>Nothing yet tonight. Start a walk or post a report and it shows up here.</p> : (
          <div className="list plain-rows">
            {tonight.slice(0, 20).map((e) => (
              <Row key={e.id} title={e.title} sub={[e.detail, timeAgo(e.at)].filter(Boolean).join(', ')} />
            ))}
          </div>
        )
      )}
      {view === 'calls' && (
        <>
          <p className="section-label">Total on this device: {fmtCost(totalCost(ledger))}</p>
          {ledger.length === 0 ? <p className="page-foot">No model calls yet.</p> : (
            <div className="list">
              <table className="ledger">
                <thead><tr><th>Call</th><th>Model</th><th>Time</th><th>Cost</th></tr></thead>
                <tbody>
                  {ledger.slice(0, 50).map((e) => (
                    <tr key={e.id} className={e.ok ? '' : 'fail'}>
                      <td>{e.op}<div className="cap">{timeAgo(e.at)}</div></td>
                      <td>{e.model ? e.model.split('/').pop() : e.error}</td>
                      <td>{e.latencyMs != null ? `${(e.latencyMs / 1000).toFixed(1)}s` : 'n/a'}</td>
                      <td>{fmtCost(e.cost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      {view === 'failures' && (
        failures.length === 0 ? <p className="page-foot" style={{ marginTop: 12 }}>No failures yet. Timeouts, bad output and rejected text appear here.</p> : (
          <div className="list">
            {failures.slice(0, 40).map((f) => (
              <div className="failure" key={f.id}>
                <strong>{f.callType} <span className="muted">{timeAgo(f.at)}</span></strong>
                <span>What went wrong: {f.whatWasWrong}</span>
                <span className="muted">How the app handled it: {f.howUiHandled}</span>
                {f.modelOutput && <code>{f.modelOutput}</code>}
              </div>
            ))}
          </div>
        )
      )}

      <p className="section-label">Shortcuts</p>
      <div className="list">
        <Row icon={<IconMic width={18} height={18} />} title="Sound detection" trail={listening ? 'On' : 'Off'} chevron onClick={onSound} />
        <Row icon={<IconGear width={18} height={18} />} title="Settings" chevron onClick={onSettings} />
      </div>
    </section>
  );
}

export function SettingsSheet({ onClose, onSound, listening }) {
  const s = useStore(settingsStore);
  const set = (k, v) => settingsStore.set((st) => ({ ...st, [k]: v }));
  const toggle = (k, checked, label) => <input className="toggle" type="checkbox" checked={checked} onChange={(e) => set(k, e.target.checked)} aria-label={label} />;
  return (
    <section className="page over" role="dialog" aria-label="Settings">
      <PageTop title="Settings" onBack={onClose} />

      <p className="section-label">Walking</p>
      <div className="list">
        <Row icon={<IconSpeaker width={18} height={18} />} title="Spoken alerts" sub="Heads-ups are read aloud so your eyes stay on the street" trail={toggle('voice', s.voice, 'Spoken alerts')} />
        <Row icon={<IconMic width={18} height={18} />} title="Sound detection" sub="Flags loud sounds while you walk" trail={listening ? 'On' : 'Off'} chevron onClick={onSound} />
        <div className="list-row" style={{ display: 'block', paddingLeft: 58 }}>
          <span className="row-icon" style={{ position: 'absolute', left: 14, top: 12 }}><IconRoute width={18} height={18} /></span>
          <div className="row-between"><span className="row-title">Longest detour</span><span className="row-sub">+{s.maxDetourPct}%</span></div>
          <input className="range" type="range" min="10" max="100" step="5" value={s.maxDetourPct} onChange={(e) => set('maxDetourPct', Number(e.target.value))} aria-label="Longest detour" />
        </div>
      </div>

      <p className="section-label">Map</p>
      <div className="list">
        <Row
          icon={<IconSun width={18} height={18} />}
          title="Appearance"
          sub={(s.theme || 'auto') === 'auto' ? 'Dark after sunset, light by day' : null}
          trail={(
            <span className="segmented" style={{ width: 150 }}>
              {['auto', 'light', 'dark'].map((m) => (
                <button key={m} className={(s.theme || 'auto') === m ? 'on' : ''} onClick={() => set('theme', m)} aria-pressed={(s.theme || 'auto') === m}>{m[0].toUpperCase() + m.slice(1)}</button>
              ))}
            </span>
          )}
        />
        <Row
          icon={<IconCube width={18} height={18} />}
          title="Map view"
          trail={(
            <span className="segmented" style={{ width: 96 }}>
              {['2d', '3d'].map((m) => (
                <button key={m} className={(s.mapMode || '3d') === m ? 'on' : ''} onClick={() => set('mapMode', m)} aria-pressed={(s.mapMode || '3d') === m}>{m.toUpperCase()}</button>
              ))}
            </span>
          )}
        />
        <Row icon={<IconWarnCircle width={18} height={18} />} title="Live city data" sub="SFPD dispatched calls and open 311 street cases from DataSF" trail={toggle('cityData', s.cityData !== false, 'Live city data')} />
      </div>

      <p className="section-label">Demo</p>
      <div className="list">
        <Row icon={<IconWalk width={18} height={18} />} title="Demo walk" sub="Move along the route at 10x instead of using GPS" trail={toggle('demoWalk', s.demoWalk, 'Demo walk')} />
        <Row icon={<IconLocate width={18} height={18} />} title="Usual commute" sub="Office near Van Ness to Powell St BART. Search on the map to walk somewhere else." />
        <Row
          icon={<IconTrash width={18} height={18} />}
          title={<span style={{ color: 'var(--danger)' }}>Reset demo data</span>}
          sub="Reports, activity, AI cost ledger and failure log on this device"
          onClick={() => { if (window.confirm('Reset demo reports, activity, AI cost ledger and failure log on this device?')) resetAll(); }}
        />
      </div>
      <div style={{ height: 24 }} />
      <Btn kind="secondary" className="block" onClick={onClose}>Done</Btn>
    </section>
  );
}
