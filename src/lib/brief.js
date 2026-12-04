// Helpers for the time-of-day brief (BriefPage.jsx).
import { groupOf } from '../data/categories.js';

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function partOfDay(date = new Date()) {
  const h = date.getHours();
  if (h >= 5 && h < 12) return 'morning';
  if (h >= 12 && h < 17) return 'afternoon';
  return 'evening';
}

// One or two plain sentences; never a score.
export function briefSummary({ latest, recentCalls, destination }) {
  if (!latest.length && !recentCalls) {
    return `Nothing new has been reported near your walk to ${destination} in the last 12 hours.`;
  }
  const byGroup = {};
  for (const r of latest) byGroup[groupOf(r.category)] = (byGroup[groupOf(r.category)] || 0) + 1;
  const parts = [];
  if (byGroup.lighting) parts.push(`${plural(byGroup.lighting, 'lighting report')}`);
  if (byGroup.streetwork) parts.push(`${plural(byGroup.streetwork, 'work zone or closure', 'work zones or closures')}`);
  if (byGroup.hazard) parts.push(`${plural(byGroup.hazard, 'sidewalk hazard')}`);
  if (byGroup.disturbance) parts.push(`${plural(byGroup.disturbance, 'noise or crowd report')}`);
  if (byGroup.emergency) parts.push(`${plural(byGroup.emergency, 'emergency report')}`);
  if (byGroup.other) parts.push(`${plural(byGroup.other, 'other report')}`);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0];
  const first = list ? `${list[0].toUpperCase()}${list.slice(1)} near your walk in the last 12 hours.` : '';
  const calls = recentCalls ? `Police were called ${plural(recentCalls, 'time')} close to your route.` : '';
  const quiet = latest.length ? '' : 'No new walker or city reports in the last 12 hours.';
  return [first, quiet, calls].filter(Boolean).join(' ');
}
