// Deterministic hazard scoring and clustering. Used to decide which zones are
// strong enough to route around, and as the fallback when the AI merger is
// slow or fails (see docs/failure-log.md).
import { categoryInfo } from '../data/categories.js';
import { distanceToLine, haversine } from './geo.js';

export const NEAR_ROUTE_M = 150; // reports considered at all
export const ON_ROUTE_M = 60; // reports that actually affect the walk
export const REROUTE_THRESHOLD = 3;

export function freshness(r, now = Date.now()) {
  const life = r.expiresAt - r.createdAt;
  return life > 0 ? Math.max(0, Math.min(1, (r.expiresAt - now) / life)) : 0;
}

// severity × (1 + confirmations) × freshness, but one unconfirmed report can
// never force a reroute on its own.
export function reportScore(r, now = Date.now()) {
  const raw = r.severity * (1 + r.confirmations) * (0.3 + 0.7 * freshness(r, now));
  return r.confirmations === 0 ? Math.min(raw, 2.5) : raw;
}

export function reportsNearRoute(reports, routeCoords, maxM = NEAR_ROUTE_M) {
  return reports
    .map((r) => ({ ...r, distanceM: Math.round(distanceToLine(r.coord, routeCoords)) }))
    .filter((r) => r.distanceM <= maxM)
    .sort((a, b) => a.distanceM - b.distanceM);
}

// Greedy single-link clustering within `radius` meters and the same family.
export function clusterReports(reports, radius = 80) {
  const zones = [];
  for (const r of reports) {
    const fam = categoryInfo(r.category).family;
    const zone = zones.find((z) => z.family === fam && z.members.some((m) => haversine(m.coord, r.coord) <= radius));
    if (zone) zone.members.push(r);
    else zones.push({ family: fam, members: [r] });
  }
  return zones.map((z) => {
    const lng = z.members.reduce((s, m) => s + m.coord[0], 0) / z.members.length;
    const lat = z.members.reduce((s, m) => s + m.coord[1], 0) / z.members.length;
    const spread = Math.max(...z.members.map((m) => haversine(m.coord, [lng, lat])));
    return {
      reportIds: z.members.map((m) => m.id),
      center: { lat, lng },
      radiusM: Math.round(Math.max(45, spread + 35)),
      severity: Math.max(...z.members.map((m) => m.severity)),
      label: categoryInfo(z.members[0].category).label,
    };
  });
}

export function scoreZone(zone, reportsById, now = Date.now()) {
  return zone.reportIds.reduce((s, id) => s + (reportsById[id] ? reportScore(reportsById[id], now) : 0), 0);
}

export function templateExplanation(zones, reportsById, now = Date.now(), { avoiding = true } = {}) {
  const z = zones[0];
  if (!z) return 'No recent reports along your route.';
  const members = z.reportIds.map((id) => reportsById[id]).filter(Boolean);
  const newest = Math.min(...members.map((m) => now - m.createdAt));
  const mins = Math.max(1, Math.round(newest / 60000));
  const ago = mins < 90 ? `${mins} min ago` : `${Math.round(mins / 60)} h ago`;
  const n = members.length + members.reduce((s, m) => s + m.confirmations, 0);
  return `${n} ${n === 1 ? 'person' : 'people'} reported ${z.label.toLowerCase()} on your route, latest ${ago}${avoiding ? ', so this route avoids it' : ''}.`;
}

// Full deterministic decision, same shape as the AI merger's result.
export function fallbackMerge(nearReports, now = Date.now()) {
  const onRoute = nearReports.filter((r) => r.distanceM <= ON_ROUTE_M);
  const byId = Object.fromEntries(nearReports.map((r) => [r.id, r]));
  const zones = clusterReports(onRoute).sort((a, b) => scoreZone(b, byId, now) - scoreZone(a, byId, now));
  const strong = zones.filter((z) => scoreZone(z, byId, now) >= REROUTE_THRESHOLD);
  return {
    zones,
    reroute: strong.length > 0,
    explanation: strong.length ? templateExplanation(strong, byId, now) : templateExplanation([], byId, now),
    confidence: 1,
  };
}
