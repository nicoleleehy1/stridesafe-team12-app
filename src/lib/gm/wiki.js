// "Signature sights": landmarks near the map centre with a photo and a
// one-line description from Wikipedia (no key). Used on its own when no
// Google Places key is set up, and to fill in photos.
import { haversine } from '../geo.js';

const cache = new Map();

export async function wikiNearby([lng, lat], { radius = 6000, limit = 16 } = {}) {
  const k = `${lat.toFixed(2)},${lng.toFixed(2)},${radius}`;
  if (cache.has(k)) return cache.get(k);
  const u = new URL('https://en.wikipedia.org/w/api.php');
  Object.entries({
    action: 'query', generator: 'geosearch', ggscoord: `${lat}|${lng}`, ggsradius: radius, ggslimit: limit,
    prop: 'pageimages|extracts|coordinates', piprop: 'thumbnail', pithumbsize: 700, exintro: 1, explaintext: 1, exsentences: 1,
    format: 'json', origin: '*',
  }).forEach(([a, b]) => u.searchParams.set(a, b));
  const data = await fetch(u).then((r) => r.json());
  const list = Object.values(data.query?.pages || {})
    .filter((p) => p.thumbnail && p.coordinates?.[0])
    .map((p) => {
      const coord = [p.coordinates[0].lon, p.coordinates[0].lat];
      return {
        id: `wiki-${p.pageid}`,
        name: p.title.replace(/, San Francisco$/, ''),
        about: p.extract || '',
        photos: [p.thumbnail.source],
        coord,
        distanceM: Math.round(haversine([lng, lat], coord)),
        source: 'wikipedia',
        url: `https://en.wikipedia.org/?curid=${p.pageid}`,
      };
    })
    .sort((a, b) => a.distanceM - b.distanceM);
  cache.set(k, list);
  return list;
}
