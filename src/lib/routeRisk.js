// Route safety score from the "SF Safety Data, Scoring Plan" (30 Nov 2026):
//
//   risk = w_L·dark + w_P·quiet + w_C·closed + w_U·userReports + w_I·incidents
//
// Each term is 0 (fine) .. 1 (avoid). Weights are the plan's starting points.
// quiet_s (open places, transit, street class) needs OSM hours and BART hourly
// data that aren't wired up yet, so it is 0 for now and its weight is unused.
// The score is never shown; the UI shows the top two reasons in plain words.
import { categoryInfo } from '../data/categories.js';
import { shortStreet } from './format.js';
import { distanceToLine } from './geo.js';
import { ON_ROUTE_M, reportScore } from './hazards.js';

export const WEIGHTS = { dark: 0.25, quiet: 0.25, closed: 0.15, userReports: 0.2, incidents: 0.15 };

const OFFICIAL_NEAR_M = 20; // a 311 light or permit point on the route's own block face
const INCIDENT_NEAR_M = 40; // dispatch/incident points are snapped to intersections
const H = 3600e3;
const D = 24 * H;

// Age decay so old incidents don't mark a block forever ("stale fear").
export function incidentWeight(sig, now = Date.now()) {
  const sev = (sig.severity || 2) / 2;
  if (sig.kind === 'dispatch') return sev * Math.exp(-(now - sig.at) / (24 * H));
  return 0.35 * sev * Math.exp(-(now - sig.at) / (45 * D));
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function streetOf(list) {
  const counts = {};
  for (const r of list) if (r.place) counts[r.place] = (counts[r.place] || 0) + 1;
  const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
  return best ? shortStreet(best.split(' Between ')[0]) : null;
}

export function routeRisk(route, reports, signals = [], { now = Date.now(), dark = true } = {}) {
  const coords = route.coords;
  const near = (p, m) => distanceToLine(p, coords) <= m;

  const lights = dark
    ? reports.filter((r) => r.official && categoryInfo(r.category).family === 'lighting' && near(r.coord, OFFICIAL_NEAR_M))
    : [];
  const closures = reports.filter((r) => r.official && ['construction', 'crowd', 'blocked_sidewalk'].includes(r.category) && near(r.coord, OFFICIAL_NEAR_M));
  const community = reports.filter((r) => !r.official && near(r.coord, ON_ROUTE_M))
    .filter((r) => dark || categoryInfo(r.category).family !== 'lighting');
  const incidents = signals.filter((s) => near(s.coord, INCIDENT_NEAR_M));
  const recentCalls = incidents.filter((s) => s.kind === 'dispatch');
  const pastIncidents = incidents.filter((s) => s.kind === 'history');

  const terms = {
    dark: Math.min(1, lights.length / 3),
    quiet: 0,
    closed: Math.min(1, closures.length / 3),
    userReports: Math.min(1, community.reduce((s, r) => s + reportScore(r, now), 0) / 6),
    // Capped: incidents carry at most 15% of the score (bias section of the plan).
    incidents: Math.min(1, incidents.reduce((s, x) => s + incidentWeight(x, now), 0) / 3),
  };
  const risk = Object.entries(WEIGHTS).reduce((s, [k, w]) => s + w * terms[k], 0);

  const why = [];
  if (terms.dark) {
    const st = streetOf(lights);
    why.push({ w: WEIGHTS.dark * terms.dark, text: `${plural(lights.length, 'light')} out${st ? ` on ${st}` : ''}` });
  }
  if (terms.userReports) {
    why.push({ w: WEIGHTS.userReports * terms.userReports, text: `${plural(community.length, 'walker report')}` });
  }
  if (terms.closed) {
    const st = streetOf(closures);
    why.push({ w: WEIGHTS.closed * terms.closed, text: closures.length === 1 ? `${closures[0].title.toLowerCase()}${st ? ` on ${st}` : ''}` : `${closures.length} work zones or closures` });
  }
  if (terms.incidents) {
    why.push({
      w: WEIGHTS.incidents * terms.incidents,
      text: recentCalls.length
        ? `${plural(recentCalls.length, 'police call')} in 48 h`
        : `${plural(pastIncidents.length, 'past incident')} (90 days)`,
    });
  }
  const reasons = why.sort((a, b) => b.w - a.w).slice(0, 2).map((r) => r.text);

  return {
    risk,
    terms,
    reasons,
    counts: { lights: lights.length, closures: closures.length, community: community.length, recentCalls: recentCalls.length, pastIncidents: pastIncidents.length },
  };
}
