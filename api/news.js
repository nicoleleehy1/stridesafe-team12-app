// Recent San Francisco news with a picture, for the Explore sheet.
// GET /api/news. Reads the public RSS feeds of Mission Local and The San
// Francisco Standard; when an item has no image, takes the article's og:image.
// Not a model call: no cost. Cached for 15 minutes.
import { jsonResponse } from './_lib/openrouter.js';

const FEEDS = [
  { source: 'Mission Local', url: 'https://missionlocal.org/feed/' },
  { source: 'The San Francisco Standard', url: 'https://sfstandard.com/feed/' },
];
const TTL = 15 * 60 * 1000;
let cache = null;

const decode = (s = '') => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&amp;/g, '&')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
 .replace(/&#8217;|&rsquo;/g, '’').replace(/&#8216;|&lsquo;/g, '‘').replace(/&#8220;|&#8221;/g, '"')
  .replace(/&#8211;/g, '–').replace(/&#8212;/g, '—').replace(/&quot;/g, '"').replace(/&#039;|&#8217;/g, '’').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const tag = (xml, name) => decode(xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`))?.[1] || '');

async function get(url, ms = 6000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AdaptiveMap/1.0)', Accept: '*/*' } });
    if (!res.ok) throw new Error(String(res.status));
    return await res.text();
  } finally {
    clearTimeout(t);
  }
}

async function readFeed({ source, url }) {
  const xml = await get(url);
  return xml.split('<item>').slice(1, 9).map((chunk) => {
    const img = chunk.match(/<img[^>]+src="([^"]+)"/)?.[1] || chunk.match(/<(?:media:content|enclosure)[^>]+url="([^"]+)"/)?.[1] || null;
    return {
      title: tag(chunk, 'title'),
      link: tag(chunk, 'link'),
      at: Date.parse(tag(chunk, 'pubDate')) || null,
      summary: tag(chunk, 'description').slice(0, 180),
      image: img ? decode(img).replace('&ssl=1', '&ssl=1') : null,
      source,
      tags: [...chunk.matchAll(/<category>([\s\S]*?)<\/category>/g)].map((m) => decode(m[1])).slice(0, 4),
    };
  });
}

async function ogImage(link) {
  try {
    const html = await get(link, 4000);
    return decode(html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/)?.[1] || html.match(/<meta[^>]+content="([^"]+)"[^>]+property="og:image"/)?.[1] || '') || null;
  } catch {
    return null;
  }
}

export async function GET() {
  if (cache && Date.now() - cache.at < TTL) return jsonResponse(cache.data);
  const lists = await Promise.all(FEEDS.map((f) => readFeed(f).catch(() => [])));
  const items = lists.flat().filter((i) => i.title && i.link).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 12);
  await Promise.all(items.filter((i) => !i.image).map(async (i) => { i.image = await ogImage(i.link); }));
  const data = { items: items.filter((i) => i.image).slice(0, 8), fetchedAt: Date.now() };
  if (data.items.length) cache = { at: Date.now(), data };
  return jsonResponse(data);
}
