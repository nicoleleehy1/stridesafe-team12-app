// 511 SF Bay open transit data: stop lists and live arrivals (SIRI
// StopMonitoring) for BART ("BA") and Muni ("SF"). Pure helpers live here so
// they can be tested without the network.
import { haversine } from '../../src/lib/geo.js';

export const API_511 = 'https://api.511.org/transit';
export const AGENCIES = {
  BA: { id: 'BA', label: 'BART', mode: 'rail' },
  SF: { id: 'SF', label: 'Muni', mode: 'bus' },
};

// 511 answers with a byte-order mark before the JSON.
export function parse511(text) {
  return JSON.parse(String(text).replace(/^﻿/, ''));
}

export const tidy = (s) => String(s || '').replace(/`/g, '\u2019').replace(/\s+/g, ' ').trim();

// BART lists each platform; group platforms into one station at their parent
// id (which StopMonitoring accepts). Muni stops are used as they are.
export function normalizeStops(agency, data) {
  const points = data?.Contents?.dataObjects?.ScheduledStopPoint || [];
  const stops = new Map();
  for (const p of points) {
    const lng = Number(p.Location?.Longitude);
    const lat = Number(p.Location?.Latitude);
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue;
    const parent = agency === 'BA' ? p.Extensions?.ParentStation : null;
    const id = parent || p.id;
    const s = stops.get(id);
    if (s) {
      s.n += 1;
      s.coord = [s.coord[0] + (lng - s.coord[0]) / s.n, s.coord[1] + (lat - s.coord[1]) / s.n];
    } else stops.set(id, { id, agency, name: tidy(p.Name), coord: [lng, lat], n: 1 });
  }
  return [...stops.values()].map(({ n, ...s }) => s);
}

export function nearestStops(stops, at, { limit = 3, withinM = 800 } = {}) {
  return stops
    .map((s) => ({ ...s, distanceM: Math.round(haversine(at, s.coord)) }))
    .filter((s) => s.distanceM <= withinM)
    .sort((a, b) => a.distanceM - b.distanceM)
    .slice(0, limit);
}

// Next departures at a stop, grouped by line and direction, soonest first.
export function normalizeArrivals(data, now = Date.now(), { perLine = 3, lines = 4 } = {}) {
  const visits = data?.ServiceDelivery?.StopMonitoringDelivery?.MonitoredStopVisit || [];
  const groups = new Map();
  for (const v of visits) {
    const j = v.MonitoredVehicleJourney || {};
    const call = j.MonitoredCall || {};
    const t = Date.parse(call.ExpectedDepartureTime || call.ExpectedArrivalTime || call.AimedDepartureTime || call.AimedArrivalTime || '');
    if (!Number.isFinite(t) || t < now - 60000 || t > now + 90 * 60000) continue;
    const line = j.LineRef || j.PublishedLineName || '';
    const toward = tidy(call.DestinationDisplay || j.DestinationName);
    const key = `${line}|${toward}`;
    if (!groups.has(key)) groups.set(key, { line: String(line).replace(/-[NS]$/, ''), toward, live: Boolean(j.Monitored), times: [] });
    groups.get(key).times.push(t);
  }
  return [...groups.values()]
    .map((g) => ({ ...g, times: g.times.sort((a, b) => a - b).slice(0, perLine) }))
    .sort((a, b) => a.times[0] - b.times[0])
    .slice(0, lines)
    .map((g) => ({ ...g, minutes: g.times.map((t) => Math.max(0, Math.round((t - now) / 60000))) }));
}
