// Lyft and Uber: estimated fares and links that open the apps with pickup and
// drop-off filled in. We have no access to the companies' live quotes, so these
// are estimates from typical San Francisco rates, shown as a range.
const M_PER_MILE = 1609.34;

// base + per mile + per minute + booking fee, with a minimum fare. Approximate.
export const PRODUCTS = [
  { id: 'uberx', app: 'uber', name: 'UberX', seats: 4, base: 2.5, mile: 1.55, min: 0.4, fee: 3.3, floor: 9 },
  { id: 'uberc', app: 'uber', name: 'Uber Comfort', seats: 4, base: 3.0, mile: 1.85, min: 0.48, fee: 3.3, floor: 11 },
  { id: 'uberxl', app: 'uber', name: 'UberXL', seats: 6, base: 4.0, mile: 2.3, min: 0.55, fee: 3.3, floor: 14 },
  { id: 'lyft', app: 'lyft', name: 'Lyft', seats: 4, base: 2.4, mile: 1.5, min: 0.4, fee: 3.0, floor: 8 },
  { id: 'lyftxl', app: 'lyft', name: 'Lyft XL', seats: 6, base: 3.8, mile: 2.2, min: 0.5, fee: 3.0, floor: 13 },
];

// Late nights and weekend evenings are when prices run higher.
export function busyFactor(date = new Date()) {
  const h = date.getHours();
  const d = date.getDay();
  if (h >= 0 && h < 5) return { x: 1.2, note: 'Late-night prices often run higher' };
  if ((d === 5 || d === 6) && h >= 21) return { x: 1.25, note: 'Weekend nights often run higher' };
  if ((h >= 7 && h < 10) || (h >= 16 && h < 19)) return { x: 1.12, note: 'Rush hour can add to the fare' };
  return { x: 1, note: null };
}

export function estimate(product, { distanceM, durationMin }, date = new Date()) {
  const miles = distanceM / M_PER_MILE;
  const raw = product.base + product.mile * miles + product.min * durationMin + product.fee;
  const mid = Math.max(product.floor, raw) * busyFactor(date).x;
  return { low: Math.round(mid * 0.9), high: Math.round(mid * 1.25) };
}

export const money = (r) => (r.low === r.high ? `$${r.low}` : `$${r.low} to $${r.high}`);

export function rideLink(product, from, to, toName = '') {
  if (product.app === 'uber') {
    const q = new URLSearchParams({
      action: 'setPickup', 'pickup[latitude]': from[1], 'pickup[longitude]': from[0],
      'dropoff[latitude]': to[1], 'dropoff[longitude]': to[0], 'dropoff[nickname]': toName, product_id: '',
    });
    q.delete('product_id');
    return `https://m.uber.com/ul/?${q}`;
  }
  const q = new URLSearchParams({
    id: 'lyft', 'pickup[latitude]': from[1], 'pickup[longitude]': from[0], 'destination[latitude]': to[1], 'destination[longitude]': to[0],
  });
  return `https://lyft.com/ride?${q}`;
}
