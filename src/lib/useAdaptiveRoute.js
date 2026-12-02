// Feature 01: adaptive routing from community reports.
// 1. Fetch the usual walking route.
// 2. Gather active reports near it and ask the AI merger to cluster them into
//    hazard zones and explain the situation (deterministic fallback if slow).
// 3. A deterministic score gate decides which zones are strong enough to
//    avoid, so one unconfirmed report can't force a detour.
// 4. Ask the router for an alternative that excludes those zones and offer it
//    only if it adds less than the user's max detour. The user always decides.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { callApi } from './api.js';
import { fallbackMerge, reportsNearRoute, REROUTE_THRESHOLD, scoreZone, ON_ROUTE_M, templateExplanation } from './hazards.js';
import { getWalkingRoute, sameRoute, straightLineRoute } from './routing.js';
import { logFailure, settingsStore } from './store.js';
import { speak } from './media.js';

const MERGE_TIMEOUT_MS = 4500;

export function useAdaptiveRoute(commute, activeReports) {
  const [usual, setUsual] = useState(null);
  const [alt, setAlt] = useState(null);
  const [using, setUsing] = useState('usual'); // 'usual' | 'alt'
  const [decision, setDecision] = useState(null);
  const [status, setStatus] = useState('loading'); // loading | evaluating | ready
  const [offerOpen, setOfferOpen] = useState(false);
  const [routeError, setRouteError] = useState(null);
  const handledRef = useRef(new Set()); // avoid-sets the user already accepted or declined
  const runRef = useRef(0);

  // 1. usual route
  useEffect(() => {
    let cancelled = false;
    setAlt(null);
    setUsing('usual');
    setDecision(null);
    setOfferOpen(false);
    setStatus('loading');
    // A route the walker already picked on Compare routes is used as-is.
    if (commute.route) {
      setUsual(commute.route);
      return undefined;
    }
    setUsual(null);
    getWalkingRoute(commute.start.coord, commute.end.coord)
      .then((r) => !cancelled && setUsual(r))
      .catch((err) => {
        if (cancelled) return;
        setRouteError(err.message);
        setUsual(straightLineRoute(commute.start.coord, commute.end.coord));
        logFailure({ callType: 'Routing', whatWasWrong: err.message, howUiHandled: 'Showed a straight-line route marked approximate.' });
      });
    return () => {
      cancelled = true;
    };
  }, [commute]);

  const near = useMemo(() => (usual ? reportsNearRoute(activeReports, usual.coords) : []), [usual, activeReports]);

  // Only re-evaluate when the relevant evidence changes.
  const evidenceKey = near.map((r) => `${r.id}:${r.confirmations}:${r.dismissals}`).join('|');

  const evaluate = useCallback(async () => {
    if (!usual) return;
    const run = ++runRef.current;
    setStatus('evaluating');
    const now = Date.now();
    const byId = Object.fromEntries(near.map((r) => [r.id, r]));

    let merged;
    let source = 'ai';
    let meta = null;
    if (!near.length) {
      merged = { zones: [], reroute: false, explanation: 'No recent reports along your route.', confidence: 1 };
      source = 'none';
    } else {
      try {
        const data = await callApi(
          'merge-reports',
          {
            route: {
              from: commute.start.label,
              to: commute.end.label,
              streets: usual.streets,
              durationMin: usual.durationMin,
              distanceM: usual.distanceM,
            },
            reports: near.slice(0, 20).map((r) => ({
              id: r.id,
              category: r.category,
              severity: r.severity,
              ageMin: Math.round((now - r.createdAt) / 60000),
              confirmations: r.confirmations,
              dismissals: r.dismissals,
              source: r.source,
              distanceToRouteM: r.distanceM,
              lat: r.coord[1],
              lng: r.coord[0],
              title: r.title,
            })),
          },
          { timeoutMs: MERGE_TIMEOUT_MS, onFailHandled: 'Used distance clustering and a template sentence instead.' },
        );
        merged = data.result;
        meta = data.meta;
        if (!merged.zones.length) {
          merged = { ...fallbackMerge(near, now), explanation: merged.explanation || fallbackMerge(near, now).explanation };
          source = 'mixed';
        }
      } catch {
        merged = fallbackMerge(near, now);
        source = 'fallback';
      }
    }
    if (run !== runRef.current) return;

    // Deterministic safety gate on top of the AI's grouping.
    const zones = merged.zones.map((z) => ({ ...z, score: scoreZone(z, byId, now) }));
    const onRouteIds = new Set(near.filter((r) => r.distanceM <= ON_ROUTE_M).map((r) => r.id));
    const strong = zones.filter((z) => z.score >= REROUTE_THRESHOLD && z.reportIds.some((id) => onRouteIds.has(id)));
    if (source === 'ai' && merged.reroute !== strong.length > 0) {
      logFailure({
        callType: 'Report merger',
        whatWasWrong: merged.reroute
          ? 'Merger suggested a reroute for weak or unconfirmed reports.'
          : 'Merger said no reroute although confirmed reports sit on the route.',
        howUiHandled: 'Score gate overrode the decision; explanation rewritten from a template if needed.',
        modelOutput: JSON.stringify({ reroute: merged.reroute, zones: merged.zones.length }),
      });
    }

    const avoidKey = strong.map((z) => z.reportIds.sort().join(',')).sort().join('|');
    let alternative = null;
    let outcome = 'clear';
    if (strong.length) {
      outcome = 'warn';
      try {
        const r = await getWalkingRoute(commute.start.coord, commute.end.coord, strong);
        const maxPct = settingsStore.get().maxDetourPct / 100;
        if (!sameRoute(r, usual) && r.durationMin <= Math.ceil(usual.durationMin * (1 + maxPct))) {
          alternative = r;
          outcome = 'reroute';
        } else if (!sameRoute(r, usual)) {
          outcome = 'too_long';
          alternative = r;
        }
      } catch (err) {
        logFailure({ callType: 'Routing', whatWasWrong: `Alternative route failed: ${err.message}`, howUiHandled: 'Warned about the zone and kept the usual route.' });
      }
    }
    if (run !== runRef.current) return;

    const explanation =
      source === 'ai' && merged.explanation && merged.reroute === strong.length > 0 && outcome === 'reroute'
        ? merged.explanation
        : templateExplanation(strong, byId, now, { avoiding: outcome === 'reroute' });

    const result = {
      zones: zones.map((z) => ({ ...z, avoided: strong.includes(z) })),
      strongCount: strong.length,
      explanation,
      source,
      meta,
      outcome,
      avoidKey,
      evidence: near.filter((r) => strong.some((z) => z.reportIds.includes(r.id))),
      nearCount: near.length,
    };
    setDecision(result);
    setAlt(alternative);
    setStatus('ready');

    if (outcome === 'clear') {
      setUsing('usual');
      setOfferOpen(false);
    } else if (!handledRef.current.has(avoidKey)) {
      setOfferOpen(true);
      speak(outcome === 'reroute'
        ? `Heads up. ${explanation} ${alternative.durationMin > usual.durationMin ? `The safer route adds ${alternative.durationMin - usual.durationMin} minutes.` : 'The safer route takes about the same time.'}`
        : `Heads up. ${explanation}`);
    }
  }, [usual, near, commute]);

  useEffect(() => {
    evaluate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usual, evidenceKey]);

  const accept = useCallback(() => {
    if (decision?.avoidKey) handledRef.current.add(decision.avoidKey);
    setUsing('alt');
    setOfferOpen(false);
  }, [decision]);

  const decline = useCallback(() => {
    if (decision?.avoidKey) handledRef.current.add(decision.avoidKey);
    setUsing('usual');
    setOfferOpen(false);
  }, [decision]);

  const active = using === 'alt' && alt && decision?.outcome === 'reroute' ? alt : usual;

  return {
    usual, alt, active, using, decision, status, near, routeError,
    offerOpen, setOfferOpen, accept, decline, reevaluate: evaluate,
  };
}
