import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exposureMin, rankTrips, scooterTrip, transitTrip } from '../api/_lib/trips.js';

const route = {
  duration: '1800s',
  travelAdvisory: { transitFare: { currencyCode: 'USD', units: '3' } },
  legs: [{ steps: [
    { travelMode: 'WALK', staticDuration: '120s' },
    { travelMode: 'WALK', staticDuration: '60s' },
    { travelMode: 'TRANSIT', staticDuration: '600s', transitDetails: {
      stopCount: 4,
      transitLine: { nameShort: '49', name: 'Van Ness-Mission', color: '#005b95', vehicle: { type: 'BUS' } },
      stopDetails: { departureStop: { name: 'Van Ness & O’Farrell' }, departureTime: '2026-12-05T05:10:00Z', arrivalTime: '2026-12-05T05:20:00Z' },
    } },
    { travelMode: 'WALK', staticDuration: '240s' },
  ] }],
};

test('a Google transit route becomes legs with walking, waiting and fare', () => {
  const t = transitTrip(route, 0, { from: [-122.42, 37.78], to: [-122.44, 37.77] });
  assert.deepEqual(t.legs.map((l) => [l.mode, l.line ?? null, l.minutes]), [['walk', null, 3], ['bus', '49', 10], ['walk', null, 4]]);
  assert.equal(t.walkMin, 7);
  assert.equal(t.waitMin, 13);
  assert.equal(t.fareUsd, 3);
  assert.equal(t.transfers, 0);
  assert.match(t.link, /travelmode=transit/);
});

test('a walking-only answer is not a transit option', () => {
  assert.equal(transitTrip({ duration: '600s', legs: [{ steps: [{ travelMode: 'WALK', staticDuration: '600s' }] }] }, 0), null);
});

test('priorities rank trips differently', () => {
  const walk = { id: 'walk', kind: 'walk', durationMin: 27, walkMin: 27, waitMin: 0, fareUsd: 0 };
  const bus = { id: 'bus', kind: 'transit', durationMin: 20, walkMin: 4, waitMin: 3, fareUsd: 3 };
  const scoot = scooterTrip({ id: 'lime', name: 'Lime', app: 'x' }, { distanceM: 80, kind: 'scooter', coord: [0, 0] }, 840, {});
  assert.equal(scoot.rideMin, 15);
  assert.equal(exposureMin(scoot), 1 + 7.5);
  assert.deepEqual(rankTrips([walk, bus, scoot], 'safest').map((t) => t.id), ['bus', 'scooter-lime', 'walk']);
  assert.deepEqual(rankTrips([walk, bus, scoot], 'fastest').map((t) => t.id), ['scooter-lime', 'bus', 'walk']);
  assert.deepEqual(rankTrips([walk, bus, scoot], 'cheapest').map((t) => t.id), ['walk', 'bus', 'scooter-lime']);
});
