// Live DataSF data (sources from the safety scoring plan) around
// the routes on screen. They are merged into the report store so scoring,
// the map, Nearby and "Still there?" treat them like community reports, while
// keeping a walker's own votes when the data refreshes.
import { useEffect, useRef, useState } from 'react';
import { bboxOf } from './geo.js';
import { logFailure, reportStore } from './store.js';

const REFRESH_MS = 5 * 60 * 1000;
const PAD_DEG = 0.004; // ~400 m around the routes

export function upsertOfficial(list, incoming) {
  const byId = new Map(list.map((r) => [r.id, r]));
  const fresh = new Set(incoming.map((r) => r.id));
  const out = list.filter((r) => !r.official || fresh.has(r.id) || r.expiresAt > Date.now());
  for (const r of incoming) {
    const prev = byId.get(r.id);
    if (prev) {
      const i = out.indexOf(prev);
      out[i] = {
        ...r,
        confirmations: prev.confirmations,
        dismissals: prev.dismissals,
        confirmedByMe: prev.confirmedByMe,
        dismissedByMe: prev.dismissedByMe,
        // A walker's "Still there" pushes expiry out; keep the later one.
        expiresAt: Math.max(r.expiresAt, prev.expiresAt),
      };
    } else out.push(r);
  }
  return out;
}

export function bboxKey(coordsList) {
  const pts = coordsList.filter(Boolean).flat();
  if (!pts.length) return null;
  const [[minLng, minLat], [maxLng, maxLat]] = bboxOf(pts);
  const r = (n) => n.toFixed(3);
  return [r(minLng - PAD_DEG), r(minLat - PAD_DEG), r(maxLng + PAD_DEG), r(maxLat + PAD_DEG)].join(',');
}

// coordsList: route coordinate arrays to cover. Returns the latest status,
// including `signals` (person-directed incidents, 48 h dispatch + 90 days of
// reports) that feed the route score but are never drawn as pins.
export function useOfficialReports(coordsList, { enabled = true } = {}) {
  const key = enabled ? bboxKey(coordsList) : null;
  const [status, setStatus] = useState({ state: 'idle', sources: [], signals: [], fetchedAt: null, count: 0 });
  const lastKey = useRef(null);

  useEffect(() => {
    if (!key) return undefined;
    let cancelled = false;
    async function load() {
      setStatus((s) => ({ ...s, state: 'loading' }));
      try {
        const res = await fetch(`/api/datasf?bbox=${key}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok && !data.reports) throw new Error(data.error || `Server error ${res.status}`);
        if (cancelled) return;
        reportStore.set((list) => upsertOfficial(list, data.reports || []));
        for (const s of data.sources || []) {
          if (!s.ok && lastKey.current !== `${key}:${s.id}`) {
            logFailure({ callType: 'DataSF', whatWasWrong: `${s.label}: ${s.error}`, howUiHandled: 'Kept community reports and any city data already loaded.' });
          }
        }
        lastKey.current = key;
        setStatus({ state: 'ready', sources: data.sources || [], signals: data.signals || [], fetchedAt: data.fetchedAt, count: (data.reports || []).length });
      } catch (err) {
        if (cancelled) return;
        logFailure({ callType: 'DataSF', whatWasWrong: err.message, howUiHandled: 'Routing uses community reports only until the next refresh.' });
        setStatus((s) => ({ ...s, state: 'error', error: err.message }));
      }
    }
    load();
    const id = setInterval(load, REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [key]);

  return status;
}
