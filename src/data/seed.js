// Seeded demo data for San Francisco. The commute and reports are sample
// values (be upfront about this in the demo): a night-shift walk from a demo
// office near Van Ness & O'Farrell to Powell St BART.

export const DEMO_COMMUTE = {
  id: 'demo-commute',
  name: 'Office to Powell BART',
  start: { label: 'Demo office', coord: [-122.42135, 37.78497] },
  end: { label: 'Powell St BART', coord: [-122.40786, 37.78448] },
};

// ageMin = how long ago it was reported. Locations are rounded to ~20 m.
export const SEED_REPORTS = [
  {
    id: 'seed-1', category: 'loud_disturbance', severity: 3, source: 'audio', ageMin: 12, confirmations: 2,
    coord: [-122.4138, 37.78466],
    title: 'Loud disturbance',
    description: 'Raised voices and breaking glass detected on the block between Leavenworth and Jones.',
    aiGenerated: true, confidence: 0.82, model: 'google/gemini-3.8-flash',
  },
  {
    id: 'seed-2', category: 'loud_disturbance', severity: 2, source: 'manual', ageMin: 20, confirmations: 1,
    coord: [-122.4131, 37.78476],
    title: 'Shouting near corner',
    description: 'Ongoing shouting near the Jones Street corner.',
    aiGenerated: false,
  },
  {
    id: 'seed-3', category: 'broken_light', severity: 2, source: 'photo', ageMin: 60 * 26, confirmations: 3,
    coord: [-122.4166, 37.7855],
    title: 'Streetlight out on corner',
    description: 'The streetlight at the northeast corner of Hyde Street, one block north of the route, is not working, leaving the crosswalk dark.',
    aiGenerated: true, confidence: 0.9, model: 'google/gemini-3.8-flash',
  },
  {
    id: 'seed-4', category: 'blocked_sidewalk', severity: 2, source: 'photo', ageMin: 60 * 5, confirmations: 0,
    coord: [-122.4101, 37.78512],
    title: 'Scaffolding blocks sidewalk',
    description: 'Scaffolding covers the sidewalk near Mason Street; walkers must step into the parking lane.',
    aiGenerated: true, confidence: 0.77, model: 'google/gemini-3.8-flash',
  },
  {
    id: 'seed-5', category: 'emergency_activity', severity: 2, source: 'audio', ageMin: 35, confirmations: 0,
    coord: [-122.4148, 37.7831],
    title: 'Sirens nearby',
    description: 'Multiple sirens and an emergency vehicle stopped on Eddy Street.',
    aiGenerated: true, confidence: 0.71, model: 'google/gemini-3.8-flash',
  },
  {
    id: 'seed-6', category: 'poor_lighting', severity: 1, source: 'manual', ageMin: 60 * 48, confirmations: 1,
    coord: [-122.4185, 37.7873],
    title: 'Dim block',
    description: 'Several dim lights along Post between Larkin and Hyde.',
    aiGenerated: false,
  },
];
