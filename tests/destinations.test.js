import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  dispatchQuery, incidentsQuery, lightsQuery, normalizeDispatch, normalizeIncident, normalizeLight, normalizePermit,
  parseSfLocal, permitsQuery, sfLocalIso,
} from '../api/_lib/datasf.js';
import { incidentWeight, routeRisk, WEIGHTS } from '../src/lib/routeRisk.js';
import { isDark, sunTimes } from '../src/lib/sun.js';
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

test('queries follow the scoring plan windows and exclusions', () => {
  const now = new Date('2026-12-02T20:30:00Z');
  const q = dispatchQuery(BBOX, now);
  assert.match(q.$where, /received_datetime > '2026-11-30T12:30:00'/); // 48 h
  assert.match(q.$where, /within_box\(intersection_point, 37\.795, -122\.43, 37\.775, -122\.4\)/);
  assert.match(q.$where, /'ASSAULT \/ BATTERY'/);
  assert.doesNotMatch(q.$where, /SUSPICIOUS PERSON|HOMELESS|PASSING CALL|TRAF|NOISE|DV'/);
  assert.match(incidentsQuery(BBOX, now).$where, /incident_datetime > '2026-09-03T13:30:00'/); // 90 days, across DST
  assert.doesNotMatch(incidentsQuery(BBOX, now).$where, /Drug|Warrant|Larceny/);
  assert.match(lightsQuery(BBOX, now).$where, /service_name = 'Streetlights' AND status_description = 'Open'/);
  assert.doesNotMatch(permitsQuery(BBOX, now).$select, /contact|agent/);
});

test('dispatch calls are incident signals, and live pins while fresh', () => {
  const row = {
    id: '42', received_datetime: '2026-12-02T12:00:00.000', call_type_final_desc: 'PERSON W/KNIFE',
    intersection_name: 'ELLIS ST \\ JONES ST', intersection_point: { type: 'Point', coordinates: [-122.4124, 37.7849] },
  };
  const at = parseSfLocal(row.received_datetime);
  const fresh = normalizeDispatch(row, at + 3600e3);
  assert.equal(fresh.signal.kind, 'dispatch');
  assert.equal(fresh.signal.severity, 3);
  assert.equal(fresh.pin.id, 'sfpd-42');
  assert.equal(fresh.pin.category, 'emergency_activity');
  assert.equal(fresh.pin.official, true);
  assert.equal(fresh.pin.confirmations, 0);
  assert.equal(fresh.pin.place, 'Ellis St & Jones St');
  const old = normalizeDispatch(row, at + 10 * 3600e3);
  assert.ok(old.signal && old.pin === null);
  assert.equal(normalizeDispatch({ ...row, call_type_final_desc: 'SUSPICIOUS PERSON' }), null);
  assert.equal(normalizeDispatch({ ...row, intersection_point: null }), null);
});

test('incident reports, 311 lights and permits normalize', () => {
  const inc = normalizeIncident({ incident_datetime: '2026-11-20T22:00:00.000', incident_category: 'Robbery', latitude: '37.78', longitude: '-122.41' });
  assert.equal(inc.kind, 'history');
  assert.equal(normalizeIncident({ incident_datetime: '2026-11-20T22:00:00.000', incident_category: 'Assault' }), null);
  const light = normalizeLight({
    service_request_id: '7', requested_datetime: '2026-12-01T23:45:01.000', service_details: 'light_burnt_out',
    address: '2055 MARKET ST, SAN FRANCISCO', street: 'MARKET ST', point_geom: { type: 'Point', coordinates: [-122.42785, 37.76823] },
  });
  assert.equal(light.category, 'broken_light');
  assert.match(light.description, /light burnt out\) at 2055 Market St/);
  const permit = normalizePermit({
    unique_identifier: 'P1', permit_type: 'AddlStSpac', streetname: 'OFARRELL ST', cross_street_1: 'JONES ST',
    permit_start_date: '2026-11-01T00:00:00.000', permit_end_date: '2026-12-31T00:00:00.000', the_geom: { coordinates: [-122.41, 37.78] },
  });
  assert.equal(permit.category, 'construction');
  assert.equal(permit.title, 'Construction on sidewalk');
  assert.equal(normalizePermit({ ...permit, permit_type: 'Wireless', the_geom: { coordinates: [0, 0] } }), null);
});

