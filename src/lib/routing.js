// Walking directions from the public Valhalla server (OpenStreetMap data).
// Hazard zones are passed as exclude_polygons so the router avoids them.
import { circlePolygon, decodePolyline, distanceToLine, haversine } from './geo.js';

const VALHALLA_HOST = 'https://valhalla1.openstreetmap.de';
const VALHALLA_URL = `${VALHALLA_HOST}/route`;

export class RoutingError extends Error {}

async function valhalla(body, timeoutMs, url = VALHALLA_URL) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok || !data.trip) throw new RoutingError(data?.error || `Routing failed (${res.status})`);
    return data;
  } catch (err) {
    if (err instanceof RoutingError) throw err;
    throw new RoutingError(err.name === 'AbortError' ? 'Routing timed out' : err.message);
  } finally {
    clearTimeout(timer);
  }
}

export function parseTrip(trip) {
  // Routes through drawn waypoints can come back as several legs: join them.
  const coords = [];
  const raw = [];
  for (const leg of trip.legs) {
    const offset = coords.length ? coords.length - 1 : 0;
    const pts = decodePolyline(leg.shape);
    coords.push(...(coords.length ? pts.slice(1) : pts));
    for (const m of leg.maneuvers || []) {
      if ([4, 5, 6].includes(m.type) && leg !== trip.legs.at(-1)) continue; // mid-route "arrive"
      raw.push({ ...m, begin_shape_index: m.begin_shape_index + offset });
    }
  }
  const leg = { maneuvers: raw };
  const streets = [];
  for (const m of leg.maneuvers || []) {
    for (const s of namedStreets(m.street_names)) if (!streets.includes(s)) streets.push(s);
  }
  return {
    coords,
    durationMin: Math.max(1, Math.round(trip.summary.time / 60)),
    distanceM: Math.round(trip.summary.length * 1000),
    streets: streets.slice(0, 4),
    allStreets: streets,
    maneuvers: simplifyManeuvers(leg.maneuvers || []),
  };
}

const locations = (from, to) => [
  { lon: from[0], lat: from[1] },
  { lon: to[0], lat: to[1] },
];

export async function getWalkingRoute(from, to, avoidZones = [], { timeoutMs = 10000 } = {}) {
  const data = await valhalla({
    locations: locations(from, to),
    costing: 'pedestrian',
    directions_options: { units: 'kilometers' },
    exclude_polygons: avoidZones.map((z) => circlePolygon([z.center.lng, z.center.lat], Math.max(70, z.radiusM), 12)),
  }, timeoutMs);
  return parseTrip(data.trip);
}

// Snap a traced line onto walkable streets and paths (Valhalla map matching),
// so a drawing follows the road network instead of cutting through blocks.
// points: [lng, lat][] sampled along the finger's path.
export async function snapToPaths(points, { timeoutMs = 10000 } = {}) {
  const data = await valhalla({
    shape: points.map(([lon, lat]) => ({ lon, lat })),
    costing: 'pedestrian',
    shape_match: 'map_snap',
  }, timeoutMs, `${VALHALLA_HOST}/trace_route`);
  const coords = data.trip.legs.flatMap((leg, i) => {
    const pts = decodePolyline(leg.shape);
    return i ? pts.slice(1) : pts;
  });
  if (coords.length < 2) throw new RoutingError('No street matches that line');
  return coords;
}

// A route shaped by what the walker drew: pass through points along the
// "go this way" lines and stay out of a band around the "blocked" lines.
// waypoints: [lng, lat][] in walking order; avoid: polygons ([lng, lat][] rings).
export async function getDrawnRoute(from, to, waypoints = [], avoid = [], { timeoutMs = 15000 } = {}) {
  const data = await valhalla({
    locations: [
      { lon: from[0], lat: from[1] },
      ...waypoints.map(([lon, lat]) => ({ lon, lat, type: 'through' })),
      { lon: to[0], lat: to[1] },
    ],
    costing: 'pedestrian',
    directions_options: { units: 'kilometers' },
    exclude_polygons: avoid,
  }, timeoutMs);
  return { ...parseTrip(data.trip), drawn: true };
}

