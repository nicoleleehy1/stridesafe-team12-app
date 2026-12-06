// Mixed-mode trips (walk, transit, shared scooter) built from Google Routes
// answers and the scooter feeds, plus the ranking behind "Safest / Fastest /
// Cheapest". Pure helpers so they can be tested without the network.

const WALK_MPS = 1.3;
const UNLOCK_MIN = 1;
const secs = (d) => Number(String(d || '0s').replace('s', '')) || 0;
const pt = (loc) => (loc?.latLng && Number.isFinite(loc.latLng.longitude) ? [loc.latLng.longitude, loc.latLng.latitude] : null);
const VEHICLE = { BUS: 'bus', INTERCITY_BUS: 'bus', TROLLEYBUS: 'bus', HEAVY_RAIL: 'rail', SUBWAY: 'rail', COMMUTER_TRAIN: 'rail', RAIL: 'rail', METRO_RAIL: 'rail', LIGHT_RAIL: 'tram', TRAM: 'tram', CABLE_CAR: 'tram', FERRY: 'ferry' };

export function mapsLink(from, to, mode = 'transit') {
  const p = (c) => `${c[1].toFixed(5)},${c[0].toFixed(5)}`;
  return `https://www.google.com/maps/dir/?api=1&origin=${p(from)}&destination=${p(to)}&travelmode=${mode}`;
}

// One Google TRANSIT route -> one trip option.
export function transitTrip(route, i, { from, to, now = Date.now() } = {}) {
  const steps = route.legs?.[0]?.steps || [];
  const legs = [];
  let walkS = 0;
  let firstDepart = null;
  let walkBeforeS = 0;
  for (const s of steps) {
    if (s.travelMode === 'TRANSIT') {
      const t = s.transitDetails || {};
      const line = t.transitLine || {};
      const depart = Date.parse(t.stopDetails?.departureTime || '');
      const arrive = Date.parse(t.stopDetails?.arrivalTime || '');
      if (firstDepart == null && Number.isFinite(depart)) firstDepart = depart;
      legs.push({
        mode: VEHICLE[line.vehicle?.type] || 'bus',
        line: line.nameShort || line.name || '',
        name: line.name || '',
        color: line.color || null,
        textColor: line.textColor || null,
        from: t.stopDetails?.departureStop?.name || '',
        to: t.stopDetails?.arrivalStop?.name || '',
        fromCoord: pt(t.stopDetails?.departureStop?.location),
        toCoord: pt(t.stopDetails?.arrivalStop?.location),
        stops: t.stopCount || null,
        departAt: Number.isFinite(depart) ? depart : null,
        minutes: Number.isFinite(arrive) && Number.isFinite(depart) ? Math.round((arrive - depart) / 60000) : Math.round(secs(s.staticDuration) / 60),
      });
    } else {
      walkS += secs(s.staticDuration);
      if (firstDepart == null) walkBeforeS += secs(s.staticDuration);
      const last = legs[legs.length - 1];
      if (last?.mode === 'walk') {
        last.seconds += secs(s.staticDuration);
        last.toCoord = pt(s.endLocation) || last.toCoord;
      } else legs.push({ mode: 'walk', seconds: secs(s.staticDuration), fromCoord: pt(s.startLocation), toCoord: pt(s.endLocation) });
    }
  }
  for (const l of legs) if (l.mode === 'walk') l.minutes = Math.max(1, Math.round(l.seconds / 60));
  const rides = legs.filter((l) => l.mode !== 'walk');
  if (!rides.length) return null; // Google sometimes answers "just walk"
  const durationMin = Math.round(secs(route.duration) / 60);
  const leaveAt = firstDepart != null ? firstDepart - walkBeforeS * 1000 : now;
  const fare = route.travelAdvisory?.transitFare;
  return {
    id: `transit-${i}`,
    kind: 'transit',
    legs: legs.map(({ seconds, ...l }) => l),
    durationMin,
    leaveAt,
    arriveAt: leaveAt + durationMin * 60000,
    walkMin: Math.round(walkS / 60),
    // Time standing at a stop: Google's total minus walking and riding.
    waitMin: Math.max(0, durationMin - Math.round(walkS / 60) - rides.reduce((s, l) => s + l.minutes, 0)),
    transfers: rides.length - 1,
    fareUsd: fare ? Number(fare.units || 0) + (fare.nanos || 0) / 1e9 : null,
    link: from && to ? mapsLink(from, to, 'transit') : null,
  };
}

// Walk to the nearest vehicle of an operator, then ride (bike timing).
export function scooterTrip(operator, vehicle, rideSeconds, { to, now = Date.now() } = {}) {
  const walkMin = Math.max(1, Math.round(vehicle.distanceM / WALK_MPS / 60));
  const rideMin = Math.max(1, Math.round(rideSeconds / 60)) + UNLOCK_MIN;
  return {
    id: `scooter-${operator.id}`,
    kind: 'scooter',
    operator: operator.name,
    legs: [
      { mode: 'walk', minutes: walkMin },
      { mode: vehicle.kind, line: operator.name, minutes: rideMin },
    ],
    durationMin: walkMin + rideMin,
    leaveAt: now,
    arriveAt: now + (walkMin + rideMin) * 60000,
    walkMin,
    waitMin: 0,
    rideMin,
    transfers: 0,
    fareUsd: null, // operators price per minute in their own app
    vehicleCoord: vehicle.coord,
    link: operator.app,
    to,
  };
}

// Minutes spent outside and exposed: on foot, or waiting at a stop. A ride
// on a scooter or e-bike counts half (moving fast, but in traffic with no
// shelter); inside a bus or train counts nothing.
export const SCOOTER_EXPOSURE = 0.5;
export function exposureMin(t) {
  return t.walkMin + t.waitMin + (t.kind === 'scooter' ? SCOOTER_EXPOSURE * (t.rideMin || 0) : 0);
}

export function rankTrips(trips, priority = 'safest') {
  const cost = (t) => (t.kind === 'walk' ? 0 : t.fareUsd ?? Infinity);
  const key = {
    safest: (t) => [exposureMin(t), t.durationMin],
    fastest: (t) => [t.durationMin, exposureMin(t)],
    cheapest: (t) => [cost(t), t.durationMin],
  }[priority] || ((t) => [t.durationMin, 0]);
  return trips.slice().sort((a, b) => {
    const [a1, a2] = key(a);
    const [b1, b2] = key(b);
    return a1 - b1 || a2 - b2;
  });
}
