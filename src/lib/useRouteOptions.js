// Figma 12 · Compare routes. Fetches the walking alternatives to a new
// destination, adds a route that avoids strong hazard zones on the fastest one
// (same score gate as feature 01), and scores each against the live reports.
import { useEffect, useMemo, useState } from 'react';
import { fallbackMerge, ON_ROUTE_M, reportScore, reportsNearRoute, REROUTE_THRESHOLD, scoreZone } from './hazards.js';
import { getRouteOptions, getWalkingRoute, sameRoute, straightLineRoute, viaStreet } from './routing.js';
import { logFailure } from './store.js';

export function scoreRoute(route, reports, now = Date.now()) {
  const near = reportsNearRoute(reports, route.coords);
  const on = near.filter((r) => r.distanceM <= ON_ROUTE_M);
  return { near, onRoute: on.length, hazard: on.reduce((s, r) => s + reportScore(r, now), 0) };
}

export function strongZones(near, now = Date.now()) {
  const byId = Object.fromEntries(near.map((r) => [r.id, r]));
  return fallbackMerge(near, now).zones.filter((z) => scoreZone(z, byId, now) >= REROUTE_THRESHOLD);
}

// Label and order options: fastest first, then by hazard.
export function describeOptions(routes, reports, now = Date.now()) {
  if (!routes.length) return [];
  const fastest = Math.min(...routes.map((r) => r.durationMin));
  const scored = routes.map((route, i) => ({ id: `opt-${i}`, route, ...scoreRoute(route, reports, now), avoids: route.avoids || 0 }));
  const unique = routes.filter((r) => r.durationMin === fastest).length === 1;
  return scored.map((o) => {
    const tags = [];
    if (unique && o.route.durationMin === fastest) tags.push('fastest');
    if (o.route.approximate) tags.push('approximate');
    return { ...o, via: viaStreet(o.route, routes.filter((r) => r !== o.route)), tags };
  });
}

// Pick the default: lowest hazard unless it costs more than maxDetourPct.
export function defaultOption(options, maxDetourPct = 40) {
  if (!options.length) return null;
  const fastest = options.reduce((a, b) => (b.route.durationMin < a.route.durationMin ? b : a));
  const ok = options.filter((o) => o.route.durationMin <= Math.ceil(fastest.route.durationMin * (1 + maxDetourPct / 100)));
  return ok.reduce((a, b) => (b.hazard < a.hazard - 0.5 ? b : a), fastest).id;
}

export function useRouteOptions(from, to, reports) {
  const [routes, setRoutes] = useState([]);
  const [state, setState] = useState('idle');

  useEffect(() => {
    if (!from || !to) {
      setRoutes([]);
      setState('idle');
      return undefined;
    }
    let cancelled = false;
    setState('loading');
    setRoutes([]);
    (async () => {
      let list;
      try {
        list = await getRouteOptions(from, to);
      } catch (err) {
        logFailure({ callType: 'Routing', whatWasWrong: `Route options failed: ${err.message}`, howUiHandled: 'Offered a straight-line route marked approximate.' });
        if (!cancelled) {
          setRoutes([straightLineRoute(from, to)]);
          setState('error');
        }
        return;
      }
      if (cancelled) return;
      setRoutes(list);
      setState('ready');
      // A route around strong zones on the fastest option, if there are any.
      const zones = strongZones(reportsNearRoute(reports, list[0].coords));
      if (!zones.length) return;
      try {
        const safer = await getWalkingRoute(from, to, zones);
        if (!cancelled && !list.some((r) => sameRoute(r, safer))) setRoutes([...list, { ...safer, avoids: zones.length }]);
      } catch (err) {
        logFailure({ callType: 'Routing', whatWasWrong: `Safer option failed: ${err.message}`, howUiHandled: 'Compared the plain alternatives only.' });
      }
    })();
    return () => {
      cancelled = true;
    };
    // Only refetch when the endpoints change; scoring below follows reports live.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from?.[0], from?.[1], to?.[0], to?.[1]]);

  const options = useMemo(() => describeOptions(routes, reports), [routes, reports]);
  return { options, state };
}
