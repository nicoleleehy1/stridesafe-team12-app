// Sunrise / sunset on the device (NOAA solar position approximation), so the
// scoring plan's dark_s term only counts after sunset. Accurate to a few
// minutes, which is plenty for "is it dark now?".
const rad = Math.PI / 180;

function dayOfYear(date) {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  return Math.floor((date.getTime() - start) / 86400e3);
}

// Returns { sunrise, sunset } as epoch ms (UTC) for the UTC day of `date`.
export function sunTimes(date, [lng, lat]) {
  const n = dayOfYear(date);
  const gamma = ((2 * Math.PI) / 365) * (n - 1);
  const eqTime = 229.18 * (0.000075 + 0.001868 * Math.cos(gamma) - 0.032077 * Math.sin(gamma)
    - 0.014615 * Math.cos(2 * gamma) - 0.040849 * Math.sin(2 * gamma));
  const decl = 0.006918 - 0.399912 * Math.cos(gamma) + 0.070257 * Math.sin(gamma) - 0.006758 * Math.cos(2 * gamma)
    + 0.000907 * Math.sin(2 * gamma) - 0.002697 * Math.cos(3 * gamma) + 0.00148 * Math.sin(3 * gamma);
  const cosHa = Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(decl)) - Math.tan(lat * rad) * Math.tan(decl);
  const ha = Math.acos(Math.max(-1, Math.min(1, cosHa))) / rad;
  const midnight = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const sunriseMin = 720 - 4 * (lng + ha) - eqTime;
  const sunsetMin = 720 - 4 * (lng - ha) - eqTime;
  return { sunrise: midnight + sunriseMin * 60e3, sunset: midnight + sunsetMin * 60e3 };
}

// True between sunset and sunrise at that place.
export function isDark(date = new Date(), coord = [-122.42, 37.78]) {
  const t = date.getTime();
  // Check the neighbouring UTC days too: in SF, local evening is the next UTC day.
  for (const offset of [-1, 0, 1]) {
    const day = new Date(t + offset * 86400e3);
    const { sunrise, sunset } = sunTimes(day, coord);
    if (t >= sunrise && t <= sunset) return false;
  }
  return true;
}
