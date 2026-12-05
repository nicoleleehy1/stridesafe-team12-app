// Nearest BART station and Muni stops with live departures, from 511.
// GET /api/transit?lng=-122.41&lat=37.78
// Not a model call: no cost. Needs SF511_API_KEY. 511 allows about 60
// requests an hour per key, so stop lists are kept for a day and departures
// for a minute.
import { AGENCIES, API_511, nearestStops, normalizeArrivals, normalizeStops, parse511 } from './_lib/transit511.js';
import { jsonResponse } from './_lib/openrouter.js';

const DAY = 24 * 3600 * 1000;
const ARRIVALS_MS = 60 * 1000;
const stopCache = new Map(); // agency -> { at, stops }
const arrivalCache = new Map(); // agency:stop -> { at, lines }

async function get511(path, params, timeoutMs = 8000) {
  const key = (process.env.SF511_API_KEY || '').trim();
  if (!key) throw new Error('SF511_API_KEY is not set');
  const url = new URL(`${API_511}/${path}`);
  for (const [k, v] of Object.entries({ ...params, api_key: key, format: 'json' })) url.searchParams.set(k, v);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    const text = await res.text();
    if (res.status === 429) throw new Error('511 hourly limit reached');
    if (!res.ok) throw new Error(`511 returned ${res.status}`);
    return parse511(text);
  } catch (err) {
    throw new Error(err.name === 'AbortError' ? '511 timed out' : err.message);
  } finally {
    clearTimeout(timer);
  }
}

async function stopsFor(agency) {
  const hit = stopCache.get(agency);
  if (hit && Date.now() - hit.at < DAY) return hit.stops;
  const stops = normalizeStops(agency, await get511('stops', { operator_id: agency }));
  stopCache.set(agency, { at: Date.now(), stops });
  return stops;
}

async function arrivalsFor(agency, stopId) {
  const key = `${agency}:${stopId}`;
  const hit = arrivalCache.get(key);
  if (hit && Date.now() - hit.at < ARRIVALS_MS) return hit.lines;
  const lines = normalizeArrivals(await get511('StopMonitoring', { agency, stopCode: stopId }));
  arrivalCache.set(key, { at: Date.now(), lines });
  return lines;
}

export async function GET(request) {
  const url = new URL(request.url);
  const at = [Number(url.searchParams.get('lng')), Number(url.searchParams.get('lat'))];
  if (!at.every(Number.isFinite)) return jsonResponse({ error: 'lng and lat are required' }, 400);

  const plan = [
    { agency: 'BA', limit: 1, withinM: 2000 },
    { agency: 'SF', limit: 3, withinM: 500 },
  ];
  const stops = [];
  const errors = [];
  await Promise.all(plan.map(async ({ agency, limit, withinM }) => {
    try {
      const near = nearestStops(await stopsFor(agency), at, { limit, withinM });
      for (const s of near) {
        try {
          stops.push({ ...s, label: AGENCIES[agency].label, mode: AGENCIES[agency].mode, lines: await arrivalsFor(agency, s.id) });
        } catch (err) {
          stops.push({ ...s, label: AGENCIES[agency].label, mode: AGENCIES[agency].mode, lines: [], error: err.message });
        }
      }
    } catch (err) {
      errors.push({ agency, error: err.message });
    }
  }));
  stops.sort((a, b) => (a.agency === b.agency ? a.distanceM - b.distanceM : a.agency === 'BA' ? -1 : 1));
  return jsonResponse({ stops, errors, fetchedAt: Date.now() }, stops.length || !errors.length ? 200 : 502);
}
