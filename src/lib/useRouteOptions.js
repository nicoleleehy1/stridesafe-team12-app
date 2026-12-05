// Figma 12 · Compare routes. Fetches the walking alternatives to a new
// destination, adds a route that avoids strong hazard zones on the fastest one
// (same score gate as feature 01), and scores each with the safety scoring
// plan (routeRisk.js). Routes over the detour cap (1.2× by default) are
// dropped, but the direct route is always shown so the walker can choose.
import { useEffect, useMemo, useState } from 'react';
import { fallbackMerge, ON_ROUTE_M, reportsNearRoute, REROUTE_THRESHOLD, scoreZone } from './hazards.js';
import { routeRisk } from './routeRisk.js';
import { getRouteOptions, getWalkingRoute, sameRoute, straightLineRoute, viaStreet } from './routing.js';
import { logFailure } from './store.js';

export function scoreRoute(route, reports, now = Date.now()) {
  const near = reportsNearRoute(reports, route.coords);
  return { near, onRoute: near.filter((r) => r.distanceM <= ON_ROUTE_M).length };
}

export function strongZones(near, now = Date.now()) {
  const byId = Object.fromEntries(near.map((r) => [r.id, r]));
  return fallbackMerge(near, now).zones.filter((z) => scoreZone(z, byId, now) >= REROUTE_THRESHOLD);
}

// Score, label and cap the options. ctx = { signals, dark, maxDetourPct, now }.
export function describeOptions(routes, reports, ctx = {}) {
  if (!routes.length) return [];
  const { signals = [], dark = true, maxDetourPct = 20, now = Date.now() } = ctx;
  const planned = routes.filter((r) => !r.drawn);
  const fastest = Math.min(...(planned.length ? planned : routes).map((r) => r.durationMin));
  const cap = Math.ceil(fastest * (1 + maxDetourPct / 100));
  // A route the walker drew is always kept: it's their call, not the cap's.
  const kept = routes.filter((r) => r.drawn || r.durationMin === fastest || r.durationMin <= cap);
  const unique = kept.filter((r) => !r.drawn && r.durationMin === fastest).length === 1;
  return kept.map((route, i) => {
    const tags = [];
    if (route.drawn) tags.push('drawn by you');
    else if (unique && route.durationMin === fastest) tags.push('fastest');
    if (route.approximate) tags.push('approximate');
    return {
      id: route.drawn ? 'opt-drawn' : `opt-${planned.indexOf(route)}`,
      route,
      ...scoreRoute(route, reports, now),
      ...routeRisk(route, reports, signals, { now, dark }),
      avoids: route.avoids || 0,
      via: viaStreet(route, kept.filter((_, j) => j !== i)),
      tags,
    };
  });
}

// Default pick: the lowest plan score (options are already within the cap);
// a near-tie goes to the faster route.
export function defaultOption(options) {
  if (!options.length) return null;
  const byTime = [...options].sort((a, b) => a.route.durationMin - b.route.durationMin);
  return byTime.reduce((best, o) => (o.risk < best.risk - 0.02 ? o : best), byTime[0]).id;
}

export function useRouteOptions(from, to, reports, ctx = {}) {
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

  const { signals, dark, maxDetourPct, drawn } = ctx;
  const options = useMemo(
    () => describeOptions(drawn ? [drawn, ...routes] : routes, reports, { signals, dark, maxDetourPct }),
    [routes, reports, signals, dark, maxDetourPct, drawn],
  );
  return { options, state };
}
