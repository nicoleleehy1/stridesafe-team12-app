// Weather and air quality for the sheet header ("48° 62 AQI"), from Open-Meteo
// (no key). Cached for 15 minutes per ~2 km cell.
import { useEffect, useState } from 'react';

const cache = new Map();
const TTL = 15 * 60 * 1000;

export function aqiBand(aqi) {
  if (aqi == null) return { color: '#9aa0a6', label: '' };
  if (aqi <= 50) return { color: '#34a853', label: 'Good' };
  if (aqi <= 100) return { color: '#fbbc04', label: 'Moderate' };
  if (aqi <= 150) return { color: '#fa7b17', label: 'Unhealthy for some' };
  return { color: '#ea4335', label: 'Unhealthy' };
}

// WMO weather codes -> a short word.
export function weatherWord(code) {
  if (code == null) return '';
  if (code === 0) return 'Clear';
  if (code <= 2) return 'Partly cloudy';
  if (code === 3) return 'Cloudy';
  if (code <= 48) return 'Fog';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Snow';
  if (code <= 82) return 'Showers';
  return 'Storms';
}

async function load([lng, lat]) {
  const [w, a] = await Promise.all([
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code,is_day&temperature_unit=fahrenheit`).then((r) => r.json()),
    fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lng}&current=us_aqi`).then((r) => r.json()).catch(() => null),
  ]);
  return {
    temp: Math.round(w.current.temperature_2m),
    code: w.current.weather_code,
    day: Boolean(w.current.is_day),
    aqi: a?.current?.us_aqi != null ? Math.round(a.current.us_aqi) : null,
  };
}

export function useWeather(coord) {
  const key = coord ? `${coord[0].toFixed(2)},${coord[1].toFixed(2)}` : null;
  const [data, setData] = useState(() => (key && cache.get(key)?.data) || null);
  useEffect(() => {
    if (!key) return undefined;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < TTL) {
      setData(hit.data);
      return undefined;
    }
    let off = false;
    load(key.split(',').map(Number)).then((d) => {
      cache.set(key, { at: Date.now(), data: d });
      if (!off) setData(d);
    }).catch(() => {});
    return () => { off = true; };
  }, [key]);
  return data;
}
