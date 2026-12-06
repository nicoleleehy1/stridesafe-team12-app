// Turns a transit or scooter trip into steps the app can guide: walking steps
// run in the app's own walk mode (with the safety checks); ride steps show what
// to board or unlock and hand off to the operator or Google Maps.
export function buildSegments(trip, { from, to, toName }) {
  if (trip.kind === 'scooter') {
    const ride = trip.legs[1];
    return [
      { kind: 'walk', from, to: trip.vehicleCoord, label: `${trip.operator} ${ride.mode === 'scooter' ? 'scooter' : 'e-bike'}`, minutes: trip.walkMin },
      { kind: 'ride', mode: ride.mode, bike: true, line: trip.operator, name: `${trip.operator} ${ride.mode === 'scooter' ? 'scooter' : 'e-bike'}`, fromName: 'Where you unlock it', toName, fromCoord: trip.vehicleCoord, toCoord: to, minutes: trip.rideMin, link: trip.link },
    ];
  }
  const legs = trip.legs;
  const segs = [];
  legs.forEach((l, i) => {
    const prev = legs[i - 1];
    const next = legs[i + 1];
    if (l.mode === 'walk') {
      const a = l.fromCoord || prev?.toCoord || from;
      const b = l.toCoord || next?.fromCoord || to;
      if (!a || !b) return;
      segs.push({ kind: 'walk', from: a, to: b, label: next ? (next.from || 'the stop') : toName, minutes: l.minutes });
    } else {
      segs.push({ kind: 'ride', mode: l.mode, bike: false, line: l.line, name: l.name || l.line, fromName: l.from, toName: l.to || '', fromCoord: l.fromCoord, toCoord: l.toCoord, minutes: l.minutes, stops: l.stops, departAt: l.departAt, link: trip.link });
    }
  });
  return segs;
}
