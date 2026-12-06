// A chosen place (Google Maps place sheet): name and address, walking time,
// Directions / Start / Ask / Share, a photo gallery, safety around it and
// the usual About rows.
import { useEffect, useState } from 'react';
import { fmtDistance } from '../../lib/format.js';
import { haversine } from '../../lib/geo.js';
import { getWalkingRoute } from '../../lib/routing.js';
import { wikiNearby } from '../../lib/gm/wiki.js';
import { timeAgo } from '../../lib/media.js';
import { Photo, Stars } from './Explore.jsx';
import { GI } from './GmIcons.jsx';

export function usePhotos(place) {
  const [photos, setPhotos] = useState(place.photos || []);
  useEffect(() => {
    if (place.photos?.length > 2) { setPhotos(place.photos); return undefined; }
    let off = false;
    wikiNearby(place.coord, { radius: 400, limit: 10 }).then((l) => {
      if (!off) setPhotos([...(place.photos || []), ...l.map((x) => x.photos[0])].slice(0, 6));
    }).catch(() => {});
    return () => { off = true; };
  }, [place.id, place.coord[0], place.coord[1]]);
  return photos;
}

function useWalkTime(from, to) {
  const [t, setT] = useState(null);
  useEffect(() => {
    setT(null);
    if (!from) return undefined;
    let off = false;
    getWalkingRoute(from, to.coord).then((r) => { if (!off) setT({ min: r.durationMin, m: r.distanceM }); }).catch(() => {
      if (!off) { const d = haversine(from, to.coord); setT({ min: Math.max(1, Math.round((d * 1.3) / 80)), m: Math.round(d), approx: true }); }
    });
    return () => { off = true; };
  }, [from?.[0], from?.[1], to.coord[0], to.coord[1]]);
  return t;
}

export function PlaceHead({ place, saved, onSave, onShare, onClose }) {
  return {
    head: <h1 className="gm-place-title">{place.name}</h1>,
    trail: (
      <>
        <button className={`gm-circle ${saved ? 'on' : ''}`} onClick={onSave} aria-label={saved ? 'Remove from saved' : 'Save'} aria-pressed={saved}><GI n={saved ? 'bookmark' : 'bookmarkO'} size={24} /></button>
        <button className="gm-circle" onClick={onShare} aria-label="Share"><GI n="share" size={24} /></button>
        <button className="gm-circle" onClick={onClose} aria-label="Close"><GI n="close" size={24} /></button>
      </>
    ),
  };
}

export function PlaceBody({ place, from, weather, nearby, reviews, onDirections, onStart, onAsk, onShare, onReview, onReport, onSetSaved }) {
  const walk = useWalkTime(from, place);
  const photos = usePhotos(place);
  const near = nearby.filter((r) => haversine(r.coord, place.coord) <= 200);
  const community = near.filter((r) => !r.official);
  const official = near.filter((r) => r.official);
  const mine = reviews.filter((r) => r.placeId === place.id);
  const sub = place.address || place.where || 'San Francisco, CA';
  return (
    <>
      <p className="gm-place-sub">{sub}</p>
      {place.rating != null && (
        <p className="gm-place-rating"><b>{place.rating.toFixed(1)}</b> <Stars value={place.rating} /> {place.ratingCount != null && `(${place.ratingCount.toLocaleString()})`}{place.type && <em>, {place.type}</em>}{place.openNow != null && <em>, <span className={place.openNow ? 'open' : 'closed'}>{place.openNow ? 'Open' : 'Closed'}</span></em>}</p>
      )}
      <p className="gm-place-walk"><GI n="walk" size={22} />{walk ? <b>{walk.min} min</b> : <span className="gm-dots">…</span>}{walk && <span>{fmtDistance(walk.m)}{walk.approx ? ', approximate' : ''}</span>}</p>

      <div className="gm-actions" role="toolbar">
        <button className="gm-btn-primary" onClick={onDirections}><GI n="directions" size={24} />Directions</button>
        <button className="gm-btn-tonal" onClick={onStart}><GI n="navigate" size={24} />Start</button>
        <button className="gm-btn-tonal" onClick={onAsk}><GI n="search" size={22} />Ask</button>
        <button className="gm-btn-tonal" onClick={onShare}><GI n="share" size={22} />Share</button>
      </div>

      <div className="gm-gallery" aria-label="Photos">
        {photos.length === 0 ? (
          <div className="gm-gallery-empty"><GI n="pin" size={32} />No photos yet. Add the first one from Contribute.</div>
        ) : (
          <>
            <Photo src={photos[0]} className="g-big" />
            {photos.slice(1).reduce((cols, p, i) => { if (i % 2 === 0) cols.push([p]); else cols[cols.length - 1].push(p); return cols; }, []).map((col, i) => (
              <div key={i} className="g-col">{col.map((p) => <Photo key={p} src={p} className="g-small" />)}</div>
            ))}
          </>
        )}
      </div>

      <h2 className="gm-h2 tight">Safety around here</h2>
      <div className="gm-card">
        {near.length === 0 ? (
          <p className="gm-safe"><GI n="check" size={22} style={{ color: '#1e8e5a' }} />No open reports within 200 m right now.</p>
        ) : (
          <>
            <p className="gm-safe"><GI n="warn" size={22} style={{ color: '#b06000' }} />{community.length ? `${community.length} walker ${community.length === 1 ? 'report' : 'reports'}` : ''}{community.length && official.length ? ' and ' : ''}{official.length ? `${official.length} city ${official.length === 1 ? 'record' : 'records'}` : ''} within 200 m</p>
            <ul className="gm-safe-list">
              {near.slice(0, 4).map((r) => <li key={r.id}>{r.title}<small>{r.official ? 'City data' : 'Walker report'}{r.createdAt ? `, ${timeAgo(r.createdAt)}` : ''}</small></li>)}
            </ul>
          </>
        )}
      </div>

      <h2 className="gm-h2 tight">Reviews</h2>
      {mine.map((r) => <div key={r.id} className="gm-card gm-rev"><Stars value={r.stars} /><p>{r.text || 'No comment'}</p><small>You, {timeAgo(r.at)}</small></div>)}
      <button className="gm-wide left" onClick={onReview}><GI n="review" size={24} />Write a review</button>

      <div className="gm-about-head"><h2 className="gm-h2 tight">About</h2></div>
      <div className="gm-list-card">
        <div className="gm-list-row"><GI n="pin" size={26} /><span>{sub}</span></div>
        {weather && <div className="gm-list-row"><span className="gm-wi">🌤️</span><span>{weather.temp}°F {weather.aqi != null ? `, air quality ${weather.aqi}` : ''}</span></div>}
      </div>
      <button className="gm-wide left" onClick={onReport}><GI n="addPlace" size={24} />Report something here</button>
    </>
  );
}
