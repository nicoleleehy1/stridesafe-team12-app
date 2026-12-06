// Ask Maps. The model (api/ask) works out what the person wants; everything
// shown as an answer (times, streets, reports avoided) is computed here from
// the app's own routing and safety data, so it matches what the map shows.
import { callApi } from '../api.js';
import { getRouteOptions, getWalkingRoute, sameRoute, straightLineRoute } from '../routing.js';
import { reportsNearRoute } from '../hazards.js';
import { describeOptions, defaultOption, strongZones } from '../useRouteOptions.js';
import { searchPlaces } from '../geocode.js';
import { shortStreet } from '../format.js';

// Rules used when the model can't be reached, so the demo still answers.
export function parseLocal(text) {
  const t = text.toLowerCase();
  const home = /\b(home|house|apartment)\b/.test(t);
  const work = /\b(work|office|job|shift|school)\b/.test(t);
  if (/\bscoot|\bbike|\bveo|\blime\b/.test(t)) return { intent: 'nearby', nearby: 'scooters', reply: 'Here are the scooters and e-bikes close to you.' };
  if (/\bbart\b|\btrain\b|\bstation\b/.test(t) && !/\bwalk\b|\broute\b|\bto\b/.test(t)) return { intent: 'nearby', nearby: 'bart', reply: 'Here are the BART stations close to you.' };
  if (/\bbus\b|\bmuni\b/.test(t) && !/\broute\b/.test(t)) return { intent: 'nearby', nearby: 'bus', reply: 'Here are the Muni stops close to you.' };
  if (/open late|still open|food|eat|coffee|late night|hungry/.test(t)) return { intent: 'nearby', nearby: 'open_late', reply: 'Here is what is open late near you.' };
  if (/\breport|saw|heard|broken|hazard|streetlight/.test(t)) return { intent: 'report', reply: 'You can report it with a photo, by sound, or by describing it.' };
  if (home || work || /\b(walk|route|get to|go to|directions|safe)\b/.test(t)) {
    const m = t.match(/\bto ([a-z0-9' .&-]{3,40})$/);
    let destination = null;
    let origin = null;
    if (/back home|to home|go home|walk home|get home|home from/.test(t)) destination = 'home';
    else if (/to work|to the office|to school/.test(t)) destination = 'work';
    else if (m) destination = m[1].trim();
    if (/from work|from the office|from school/.test(t)) origin = 'work';
    else if (/from home/.test(t)) origin = 'home';
    return { intent: 'route', origin: origin || 'here', destination: destination || (home ? 'home' : work ? 'work' : null), preference: /fast|quick/.test(t) ? 'fastest' : 'safer', reply: 'Looking for the safest way there.' };
  }
  return { intent: 'chat', reply: 'I can plan a safer walk, find transit and scooters nearby, or help you report something. Where are you headed?' };
}

async function understand(text, ctx, history) {
  try {
    const data = await callApi('ask', {
      message: text,
      history,
      context: { hour: new Date().getHours(), hasHome: !!ctx.home, hasWork: !!ctx.work, area: ctx.area },
    }, { timeoutMs: 12000, onFailHandled: 'Used on-device rules to understand the request.' });
    return data.result;
  } catch {
    return parseLocal(text);
  }
}

async function resolve(spec, ctx) {
  const s = (spec || 'here').toLowerCase().trim();
  if (s === 'here' || s === 'me' || s === 'current location') return { ...ctx.here, name: 'Your location' };
  if (s === 'home') return ctx.home ? { name: 'Home', where: ctx.home.where, coord: ctx.home.coord } : null;
  if (s === 'work' || s === 'office' || s === 'school') return ctx.work ? { name: ctx.work.name, where: ctx.work.where, coord: ctx.work.coord } : null;
  try {
    const [hit] = await searchPlaces(spec, ctx.here?.coord);
    return hit || null;
  } catch {
    return null;
  }
}

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// Walking options from A to B, scored the same way as Compare routes.
export async function planWalk(from, to, { reports, signals, dark, maxDetourPct }) {
  let list;
  try {
    list = await getRouteOptions(from, to);
  } catch {
    list = [straightLineRoute(from, to)];
  }
  const zones = strongZones(reportsNearRoute(reports, list[0].coords));
  if (zones.length) {
    try {
      const safer = await getWalkingRoute(from, to, zones);
      if (!list.some((r) => sameRoute(r, safer))) list = [...list, { ...safer, avoids: zones.length }];
    } catch { /* plain alternatives only */ }
  }
  const options = describeOptions(list, reports, { signals, dark, maxDetourPct });
  const bestId = defaultOption(options);
  const best = options.find((o) => o.id === bestId) || options[0];
  const fastest = [...options].sort((a, b) => a.route.durationMin - b.route.durationMin)[0];
  return { options, best, fastest };
}

function explain(plan, to) {
  const { best, fastest } = plan;
  const lines = [];
  const via = best.via ? `via ${shortStreet(best.via)}` : '';
  lines.push(`${best.route.durationMin} min${via ? `, ${via}` : ''}`);
  if (best.id !== fastest.id) {
    const extra = best.route.durationMin - fastest.route.durationMin;
    lines.push(`${extra <= 0 ? 'Same time as' : `${plural(extra, 'min')} longer than`} the fastest walk, ${fastest.risk - best.risk > 0.02 ? 'with fewer reported problems on the way' : 'about as safe'}`);
  } else if (plan.options.length > 1) {
    lines.push('Also the fastest of the options I found');
  }
  const why = best.reasons?.length ? best.reasons : [];
  if (why.length) lines.push(`Along it: ${why.join(' and ')}`);
  else lines.push(`No open reports or lighting problems found along the walk to ${to.name}`);
  if (best.avoids) lines.push(`Goes around ${plural(best.avoids, 'reported area')} on the direct route`);
  return lines;
}

// Returns the assistant turn to show.
export async function askMaps(text, ctx, history = []) {
  const u = await understand(text, ctx, history);
  if (u.intent === 'nearby') return { kind: 'nearby', chip: u.nearby, reply: u.reply || 'Here is what I found nearby.' };
  if (u.intent === 'report') return { kind: 'report', reply: u.reply || 'You can report it with a photo, by sound, or by describing it.' };
  if (u.intent !== 'route' || !u.destination) return { kind: 'chat', reply: u.reply || 'Where would you like to walk?' };

  const [from, to] = await Promise.all([resolve(u.origin || 'here', ctx), resolve(u.destination, ctx)]);
  if (!to) {
    const isHW = ['home', 'work', 'office', 'school'].includes(String(u.destination).toLowerCase());
    return { kind: 'need', need: isHW ? (String(u.destination).toLowerCase() === 'home' ? 'home' : 'work') : null, reply: isHW ? `I don’t have your ${u.destination} yet. Set it and I’ll plan the walk.` : `I couldn’t find “${u.destination}” in San Francisco. Try a street or a landmark.` };
  }
  if (!from) return { kind: 'need', need: String(u.origin).toLowerCase() === 'home' ? 'home' : 'work', reply: `I don’t have your ${u.origin} yet. Set it and I’ll plan the walk.` };
  const plan = await planWalk(from.coord, to.coord, ctx);
  return {
    kind: 'route',
    reply: u.reply || `Here is the safest walk to ${to.name}.`,
    from: { name: from.name, coord: from.coord },
    to: { id: to.id || `ask-${to.coord.join(',')}`, name: to.name, where: to.where || '', coord: to.coord },
    minutes: plan.best.route.durationMin,
    lines: explain(plan, to),
    optionId: plan.best.id,
    distanceM: plan.best.route.distanceM,
  };
}
