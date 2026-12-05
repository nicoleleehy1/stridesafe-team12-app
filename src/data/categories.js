// Report categories shared by manual, photo and audio reports.
// Expiry follows the technical design doc.
export const CATEGORIES = {
  loud_disturbance: { label: 'Loud disturbance', family: 'activity', expiresMin: 90, color: '#e0663d' },
  emergency_activity: { label: 'Emergency activity', family: 'activity', expiresMin: 60, color: '#d9473b' },
  crowd: { label: 'Large crowd', family: 'activity', expiresMin: 60, color: '#e8a23a' },
  construction_noise: { label: 'Construction', family: 'infrastructure', expiresMin: 60 * 24 * 3, color: '#c58b2a' },
  construction: { label: 'Construction', family: 'infrastructure', expiresMin: 60 * 24 * 3, color: '#c58b2a' },
  poor_lighting: { label: 'Poor lighting', family: 'lighting', expiresMin: 60 * 24 * 7, color: '#6b6fa8' },
  broken_light: { label: 'Streetlight out', family: 'lighting', expiresMin: 60 * 24 * 7, color: '#6b6fa8' },
  blocked_sidewalk: { label: 'Blocked sidewalk', family: 'infrastructure', expiresMin: 60 * 24, color: '#c58b2a' },
  debris: { label: 'Debris or glass', family: 'infrastructure', expiresMin: 60 * 24, color: '#c58b2a' },
  other: { label: 'Other condition', family: 'other', expiresMin: 60 * 6, color: '#5d7266' },
};

// Alert groups: each category belongs to one group, and the group's icon is
// what the map pins, Nearby list and alert sheets show (no emoji).
export const GROUPS = {
  emergency: { label: 'Police and emergency', order: 0 },
  disturbance: { label: 'Noise and crowds', order: 1 },
  lighting: { label: 'Dark streets', order: 2 },
  streetwork: { label: 'Street work and closures', order: 3 },
  hazard: { label: 'Sidewalk hazards', order: 4 },
  other: { label: 'Other', order: 5 },
};
const GROUP_OF = {
  emergency_activity: 'emergency',
  loud_disturbance: 'disturbance',
  crowd: 'disturbance',
  poor_lighting: 'lighting',
  broken_light: 'lighting',
  construction: 'streetwork',
  construction_noise: 'streetwork',
  blocked_sidewalk: 'streetwork',
  debris: 'hazard',
};
export function groupOf(category) {
  return GROUP_OF[category] || 'other';
}

// Where official reports come from: a link out to the dataset on DataSF.
export const DATA_SOURCES = {
  'gnap-fj3t': { label: 'SFPD dispatched calls for service', url: 'https://data.sf.gov/d/gnap-fj3t' },
  'wg3w-h783': { label: 'SFPD incident reports', url: 'https://data.sf.gov/d/wg3w-h783' },
  'vw6y-z8j6': { label: '311 cases', url: 'https://data.sf.gov/d/vw6y-z8j6' },
  '8x25-yybr': { label: 'SFMTA temporary street closures', url: 'https://data.sf.gov/d/8x25-yybr' },
  'b6tj-gt35': { label: 'Public Works street-use permits', url: 'https://data.sf.gov/d/b6tj-gt35' },
};

export const MANUAL_CATEGORIES = [
  'loud_disturbance', 'emergency_activity', 'crowd', 'poor_lighting', 'broken_light', 'blocked_sidewalk', 'construction', 'debris', 'other',
];

export function categoryInfo(key) {
  return CATEGORIES[key] || CATEGORIES.other;
}

export const SOURCE_LABEL = { audio: 'Audio detection', photo: 'Photo report', manual: 'Manual report', seed: 'Community report' };
