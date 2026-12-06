// Contribute (Google Maps "Contribute" tab) rebuilt for safety reports: the
// walker's level, quick actions (photo, sound, describe, review, street),
// "Tell Maps" with AI, a badge to earn, and their posted reports.
import { categoryInfo } from '../../data/categories.js';
import { timeAgo } from '../../lib/media.js';
import { GI } from './GmIcons.jsx';
import { Avatar } from './GmChrome.jsx';

export function ContributeHead() {
  return <h1 className="gm-title">Contribute</h1>;
}

export function levelOf(points) {
  const level = Math.floor(points / 20) + 1;
  return { level, into: points % 20, away: 20 - (points % 20) };
}

export function ContributeBody({ name, mine, confirmed, reviews, listening, onPhoto, onSound, onDescribe, onReview, onStreet, onPostPhoto, onListen, onProfile }) {
  const points = mine.length * 5 + confirmed * 2 + reviews * 3;
  const lv = levelOf(points);
  const tasks = [
    { icon: 'addPhoto', label: 'Report 2 hazards', n: Math.min(2, mine.length), of: 2, go: onPhoto },
    { icon: 'check', label: 'Confirm 2 reports', n: Math.min(2, confirmed), of: 2, go: onDescribe },
    { icon: 'review', label: 'Add 2 reviews', n: Math.min(2, reviews), of: 2, go: onReview },
  ];
  const earned = tasks.every((t) => t.n >= t.of);
  const actions = [
    { icon: 'addPhoto', label: 'Report hazard', go: onPhoto },
    { icon: 'hearing', label: 'Report sound', go: onSound },
    { icon: 'edit', label: 'Describe it', go: onDescribe },
    { icon: 'review', label: 'Add review', go: onReview },
    { icon: 'warn', label: 'Update street', go: onStreet },
  ];
  return (
    <>
      <button className="gm-levelcard" onClick={onProfile}>
        <Avatar name={name} size={64} />
        <span className="gm-levelcard-text"><b>{name || 'You'}</b><small>Safety Guide Level {lv.level}</small></span>
        <span className="gm-circle gray"><GI n="chevR" size={24} /></span>
      </button>
      <div className="gm-progress" role="progressbar" aria-valuenow={lv.into} aria-valuemin={0} aria-valuemax={20}><i style={{ width: `${Math.max(2, (lv.into / 20) * 100)}%` }} /></div>
      <p className="gm-points"><b>{lv.away}</b> points away from Level {lv.level + 1}</p>

      <div className="gm-quick" role="toolbar" aria-label="Ways to contribute">
        {actions.map((a) => (
          <button key={a.label} className="gm-quick-item" onClick={a.go}>
            <span><GI n={a.icon} size={30} /></span>{a.label}
          </button>
        ))}
      </div>

      <section className="gm-tellmaps">
        <h2>Tell Maps <em>New!</em></h2>
        <p>Report with the help of AI</p>
        <button className="gm-ai-pill" onClick={onPostPhoto}><GI n="addPlace" size={28} style={{ color: '#1a73e8' }} />Report this photo for me</button>
      </section>

      <section className="gm-badge-card">
        <div className="gm-badge-top">
          <h2>Earn your Night Watch badge</h2>
          <span className={`gm-badge-ring ${earned ? 'done' : ''}`}><GI n="star" size={46} /></span>
        </div>
        <p>Get started by making these simple updates</p>
        {tasks.map((t) => (
          <button key={t.label} className="gm-task" onClick={t.go}>
            <GI n={t.icon} size={26} /><span>{t.label}</span><b>{t.n}/{t.of}</b><GI n="chevR" size={22} />
          </button>
        ))}
      </section>

      <section className="gm-listen">
        <div><h2>Listen while you walk</h2><p>Let Maps notice loud sounds on your route and offer to report them</p>
          <button className="gm-btn-tonal" onClick={onListen}><GI n="hearing" size={24} />{listening ? 'Listening, tap to manage' : 'Turn on'}</button></div>
      </section>

      <section className="gm-myreports">
        {mine.length === 0 ? (
          <><p className="gm-sub-lg">No reports yet</p><h2 className="gm-bigline">Your reports will show here</h2><button className="gm-link" onClick={onPhoto}>Report a hazard</button></>
        ) : (
          <>
            <h2 className="gm-h2 tight">Your reports</h2>
            {mine.slice(0, 6).map((r) => (
              <div key={r.id} className="gm-myreport"><b>{r.title || categoryInfo(r.category).label}</b><small>{categoryInfo(r.category).label}, {timeAgo(r.createdAt)}</small></div>
            ))}
          </>
        )}
      </section>
    </>
  );
}
