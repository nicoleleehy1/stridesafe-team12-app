// Small geometry helpers. Coordinates are [lng, lat] arrays (GeoJSON order)
// unless a function says otherwise.

const R = 6371008.8;
const toRad = (d) => (d * Math.PI) / 180;

export function haversine(a, b) {
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Project to local meters around a reference latitude (fine at city scale).
function project(p, lat0) {
  return [toRad(p[0]) * R * Math.cos(toRad(lat0)), toRad(p[1]) * R];
}

export function distanceToSegment(p, a, b) {
  const lat0 = p[1];
  const [px, py] = project(p, lat0);
  const [ax, ay] = project(a, lat0);
  const [bx, by] = project(b, lat0);
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function distanceToLine(p, coords) {
  if (!coords?.length) return Infinity;
  if (coords.length === 1) return haversine(p, coords[0]);
  let best = Infinity;
  for (let i = 1; i < coords.length; i++) best = Math.min(best, distanceToSegment(p, coords[i - 1], coords[i]));
  return best;
}

export function lineLength(coords) {
  let d = 0;
  for (let i = 1; i < coords.length; i++) d += haversine(coords[i - 1], coords[i]);
  return d;
}

// Point at a given distance (m) along a line.
export function pointAlong(coords, meters) {
  if (!coords.length) return null;
  let remaining = meters;
  for (let i = 1; i < coords.length; i++) {
    const seg = haversine(coords[i - 1], coords[i]);
    if (remaining <= seg) {
      const t = seg ? remaining / seg : 0;
      return [
        coords[i - 1][0] + (coords[i][0] - coords[i - 1][0]) * t,
        coords[i - 1][1] + (coords[i][1] - coords[i - 1][1]) * t,
      ];
    }
    remaining -= seg;
  }
  return coords[coords.length - 1];
}

// Distance along the line to the closest point to p (for progress tracking).
export function progressAlong(coords, p) {
  let best = Infinity;
  let bestAlong = 0;
  let acc = 0;
  for (let i = 1; i < coords.length; i++) {
    const a = coords[i - 1];
    const b = coords[i];
    const d = distanceToSegment(p, a, b);
    const seg = haversine(a, b);
    if (d < best) {
      best = d;
      const da = haversine(a, p);
      bestAlong = acc + Math.min(seg, Math.sqrt(Math.max(0, da * da - d * d)));
    }
    acc += seg;
  }
  return bestAlong;
}

export function circlePolygon(center, radiusM, steps = 16) {
  const [lng, lat] = center;
  const ring = [];
  for (let i = 0; i <= steps; i++) {
    const ang = (i / steps) * 2 * Math.PI;
    const dLat = (radiusM * Math.cos(ang)) / R;
    const dLng = (radiusM * Math.sin(ang)) / (R * Math.cos(toRad(lat)));
    ring.push([lng + (dLng * 180) / Math.PI, lat + (dLat * 180) / Math.PI]);
  }
  return ring;
}

// Valhalla encodes shapes as polyline with 6-digit precision.
export function decodePolyline(str, precision = 6) {
  const factor = 10 ** precision;
  const coords = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < str.length) {
    for (const which of [0, 1]) {
      let result = 0;
      let shift = 0;
      let byte;
      do {
        byte = str.charCodeAt(index++) - 63;
        result |= (byte & 0x1f) << shift;
        shift += 5;
      } while (byte >= 0x20);
      const delta = result & 1 ? ~(result >> 1) : result >> 1;
      if (which === 0) lat += delta;
      else lng += delta;
    }
    coords.push([lng / factor, lat / factor]);
  }
  return coords;
}

// Round to ~20 m so stored reports don't pinpoint the reporter.
export function roundLocation([lng, lat]) {
  const step = 0.0002;
  return [Number((Math.round(lng / step) * step).toFixed(5)), Number((Math.round(lat / step) * step).toFixed(5))];
}

export function bboxOf(coords) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of coords) {
    minX = Math.min(minX, x); minY = Math.min(minY, y);
    maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  }
  return [[minX, minY], [maxX, maxY]];
}
