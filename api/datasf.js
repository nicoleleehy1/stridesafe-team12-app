// Live public-safety data from DataSF, turned into official reports.
// GET /api/datasf?bbox=minLng,minLat,maxLng,maxLat
// Not a model call: no cost. DATASF_APP_TOKEN (optional) raises the rate limit.
import {
  CASES_311, DATASF_BASE, DISPATCH, cases311Query, dispatchQuery, normalize311, normalizeDispatch,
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
    return jsonResponse({ reports: [], sources: [], note: 'Outside San Francisco: no DataSF coverage.' });
  }
  const key = bbox.join(',');
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return jsonResponse({ ...hit.body, cached: true });

  const now = new Date();
  const [dispatch, cases] = await Promise.allSettled([
    soql(DISPATCH.id, dispatchQuery(bbox, now)),
    soql(CASES_311.id, cases311Query(bbox, now)),
  ]);
  const sources = [
    { id: DISPATCH.id, label: DISPATCH.label, ok: dispatch.status === 'fulfilled', count: 0, error: dispatch.reason?.message },
    { id: CASES_311.id, label: CASES_311.label, ok: cases.status === 'fulfilled', count: 0, error: cases.reason?.message },
  ];
  const reports = [];
  if (dispatch.status === 'fulfilled') {
    const list = dispatch.value.map((r) => normalizeDispatch(r)).filter(Boolean);
    sources[0].count = list.length;
    reports.push(...list);
  }
  if (cases.status === 'fulfilled') {
    const list = cases.value.map((r) => normalize311(r)).filter(Boolean);
    sources[1].count = list.length;
    reports.push(...list);
  }
  const body = { reports, sources, fetchedAt: now.getTime(), bbox };
  if (sources.some((s) => s.ok)) cache.set(key, { at: Date.now(), body });
  return jsonResponse(body, sources.every((s) => !s.ok) ? 502 : 200);
}
