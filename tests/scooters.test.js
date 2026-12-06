import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nearbyVehicles, typeMap } from '../api/_lib/micromobility.js';

test('only usable electric vehicles nearby are counted, nearest first', () => {
  const types = typeMap({ data: { vehicle_types: [
    { vehicle_type_id: '1', form_factor: 'scooter', propulsion_type: 'electric' },
    { vehicle_type_id: '2', form_factor: 'bicycle', propulsion_type: 'human' },
  ] } });
  const at = [-122.42, 37.785];
  const bike = (id, lon, extra = {}) => ({ bike_id: id, lon, lat: 37.785, vehicle_type_id: '1', current_range_meters: 20000, ...extra });
  const data = { data: { bikes: [
    bike('far', -122.43),
    bike('b', -122.4205),
    bike('a', -122.4201),
    bike('off', -122.4201, { is_disabled: true }),
    bike('flat', -122.4201, { current_range_meters: 500 }),
    bike('pedal', -122.4201, { vehicle_type_id: '2' }),
  ] } };
  const r = nearbyVehicles({ id: 'lime' }, data, types, at);
  assert.equal(r.count, 2);
  assert.deepEqual(r.nearest.map((v) => v.id), ['lime-a', 'lime-b']);
  assert.equal(r.nearest[0].kind, 'scooter');
});

test('every vehicle in range comes back for map pins, with only https unlock links', () => {
  const types = typeMap({ data: { vehicle_types: [{ vehicle_type_id: '1', form_factor: 'bicycle', propulsion_type: 'electric_assist' }] } });
  const at = [-122.42, 37.785];
  const data = { data: { bikes: [
    { bike_id: 'x', lon: -122.4201, lat: 37.785, vehicle_type_id: '1', rental_uris: { ios: 'https://sfo.lft.to/scan' } },
    { bike_id: 'y', lon: -122.4202, lat: 37.785, vehicle_type_id: '1', rental_uris: { ios: 'javascript:alert(1)' } },
  ] } };
  const r = nearbyVehicles({ id: 'baywheels' }, data, types, at, { limit: 1 });
  assert.equal(r.nearest.length, 1);
  assert.equal(r.vehicles.length, 2);
  assert.equal(r.vehicles[0].kind, 'ebike');
  assert.equal(r.vehicles[0].unlock, 'https://sfo.lft.to/scan');
  assert.equal(r.vehicles[1].unlock, null);
});
