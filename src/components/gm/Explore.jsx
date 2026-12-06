// Explore: the sheet under the map. Peek shows where you are, the weather and
// the Ask Maps card; pull it up for trending places with reviews, signature
// sights and recent news, all as swipeable galleries like Google Maps.
import { useState } from 'react';
import { ago, miles } from '../../lib/gm/explore.js';
import { aqiBand } from '../../lib/gm/weather.js';
import { weatherWord } from '../../lib/gm/weather.js';
import { AskIcon, GI } from './GmIcons.jsx';

export const ASK_PROMPTS = [
  'Plan a safer route for my walk back home from work',
  'Is it okay to walk to BART right now?',
  'What is open late near me?',
];
const PASTELS = ['#fdeed9', '#fdd9d4', '#dfe0fb', '#c9ecdd'];

export function WeatherChip({ weather }) {
  if (!weather) return null;
  const band = aqiBand(weather.aqi);
  return (
    <div className="gm-weather" aria-label={`${weather.temp} degrees, ${weatherWord(weather.code)}${weather.aqi != null ? `, air quality ${weather.aqi}` : ''}`}>
      <span className="gm-weather-ico">{weather.day ? (weather.code <= 2 ? '🌤️' : '☁️') : weather.code <= 2 ? '🌙' : '☁️'}</span>
      <span className="gm-weather-t"><b>{weather.temp}°</b>
        {weather.aqi != null && <span><i style={{ background: band.color }} />{weather.aqi} AQI</span>}
      </span>
    </div>
  );
}

export function Photo({ src, className = '', children, style }) {
  const [bad, setBad] = useState(false);
  return (
    <div className={`gm-photo ${bad ? 'bad' : ''} ${className}`} style={style}>
      {!bad && src && <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} />}
      {children}
    </div>
  );
}

export function Stars({ value }) {
  return <span className="gm-stars" aria-hidden>{'★★★★★'.slice(0, Math.round(value))}<span>{'★★★★★'.slice(Math.round(value))}</span></span>;
}

export function Meta({ p, stars = false }) {
  const bits = [];
  if (p.rating != null) bits.push(<span key="r"><b>{p.rating.toFixed(1)}</b> {stars ? <Stars value={p.rating} /> : <i className="gm-star">★</i>}{p.ratingCount != null && ` (${p.ratingCount.toLocaleString()})`}</span>);
  if (p.price) bits.push(<span key="p">{p.price}</span>);
  if (p.type) bits.push(<span key="t">{p.type}</span>);
  if (p.rating == null && p.distanceM != null) bits.push(<span key="d">{miles(p.distanceM)}</span>);
  return (
    <>
      <p className="gm-meta">{bits.map((b, i) => <span key={i}>{i > 0 && <em>, </em>}{b}</span>)}</p>
      {p.openNow != null && (
        <p className="gm-open"><span className={p.openNow ? 'open' : 'closed'}>{p.openNow ? 'Open' : 'Closed'}</span>{p.rating != null && p.distanceM != null && <em>, {miles(p.distanceM)}</em>}</p>
      )}
    </>
  );
}

function TrendCard({ p, i, onOpen }) {
  const bg = PASTELS[i % PASTELS.length];
  const quote = p.quote?.text || p.about;
  return (
    <article className="gm-trend" style={{ background: bg }}>
      <button className="gm-trend-hit" onClick={() => onOpen(p)} aria-label={p.name}>
        <Photo src={p.photos?.[0]} className="gm-trend-img">
          {i === 0 && <span className="gm-trend-badge"><GI n="megaphone" size={20} style={{ color: '#b78300' }} />Trending on Maps</span>}
          {quote && (
            <span className="gm-quote">
              <b>“</b>{quote.length > 90 ? `${quote.slice(0, 88).trim()}…` : quote}<b>”</b>
              {p.quote?.by && <small>{p.quote.by}</small>}
            </span>
          )}
        </Photo>
        <h3>{p.name}</h3>
        <Meta p={p} />
        <p className="gm-sub">{p.source === 'google' ? 'SF: Trending' : 'Nearby'}</p>
      </button>
    </article>
  );
}

function SightCard({ p, i, onOpen }) {
  const bg = ['#fdeeea', '#fbeee6', '#eaf0fb', '#e8f5ee'][i % 4];
  return (
    <article className="gm-sight" style={{ background: bg }}>
      <button className="gm-trend-hit" onClick={() => onOpen(p)} aria-label={p.name}>
        <Photo src={p.photos?.[0]} className="gm-sight-img" />
        <h3>{p.name}</h3>
        <Meta p={p} />
        {p.about && <p className="gm-about">{p.about}</p>}
      </button>
    </article>
  );
}

