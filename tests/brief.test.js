import { test } from 'node:test';
import assert from 'node:assert/strict';
import { photoUrl } from '../api/_lib/datasf.js';

import { briefSummary, partOfDay } from '../src/lib/brief.js';

test('part of day follows the local clock', () => {
  const at = (h) => new Date(2026, 11, 4, h, 30);
  assert.equal(partOfDay(at(6)), 'morning');
  assert.equal(partOfDay(at(13)), 'afternoon');
  assert.equal(partOfDay(at(19)), 'evening');
  assert.equal(partOfDay(at(1)), 'evening');
});

test('the short version names what happened, in plain words', () => {
  const latest = [{ category: 'broken_light' }, { category: 'broken_light' }, { category: 'construction' }];
  assert.equal(
    briefSummary({ latest, recentCalls: 1, destination: 'Zuni Café' }),
    '2 lighting reports and 1 work zone or closure near your walk in the last 12 hours. Police were called 1 time close to your route.',
  );
  assert.match(briefSummary({ latest: [], recentCalls: 0, destination: 'Zuni Café' }), /Nothing new .* Zuni Café/);
  assert.doesNotMatch(briefSummary({ latest, recentCalls: 3, destination: 'x' }), /·/);
});

test('only direct 311 photo links are used', () => {
  assert.ok(photoUrl({ url: 'https://san-francisco2-production.spotmobile.net/photos/abc.jpg?sig=x' }));
  assert.equal(photoUrl({ url: 'https://sanfrancisco.form.us.empro.verintcloudservices.com/form/auto/download_attachments?caseid=1' }), null);
  assert.equal(photoUrl(null), null);
});