// Up to three distinct walking routes for Figma 12 · Compare routes.
export async function getRouteOptions(from, to, { timeoutMs = 12000 } = {}) {
  const data = await valhalla({
    locations: locations(from, to),
    costing: 'pedestrian',
    directions_options: { units: 'kilometers' },
    alternates: 2,
  }, timeoutMs);
  const all = [data.trip, ...(data.alternates || []).map((a) => a.trip)].filter(Boolean).map(parseTrip);
  const out = [];
  for (const r of all) if (!out.some((o) => sameRoute(o, r))) out.push(r);
  return out;
}

// The street that sets a route apart from the others ("Via Russell St").
// Falls back to the street the route spends longest on.
export function viaStreet(route, others = []) {
  const own = route.allStreets || route.streets;
  const taken = new Set(others.flatMap((o) => o.allStreets || o.streets));
  const unique = own.find((s) => !taken.has(s));
  if (unique) return unique;
  let best = null;
  let bestLen = -1;
  const ms = route.maneuvers || [];
  for (let i = 0; i < ms.length; i++) {
    if (!ms[i].street) continue;
    const len = (ms[i + 1]?.beginIdx ?? route.coords.length) - ms[i].beginIdx;
    if (len > bestLen) {
      bestLen = len;
      best = ms[i].street;
    }
  }
  return best || own[0] || null;
}

const GENERIC = /^(the )?(walkway|crosswalk|sidewalk|footway|steps|path|service road)$/i;

export function namedStreets(names = []) {
  return names.filter((n) => !GENERIC.test(n) && !/^(US|CA|I) ?-?\d+/.test(n));
}

// Valhalla maneuver types -> arrow direction for the turn card.
function turnOf(type) {
  if ([9, 10, 11, 12].includes(type)) return 'right';
  if ([13, 14, 15, 16].includes(type)) return 'left';
  if ([4, 5, 6].includes(type)) return 'arrive';
  return 'straight';
}

// Pedestrian routes are full of "turn onto the walkway" steps. Keep only the
// maneuvers that move onto a named street (plus arrival) for the turn card.
export function simplifyManeuvers(maneuvers) {
  const out = [];
  for (const m of maneuvers) {
    const named = namedStreets(m.street_names);
    const turn = turnOf(m.type);
    if (turn === 'arrive' || (named.length && named[0] !== out.at(-1)?.street)) {
      out.push({ beginIdx: m.begin_shape_index, street: named[0] || '', turn, instruction: m.instruction });
    }
  }
  return out;
}

// Offline / failure fallback: a straight walking line so the map is never empty.
export function straightLineRoute(from, to) {
  const d = haversine(from, to);
  return { coords: [from, to], durationMin: Math.max(1, Math.round((d * 1.3) / 80)), distanceM: Math.round(d), streets: [], maneuvers: [{ beginIdx: 1, street: '', turn: 'arrive', instruction: 'Arrive' }], approximate: true };
}

// Two routes are "the same" if nearly all of one lies within 30 m of the
// other. (Length alone is misleading: a parallel street can be equally long.)
export function sameRoute(a, b) {
  if (!a || !b) return false;
  const pts = b.coords;
  if (!pts.length) return true;
  const off = pts.filter((p) => distanceToLine(p, a.coords) > 30).length;
  return off / pts.length < 0.08;
}

// Scooters and e-bikes ride like bikes, not cars: bicycle costing with a low
// preference for roads, so Valhalla favors bike lanes, paths and quiet streets,
// and avoids steep hills and rough surfaces.
export async function getBikeRoute(from, to, { timeoutMs = 12000 } = {}) {
  const data = await valhalla({
    locations: locations(from, to),
    costing: 'bicycle',
    costing_options: { bicycle: { bicycle_type: 'Hybrid', use_roads: 0.1, use_hills: 0.3, avoid_bad_surfaces: 0.6, cycling_speed: 15 } },
    directions_options: { units: 'kilometers' },
  }, timeoutMs);
  return parseTrip(data.trip);
}

// Driving distance and time for ride-hail estimates.
export async function getDriveSummary(from, to, { timeoutMs = 10000 } = {}) {
  const data = await valhalla({ locations: locations(from, to), costing: 'auto', directions_options: { units: 'kilometers' } }, timeoutMs);
  const s = data.trip.summary;
  return { distanceM: Math.round(s.length * 1000), durationMin: Math.max(1, Math.round(s.time / 60)) };
}
