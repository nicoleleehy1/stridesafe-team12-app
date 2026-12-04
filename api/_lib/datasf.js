// DataSF (Socrata) sources from the "SF Safety Data, Scoring Plan & Citizen
// Comparison" research (30 Nov 2026), and how each record becomes either an
// official report (a pin that feeds live rerouting) or an incident signal
// (feeds the route score only, never drawn on the map). Pure functions, so
// they are unit-tested without the network.
//
// Plan terms -> sources:
//   incidents_s  SFPD dispatched calls, real-time (gnap-fj3t), last 48 h
//                SFPD incident reports (wg3w-h783), last 90 days
//                Person-directed only (assault, robbery, threats); never drug,
//                warrant, traffic, "passing call", or calls about a person
//                (suspicious person, homeless complaint, sit/lie).
//   dark_s       311 Streetlights cases (vw6y-z8j6), still open
//   closed_s     SFMTA temporary street closures (8x25-yybr), active now
//                Public Works street-use permits (b6tj-gt35), active now,
//                only types that occupy the sidewalk
// 311 is used only for physical fixes, never for people or encampments.

export const DATASF_BASE = 'https://data.sf.gov/resource';

const H = 3600e3;
const D = 24 * H;

export const DISPATCH = {
  id: 'gnap-fj3t',
  label: 'SFPD dispatched calls',
  signalHours: 48, // incidents_s window
  pinHours: 3, // shown as a live pin and counted by the reroute gate
  // call_type_final_desc -> severity (all are person-directed)
  types: {
    'SHOTS FIRED': 3,
    'SHOT SPOTTER': 3,
    SHOOTING: 3,
    STABBING: 3,
    'PERSON W/GUN': 3,
    'PERSON W/KNIFE': 3,
    'AGG ASSAULT / ADW': 3,
    'FIGHT W/WEAPONS': 3,
    KIDNAPPING: 3,
    ROBBERY: 2,
    'STRONGARM ROBBERY': 2,
    'ASSAULT / BATTERY': 2,
    'SEXUAL ASSAULT ADULT': 2,
    'THREATS / HARASSMENT': 2,
    STALKING: 2,
    'FIGHT NO WEAPON': 2,
  },
};

export const INCIDENTS = {
  id: 'wg3w-h783',
  label: 'SFPD incident reports',
  days: 90,
  categories: ['Assault', 'Robbery', 'Homicide', 'Sex Offense'],
};

export const LIGHTS_311 = {
  id: 'vw6y-z8j6',
  label: '311 streetlight cases',
  days: 90, // open cases this recent; older open cases are often stale
};

export const CLOSURES = {
  id: '8x25-yybr',
  label: 'SFMTA street closures',
  types: { 'Special Traffic Permit': ['construction', 'Street work'], 'Special Event': ['crowd', 'Street event'] },
};

export const PERMITS = {
  id: 'b6tj-gt35',
  label: 'Street-use permits',
  // Permits that put something on the sidewalk (scaffolding, containers, work zones).
  types: ['AddlStSpac', 'StreetSpace', 'Sidewalk', 'TempOccup', 'StrtImprov', 'StorCont', 'DebrisBox'],
};

const quote = (s) => `'${String(s).replace(/'/g, "''")}'`;
const list = (xs) => xs.map(quote).join(',');

