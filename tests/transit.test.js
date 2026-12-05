import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nearestStops, normalizeArrivals, normalizeStops, parse511 } from '../api/_lib/transit511.js';
import { minutesLabel } from '../src/lib/useTransit.js';

test('511 JSON with a byte-order mark parses', () => {
  assert.deepEqual(parse511('﻿{"a":1}'), { a: 1 });
});

test('BART platforms group into one station', () => {
  const data = { Contents: { dataObjects: { ScheduledStopPoint: [
    { id: '901301', Name: 'Powell Street', Extensions: { ParentStation: '901309' }, Location: { Longitude: '-122.4080', Latitude: '37.7840' } },
    { id: '901302', Name: 'Powell Street', Extensions: { ParentStation: '901309' }, Location: { Longitude: '-122.4076', Latitude: '37.7844' } },
  ] } } };
  const stops = normalizeStops('BA', data);
  assert.equal(stops.length, 1);
  assert.equal(stops[0].id, '901309');
  assert.ok(Math.abs(stops[0].coord[0] + 122.4078) < 1e-9);
  assert.equal(nearestStops(stops, [-122.4078, 37.7842])[0].distanceM, 0);
  assert.equal(nearestStops(stops, [-122.45, 37.78]).length, 0);
});

test('departures group by line and drop old or far-off times', () => {
  const now = Date.parse('2026-12-05T05:00:00Z');
  const visit = (line, dest, t, monitored = true) => ({ MonitoredVehicleJourney: { LineRef: line, Monitored: monitored, MonitoredCall: { DestinationDisplay: dest, ExpectedDepartureTime: t } } });
  const data = { ServiceDelivery: { StopMonitoringDelivery: { MonitoredStopVisit: [
    visit('7', 'Ocean  Beach', '2026-12-05T05:12:00Z'),
    visit('7', 'Ocean  Beach', '2026-12-05T05:02:00Z'),
    visit('Blue-N', 'Dublin', '2026-12-05T05:05:00Z'),
    visit('9', 'Old', '2026-12-05T04:50:00Z'),
    visit('9', 'Late', '2026-12-05T07:00:00Z'),
  ] } } };
  const lines = normalizeArrivals(data, now);
  assert.deepEqual(lines.map((l) => [l.line, l.toward, l.minutes]), [['7', 'Ocean Beach', [2, 12]], ['Blue', 'Dublin', [5]]]);
});

test('minutes read naturally', () => {
  assert.equal(minutesLabel([0, 12]), 'Now, 12 min');
  assert.equal(minutesLabel([4]), '4 min');
  assert.equal(minutesLabel([0]), 'Now');
});