test('sunset times for San Francisco', () => {
  const { sunrise, sunset } = sunTimes(new Date('2026-12-02T20:00:00Z'), [-122.42, 37.78]);
  const pst = (t) => new Date(t).toLocaleTimeString('en-US', { timeZone: 'America/Los_Angeles', hour: 'numeric', minute: '2-digit' });
  assert.equal(pst(sunrise), '7:06 AM');
  assert.equal(pst(sunset), '4:51 PM');
  assert.equal(isDark(new Date('2026-12-02T20:00:00Z')), false); // noon
  assert.equal(isDark(new Date('2026-12-03T06:00:00Z')), true); // 10 PM
});

test('route risk uses the plan weights, caps incidents and decays them', () => {
  const now = Date.now();
  const line = { coords: [[-122.42, 37.78], [-122.41, 37.78]] };
  const lights = [0, 1, 2, 3].map((i) => ({ id: `l${i}`, official: true, category: 'broken_light', coord: [-122.418 + i * 0.002, 37.78005], place: "O'farrell St" }));
  const calls = Array.from({ length: 30 }, (_, i) => ({ kind: 'dispatch', coord: [-122.415, 37.7801], at: now - i * 60e3, severity: 3 }));
  const night = routeRisk(line, lights, calls, { now, dark: true });
  assert.equal(night.terms.dark, 1);
  assert.equal(night.terms.incidents, 1); // capped
  assert.ok(Math.abs(night.risk - (WEIGHTS.dark + WEIGHTS.incidents)) < 1e-9);
  assert.deepEqual(night.reasons, ["4 lights out on O'farrell St", '30 police calls in 48 h']);
  const day = routeRisk(line, lights, [], { now, dark: false });
  assert.equal(day.terms.dark, 0);
  assert.deepEqual(day.reasons, []);
  // A light two blocks away doesn't count.
  assert.equal(routeRisk(line, [{ ...lights[0], coord: [-122.415, 37.782] }], [], { now }).terms.dark, 0);
  assert.ok(incidentWeight({ kind: 'dispatch', at: now, severity: 2 }, now) > incidentWeight({ kind: 'history', at: now - 60 * 864e5, severity: 2 }, now) * 5);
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

test('compare routes: plan score picks the route, detours over 1.2× are dropped', () => {
  const a = route(18, ['Ashby Ave'], [[-122.42, 37.78], [-122.41, 37.78]]);
  const b = route(20, ['Russell St'], [[-122.42, 37.782], [-122.41, 37.782]]);
  const far = route(30, ['Long Way'], [[-122.42, 37.79], [-122.41, 37.79]]);
  const now = Date.now();
  const onA = { id: 'x', category: 'loud_disturbance', severity: 3, confirmations: 2, dismissals: 0, coord: [-122.415, 37.78], createdAt: now - 6e4, expiresAt: now + 5e6 };
  const opts = describeOptions([a, b, far], [onA], { now, maxDetourPct: 20 });
  assert.equal(opts.length, 2);
  assert.deepEqual(opts[0].tags, ['fastest']);
  assert.deepEqual(opts[0].reasons, ['1 walker report']);
  assert.deepEqual(opts[1].reasons, []);
  assert.equal(opts[1].via, 'Russell St');
  assert.equal(defaultOption(opts), opts[1].id);
  // With nothing reported the faster route wins the tie.
  assert.equal(defaultOption(describeOptions([a, b], [], { now })), 'opt-0');
});

test('viaStreet falls back to the longest street when routes share names', () => {
  const r = { streets: ['A St', 'B St'], allStreets: ['A St', 'B St'], coords: new Array(10).fill([0, 0]), maneuvers: [{ beginIdx: 0, street: 'A St' }, { beginIdx: 2, street: 'B St' }] };
  assert.equal(viaStreet(r, [r]), 'B St');
});
