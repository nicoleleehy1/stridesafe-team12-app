// Turning what a walker traced on the map into router input.
//   prefer strokes -> "through" waypoints, in walking order
//   avoid strokes  -> a thin corridor polygon around each line that the router stays out of
import { haversine, lineLength, pointAlong } from './geo.js';

const WAYPOINT_EVERY_M = 120;
const MAX_WAYPOINTS = 8; // Valhalla allows 10 locations, start and end included
const AVOID_RADIUS_M = 25;
const AVOID_EVERY_M = 30;
const MAX_VERTICES = 100; // Valhalla's limit across all exclude_polygons
const MAX_CORRIDOR_POINTS = 10;

// Evenly spaced points along a line, always including both ends.
export function samplePoints(points, everyM) {
  const len = lineLength(points);
  if (len < 1) return [points[0]];
  const n = Math.max(1, Math.round(len / everyM));
  return Array.from({ length: n + 1 }, (_, i) => pointAlong(points, (len * i) / n));
}

// Orient each "go this way" stroke from the start toward the destination and
// order the strokes by where they begin, so waypoints run in walking order.
export function preferWaypoints(strokes, from, to) {
  const lines = strokes
    .filter((s) => s.kind === 'prefer' && s.points.length > 1)
    .map((s) => {
      const a = s.points[0];
      const b = s.points.at(-1);
      const forward = haversine(from, a) + haversine(b, to) <= haversine(from, b) + haversine(a, to);
      return forward ? s.points : [...s.points].reverse();
    })
    .sort((p, q) => haversine(from, p[0]) - haversine(from, q[0]));
  let pts = lines.flatMap((l) => samplePoints(l, WAYPOINT_EVERY_M));
  if (pts.length > MAX_WAYPOINTS) {
    const step = (pts.length - 1) / (MAX_WAYPOINTS - 1);
    pts = Array.from({ length: MAX_WAYPOINTS }, (_, i) => pts[Math.round(i * step)]);
  }
  // Drop waypoints sitting on top of the start or end.
  return pts.filter((p) => haversine(p, from) > 25 && haversine(p, to) > 25);
}

// One thin corridor polygon around each blocked line. Valhalla accepts at
// most 100 polygon vertices in total, so long lines are simplified to fit.
export function avoidPolygons(strokes) {
  const lines = strokes.filter((s) => s.kind === 'avoid' && s.points.length > 1);
  if (!lines.length) return [];
  const perLine = Math.max(2, Math.min(MAX_CORRIDOR_POINTS, Math.floor((MAX_VERTICES / lines.length - 1) / 2)));
  return lines.slice(0, Math.floor(MAX_VERTICES / 5)).map((l) => corridor(simplifyTo(l.points, perLine), AVOID_RADIUS_M));
}

function simplifyTo(points, n) {
  const len = lineLength(points);
  const k = Math.max(2, Math.min(n, Math.round(len / AVOID_EVERY_M) + 1));
  return Array.from({ length: k }, (_, i) => pointAlong(points, (len * i) / (k - 1)));
}

// Offset a line by `m` metres on both sides and close it into a ring.
export function corridor(points, m) {
  const lat0 = (points[0][1] * Math.PI) / 180;
  const mPerLat = 111320;
  const mPerLng = 111320 * Math.cos(lat0);
  const side = (sign) => points.map((p, i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const dx = (b[0] - a[0]) * mPerLng;
    const dy = (b[1] - a[1]) * mPerLat;
    const d = Math.hypot(dx, dy) || 1;
    // Normal to the direction of travel, plus a little extension at the ends.
    let ox = (-dy / d) * m * sign;
    let oy = (dx / d) * m * sign;
    if (i === 0) { ox -= (dx / d) * m * 0.5; oy -= (dy / d) * m * 0.5; }
    if (i === points.length - 1) { ox += (dx / d) * m * 0.5; oy += (dy / d) * m * 0.5; }
    return [p[0] + ox / mPerLng, p[1] + oy / mPerLat];
  });
  const left = side(1);
  const right = side(-1).reverse();
  return [...left, ...right, left[0]];
}

// Did the router actually keep clear of every blocked line?
export function touchesAvoided(route, strokes) {
  const avoid = strokes.filter((s) => s.kind === 'avoid').flatMap((s) => samplePoints(s.points, AVOID_EVERY_M));
  return avoid.some((c) => route.coords.some((p) => haversine(p, c) < AVOID_RADIUS_M * 0.6));
}

// What to send to map matching: points every ~15 m, at most 120.
export function traceShape(points) {
  const len = lineLength(points);
  const every = Math.max(15, len / 119);
  return samplePoints(points, every);
}
