// The Morning / Afternoon / Evening brief: what has happened near the walk,
// newest first, with photos where a report has one, and every alert filed
// into folders by type. Replaces the old Nearby list.
import { useMemo, useState } from 'react';
import { categoryInfo, GROUPS, groupOf } from '../data/categories.js';
import { fmtDistance } from '../lib/format.js';
import { timeAgo } from '../lib/media.js';
import { briefSummary, partOfDay } from '../lib/brief.js';
import { GroupIcon } from './Icons.jsx';
import { TransitNearby } from './TransitNearby.jsx';
import { BriefScene, Sticker, WalkersArt, sceneFor } from './BriefArt.jsx';

const H = 3600 * 1000;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const LATEST_MS = 12 * H;
const EARLIER_MS = 7 * 24 * H;

function Story({ r, placeOf, onSelect, lead = false }) {
  const group = groupOf(r.category);
  return (
    <button className={`brief-story ${lead ? 'lead' : ''}`} onClick={() => onSelect(r.id)}>
      <span className={`brief-media g-${group}`}>
        {r.photo ? <img src={r.photo} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <GroupIcon group={group} size={lead ? 34 : 22} strokeWidth={1.5} />}
      </span>
      <span className="brief-story-text">
        <span className="brief-kicker">{GROUPS[group].label}</span>
        <span className="brief-title">{r.title}</span>
        <span className="brief-meta">
          {[placeOf(r.coord), timeAgo(r.createdAt), r.official ? 'DataSF' : 'Walker report'].filter(Boolean).join(', ')}
        </span>
      </span>
    </button>
  );
}

function FolderView({ group, items, placeOf, onSelect, onBack }) {
  return (
    <>
      <button className="brief-back" onClick={onBack}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 18 9 12l6-6" /></svg>
        Brief
      </button>
      <header className="brief-folder-head">
        <span className={`brief-folder-icon g-${group}`}><GroupIcon group={group} size={22} /></span>
        <h1>{GROUPS[group].label}</h1>
        <p>{plural(items.length, 'alert')} near your walk, nearest first</p>
      </header>
      <div className="brief-list">
        {items.map((r) => (
          <button key={r.id} className="brief-row" onClick={() => onSelect(r.id)}>
            {r.photo
              ? <img className="brief-thumb" src={r.photo} alt="" loading="lazy" referrerPolicy="no-referrer" />
              : <span className={`brief-thumb g-${group}`}><GroupIcon group={group} size={18} /></span>}
            <span className="brief-row-text">
              <span className="brief-title sm">{r.title}</span>
              <span className="brief-meta">
                {[placeOf(r.coord), r.distanceM != null ? `${fmtDistance(r.distanceM)} from route` : null, timeAgo(r.createdAt)].filter(Boolean).join(', ')}
              </span>
            </span>
          </button>
        ))}
      </div>
    </>
  );
}

export function BriefPage({ reports, recentCalls = 0, destination, here, placeOf, onSelect, onClose, now = Date.now() }) {
  const [folder, setFolder] = useState(null);
  const [pic, setPic] = useState(0);
  const part = partOfDay(new Date(now));
  const latest = useMemo(
    () => {
      const seen = new Set();
      return reports
        .filter((r) => now - r.createdAt <= LATEST_MS)
        .sort((a, b) => b.createdAt - a.createdAt)
        .filter((r) => { const k = `${r.title}|${placeOf(r.coord)}`; if (seen.has(k)) return false; seen.add(k); return true; });
    },
    [reports, now, placeOf],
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
  const d = new Date(now);
  const stamp = `${d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase()}  ${d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`;
  const scene = sceneFor(part, pic);
  const [lead, ...rest] = latest;

  return (
    <div className="brief" role="region" aria-label={`${part} brief`}>
      <div className="brief-inner">
        {open ? (
          <FolderView group={open.g} items={open.items} placeOf={placeOf} onSelect={onSelect} onBack={() => setFolder(null)} />
        ) : (
          <>
            <header className="brief-head">
              <div className="brief-bar">
                <button className="brief-close" onClick={onClose} aria-label="Back to map">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 18 9 12l6-6" /></svg>
                </button>
                <span className="brief-stamp">{stamp}</span>
              </div>
              <div className="brief-hero" data-part={part} onClick={() => setPic((n) => n + 1)} role="button" tabIndex={0} aria-label="Show another picture" onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') setPic((n) => n + 1); }}>
                <BriefScene part={part} shift={pic} />
                <h1 className="brief-title-art"><em>The</em><span>{part[0].toUpperCase() + part.slice(1)} Brief</span></h1>
                <Sticker className="brief-sticker" onClick={(e) => { e.stopPropagation(); onClose(); }} label="Back to the map">Let’s walk <i aria-hidden>→</i></Sticker>
              </div>
              <div className="brief-caption">
                <p>{scene.line}</p>
                <small>{scene.credit}</small>
              </div>
            </header>

            <section className="brief-summary" aria-label="Summary">
              <span className="brief-label">The short version</span>
              <p>{briefSummary({ latest, recentCalls, destination })}</p>
            </section>

            <section aria-label="Latest">
              <h2 className="brief-section">Latest <span>last 12 hours</span></h2>
              {!latest.length && <p className="brief-empty">No new reports. Tap a folder below to see everything that’s still open.</p>}
              {lead && <Story r={lead} placeOf={placeOf} onSelect={onSelect} lead />}
              {rest.slice(0, 6).map((r) => <Story key={r.id} r={r} placeOf={placeOf} onSelect={onSelect} />)}
            </section>

            <div className="brief-walkers" aria-hidden>
              <WalkersArt />
              <Sticker className="brief-sticker small">Stay bright</Sticker>
            </div>

            <TransitNearby coord={here} />

            {folders.length > 0 && (
              <section aria-label="Folders">
                <h2 className="brief-section">Folders <span>all open alerts</span></h2>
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
                <h2 className="brief-section">Earlier this week</h2>
                <div className="brief-list">
                  {earlier.slice(0, 5).map((r) => (
                    <button key={r.id} className="brief-row compact" onClick={() => onSelect(r.id)}>
                      <span className={`brief-dot g-${groupOf(r.category)}`}><GroupIcon group={groupOf(r.category)} size={14} /></span>
                      <span className="brief-row-text">
                        <span className="brief-title sm">{r.title}</span>
                        <span className="brief-meta">{[categoryInfo(r.category).label, timeAgo(r.createdAt)].join(', ')}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            <p className="brief-foot">From walkers using Adaptive Map and DataSF city data. Seeded reports are demo data. This is not an emergency service: call 911 in an emergency.</p>
          </>
        )}
      </div>
    </div>
  );
}
