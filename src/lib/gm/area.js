// The big title on the Explore sheet follows what the map shows: zoom out and
// it says "San Francisco", zoom in and it names the neighbourhood, then the
// street. Nominatim reverse geocoding, debounced and cached.
import { useEffect, useState } from 'react';

const cache = new Map();

function zoomLevel(zoom) {
  if (zoom < 11.5) return 10; // city
  if (zoom < 14.2) return 14; // neighbourhood
  return 16; // street
}

async function lookup([lng, lat], level) {
  const k = `${lat.toFixed(3)},${lng.toFixed(3)},${level}`;
  if (cache.has(k)) return cache.get(k);
  const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=${level}&lat=${lat}&lon=${lng}`, { headers: { Accept: 'application/json' } });
  const data = await res.json();
  const a = data.address || {};
  const name = level === 10
    ? a.city || a.town || a.village || a.county || data.name
    : level === 14
      ? a.neighbourhood || a.suburb || a.quarter || a.city_district || a.city || a.town
      : a.road ? `${a.road}${a.suburb ? `, ${a.suburb}` : ''}` : a.neighbourhood || a.suburb || a.city;
  cache.set(k, name || null);
  return name || null;
}

export function useAreaName(view, fallback = 'San Francisco') {
  const [name, setName] = useState(fallback);
  const key = view ? `${view.center[0].toFixed(4)},${view.center[1].toFixed(4)},${zoomLevel(view.zoom)}` : null;
  useEffect(() => {
    if (!key) return undefined;
    let off = false;
    const t = setTimeout(() => {
      const [lng, lat, level] = key.split(',').map(Number);
      lookup([lng, lat], level).then((n) => { if (!off && n) setName(n); }).catch(() => {});
    }, 650);
    return () => { off = true; clearTimeout(t); };
  }, [key]);
  return name;
}
