// Nearest BART station and Muni stops with live departures (511, via
// /api/transit). Refreshes every two minutes while something shows it.
import { useEffect, useState } from 'react';

const REFRESH_MS = 2 * 60 * 1000;

export function useTransit(coord, opts) {
  return useNearby('/api/transit', coord, opts);
}

export function useScooters(coord, opts) {
  return useNearby('/api/scooters', coord, opts);
}

function useNearby(path, coord, { enabled = true } = {}) {
  const key = enabled && coord ? `${coord[0].toFixed(3)},${coord[1].toFixed(3)}` : null;
  const [state, setState] = useState({ status: 'idle', data: null, stops: [], fetchedAt: null });

  useEffect(() => {
    if (!key) return undefined;
    const [lng, lat] = key.split(',');
    let cancelled = false;
    async function load() {
      setState((s) => ({ ...s, status: s.data ? 'refreshing' : 'loading' }));
      try {
        const res = await fetch(`${path}?lng=${lng}&lat=${lat}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.errors?.[0]?.error || data.error || `Server error ${res.status}`);
        if (!cancelled) setState({ status: 'ready', data, stops: data.stops || [], fetchedAt: data.fetchedAt });
      } catch (err) {
        if (!cancelled) setState((s) => ({ ...s, status: 'error', error: err.message }));
      }
    }
    load();
    const id = setInterval(load, REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [key, path]);

  return state;
}

export const BART_COLORS = { Red: '#ed1c24', Orange: '#faa61a', Yellow: '#ffe600', Green: '#4db848', Blue: '#00aeef', Grey: '#a0a0a0' };

export function minutesLabel(minutes) {
  if (!minutes?.length) return '';
  const parts = minutes.map((m) => (m === 0 ? 'Now' : String(m)));
  return minutes.every((m) => m === 0) ? 'Now' : `${parts.join(', ')} min`;
}

// Transit and scooter trips from one place to another (/api/trips).
export function useTrips(from, to, { enabled = true } = {}) {
  const key = enabled && from && to ? `${from[0].toFixed(4)},${from[1].toFixed(4)}|${to[0].toFixed(4)},${to[1].toFixed(4)}` : null;
  const [state, setState] = useState({ status: 'idle', trips: [] });
  useEffect(() => {
    if (!key) return undefined;
    const [f, t] = key.split('|');
    let cancelled = false;
    setState({ status: 'loading', trips: [] });
    fetch(`/api/trips?from=${f}&to=${t}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.errors?.[0]?.error || data.error || `Server error ${res.status}`);
        if (!cancelled) setState({ status: 'ready', trips: data.trips || [], errors: data.errors || [] });
      })
      .catch((err) => !cancelled && setState({ status: 'error', trips: [], error: err.message }));
    return () => { cancelled = true; };
  }, [key]);
  return state;
}
