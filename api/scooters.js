// Scooters and e-bikes near a point from Lime, Spin and Bay Wheels, with
// each one's location for pins on the map. Veo has no public San Francisco feed.
// GET /api/scooters?lng=-122.41&lat=37.78
// Not a model call: no cost. Feeds are cached for a minute.
import { nearbyVehicles, OPERATORS, typeMap } from './_lib/micromobility.js';
import { jsonResponse } from './_lib/openrouter.js';

const FEED_MS = 60 * 1000;
const TYPES_MS = 24 * 3600 * 1000;
const cache = new Map();

async function cached(url, ttl) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < ttl) return hit.data;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`feed returned ${res.status}`);
    const data = await res.json();
    cache.set(url, { at: Date.now(), data });
    return data;
  } catch (err) {
    throw new Error(err.name === 'AbortError' ? 'feed timed out' : err.message);
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(request) {
  const url = new URL(request.url);
  const at = [Number(url.searchParams.get('lng')), Number(url.searchParams.get('lat'))];
  if (!at.every(Number.isFinite)) return jsonResponse({ error: 'lng and lat are required' }, 400);
  const withinM = Math.min(800, Number(url.searchParams.get('within')) || 400);

  const operators = await Promise.all(OPERATORS.map(async (op) => {
    try {
      const [data, types] = await Promise.all([cached(op.vehicles, FEED_MS), cached(op.types, TYPES_MS).catch(() => null)]);
      return { id: op.id, name: op.name, app: op.app, ok: true, ...nearbyVehicles(op, data, typeMap(types), at, { withinM }) };
    } catch (err) {
      return { id: op.id, name: op.name, app: op.app, ok: false, error: err.message, count: 0, nearest: [], vehicles: [] };
    }
  }));
  // Every operator's vehicles in one list, nearest first, for pins on the map.
  const names = Object.fromEntries(operators.map((o) => [o.id, { name: o.name, app: o.app }]));
  const vehicles = operators.flatMap((o) => o.vehicles || [])
    .sort((a, b) => a.distanceM - b.distanceM)
    .slice(0, 60)
    .map((v) => ({ ...v, operatorName: names[v.operator].name, unlock: v.unlock || names[v.operator].app }));
  for (const o of operators) delete o.vehicles;
  return jsonResponse({ operators, vehicles, withinM, fetchedAt: Date.now() });
}