// Socrata stores these timestamps as San Francisco local time without a zone.
export function sfLocalIso(date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    }).formatToParts(date).map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}`;
}

// Parse a Socrata floating SF-local timestamp back to epoch ms.
export function parseSfLocal(s) {
  if (!s) return NaN;
  const asUtc = Date.parse(`${String(s).slice(0, 19)}Z`);
  if (!Number.isFinite(asUtc)) return NaN;
  const offsetMs = Date.parse(`${sfLocalIso(new Date(asUtc))}Z`) - asUtc; // handles DST
  return asUtc - offsetMs;
}

// bbox = [minLng, minLat, maxLng, maxLat]
const box = (field, [minLng, minLat, maxLng, maxLat]) => `within_box(${field}, ${maxLat}, ${minLng}, ${minLat}, ${maxLng})`;
const since = (now, ms) => quote(sfLocalIso(new Date(now.getTime() - ms)));

export function dispatchQuery(bbox, now = new Date()) {
  return {
    $select: 'id,cad_number,received_datetime,call_type_final_desc,intersection_name,intersection_point',
    $where: [
      `received_datetime > ${since(now, DISPATCH.signalHours * H)}`,
      'sensitive_call = false',
      `call_type_final_desc in (${list(Object.keys(DISPATCH.types))})`,
      box('intersection_point', bbox),
    ].join(' AND '),
    $order: 'received_datetime DESC',
    $limit: '500',
  };
}

export function incidentsQuery(bbox, now = new Date()) {
  return {
    $select: 'incident_id,incident_datetime,incident_category,latitude,longitude',
    $where: [
      `incident_datetime > ${since(now, INCIDENTS.days * D)}`,
      `incident_category in (${list(INCIDENTS.categories)})`,
      box('point', bbox),
    ].join(' AND '),
    $order: 'incident_datetime DESC',
    $limit: '2000',
  };
}

export function lightsQuery(bbox, now = new Date()) {
  return {
    $select: 'service_request_id,requested_datetime,service_subtype,service_details,address,street,point_geom,media_url',
    $where: [
      `service_name = 'Streetlights'`,
      `status_description = 'Open'`,
      `requested_datetime > ${since(now, LIGHTS_311.days * D)}`,
      box('point_geom', bbox),
    ].join(' AND '),
    $order: 'requested_datetime DESC',
    $limit: '300',
  };
}

export function closuresQuery(bbox, now = new Date()) {
  const t = quote(sfLocalIso(now));
  return {
    $select: 'objectid,type,case_name,loc_desc,start_dt,end_dt,shape',
    $where: [
      `start_dt <= ${t}`,
      `end_dt >= ${t}`,
      `type in (${list(Object.keys(CLOSURES.types))})`,
      box('shape', bbox),
    ].join(' AND '),
    $limit: '100',
  };
}

export function permitsQuery(bbox, now = new Date()) {
  const t = quote(sfLocalIso(now));
  return {
    // Only what the app needs: no contact names or phone numbers.
    $select: 'unique_identifier,permit_type,streetname,cross_street_1,cross_street_2,permit_start_date,permit_end_date,the_geom',
    $where: [
      `permit_start_date <= ${t}`,
      `permit_end_date >= ${t}`,
      `permit_type in (${list(PERMITS.types)})`,
      box('the_geom', bbox),
    ].join(' AND '),
    $limit: '200',
  };
}

const titleCase = (s) => String(s || '').toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/\s*\\\s*/g, ' & ');
const pt = (g) => (Array.isArray(g?.coordinates) ? [Number(g.coordinates[0]), Number(g.coordinates[1])] : null);

const official = (o) => ({ source: 'datasf', official: true, confirmations: 0, dismissals: 0, aiGenerated: false, ...o });

/* ---- incidents_s ---- */

// A dispatched call: always an incident signal; also a live pin while fresh.
export function normalizeDispatch(row, now = Date.now()) {
  const severity = DISPATCH.types[row.call_type_final_desc];
  const coord = pt(row.intersection_point);
  const at = parseSfLocal(row.received_datetime);
  if (!severity || !coord || !Number.isFinite(at)) return null;
  const place = titleCase(row.intersection_name);
  const signal = { kind: 'dispatch', coord, at, severity };
  const pin = now - at <= DISPATCH.pinHours * H
    ? official({
      id: `sfpd-${row.id || row.cad_number}`,
      category: 'emergency_activity',
      severity,
      dataset: DISPATCH.id,
      coord,
      title: 'Police call nearby',
      description: `${titleCase(row.call_type_final_desc)} call near ${place}. Police dispatch data: unverified, located at the nearest intersection.`,
      place,
      createdAt: at,
      expiresAt: at + DISPATCH.pinHours * H,
    })
    : null;
  return { signal, pin };
}

export function normalizeIncident(row) {
  const coord = [Number(row.longitude), Number(row.latitude)];
  const at = parseSfLocal(row.incident_datetime);
  if (!row.longitude || !coord.every(Number.isFinite) || !Number.isFinite(at)) return null;
  return { kind: 'history', coord, at, severity: row.incident_category === 'Homicide' ? 3 : 2 };
}

/* ---- dark_s ---- */

// 311 cases sometimes carry the reporter's photo. Only direct image links on
// the city's photo host are used; form-download links aren't images.
export function photoUrl(media) {
  const url = typeof media === 'string' ? media : media?.url;
  if (!url || !/^https:\/\/[a-z0-9.-]+\.spotmobile\.net\/photos\/[^?#]+\.(jpe?g|png)(\?|$)/i.test(url)) return null;
  return url;
}

export function normalizeLight(row) {
  const coord = pt(row.point_geom);
  const at = parseSfLocal(row.requested_datetime);
  if (!coord || !Number.isFinite(at)) return null;
  const detail = String(row.service_details || row.service_subtype || '').replace(/_/g, ' ');
  return official({
    id: `sf311-${row.service_request_id}`,
    category: 'broken_light',
    severity: 1,
    dataset: LIGHTS_311.id,
    coord,
    title: 'Streetlight out',
    description: `Open 311 streetlight case${detail ? ` (${detail})` : ''}${row.address ? ` at ${titleCase(row.address.split(',')[0])}` : ''}.`,
    place: titleCase(row.street || ''),
    createdAt: at,
    photo: photoUrl(row.media_url),
    // Stays until the city closes the case; each refresh drops closed cases.
    expiresAt: Date.now() + D,
  });
}

/* ---- closed_s ---- */

export function normalizeClosure(row) {
  const mapped = CLOSURES.types[row.type];
  const coords = row.shape?.coordinates;
  const end = parseSfLocal(row.end_dt);
  if (!mapped || !Array.isArray(coords) || !coords.length || !Number.isFinite(end)) return null;
  const mid = coords[Math.floor(coords.length / 2)];
  const [category, title] = mapped;
  return official({
    id: `sfmta-${row.objectid}`,
    category,
    severity: 1,
    dataset: CLOSURES.id,
    coord: [Number(mid[0]), Number(mid[1])],
    title,
    description: `${title}: ${titleCase(row.loc_desc)}. SFMTA closure, mostly affects traffic lanes.`,
    place: titleCase(row.loc_desc),
    createdAt: parseSfLocal(row.start_dt),
    expiresAt: end,
  });
}

const PERMIT_LABEL = {
  AddlStSpac: 'Construction on sidewalk', StreetSpace: 'Construction on sidewalk', Sidewalk: 'Sidewalk work',
  TempOccup: 'Sidewalk partly occupied', StrtImprov: 'Street work', StorCont: 'Storage container', DebrisBox: 'Debris box',
};

export function normalizePermit(row) {
  const coord = pt(row.the_geom);
  const end = parseSfLocal(row.permit_end_date);
  if (!coord || !Number.isFinite(end) || !PERMIT_LABEL[row.permit_type]) return null;
  const between = [row.cross_street_1, row.cross_street_2].filter(Boolean).map(titleCase).join(' and ');
  return official({
    id: `sfpw-${row.unique_identifier}`,
    category: 'construction',
    severity: 1,
    dataset: PERMITS.id,
    coord,
    title: PERMIT_LABEL[row.permit_type],
    description: `Active street-use permit on ${titleCase(row.streetname)}${between ? ` between ${between}` : ''}. A permit does not mean work is happening tonight.`,
    place: titleCase(row.streetname),
    createdAt: parseSfLocal(row.permit_start_date),
    expiresAt: end,
  });
}