function NewsCard({ n, i }) {
  const bg = ['#e9f1f4', '#fdeed9', '#eaeafb', '#e7f3ea'][i % 4];
  return (
    <a className="gm-news" style={{ background: bg }} href={n.link} target="_blank" rel="noopener noreferrer">
      <Photo src={n.image} className="gm-news-img">
        {n.place && <span className="gm-news-loc"><GI n="pin" size={16} />{n.place.hood.replace(/\b\w/g, (c) => c.toUpperCase())}</span>}
      </Photo>
      <h3>{n.title}</h3>
      <p className="gm-sub">{n.source}{n.at ? `, ${ago(n.at)}` : ''}</p>
    </a>
  );
}

export function Skeleton({ n = 2, h = 360 }) {
  return <div className="gm-hscroll">{Array.from({ length: n }, (_, i) => <div key={i} className="gm-skel" style={{ height: h }} />)}</div>;
}

export function ExploreBody({ trending, sights, news, usual, onAsk, onPlace, onSeeTrending, onSeeAllSights, onBrief, onOpenLate, onStartUsual }) {
  const [prompt] = useState(() => ASK_PROMPTS[Math.floor(Date.now() / 3600000) % ASK_PROMPTS.length]);
  const t = trending.places.slice(0, 6);
  const sg = sights.places.slice(0, 8);
  return (
    <>
      <button className="gm-askcard" onClick={() => onAsk(prompt)}>
        <span className="gm-askcard-title">Make plans with <span className="gm-askword"><AskIcon size={22} color="#e09400" />Ask Maps</span></span>
        <span className="gm-askcard-prompt"><span className="gm-reply">↪</span>{prompt}</span>
        <span className="gm-askcard-art" aria-hidden>
          <i style={{ background: '#fbd9d3' }}>🔦</i><i style={{ background: '#d6efd3' }}>🚶</i><i style={{ background: '#cfe0fb' }}>🌙</i>
        </span>
      </button>

      {usual && (
        <div className="gm-usual">
          <span className="gm-usual-ico"><GI n="walk" size={24} /></span>
          <span className="gm-usual-text"><b>{usual.name}</b><small>{usual.sub}</small></span>
          <button className="gm-btn-primary small" onClick={onStartUsual}>Start</button>
        </div>
      )}

      {trending.status === 'loading' && !t.length ? <Skeleton /> : t.length > 0 && (
        <>
          <div className="gm-hscroll snap" tabIndex={0} aria-label="Trending places">
            {t.map((p, i) => <TrendCard key={p.id} p={p} i={i} onOpen={onPlace} />)}
          </div>
          <button className="gm-wide" onClick={onSeeTrending}>See all Trending <GI n="chevR" size={22} /></button>
        </>
      )}

      {sg.length > 0 && (
        <>
          <h2 className="gm-h2">Signature sights</h2>
          <div className="gm-hscroll snap" tabIndex={0} aria-label="Signature sights">
            {sg.map((p, i) => <SightCard key={p.id} p={p} i={i} onOpen={onPlace} />)}
          </div>
          <button className="gm-wide" onClick={onSeeAllSights}>See more <GI n="chevR" size={22} /></button>
        </>
      )}

      <h2 className="gm-h2">Recent news</h2>
      {news.status === 'loading' ? <Skeleton h={320} /> : news.items.length === 0 ? (
        <p className="gm-empty">News isn’t loading right now. Try again in a minute.</p>
      ) : (
        <div className="gm-hscroll snap" tabIndex={0} aria-label="Recent news">
          {news.items.map((n, i) => <NewsCard key={n.id} n={n} i={i} />)}
        </div>
      )}

      <h2 className="gm-h2">The night shift cheatsheet</h2>
      <div className="gm-cheats">
        <button className="gm-cheat" style={{ background: '#c9ecdd' }} onClick={onOpenLate}>
          <span><b>Open late near you</b><small>Places still open after dark</small></span>
          <i style={{ background: '#1e8e5a' }}><GI n="restaurant" size={26} style={{ color: '#fff' }} /></i>
        </button>
        <button className="gm-cheat" style={{ background: '#dfe0fb' }} onClick={onBrief}>
          <span><b>Tonight’s brief</b><small>Lights, closures and reports on your usual walk</small></span>
          <i style={{ background: '#5b5fc7' }}><GI n="warn" size={26} style={{ color: '#fff' }} /></i>
        </button>
      </div>
    </>
  );
}
