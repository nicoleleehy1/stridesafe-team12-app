// Display helpers. The designs use US units (ft / mi) and clock times.
import { distanceToSegment, haversine } from './geo.js';

export function fmtDistance(m) {
  const ft = m * 3.28084;
  if (ft < 1000) return `${Math.max(10, Math.round(ft / 10) * 10)} ft`;
  return `${(m / 1609.34).toFixed(1)} mi`;
}

export function fmtClock(date) {
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function etaClock(minutes) {
  return fmtClock(new Date(Date.now() + minutes * 60000));
}

// Distance along the route to each coordinate index.
export function cumulative(coords) {
  const out = [0];
  for (let i = 1; i < coords.length; i++) out.push(out[i - 1] + haversine(coords[i - 1], coords[i]));
  return out;
}

// Next turn after `alongM` meters walked.
export function nextManeuver(route, alongM) {
  if (!route?.maneuvers?.length) return null;
  const cum = cumulative(route.coords);
  for (const m of route.maneuvers) {
    const at = cum[Math.min(m.beginIdx, cum.length - 1)];
    if (at > alongM + 8) return { ...m, inM: at - alongM };
  }
  const last = route.maneuvers.at(-1);
  return { ...last, turn: 'arrive', inM: Math.max(0, cum.at(-1) - alongM) };
}

// Name the street nearest a point, using the route's own maneuvers.
export function streetNear(route, coord) {
  if (!route?.coords?.length || !route.maneuvers?.length) return null;
  let best = Infinity;
  let idx = 0;
  for (let i = 1; i < route.coords.length; i++) {
    const d = distanceToSegment(coord, route.coords[i - 1], route.coords[i]);
    if (d < best) {
      best = d;
      idx = i - 1;
    }
  }
  let street = null;
  for (const m of route.maneuvers) if (m.beginIdx <= idx && m.street) street = m.street;
  street ||= route.maneuvers.find((m) => m.street)?.street;
  if (!street) return null;
  return best < 60 ? street : `near ${street}`;
}

// "O'Farrell Street" -> "O'Farrell St", as the designs write street names.
export function shortStreet(s = '') {
  return s.replace(/\bStreet\b/, 'St').replace(/\bAvenue\b/, 'Ave').replace(/\bBoulevard\b/, 'Blvd').replace(/\bDrive\b/, 'Dr');
}
