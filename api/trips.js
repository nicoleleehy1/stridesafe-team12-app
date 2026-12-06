// Other ways to get there: transit (Google Routes) and shared scooters or
// e-bikes (operator feeds + Google bicycle timing).
// GET /api/trips?from=lng,lat&to=lng,lat
// Not a model call. Google Routes is billed per request, so answers are
// cached for two minutes per rounded origin and destination.
import { nearbyVehicles, OPERATORS, typeMap } from './_lib/micromobility.js';
import { scooterTrip, transitTrip } from './_lib/trips.js';
import { jsonResponse } from './_lib/openrouter.js';

const ROUTES_URL = 'https://routes.googleapis.com/directions/v2:computeRoutes';
const CACHE_MS = 2 * 60 * 1000;
const cache = new Map();
const TRANSIT_FIELDS = [
  'routes.duration', 'routes.distanceMeters', 'routes.travelAdvisory.transitFare',
  'routes.legs.steps.travelMode', 'routes.legs.steps.staticDuration',
  'routes.legs.steps.transitDetails.transitLine', 'routes.legs.steps.transitDetails.stopCount',
  'routes.legs.steps.transitDetails.stopDetails.departureTime', 'routes.legs.steps.transitDetails.stopDetails.arrivalTime',
  'routes.legs.steps.transitDetails.stopDetails.departureStop.name', 'routes.legs.steps.transitDetails.stopDetails.departureStop.location',
  'routes.legs.steps.transitDetails.stopDetails.arrivalStop.name', 'routes.legs.steps.transitDetails.stopDetails.arrivalStop.location',
  'routes.legs.steps.startLocation', 'routes.legs.steps.endLocation',
].join(',');

const ll = (c) => ({ location: { latLng: { latitude: c[1], longitude: c[0] } } });

async function google(body, fields) {
  const key = (process.env.GOOGLE_MAPS_API_KEY || '').trim();
  if (!key) throw new Error('GOOGLE_MAPS_API_KEY is not set');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const res = await fetch(ROUTES_URL, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': fields },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error?.message || `Google Routes returned ${res.status}`);
    return data.routes || [];
  } catch (err) {
    throw new Error(err.name === 'AbortError' ? 'Google Routes timed out' : err.message);
  } finally {
    clearTimeout(timer);
  }
}

async function feed(url) {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`feed returned ${res.status}`);
  return res.json();
}

async function scooterTrips(from, to, now) {
  const picks = (await Promise.all(OPERATORS.map(async (op) => {
    try {
      const [data, types] = await Promise.all([feed(op.vehicles), feed(op.types).catch(() => null)]);
      const v = nearbyVehicles(op, data, typeMap(types), from, { withinM: 500, limit: 1 }).nearest[0];
      return v ? { op, v } : null;
    } catch {
      return null;
    }
  }))).filter(Boolean);
  if (!picks.length) return [];
  // One bicycle route from the closest vehicle is a fair timing for all.
  const closest = picks.reduce((a, b) => (b.v.distanceM < a.v.distanceM ? b : a));
  const [ride] = await google({ origin: ll(closest.v.coord), destination: ll(to), travelMode: 'BICYCLE' }, 'routes.duration');
  if (!ride) return [];
  const rideS = Number(String(ride.duration).replace('s', ''));
  return picks.map(({ op, v }) => scooterTrip(op, v, rideS, { to, now }));
}

const parse = (s) => {
  const c = String(s || '').split(',').map(Number);
  return c.length === 2 && c.every(Number.isFinite) ? c : null;
};

export async function GET(request) {
  const url = new URL(request.url);
  const from = parse(url.searchParams.get('from'));
  const to = parse(url.searchParams.get('to'));
  if (!from || !to) return jsonResponse({ error: 'from and to are required as lng,lat' }, 400);
  const key = [...from, ...to].map((n) => n.toFixed(4)).join(',');
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return jsonResponse(hit.body);

  const now = Date.now();
  const errors = [];
  const [transit, scooters] = await Promise.all([
    google({ origin: ll(from), destination: ll(to), travelMode: 'TRANSIT', computeAlternativeRoutes: true }, TRANSIT_FIELDS)
      .then((routes) => routes.map((r, i) => transitTrip(r, i, { from, to, now })).filter(Boolean).slice(0, 3))
      .catch((err) => { errors.push({ kind: 'transit', error: err.message }); return []; }),
    scooterTrips(from, to, now).catch((err) => { errors.push({ kind: 'scooter', error: err.message }); return []; }),
  ]);
  const body = { trips: [...transit, ...scooters], errors, fetchedAt: now };
  if (!errors.length) cache.set(key, { at: now, body });
  return jsonResponse(body, body.trips.length || !errors.length ? 200 : 502);
}
