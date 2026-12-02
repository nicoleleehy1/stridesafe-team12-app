import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cases311Query, dispatchQuery, normalize311, normalizeDispatch, parseSfLocal, sfLocalIso,
} from '../api/_lib/datasf.js';
import { placeFromFeature } from '../src/lib/geocode.js';
import { bboxKey, upsertOfficial } from '../src/lib/officialReports.js';
import { defaultOption, describeOptions } from '../src/lib/useRouteOptions.js';
import { viaStreet } from '../src/lib/routing.js';

const BBOX = [-122.43, 37.775, -122.40, 37.795];

test('SF local time round-trips through Socrata floating timestamps', () => {
  const d = new Date('2026-12-02T20:30:00Z'); // 12:30 PST
  assert.equal(sfLocalIso(d), '2026-12-02T12:30:00');
  assert.equal(parseSfLocal('2026-12-02T12:30:00.000'), d.getTime());
  const summer = new Date('2026-07-01T19:00:00Z'); // 12:00 PDT
  assert.equal(parseSfLocal(sfLocalIso(summer)), summer.getTime());
});

test('dispatch query limits time, box and call types', () => {
  const q = dispatchQuery(BBOX, new Date('2026-12-02T20:30:00Z'));
  assert.match(q.$where, /received_datetime > '2026-12-02T09:30:00'/);
  assert.match(q.$where, /within_box\(intersection_point, 37\.795, -122\.43, 37\.775, -122\.4\)/);
  assert.match(q.$where, /'FIGHT NO WEAPON'/);
  assert.doesNotMatch(q.$where, /SUSPICIOUS PERSON|HOMELESS/);
  assert.match(cases311Query(BBOX).$where, /status_description = 'Open'/);
});

test('dispatch rows become official reports; person-type calls are dropped', () => {
  const row = {
    id: '42', received_datetime: '2026-12-02T12:00:00.000', call_type_final_desc: 'PERSON W/KNIFE',
    intersection_name: 'ELLIS ST \\ JONES ST', intersection_point: { type: 'Point', coordinates: [-122.4124, 37.7849] },
  };
  const r = normalizeDispatch(row);
  assert.equal(r.id, 'sfpd-42');
  assert.equal(r.category, 'emergency_activity');
  assert.equal(r.severity, 3);
  assert.equal(r.official, true);
  assert.equal(r.confirmations, 0);
  assert.equal(r.place, 'Ellis St & Jones St');
  assert.deepEqual(r.coord, [-122.4124, 37.7849]);
  assert.equal(normalizeDispatch({ ...row, call_type_final_desc: 'SUSPICIOUS PERSON' }), null);
  assert.equal(normalizeDispatch({ ...row, intersection_point: null }), null);
});

test('311 streetlight cases become lighting reports', () => {
  const r = normalize311({
    service_request_id: '7', requested_datetime: '2026-12-01T23:45:01.000', service_name: 'Streetlights',
    service_details: 'light_burnt_out', address: '2055 MARKET ST, SAN FRANCISCO', street: 'MARKET ST',
    point_geom: { type: 'Point', coordinates: [-122.42785, 37.76823] },
  });
  assert.equal(r.category, 'broken_light');
  assert.match(r.description, /light burnt out at 2055 MARKET ST/);
  assert.equal(normalize311({ service_request_id: '8', service_name: 'Encampment', point_geom: { coordinates: [0, 0] } }), null);
});

test('refreshing city data keeps a walker’s own votes', () => {
  const now = Date.now();
  const prev = [
    { id: 'sfpd-1', official: true, confirmations: 2, dismissals: 0, confirmedByMe: true, expiresAt: now + 9e6 },
    { id: 'mine', official: false, confirmations: 0, dismissals: 0, expiresAt: now + 1e6 },
    { id: 'sfpd-old', official: true, confirmations: 0, dismissals: 0, expiresAt: now - 1 },
  ];
  const out = upsertOfficial(prev, [
    { id: 'sfpd-1', official: true, confirmations: 0, dismissals: 0, expiresAt: now + 1e6, title: 'new' },
    { id: 'sfpd-2', official: true, confirmations: 0, dismissals: 0, expiresAt: now + 1e6 },
  ]);
  const one = out.find((r) => r.id === 'sfpd-1');
  assert.equal(one.confirmations, 2);
  assert.equal(one.confirmedByMe, true);
  assert.equal(one.title, 'new');
  assert.equal(one.expiresAt, now + 9e6);
  assert.ok(out.some((r) => r.id === 'sfpd-2'));
  assert.ok(out.some((r) => r.id === 'mine'));
  assert.ok(!out.some((r) => r.id === 'sfpd-old'));
});

test('bbox key pads the routes and is stable', () => {
  assert.equal(bboxKey([[[-122.42, 37.78], [-122.41, 37.79]], null]), '-122.424,37.776,-122.406,37.794');
  assert.equal(bboxKey([null]), null);
});

test('Photon features become place rows', () => {
  const p = placeFromFeature({
    properties: { osm_type: 'W', osm_id: 1, name: 'Zuni Café', housenumber: '1658', street: 'Market Street', district: 'Mission' },
    geometry: { coordinates: [-122.4216, 37.7735] },
  }, [-122.42135, 37.78497]);
  assert.equal(p.name, 'Zuni Café');
  assert.equal(p.where, '1658 Market St');
  assert.ok(p.distanceM > 1200 && p.distanceM < 1300, `got ${p.distanceM}`);
});

const route = (min, streets, coords) => ({
  durationMin: min, distanceM: min * 80, streets, allStreets: streets, coords,
  maneuvers: streets.map((s, i) => ({ beginIdx: i, street: s })),
});

test('compare routes labels options and prefers fewer reports within the detour limit', () => {
  const a = route(18, ['Ashby Ave'], [[-122.42, 37.78], [-122.41, 37.78]]);
  const b = route(20, ['Russell St'], [[-122.42, 37.782], [-122.41, 37.782]]);
  const now = Date.now();
  const onA = { id: 'x', category: 'loud_disturbance', severity: 3, confirmations: 2, dismissals: 0, coord: [-122.415, 37.78], createdAt: now - 6e4, expiresAt: now + 5e6 };
  const opts = describeOptions([a, b], [onA], now);
  assert.equal(opts[0].onRoute, 1);
  assert.equal(opts[1].onRoute, 0);
  assert.deepEqual(opts[0].tags, ['fastest']);
  assert.equal(opts[1].via, 'Russell St');
  assert.equal(defaultOption(opts, 40), opts[1].id);
  // A detour longer than the limit is not picked by default.
  assert.equal(defaultOption(opts, 5), opts[0].id);
});

test('viaStreet falls back to the longest street when routes share names', () => {
  const r = { streets: ['A St', 'B St'], allStreets: ['A St', 'B St'], coords: new Array(10).fill([0, 0]), maneuvers: [{ beginIdx: 0, street: 'A St' }, { beginIdx: 2, street: 'B St' }] };
  assert.equal(viaStreet(r, [r]), 'B St');
});
