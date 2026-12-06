// Home, Office, saved places, saved trips and the reviews written here. Kept on
// this device (localStorage) like the rest of the app's personal data.
import { createStore, useStore } from '../store.js';
import { DEMO_COMMUTE } from '../../data/seed.js';

export const savedStore = createStore('am_gm_saved_v1', () => ({
  // Sample data until the walker sets their own: the demo office, and a home near Powell St BART.
  work: { id: 'work', name: DEMO_COMMUTE.start.label === 'Demo office' ? 'Office' : DEMO_COMMUTE.start.label, where: 'Van Ness Ave and O’Farrell St', coord: DEMO_COMMUTE.start.coord, kind: 'Office' },
  home: { id: 'home', name: 'Home', where: 'Sample home near Powell St BART', coord: DEMO_COMMUTE.end.coord },
  name: '',
  places: [],   // starred / saved places
  trips: [],    // saved routes
  reviews: [],  // reviews written in the app
}));

export const useSaved = () => useStore(savedStore);

const idOf = (p) => p.id || p.coord.join(',');

export function togglePlace(place) {
  savedStore.set((s) => {
    const id = idOf(place);
    const has = s.places.some((p) => idOf(p) === id);
    const slim = { id, name: place.name, where: place.where || place.address || '', coord: place.coord, photo: place.photos?.[0] || null, savedAt: Date.now() };
    return { ...s, places: has ? s.places.filter((p) => idOf(p) !== id) : [slim, ...s.places] };
  });
}
export const isSaved = (s, place) => !!place && s.places.some((p) => idOf(p) === idOf(place));

export function saveTrip(trip) {
  savedStore.set((s) => {
    const id = `${trip.from.coord.join(',')}>${trip.to.coord.join(',')}`;
    const rest = s.trips.filter((t) => t.id !== id);
    return { ...s, trips: [{ ...trip, id, savedAt: Date.now() }, ...rest].slice(0, 20) };
  });
}
export function removeTrip(id) {
  savedStore.set((s) => ({ ...s, trips: s.trips.filter((t) => t.id !== id) }));
}
export function setHomeWork(kind, place) {
  savedStore.set((s) => ({ ...s, [kind]: { id: kind, name: kind === 'home' ? 'Home' : (s.work?.kind || 'Office'), where: place.name + (place.where ? `, ${place.where}` : ''), coord: place.coord, kind: s.work?.kind } }));
}
export function addReview(r) {
  savedStore.set((s) => ({ ...s, reviews: [{ ...r, id: `rev-${Date.now()}`, at: Date.now() }, ...s.reviews] }));
}
export function setName(name) {
  savedStore.set((s) => ({ ...s, name: name.trim().slice(0, 30) }));
}
