// You: recent places, saved places, home and office, and saved routes
// (Google Maps "You" tab).
import { useState } from 'react';
import { recentPlaces } from '../../lib/geocode.js';
import { timeAgo } from '../../lib/media.js';
import { removeTrip, togglePlace } from '../../lib/gm/saved.js';
import { GI } from './GmIcons.jsx';
import { Photo } from './Explore.jsx';

export function YouHead() {
  return <h1 className="gm-title">You</h1>;
}

function ListRow({ icon, title, sub, onClick, trail, tint }) {
  return (
    <div className={`gm-savedrow ${tint ? 'tint' : ''}`}>
      <button className="gm-savedrow-main" onClick={onClick}>
        {icon && <span className="gm-savedrow-ico">{icon}</span>}
        <span><b>{title}</b><small>{sub}</small></span>
      </button>
      {trail}
    </div>
  );
}

export function YouBody({ saved, onPlace, onTrip, onHomeWork, onActivity, onSettings, onAlerts, alertCount, onName }) {
  const [view, setView] = useState('main'); // main | places | trips
  const [filter, setFilter] = useState('all');
  const recents = recentPlaces();
  const savedPlaces = saved.places;
  const merged = [
    ...savedPlaces.map((p) => ({ ...p, saved: true })),
    ...recents.filter((r) => !savedPlaces.some((s) => s.id === r.id)).map((p) => ({ ...p, saved: false })),
  ];
  const shown = merged.filter((p) => (filter === 'saved' ? p.saved : filter === 'recent' ? !p.saved : true));

  if (view === 'trips') {
    return (
      <>
        <button className="gm-back" onClick={() => setView('main')}><GI n="back" size={24} />Your saves</button>
        <h2 className="gm-h2 tight">Saved routes</h2>
        {saved.trips.length === 0 ? <p className="gm-empty">No saved routes yet. Open a route and tap Save.</p> : saved.trips.map((t) => (
          <ListRow key={t.id} icon={<GI n="walk" size={26} />} title={`${t.from.name} to ${t.to.name}`} sub={`${t.minutes} min${t.via ? `, via ${t.via}` : ''}, saved ${timeAgo(t.savedAt)}`}
            onClick={() => onTrip(t)}
            trail={<button className="gm-plain" onClick={() => removeTrip(t.id)} aria-label={`Remove ${t.to.name}`}><GI n="close" size={22} /></button>} />
        ))}
      </>
    );
  }
  if (view === 'places') {
    return (
      <>
        <button className="gm-back" onClick={() => setView('main')}><GI n="back" size={24} />Your saves</button>
        <h2 className="gm-h2 tight">All saved places</h2>
        {savedPlaces.length === 0 ? <p className="gm-empty">Nothing saved yet. Tap the bookmark on any place.</p> : savedPlaces.map((p) => (
          <ListRow key={p.id} icon={<Photo src={p.photo} className="gm-thumb" />} title={p.name} sub={p.where || 'San Francisco'} onClick={() => onPlace(p)}
            trail={<button className="gm-plain" onClick={() => togglePlace(p)} aria-label={`Remove ${p.name}`}><GI n="close" size={22} /></button>} />
        ))}
      </>
    );
  }

  return (
    <>
      <h2 className="gm-h2 tight">Your recent places</h2>
      <p className="gm-sub-lg">From your search history and saves</p>
      <div className="gm-filters" role="toolbar" aria-label="Filter places">
        <GI n="search" size={26} className="gm-filters-ico" />
        {[['all', 'All'], ['saved', 'Saved'], ['recent', 'Recent']].map(([id, l]) => (
          <button key={id} className={`gm-filter ${filter === id ? 'on' : ''}`} onClick={() => setFilter(id)} aria-pressed={filter === id}>{l}<GI n="caret" size={20} /></button>
        ))}
      </div>
      {shown.length === 0 ? <p className="gm-noresults">No results found</p> : (
        <div className="gm-recents">
          {shown.slice(0, 4).map((p) => (
            <button key={p.id} className="gm-recent" onClick={() => onPlace(p)}>
              <Photo src={p.photo} className="gm-thumb"><GI n="pin" size={22} /></Photo>
              <span><b>{p.name}</b><small>{p.where || 'San Francisco'}</small></span>
              {p.saved && <GI n="bookmark" size={22} style={{ color: '#0b6e84' }} />}
            </button>
          ))}
        </div>
      )}
      <button className="gm-wide" onClick={() => setView('places')}>See all <GI n="chevR" size={22} /></button>

      <div className="gm-saves-head"><h2 className="gm-h2 tight">Your saves</h2></div>
      <button className="gm-savecard" onClick={() => setView('places')}><span><b>All saved places</b><small>Private</small></span><GI n="more" size={26} /></button>
      <ListRow icon={<GI n="home" size={28} />} title="Home" sub={saved.home ? saved.home.where : 'Not set'} onClick={() => onHomeWork('home')} />
      <ListRow icon={<GI n="work" size={28} />} title={saved.work?.name || 'Office'} sub={saved.work ? saved.work.where : 'Not set'} onClick={() => onHomeWork('work')} />
      <ListRow icon={<GI n="walk" size={28} />} title="Saved routes" sub={`Private, ${saved.trips.length} ${saved.trips.length === 1 ? 'route' : 'routes'}`} onClick={() => setView('trips')} />
      <ListRow icon={<GI n="review" size={28} />} title="Your reviews" sub={`Private, ${saved.reviews.length} ${saved.reviews.length === 1 ? 'review' : 'reviews'}`} onClick={() => setView('places')} />
      <ListRow icon={<GI n="history" size={28} />} title="Tonight’s activity" sub="Walks, reports and AI usage" onClick={onActivity} />
      <ListRow icon={<GI n="info" size={28} />} title="Settings" sub="Sound, detours, map and privacy" onClick={onSettings} />
      <button className="gm-plain gm-namebtn" onClick={onName}>{saved.name ? `Signed in as ${saved.name}. Change name` : 'Add your name'}</button>
    </>
  );
}

export function YouTrail({ onAlerts, count }) {
  return (
    <button className="gm-circle" onClick={onAlerts} aria-label={count ? `${count} alerts on your route` : 'Alerts'}>
      <GI n="bell" size={26} />{count > 0 && <i className="gm-badge">{count}</i>}
    </button>
  );
}
