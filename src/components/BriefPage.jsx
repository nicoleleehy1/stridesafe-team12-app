// The Morning / Afternoon / Evening brief (Brief in the rail): what has
// happened near the walk, newest first, with photos where a report has one,
// live rides nearby, and every alert filed into folders by type.
import { useMemo, useState } from 'react';
import { categoryInfo, GROUPS, groupOf } from '../data/categories.js';
import { fmtDistance } from '../lib/format.js';
import { timeAgo } from '../lib/media.js';
import { briefSummary, partOfDay } from '../lib/brief.js';
import { PageTop, Row } from './Chrome.jsx';
import { GroupIcon } from './Icons.jsx';
import { TransitNearby } from './TransitNearby.jsx';

const H = 3600 * 1000;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const LATEST_MS = 12 * H;
const EARLIER_MS = 7 * 24 * H;

function Media({ r, size = 18 }) {
  const group = groupOf(r.category);
  return (
    <span className={`brief-media g-${group}`}>
      {r.photo ? <img src={r.photo} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <GroupIcon group={group} size={size} strokeWidth={1.6} />}
    </span>
  );
}

const meta = (r, placeOf) => [placeOf(r.coord), timeAgo(r.createdAt), r.official ? 'DataSF' : 'Walker report'].filter(Boolean).join(', ');

function FolderView({ group, items, placeOf, onSelect, onBack }) {
  return (
    <>
      <PageTop onBack={onBack} backLabel="Brief" />
      <header className="brief-folder-head">
        <span className={`brief-folder-icon g-${group}`}><GroupIcon group={group} size={22} /></span>
        <span>
          <h1 className="large-title">{GROUPS[group].label}</h1>
          <p className="sub">{plural(items.length, 'alert')} near your walk, nearest first</p>
        </span>
      </header>
      <div className="list">
        {items.map((r) => (
          <button key={r.id} className="list-row" onClick={() => onSelect(r.id)}>
            <Media r={r} />
            <span className="row-text">
              <span className="row-title">{r.title}</span>
              <span className="row-sub">{[placeOf(r.coord), r.distanceM != null ? `${fmtDistance(r.distanceM)} from route` : null, timeAgo(r.createdAt)].filter(Boolean).join(', ')}</span>
            </span>
          </button>
        ))}
      </div>
    </>
  );
}

export function BriefPage({ reports, recentCalls = 0, destination, here, placeOf, onSelect, onClose, now = Date.now() }) {
  const [folder, setFolder] = useState(null);
  const part = partOfDay(new Date(now));
  const latest = useMemo(
    () => reports.filter((r) => now - r.createdAt <= LATEST_MS).sort((a, b) => b.createdAt - a.createdAt),
    [reports, now],
  );
  const earlier = useMemo(
    () => reports.filter((r) => now - r.createdAt > LATEST_MS && now - r.createdAt <= EARLIER_MS).sort((a, b) => b.createdAt - a.createdAt),
    [reports, now],
  );
  const folders = useMemo(
    () => Object.keys(GROUPS)
      .map((g) => ({
        g,
        items: reports.filter((r) => groupOf(r.category) === g).sort((a, b) => (a.distanceM ?? 0) - (b.distanceM ?? 0)),
      }))
      .filter((f) => f.items.length),
    [reports],
  );
  const open = folder && folders.find((f) => f.g === folder);
  const dateLine = new Date(now).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const [lead, ...rest] = latest;

  return (
    <div className="page brief" role="region" aria-label={`${part} brief`}>
      {open ? (
        <FolderView group={open.g} items={open.items} placeOf={placeOf} onSelect={onSelect} onBack={() => setFolder(null)} />
      ) : (
        <>
          <PageTop onBack={onClose} backLabel="Map" />
          <p className="brief-date">{dateLine}</p>
          <h1 className="large-title">Your {part} brief</h1>

          <section className="brief-summary" aria-label="Summary">
            <span className="brief-label">The short version</span>
            <p>{briefSummary({ latest, recentCalls, destination })}</p>
          </section>

          <section aria-label="Latest">
            <p className="section-label">Latest, last 12 hours</p>
            {!latest.length && <p className="brief-empty">No new reports. Open a folder below to see everything that’s still open.</p>}
            {lead && (
              <button className="brief-lead" onClick={() => onSelect(lead.id)}>
                <Media r={lead} size={34} />
                <span className="row-text">
                  <span className="brief-kicker">{GROUPS[groupOf(lead.category)].label}</span>
                  <span className="row-title">{lead.title}</span>
                  <span className="row-sub">{meta(lead, placeOf)}</span>
                </span>
              </button>
            )}
            {rest.length > 0 && (
              <div className="list">
                {rest.slice(0, 6).map((r) => (
                  <button key={r.id} className="list-row" onClick={() => onSelect(r.id)}>
                    <Media r={r} />
                    <span className="row-text">
                      <span className="row-title">{r.title}</span>
                      <span className="row-sub">{meta(r, placeOf)}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <TransitNearby coord={here} />

          {folders.length > 0 && (
            <section aria-label="Folders">
              <p className="section-label">Folders, all open alerts</p>
              <div className="brief-folders">
                {folders.map(({ g, items }) => (
                  <button key={g} className="brief-folder" onClick={() => setFolder(g)}>
                    <span className={`brief-folder-icon g-${g}`}><GroupIcon group={g} size={20} /></span>
                    <span className="brief-folder-name">{GROUPS[g].label}</span>
                    <span className="brief-folder-count">{plural(items.length, 'alert')}, latest {timeAgo(Math.max(...items.map((r) => r.createdAt)))}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {earlier.length > 0 && (
            <section aria-label="Earlier this week">
              <p className="section-label">Earlier this week</p>
              <div className="list">
                {earlier.slice(0, 5).map((r) => (
                  <Row
                    key={r.id}
                    icon={<GroupIcon group={groupOf(r.category)} size={16} />}
                    iconClass={`g-${groupOf(r.category)}`}
                    title={r.title}
                    sub={[categoryInfo(r.category).label, timeAgo(r.createdAt)].join(', ')}
                    onClick={() => onSelect(r.id)}
                  />
                ))}
              </div>
            </section>
          )}

          <p className="page-foot">From walkers using Adaptive Map and DataSF city data. Seeded reports are demo data. This is not an emergency service: call 911 in an emergency.</p>
        </>
      )}
    </div>
  );
}
