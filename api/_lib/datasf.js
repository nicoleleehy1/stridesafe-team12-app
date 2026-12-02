// DataSF (Socrata) sources and how each record becomes an "official" report
// with the same shape as a community report. Pure functions, so they are
// unit-tested without the network.
//
// Sources (data.sf.gov):
//   gnap-fj3t  Law Enforcement Dispatched Calls for Service: Real-Time (rolling ~48 h)
//   vw6y-z8j6  311 Cases (open street conditions)
//
// Call types that describe a *person* rather than a street condition
// (suspicious person, homeless complaint, sit/lie, mentally disturbed, ...)
// and domestic (DV) or indoor calls are excluded on purpose: the app reports
// conditions and events, never people.

export const DATASF_BASE = 'https://data.sf.gov/resource';

export const DISPATCH = {
  id: 'gnap-fj3t',
  label: 'SFPD dispatched call',
  windowHours: 3,
  // call_type_final_desc -> [category, severity]
  types: {
    'SHOTS FIRED': ['emergency_activity', 3],
    'SHOT SPOTTER': ['emergency_activity', 3],
    SHOOTING: ['emergency_activity', 3],
    STABBING: ['emergency_activity', 3],
    'PERSON W/GUN': ['emergency_activity', 3],
    'PERSON W/KNIFE': ['emergency_activity', 3],
    'AGG ASSAULT / ADW': ['emergency_activity', 3],
    'FIGHT W/WEAPONS': ['emergency_activity', 3],
    EXPLOSION: ['emergency_activity', 3],
    ROBBERY: ['emergency_activity', 2],
    'STRONGARM ROBBERY': ['emergency_activity', 2],
    'ASSAULT / BATTERY': ['emergency_activity', 2],
    'SEXUAL ASSAULT ADULT': ['emergency_activity', 2],
    'THREATS / HARASSMENT': ['emergency_activity', 2],
    FIRE: ['emergency_activity', 2],
    'FIGHT NO WEAPON': ['loud_disturbance', 2],
    'PERSON SCREAMING': ['loud_disturbance', 1],
    'NOISE NUISANCE': ['loud_disturbance', 1],
    'TRAFFIC HAZARD': ['blocked_sidewalk', 1],
    'BLOCKED SIDEWALK': ['blocked_sidewalk', 1],
  },
  titles: {
    emergency_activity: 'Police call nearby',
    loud_disturbance: 'Disturbance call',
    blocked_sidewalk: 'Street hazard call',
  },
};

export const CASES_311 = {
  id: 'vw6y-z8j6',
  label: 'SF 311 case',
  windowDays: 7,
  // service_name -> [category, severity, title]
  types: {
    Streetlights: ['broken_light', 1, 'Streetlight out (311)'],
    'Blocked Street and Sidewalk': ['blocked_sidewalk', 1, 'Blocked sidewalk (311)'],
    'Sidewalk and Curb': ['blocked_sidewalk', 1, 'Damaged sidewalk (311)'],
    'Street Defect': ['debris', 1, 'Street defect (311)'],
    Noise: ['loud_disturbance', 1, 'Noise complaint (311)'],
  },
};

const quote = (s) => `'${String(s).replace(/'/g, "''")}'`;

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
export function parseSfLocal(s, now = new Date()) {
  if (!s) return NaN;
  const asUtc = Date.parse(`${s.slice(0, 19)}Z`);
  // Offset between UTC and SF local at roughly that time (handles DST).
  const offsetMs = Date.parse(`${sfLocalIso(new Date(asUtc))}Z`) - asUtc;
  return Number.isFinite(asUtc) ? asUtc - offsetMs : NaN;
}

// bbox = [minLng, minLat, maxLng, maxLat]
const box = (field, [minLng, minLat, maxLng, maxLat]) => `within_box(${field}, ${maxLat}, ${minLng}, ${minLat}, ${maxLng})`;

export function dispatchQuery(bbox, now = new Date()) {
  const since = sfLocalIso(new Date(now.getTime() - DISPATCH.windowHours * 3600e3));
  return {
    $select: 'id,cad_number,received_datetime,call_type_final_desc,intersection_name,intersection_point,priority_final,disposition',
    $where: [
      `received_datetime > ${quote(since)}`,
      'sensitive_call = false',
      `call_type_final_desc in (${Object.keys(DISPATCH.types).map(quote).join(',')})`,
      box('intersection_point', bbox),
    ].join(' AND '),
    $order: 'received_datetime DESC',
    $limit: '200',
  };
}

export function cases311Query(bbox, now = new Date()) {
  const since = sfLocalIso(new Date(now.getTime() - CASES_311.windowDays * 86400e3));
  return {
    $select: 'service_request_id,requested_datetime,service_name,service_details,address,street,point_geom,status_description',
    $where: [
      `requested_datetime > ${quote(since)}`,
      `status_description = 'Open'`,
      `service_name in (${Object.keys(CASES_311.types).map(quote).join(',')})`,
      box('point_geom', bbox),
    ].join(' AND '),
    $order: 'requested_datetime DESC',
    $limit: '200',
  };
}

const titleCase = (s) => String(s || '').toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/\s*\\\s*/g, ' & ');

export function normalizeDispatch(row) {
  const mapped = DISPATCH.types[row.call_type_final_desc];
  const coord = row.intersection_point?.coordinates;
  if (!mapped || !Array.isArray(coord)) return null;
  const [category, severity] = mapped;
  const createdAt = parseSfLocal(row.received_datetime);
  if (!Number.isFinite(createdAt)) return null;
  return {
    id: `sfpd-${row.id || row.cad_number}`,
    category,
    severity,
    source: 'datasf',
    dataset: DISPATCH.id,
    coord: [Number(coord[0]), Number(coord[1])],
    title: DISPATCH.titles[category],
    description: `${titleCase(row.call_type_final_desc)} call near ${titleCase(row.intersection_name)}. Police dispatch data, location is the nearest intersection.`,
    place: titleCase(row.intersection_name),
    createdAt,
    // Dispatch calls describe something happening now: they fade within 3 h.
    expiresAt: createdAt + DISPATCH.windowHours * 3600e3,
    official: true,
    // Counted like one unconfirmed report: official data alone is capped by
    // the score gate, and walkers can still confirm or clear it.
    confirmations: 0,
    dismissals: 0,
    aiGenerated: false,
  };
}

export function normalize311(row) {
  const mapped = CASES_311.types[row.service_name];
  const coord = row.point_geom?.coordinates;
  if (!mapped || !Array.isArray(coord)) return null;
  const [category, severity, title] = mapped;
  const createdAt = parseSfLocal(row.requested_datetime);
  if (!Number.isFinite(createdAt)) return null;
  const detail = String(row.service_details || '').replace(/_/g, ' ');
  return {
    id: `sf311-${row.service_request_id}`,
    category,
    severity,
    source: 'datasf',
    dataset: CASES_311.id,
    coord: [Number(coord[0]), Number(coord[1])],
    title,
    description: `Open 311 case${detail ? `: ${detail}` : ''}${row.address ? ` at ${row.address.split(',')[0]}` : ''}.`,
    place: titleCase(row.street || ''),
    createdAt,
    // An open infrastructure case stays relevant until the city closes it;
    // re-fetching drops closed cases.
    expiresAt: Date.now() + 24 * 3600e3,
    official: true,
    // Counted like one unconfirmed report: official data alone is capped by
    // the score gate, and walkers can still confirm or clear it.
    confirmations: 0,
    dismissals: 0,
    aiGenerated: false,
  };
}
