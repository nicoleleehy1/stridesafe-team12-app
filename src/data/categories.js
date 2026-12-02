// Report categories shared by manual, photo and audio reports.
// Expiry follows the technical design doc.
export const CATEGORIES = {
  loud_disturbance: { label: 'Loud disturbance', icon: '📢', family: 'activity', expiresMin: 90, color: '#e0663d' },
  emergency_activity: { label: 'Emergency activity', icon: '🚨', family: 'activity', expiresMin: 60, color: '#d9473b' },
  crowd: { label: 'Large crowd', icon: '👥', family: 'activity', expiresMin: 60, color: '#e8a23a' },
  construction_noise: { label: 'Construction', icon: '🚧', family: 'infrastructure', expiresMin: 60 * 24 * 3, color: '#c58b2a' },
  construction: { label: 'Construction', icon: '🚧', family: 'infrastructure', expiresMin: 60 * 24 * 3, color: '#c58b2a' },
  poor_lighting: { label: 'Poor lighting', icon: '🌑', family: 'lighting', expiresMin: 60 * 24 * 7, color: '#6b6fa8' },
  broken_light: { label: 'Streetlight out', icon: '💡', family: 'lighting', expiresMin: 60 * 24 * 7, color: '#6b6fa8' },
  blocked_sidewalk: { label: 'Blocked sidewalk', icon: '⛔', family: 'infrastructure', expiresMin: 60 * 24, color: '#c58b2a' },
  debris: { label: 'Debris or glass', icon: '⚠️', family: 'infrastructure', expiresMin: 60 * 24, color: '#c58b2a' },
  other: { label: 'Other condition', icon: '📍', family: 'other', expiresMin: 60 * 6, color: '#5d7266' },
};

export const MANUAL_CATEGORIES = [
  'loud_disturbance', 'emergency_activity', 'crowd', 'poor_lighting', 'broken_light', 'blocked_sidewalk', 'construction', 'debris', 'other',
];

export function categoryInfo(key) {
  return CATEGORIES[key] || CATEGORIES.other;
}

export const SOURCE_LABEL = { audio: 'Audio detection', photo: 'Photo report', manual: 'Manual report', seed: 'Community report' };
