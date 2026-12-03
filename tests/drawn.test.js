import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avoidPolygons, preferWaypoints, samplePoints, touchesAvoided } from '../src/lib/drawnRoute.js';
import { CATEGORIES, DATA_SOURCES, groupOf, GROUPS } from '../src/data/categories.js';
import { describeOptions } from '../src/lib/useRouteOptions.js';
import { haversine } from '../src/lib/geo.js';

const FROM = [-122.42, 37.78];
const TO = [-122.40, 37.78];

test('prefer strokes become waypoints in walking order, even when drawn backwards', () => {
  const backwards = { kind: 'prefer', points: [[-122.405, 37.782], [-122.415, 37.782]] };
  const wps = preferWaypoints([backwards], FROM, TO);
  assert.ok(wps.length >= 2);
  assert.ok(haversine(FROM, wps[0]) < haversine(FROM, wps.at(-1)), 'first waypoint is nearest the start');
  assert.ok(wps.length <= 8);
});

test('blocked strokes become one corridor each, within the Valhalla vertex limit', () => {
  const avoid = { kind: 'avoid', points: [[-122.41, 37.78], [-122.41, 37.781]] }; // ~110 m
  const polys = avoidPolygons([avoid, { kind: 'prefer', points: [FROM, TO] }]);
  assert.equal(polys.length, 1);
  assert.deepEqual(polys[0][0], polys[0].at(-1)); // closed ring
  // Many long lines still fit Valhalla's 100-vertex limit.
  const many = Array.from({ length: 6 }, (_, i) => ({ kind: 'avoid', points: samplePoints([[-122.43, 37.77 + i * 0.002], [-122.40, 37.77 + i * 0.002]], 10) }));
  assert.ok(avoidPolygons(many).flat().length <= 100);
  const through = { coords: [[-122.41, 37.7805]] };
  assert.equal(touchesAvoided(through, [avoid]), true);
  assert.equal(touchesAvoided({ coords: [[-122.405, 37.7805]] }, [avoid]), false);
});

test('every category has a group, and groups have labels; no emoji icons left', () => {
  for (const [key, c] of Object.entries(CATEGORIES)) {
    assert.ok(GROUPS[groupOf(key)], key);
    assert.equal(c.icon, undefined);
  }
  assert.equal(groupOf('broken_light'), 'lighting');
  assert.equal(groupOf('emergency_activity'), 'emergency');
  for (const s of Object.values(DATA_SOURCES)) assert.match(s.url, /^https:\/\/data\.sf\.gov\/d\//);
});

test('a drawn route is always offered, tagged, and ignores the detour cap', () => {
  const r = (min, extra = {}) => ({ durationMin: min, distanceM: min * 80, streets: ['A St'], allStreets: ['A St'], coords: [FROM, TO], maneuvers: [], ...extra });
  const opts = describeOptions([r(40, { drawn: true }), r(10)], [], { maxDetourPct: 20 });
  assert.equal(opts.length, 2);
  assert.equal(opts[0].id, 'opt-drawn');
  assert.deepEqual(opts[0].tags, ['drawn by you']);
  assert.deepEqual(opts[1].tags, ['fastest']);
  assert.equal(opts[1].id, 'opt-0'); // planned ids don't shift
});

test('traced lines are resampled for map matching, capped at 120 points', async () => {
  const { traceShape } = await import('../src/lib/drawnRoute.js');
  const short = traceShape([[-122.42, 37.78], [-122.42, 37.781]]); // ~110 m
  assert.ok(short.length >= 7 && short.length <= 9);
  const long = traceShape([[-122.45, 37.75], [-122.39, 37.80]]); // ~7.6 km
  assert.ok(long.length <= 120);
});
