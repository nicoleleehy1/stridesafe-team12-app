import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimate, money, PRODUCTS, rideLink } from '../src/lib/rideHail.js';
import { buildSegments } from '../src/lib/tripPlan.js';

const noon = new Date('2026-12-02T12:00:00');
test('fare estimates grow with distance and never fall below the minimum', () => {
  const x = PRODUCTS.find((p) => p.id === 'uberx');
  const short = estimate(x, { distanceM: 300, durationMin: 2 }, noon);
  const long = estimate(x, { distanceM: 6000, durationMin: 20 }, noon);
  assert.ok(short.low >= Math.round(x.floor * 0.9));
  assert.ok(long.high > short.high);
  assert.match(money(long), /^\$\d+ to \$\d+$/);
});

test('ride links carry pickup and drop-off', () => {
  const u = rideLink(PRODUCTS[0], [-122.41, 37.78], [-122.397, 37.789], 'Salesforce Tower');
  assert.match(u, /uber\.com/);
  assert.match(u, /pickup%5Blatitude%5D=37\.78/);
  assert.match(rideLink(PRODUCTS.find((p) => p.app === 'lyft'), [-122.41, 37.78], [-122.397, 37.789]), /lyft\.com/);
});

test('a scooter trip is a walk to the vehicle, then a bike-routed ride', () => {
  const trip = { kind: 'scooter', operator: 'Lime', link: 'https://li.me', vehicleCoord: [-122.4, 37.78], walkMin: 2, rideMin: 8, legs: [{ mode: 'walk' }, { mode: 'scooter' }] };
  const segs = buildSegments(trip, { from: [-122.41, 37.78], to: [-122.397, 37.789], toName: 'Salesforce Tower' });
  assert.deepEqual(segs.map((s) => s.kind), ['walk', 'ride']);
  assert.equal(segs[1].bike, true);
});

test('a transit trip walks to the stop, rides, then walks on', () => {
  const trip = { kind: 'transit', link: 'x', legs: [
    { mode: 'walk', minutes: 3, toCoord: [-122.41, 37.78] },
    { mode: 'bus', line: '38', from: 'A', to: 'B', fromCoord: [-122.41, 37.78], toCoord: [-122.40, 37.79], minutes: 9 },
    { mode: 'walk', minutes: 2, fromCoord: [-122.40, 37.79] },
  ] };
  const segs = buildSegments(trip, { from: [-122.42, 37.77], to: [-122.397, 37.789], toName: 'Tower' });
  assert.deepEqual(segs.map((s) => s.kind), ['walk', 'ride', 'walk']);
  assert.deepEqual(segs[2].to, [-122.397, 37.789]);
});
