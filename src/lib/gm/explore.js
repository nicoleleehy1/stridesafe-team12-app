// Content for the Explore sheet: places with photos and reviews (Google Places
// when it is enabled for the project's key, otherwise Wikipedia landmarks),
// and recent local news with a picture.
import { useEffect, useState } from 'react';
import { haversine } from '../geo.js';
import { wikiNearby } from './wiki.js';

export const miles = (m) => (m == null ? '' : `${(m / 1609.34).toFixed(m < 160 ? 2 : 1)} mi`);

const cache = new Map();
async function getJson(url) {
  if (cache.has(url)) return cache.get(url);
  const p = fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));
  cache.set(url, p);
  p.catch(() => cache.delete(url));
  return p;
}

const cell = (c) => `${(Math.round(c[0] * 50) / 50).toFixed(2)},${(Math.round(c[1] * 50) / 50).toFixed(2)}`;

// kind: 'trending' | 'sights' | 'late'
export function usePlaces(center, kind, here) {
  const key = center ? `${kind}|${cell(center)}` : null;
  const [state, setState] = useState({ status: 'idle', places: [], source: null });
  useEffect(() => {
    if (!key) return undefined;
    const [k, c] = key.split('|');
    const [lng, lat] = c.split(',').map(Number);
    let off = false;
    setState((s) => ({ ...s, status: 'loading' }));
    (async () => {
      let places = [];
      let source = 'google';
      try {
        const data = await getJson(`/api/places?lng=${lng}&lat=${lat}&kind=${k}`);
        places = data.places || [];
      } catch { /* fall back below */ }
      if (!places.length) {
        source = 'wikipedia';
        try { places = await wikiNearby([lng, lat], { radius: 5000, limit: 18 }); } catch { places = []; }
      }
      const from = here || [lng, lat];
      places = places.map((p) => ({ ...p, distanceM: Math.round(haversine(from, p.coord)) }));
      if (!off) setState({ status: 'ready', places, source });
    })();
    return () => { off = true; };
  }, [key]);
  return state;
}

// Neighbourhood centres so news tagged with one can be pinned on the map.
const HOODS = {
  tenderloin: [-122.4145, 37.7847], 'union square': [-122.4075, 37.788], soma: [-122.4025, 37.7785], 'south of market': [-122.4025, 37.7785],
  mission: [-122.4194, 37.7599], 'mission district': [-122.4194, 37.7599], castro: [-122.435, 37.7609], haight: [-122.4467, 37.7692],
  'haight-ashbury': [-122.4467, 37.7692], chinatown: [-122.4075, 37.7941], 'north beach': [-122.4100, 37.8061], 'fishermans wharf': [-122.4156, 37.808],
  embarcadero: [-122.3948, 37.7955], 'financial district': [-122.4004, 37.794], 'civic center': [-122.4178, 37.7793], 'hayes valley': [-122.4244, 37.7759],
  'western addition': [-122.4332, 37.7822], fillmore: [-122.4331, 37.7841], marina: [-122.4366, 37.8037], 'pacific heights': [-122.4347, 37.7925],
  richmond: [-122.4786, 37.78], sunset: [-122.4944, 37.7536], bayview: [-122.3918, 37.7295], 'bayview-hunters point': [-122.3918, 37.7295],
  potrero: [-122.4001, 37.7596], dogpatch: [-122.3877, 37.7578], 'noe valley': [-122.4331, 37.7502], bernal: [-122.4150, 37.7389],
  'bernal heights': [-122.4150, 37.7389], excelsior: [-122.4244, 37.7249], 'golden gate park': [-122.4862, 37.7694], 'treasure island': [-122.3715, 37.8231],
  'san francisco': [-122.4194, 37.7749],
};
export function placeNews(item) {
  const hay = `${item.title} ${(item.tags || []).join(' ')}`.toLowerCase();
  const hit = Object.keys(HOODS).filter((k) => k !== 'san francisco').sort((a, b) => b.length - a.length).find((k) => new RegExp(`\\b${k}\\b`).test(hay));
  return hit ? { hood: hit, coord: HOODS[hit] } : null;
}

export function useNews() {
  const [state, setState] = useState({ status: 'loading', items: [] });
  useEffect(() => {
    let off = false;
    getJson('/api/news')
      .then((d) => {
        const items = (d.items || []).map((i, n) => ({ ...i, id: `news-${n}-${i.at}`, place: placeNews(i) }));
        if (!off) setState({ status: 'ready', items });
      })
      .catch(() => { if (!off) setState({ status: 'error', items: [] }); });
    return () => { off = true; };
  }, []);
  return state;
}

export function ago(ms) {
  if (!ms) return '';
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 60) return `${Math.max(1, m)} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'Yesterday' : `${d} days ago`;
}

// Pin artwork for MapView (innerHTML).
const svg = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="#fff"><path d="${d}"/></svg>`;
export const PIN_ICON = {
  restaurant: svg('M11 9H9V2H7v7H5V2H3v7c0 2.12 1.66 3.84 3.75 3.97V22h2.5v-9.03C11.34 12.84 13 11.12 13 9V2h-2v7zm5-3v8h2.5v8H21V2c-2.76 0-5 2.24-5 5z'),
  coffee: svg('M18.5 3H6c-1.1 0-2 .9-2 2v5.71c0 3.83 2.95 7.18 6.78 7.29 3.96.12 7.22-3.06 7.22-7v-1h.5c1.93 0 3.5-1.57 3.5-3.5S20.43 3 18.5 3zM16 5v3H6V5h10zM4 19h16v2H4z'),
  landmark: svg('M12 2L2 8v2h20V8L12 2zM4 11v7h3v-7H4zm6.5 0v7h3v-7h-3zM17 11v7h3v-7h-3zM2 20v2h20v-2H2z'),
  news: svg('M20 3H4v18l2-1.5L8 21l2-1.5 2 1.5 2-1.5 2 1.5 2-1.5 2 1.5V3h-2zM6 7h12v2H6V7zm0 4h12v2H6v-2zm0 4h8v2H6v-2z'),
  train: svg('M12 2c-4 0-8 .5-8 4v9.5C4 17.43 5.57 19 7.5 19L6 20.5v.5h2.23l2-2H14l2 2h2v-.5L16.5 19c1.93 0 3.5-1.57 3.5-3.5V6c0-3.5-3.58-4-8-4zM7.5 17a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm3.5-7H6V6h5v4zm2 0V6h5v4h-5zm3.5 7a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z'),
  bus: svg('M4 16c0 .88.39 1.67 1 2.22V20c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h8v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1.78c.61-.55 1-1.34 1-2.22V6c0-3.5-3.58-4-8-4s-8 .5-8 4v10zm3.5 1a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm9 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zM18 11H6V6h12v5z'),
  late: svg('M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm.5 5H11v6l5.2 3.2.8-1.3-4.5-2.7V7z'),
  home: svg('M12 3L2 12h3v8h6v-6h2v6h6v-8h3L12 3z'),
  work: svg('M20 6h-4V4c0-1.1-.9-2-2-2h-4c-1.1 0-2 .9-2 2v2H4c-1.1 0-2 .9-2 2v11c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-6 0h-4V4h4v2z'),
};
export function iconForPlace(p) {
  const t = `${p.type || ''} ${p.name || ''}`.toLowerCase();
  if (/cafe|coffee|bakery|tea/.test(t)) return PIN_ICON.coffee;
  if (/restaurant|bar|pizza|grill|bistro|food|kitchen/.test(t)) return PIN_ICON.restaurant;
  return PIN_ICON.landmark;
}
