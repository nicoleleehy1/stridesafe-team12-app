// Live public-safety data from DataSF (the sources in the safety scoring plan):
// official reports (pins) plus incident signals for the route score.
// GET /api/datasf?bbox=minLng,minLat,maxLng,maxLat
// Not a model call: no cost. DATASF_APP_TOKEN (optional) raises the rate limit.
import {
  CLOSURES, DATASF_BASE, DISPATCH, INCIDENTS, LIGHTS_311, PERMITS,
  closuresQuery, dispatchQuery, incidentsQuery, lightsQuery, permitsQuery,
  normalizeClosure, normalizeDispatch, normalizeIncident, normalizeLight, normalizePermit,
} from './_lib/datasf.js';
import { jsonResponse } from './_lib/openrouter.js';

const SF_BOUNDS = [-122.52, 37.70, -122.35, 37.84];
const CACHE_MS = 2 * 60 * 1000;
const cache = new Map();

async function soql(dataset, params, timeoutMs = 9000) {
  const url = new URL(`${DATASF_BASE}/${dataset}.json`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const headers = { Accept: 'application/json' };
  const token = (process.env.DATASF_APP_TOKEN || '').trim();
  if (token) headers['X-App-Token'] = token;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers, signal: ctrl.signal });
    const data = await res.json().catch(() => null);
    if (!res.ok || !Array.isArray(data)) throw new Error(data?.message || `DataSF returned ${res.status}`);
    return data;
  } catch (err) {
    throw new Error(err.name === 'AbortError' ? `DataSF timed out after ${timeoutMs / 1000}s` : err.message);
  } finally {
    clearTimeout(timer);
  }
}

function parseBbox(s) {
  const b = String(s || '').split(',').map(Number);
  if (b.length !== 4 || b.some((n) => !Number.isFinite(n))) return SF_BOUNDS;
  // Clamp to SF and keep the box reasonable (DataSF only covers the city).
  return [
    Math.max(SF_BOUNDS[0], Math.min(b[0], b[2])),
    Math.max(SF_BOUNDS[1], Math.min(b[1], b[3])),
    Math.min(SF_BOUNDS[2], Math.max(b[0], b[2])),
    Math.min(SF_BOUNDS[3], Math.max(b[1], b[3])),
  ].map((n) => Math.round(n * 1000) / 1000);
}

export async function GET(request) {
  const bbox = parseBbox(new URL(request.url).searchParams.get('bbox'));
  if (bbox[0] >= bbox[2] || bbox[1] >= bbox[3]) {
    return jsonResponse({ reports: [], signals: [], sources: [], note: 'Outside San Francisco: no DataSF coverage.' });
  }
  const key = bbox.join(',');
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return jsonResponse({ ...hit.body, cached: true });

  const now = new Date();
  const feeds = [
    { def: DISPATCH, query: dispatchQuery },
    { def: INCIDENTS, query: incidentsQuery },
    { def: LIGHTS_311, query: lightsQuery },
    { def: CLOSURES, query: closuresQuery },
    { def: PERMITS, query: permitsQuery },
  ];
  const results = await Promise.allSettled(feeds.map((f) => soql(f.def.id, f.query(bbox, now))));
  const reports = [];
  const signals = [];
  const sources = feeds.map(({ def }, i) => {
    const r = results[i];
    if (r.status !== 'fulfilled') return { id: def.id, label: def.label, ok: false, count: 0, error: r.reason?.message };
    let count = 0;
    for (const row of r.value) {
      if (def === DISPATCH) {
        const d = normalizeDispatch(row, now.getTime());
        if (!d) continue;
        signals.push(d.signal);
        if (d.pin) reports.push(d.pin);
      } else if (def === INCIDENTS) {
        const sig = normalizeIncident(row);
        if (!sig) continue;
        signals.push(sig);
      } else {
        const rep = (def === LIGHTS_311 ? normalizeLight : def === CLOSURES ? normalizeClosure : normalizePermit)(row);
        if (!rep) continue;
        reports.push(rep);
      }
      count++;
    }
    return { id: def.id, label: def.label, ok: true, count };
  });
  const body = { reports, signals, sources, fetchedAt: now.getTime(), bbox };
  if (sources.some((s) => s.ok)) cache.set(key, { at: Date.now(), body });
  return jsonResponse(body, sources.every((s) => !s.ok) ? 502 : 200);
}
