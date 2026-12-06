// Shared scooters and e-bikes from the operators' public GBFS feeds (San
// Francisco's permits require them). No key needed. Unlocking still happens
// in the operator's own app: these feeds are read-only.
import { haversine } from '../../src/lib/geo.js';

export const OPERATORS = [
  {
    id: 'lime', name: 'Lime',
    vehicles: 'https://data.lime.bike/api/partners/v2/gbfs/san_francisco/free_bike_status',
    types: 'https://data.lime.bike/api/partners/v2/gbfs/san_francisco/vehicle_types',
    app: 'https://www.li.me/',
  },
  {
    id: 'spin', name: 'Spin',
    vehicles: 'https://mds.bird.co/gbfs/v2/public/provider/spin/san_francisco/free_bike_status.json',
    types: 'https://mds.bird.co/gbfs/v2/public/provider/spin/san_francisco/vehicle_types.json',
    app: 'https://www.spin.app/',
  },
  {
    id: 'baywheels', name: 'Bay Wheels',
    vehicles: 'https://gbfs.lyftbikes.com/gbfs/2.3/en/free_bike_status.json',
    types: 'https://gbfs.lyftbikes.com/gbfs/2.3/en/vehicle_types.json',
    app: 'https://www.lyft.com/bikes/bay-wheels',
  },
];

export function typeMap(data) {
  const m = new Map();
  for (const t of data?.data?.vehicle_types || []) {
    m.set(String(t.vehicle_type_id), {
      kind: t.form_factor === 'scooter' ? 'scooter' : 'ebike',
      electric: t.propulsion_type !== 'human',
    });
  }
  return m;
}

// Usable vehicles near a point, nearest first. Disabled, reserved and
// nearly flat ones are left out.
// `vehicles` is every usable one in range (up to `mapLimit`) for map pins.
export function nearbyVehicles(operator, data, types, at, { withinM = 400, limit = 5, mapLimit = 40, minRangeM = 3000 } = {}) {
  const out = [];
  for (const b of data?.data?.bikes || []) {
    if (b.is_disabled === true || b.is_disabled === 1 || b.is_reserved === true || b.is_reserved === 1) continue;
    const coord = [Number(b.lon), Number(b.lat)];
    if (!coord.every(Number.isFinite)) continue;
    const t = types.get(String(b.vehicle_type_id)) || { kind: b.vehicle_type === 'scooter' ? 'scooter' : 'ebike', electric: true };
    if (!t.electric) continue; // pedal bikes from docks are not what walkers asked for
    const range = b.current_range_meters != null ? Number(b.current_range_meters) : null;
    if (range != null && range < minRangeM) continue;
    const d = haversine(at, coord);
    if (d > withinM) continue;
    // Some feeds (Bay Wheels) give a link that opens the operator's app at the scanner.
    const uri = b.rental_uris?.ios || b.rental_uris?.android || b.rental_uris?.web;
    const unlock = typeof uri === 'string' && uri.startsWith('https://') ? uri : null;
    out.push({ id: `${operator.id}-${b.bike_id}`, operator: operator.id, kind: t.kind, coord, distanceM: Math.round(d), rangeM: range, unlock });
  }
  out.sort((a, b) => a.distanceM - b.distanceM);
  const kinds = {};
  for (const v of out) kinds[v.kind] = (kinds[v.kind] || 0) + 1;
  return { count: out.length, kinds, nearest: out.slice(0, limit), vehicles: out.slice(0, mapLimit) };
}
