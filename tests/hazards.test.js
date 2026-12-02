import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodePolyline, distanceToLine, haversine, circlePolygon, pointAlong, lineLength } from '../src/lib/geo.js';
import { fallbackMerge, reportScore, clusterReports } from '../src/lib/hazards.js';
import { mentionsPeople, parseJson } from '../api/_lib/openrouter.js';

const now = Date.now();
const mk = (o) => ({
  id: o.id, category: o.category || 'loud_disturbance', severity: o.severity ?? 2, confirmations: o.confirmations ?? 0,
  dismissals: 0, coord: o.coord, createdAt: now - 10 * 60000, expiresAt: now + 80 * 60000, distanceM: o.distanceM ?? 10,
});

test('haversine is about 111 km per degree of latitude', () => {
  assert.ok(Math.abs(haversine([0, 0], [0, 1]) - 111195) < 50);
});

test('distanceToLine measures perpendicular distance', () => {
  const line = [[-122.42, 37.785], [-122.41, 37.785]];
  const d = distanceToLine([-122.415, 37.7859], line);
  assert.ok(d > 90 && d < 110, `got ${d}`);
});

test('pointAlong walks the line', () => {
  const line = [[-122.42, 37.785], [-122.41, 37.785]];
  const mid = pointAlong(line, lineLength(line) / 2);
  assert.ok(Math.abs(mid[0] + 122.415) < 1e-6);
});

test('decodePolyline handles precision 6', () => {
  // encodes [[-120.2, 38.5], [-120.95, 40.7]] at 1e6
  const pts = decodePolyline('_izlhA~rlgdF_{geC~ywl@');
  assert.ok(Math.abs(pts[0][1] - 38.5) < 1e-5 && Math.abs(pts[0][0] + 120.2) < 1e-5);
});

test('circlePolygon is closed', () => {
  const ring = circlePolygon([-122.4, 37.78], 50, 8);
  assert.deepEqual(ring[0], ring.at(-1));
});

test('one unconfirmed report cannot force a reroute', () => {
  const r = mk({ id: 'a', severity: 3, confirmations: 0, coord: [-122.413, 37.7859] });
  assert.ok(reportScore(r, now) < 3);
  assert.equal(fallbackMerge([r], now).reroute, false);
});

test('confirmed reports on the route trigger a reroute', () => {
  const a = mk({ id: 'a', severity: 3, confirmations: 2, coord: [-122.4138, 37.7858] });
  const b = mk({ id: 'b', severity: 2, confirmations: 1, coord: [-122.4131, 37.7859] });
  const out = fallbackMerge([a, b], now);
  assert.equal(out.reroute, true);
  assert.equal(out.zones.length, 1);
  assert.deepEqual(out.zones[0].reportIds.sort(), ['a', 'b']);
  assert.match(out.explanation, /reported/);
});

test('different categories families are not merged', () => {
  const zones = clusterReports([
    mk({ id: 'a', category: 'loud_disturbance', coord: [-122.4138, 37.7858] }),
    mk({ id: 'b', category: 'broken_light', coord: [-122.4137, 37.7858] }),
  ]);
  assert.equal(zones.length, 2);
});

test('person-description filter catches appearance words, not conditions', () => {
  assert.equal(mentionsPeople('A man in a hoodie was yelling'), true);
  assert.equal(mentionsPeople('Streetlight out at the corner; sidewalk is dark'), false);
  assert.equal(mentionsPeople('Sirens and raised voices near the intersection'), false);
});

test('parseJson tolerates code fences', () => {
  assert.deepEqual(parseJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.equal(parseJson('nope'), null);
});
