// Popular places near a point with photos, ratings and a review quote, from
// Google Places (New). GET /api/places?lng=-122.41&lat=37.78&kind=trending|sights
// Needs "Places API (New)" enabled on the project behind GOOGLE_MAPS_API_KEY.
// When it isn't, answers {places: [], disabled: true} so the app falls back to
// Wikipedia photos. Results are cached for 30 minutes to keep calls (and cost) low.
import { jsonResponse } from './_lib/openrouter.js';

const TTL = 30 * 60 * 1000;
const cache = new Map();
const KINDS = {
  trending: { types: ['restaurant', 'cafe', 'bar', 'bakery'], rank: 'POPULARITY' },
  sights: { types: ['tourist_attraction', 'museum', 'park'], rank: 'POPULARITY' },
  late: { types: ['restaurant', 'cafe', 'bar', 'convenience_store', 'pharmacy'], rank: 'POPULARITY', openNow: true },
};
const FIELDS = [
  'places.id', 'places.displayName', 'places.location', 'places.rating', 'places.userRatingCount', 'places.primaryTypeDisplayName',
  'places.formattedAddress', 'places.priceLevel', 'places.currentOpeningHours.openNow', 'places.editorialSummary', 'places.photos', 'places.reviews',
].join(',');

async function photoUri(name, key) {
  try {
    const res = await fetch(`https://places.googleapis.com/v1/${name}/media?maxWidthPx=800&skipHttpRedirect=true&key=${key}`);
    const data = await res.json();
    return data.photoUri || null;
  } catch {
    return null;
  }
}

const PRICE = { PRICE_LEVEL_INEXPENSIVE: '$', PRICE_LEVEL_MODERATE: '$$', PRICE_LEVEL_EXPENSIVE: '$$$', PRICE_LEVEL_VERY_EXPENSIVE: '$$$$' };

export async function GET(request) {
  const url = new URL(request.url);
  const lng = Number(url.searchParams.get('lng'));
  const lat = Number(url.searchParams.get('lat'));
  const kind = KINDS[url.searchParams.get('kind')] ? url.searchParams.get('kind') : 'trending';
  if (![lng, lat].every(Number.isFinite)) return jsonResponse({ error: 'lng and lat are required' }, 400);
  const key = (process.env.GOOGLE_MAPS_API_KEY || '').trim();
  if (!key) return jsonResponse({ places: [], disabled: true, reason: 'no key' });

  const ck = `${kind}:${lat.toFixed(2)},${lng.toFixed(2)}`;
  const hit = cache.get(ck);
  if (hit && Date.now() - hit.at < TTL) return jsonResponse(hit.data);

  const k = KINDS[kind];
  const res = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': FIELDS },
    body: JSON.stringify({
      includedTypes: k.types, maxResultCount: 10, rankPreference: k.rank,
      locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius: 2500 } },
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return jsonResponse({ places: [], disabled: true, reason: data?.error?.status || `http ${res.status}` });

  const places = await Promise.all((data.places || []).filter((p) => p.photos?.length).slice(0, 8).map(async (p) => {
    const photos = (await Promise.all(p.photos.slice(0, 3).map((ph) => photoUri(ph.name, key)))).filter(Boolean);
    const review = (p.reviews || []).find((r) => (r.text?.text || '').length > 20 && (r.text?.text || '').length < 140) || p.reviews?.[0];
    return {
      id: p.id,
      name: p.displayName?.text,
      coord: [p.location.longitude, p.location.latitude],
      rating: p.rating ?? null,
      ratingCount: p.userRatingCount ?? null,
      type: p.primaryTypeDisplayName?.text || '',
      address: p.formattedAddress || '',
      price: PRICE[p.priceLevel] || '',
      openNow: p.currentOpeningHours?.openNow ?? null,
      about: p.editorialSummary?.text || '',
      quote: review?.text?.text ? { text: review.text.text.replace(/\s+/g, ' ').trim(), by: review.authorAttribution?.displayName || '' } : null,
      photos,
      source: 'google',
    };
  }));
  const out = { places: places.filter((p) => p.photos.length), fetchedAt: Date.now() };
  if (out.places.length) cache.set(ck, { at: Date.now(), data: out });
  return jsonResponse(out);
}
