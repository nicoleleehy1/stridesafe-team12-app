// Street names for report locations ("Ellis St & Ashby Ave" style in the
// designs). Uses OpenStreetMap Nominatim reverse geocoding, throttled to one
// request per second as its usage policy asks, and cached on the device.
// Falls back to the route-based street name while loading or offline.
import { useSyncExternalStore } from 'react';

const KEY = 'am_places_v1';
let cache = {};
try {
  cache = JSON.parse(localStorage.getItem(KEY) || '{}');
} catch {
  cache = {};
}
const listeners = new Set();
const queue = [];
const pending = new Set();
let running = false;

const keyOf = ([lng, lat]) => `${lat.toFixed(4)},${lng.toFixed(4)}`;
const short = (s) => s.replace(/\bStreet\b/, 'St').replace(/\bAvenue\b/, 'Ave').replace(/\bBoulevard\b/, 'Blvd');

async function pump() {
  if (running) return;
  running = true;
  while (queue.length) {
    const coord = queue.shift();
    const k = keyOf(coord);
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=17&lat=${coord[1]}&lon=${coord[0]}`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      const data = await res.json();
      const a = data.address || {};
      const road = a.road || a.pedestrian || a.footway;
      if (road) {
        cache[k] = short(road);
        try {
          localStorage.setItem(KEY, JSON.stringify(cache));
        } catch {
          /* full */
        }
        listeners.forEach((l) => l());
      }
    } catch {
      /* offline: keep fallback */
    }
    pending.delete(k);
    await new Promise((r) => setTimeout(r, 1100));
  }
  running = false;
}

export function placeName(coord) {
  const k = keyOf(coord);
  if (cache[k]) return cache[k];
  if (!pending.has(k) && navigator.onLine) {
    pending.add(k);
    queue.push(coord);
    pump();
  }
  return null;
}

let version = 0;
listeners.add(() => {
  version++;
});
export function usePlacesVersion() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
  );
}
