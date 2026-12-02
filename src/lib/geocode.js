// Destination search (Figma 11 · Find a destination). Uses Photon, the
// OpenStreetMap search-as-you-type geocoder (no key), limited to San Francisco
// because the live DataSF reports only cover the city.
import { haversine } from './geo.js';

const PHOTON_URL = 'https://photon.komoot.io/api/';
export const SF_BBOX = [-122.52, 37.70, -122.35, 37.84];

const short = (s = '') => s.replace(/\bStreet\b/, 'St').replace(/\bAvenue\b/, 'Ave').replace(/\bBoulevard\b/, 'Blvd');

// Photon feature -> { id, name, detail, coord }
export function placeFromFeature(f, near) {
  const p = f.properties || {};
  const coord = f.geometry?.coordinates;
  if (!Array.isArray(coord)) return null;
  const street = p.street ? short(`${p.housenumber ? `${p.housenumber} ` : ''}${p.street}`) : '';
  const name = p.name || street || p.district || p.city;
  if (!name) return null;
  const area = p.district || p.locality || p.city || '';
  const where = street && street !== name ? street : area;
  return {
    id: `${p.osm_type || ''}${p.osm_id || coord.join(',')}`,
    name: short(name),
    where,
    coord: [Number(coord[0]), Number(coord[1])],
    distanceM: near ? Math.round(haversine(near, coord)) : null,
  };
}

export async function searchPlaces(query, near, { signal } = {}) {
  const q = query.trim();
  if (q.length < 2) return [];
  const url = new URL(PHOTON_URL);
  url.searchParams.set('q', q);
  url.searchParams.set('limit', '8');
  url.searchParams.set('lang', 'en');
  url.searchParams.set('bbox', SF_BBOX.join(','));
  if (near) {
    url.searchParams.set('lon', near[0]);
    url.searchParams.set('lat', near[1]);
  }
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Search failed (${res.status})`);
  const data = await res.json();
  const seen = new Set();
  return (data.features || [])
    .map((f) => placeFromFeature(f, near))
    .filter((p) => {
      if (!p) return false;
      const k = `${p.name}|${p.where}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, 5);
}

/* Recent destinations (on this device only). */
const KEY = 'am_recent_places_v1';

export function recentPlaces() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]');
  } catch {
    return [];
  }
}

export function rememberPlace(place) {
  const list = [{ id: place.id, name: place.name, where: place.where, coord: place.coord }, ...recentPlaces().filter((p) => p.id !== place.id)].slice(0, 5);
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage full */
  }
}

// "Choose on map": name the tapped point, or fall back to "Dropped pin".
export async function reversePlace(coord, near) {
  const fallback = { id: `pin-${coord.map((n) => n.toFixed(5)).join(',')}`, name: 'Dropped pin', where: '', coord, distanceM: near ? Math.round(haversine(near, coord)) : null };
  try {
    const url = new URL('https://photon.komoot.io/reverse');
    url.searchParams.set('lon', coord[0]);
    url.searchParams.set('lat', coord[1]);
    url.searchParams.set('limit', '1');
    url.searchParams.set('lang', 'en');
    const res = await fetch(url);
    const data = await res.json();
    const p = data.features?.[0] && placeFromFeature(data.features[0], near);
    // Keep the tapped point itself; the name is just a label.
    if (!p) return fallback;
    // A tapped point is an address, not the nearest business.
    const props = data.features[0].properties || {};
    const address = props.street ? short(`${props.housenumber ? `${props.housenumber} ` : ''}${props.street}`) : null;
    return { ...p, id: fallback.id, name: address || p.name, where: props.district || props.locality || 'Dropped pin', coord, distanceM: fallback.distanceM };
  } catch {
    return fallback;
  }
}
