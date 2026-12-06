// "See all Trending": every featured place and news story at once. The map
// behind it shows each one as a pin.
import { ago } from '../../lib/gm/explore.js';
import { Meta, Photo } from './Explore.jsx';
import { GI } from './GmIcons.jsx';

export function TrendingHead() {
  return <h1 className="gm-trend-title"><GI n="megaphone" size={34} style={{ color: '#b78300' }} />Trending on Maps</h1>;
}

export function TrendingBody({ places, news, saved, onSave, onPlace, onNews }) {
  return (
    <>
      {places.map((p) => (
        <section key={p.id} className="gm-tl">
          <div className="gm-strip">{(p.photos?.length ? p.photos : [null]).slice(0, 4).map((src, i) => <Photo key={i} src={src} className="gm-strip-img" />)}</div>
          <div className="gm-tl-row">
            <button className="gm-tl-text" onClick={() => onPlace(p)}>
              <h3>{p.name}</h3>
              <Meta p={p} stars />
            </button>
            <button className={`gm-circle tonal ${saved(p) ? 'on' : ''}`} onClick={() => onSave(p)} aria-label={saved(p) ? 'Remove from saved' : 'Save'} aria-pressed={saved(p)}><GI n={saved(p) ? 'bookmark' : 'bookmarkO'} size={26} /></button>
          </div>
        </section>
      ))}
      {news.length > 0 && <h2 className="gm-h2 pad">In the news</h2>}
      {news.map((n) => (
        <section key={n.id} className="gm-tl news">
          <button className="gm-tl-news" onClick={() => onNews(n)}>
            <Photo src={n.image} className="gm-tl-news-img" />
            <span><b>{n.title}</b><small>{n.source}{n.at ? `, ${ago(n.at)}` : ''}{n.place ? `, ${n.place.hood.replace(/\b\w/g, (c) => c.toUpperCase())}` : ''}</small></span>
          </button>
        </section>
      ))}
    </>
  );
}
