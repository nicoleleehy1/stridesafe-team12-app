import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromRow, mergeShared, toRow } from '../src/lib/sharedReports.js';

const report = {
  id: 'r-abc123', category: 'loud_disturbance', severity: 2, source: 'manual', coord: [-122.41, 37.78],
  title: 'Shouting', description: '', aiGenerated: false, aiEdited: false, confidence: null, model: null, photo: null,
};

test('a report round-trips through a database row', () => {
  const row = { ...toRow(report, 'dev-1'), confirmations: 1, dismissals: 0, created_at: '2026-12-04T08:00:00Z', expires_at: '2026-12-04T09:30:00Z' };
  assert.equal(row.lat, 37.78);
  assert.equal(row.lifetime_min, 90);
  const back = fromRow(row, 'dev-1');
  assert.deepEqual(back.coord, report.coord);
  assert.equal(back.mine, true);
  assert.equal(fromRow(row, 'dev-2').mine, false);
});

test('large photos stay on the device', () => {
  assert.equal(toRow({ ...report, photo: 'x'.repeat(500000) }, 'd').photo, null);
});

test('merging keeps my vote marks and adds new reports', () => {
  const list = [{ id: 'a', confirmations: 0, confirmedByMe: true }];
  const out = mergeShared(list, [{ id: 'a', confirmations: 3 }, { id: 'b', confirmations: 0 }]);
  assert.equal(out.length, 2);
  assert.equal(out[0].confirmations, 3);
  assert.equal(out[0].confirmedByMe, true);
});

test('a full reload drops shared reports that are gone, keeps the rest', () => {
  const list = [{ id: 'seed' }, { id: 'old', shared: true }, { id: 'kept', shared: true, dismissedByMe: true }];
  const out = mergeShared(list, [{ id: 'kept', shared: true }], { complete: true });
  assert.deepEqual(out.map((r) => r.id), ['seed', 'kept']);
  assert.equal(out[1].dismissedByMe, true);
});
