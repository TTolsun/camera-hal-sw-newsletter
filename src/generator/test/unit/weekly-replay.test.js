'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { assessEvents, replayWeek } = require('../../diagnostics/weekly-replay');

test('replay distinguishes absent sources, classification misses and unreviewed weeks', () => {
  const events = ['absent', 'filtered', 'eligible', 'published'].map(id =>
    ({ id, priority: 'required', reason: 'Camera change', urls: ['https://example.org/' + id] }));
  const pool = start => new Set(events.slice(start).flatMap(row => row.urls));
  const result = assessEvents(events, pool(1), pool(2), pool(3));
  assert.deepEqual(result.events.map(row => row.stage), ['missing', 'collected', 'eligible', 'selected']);
  assert.equal(result.recall, 0.5);
  assert.equal(result.selection_recall, 0.25);
  assert.equal(assessEvents(undefined).reviewed, false);
  assert.equal(assessEvents([]).reviewed, true);
  assert.throws(() => assessEvents(null), /Invalid weekly review/);
  assert.equal(assessEvents([events[0]], [], [], ['https://example.org/absent/?utm_source=test']).selection_recall, 1);
  assert.equal(assessEvents([]).recall, null);
  assert.throws(() => assessEvents(events.concat(events), pool(1), pool(2), pool(3)), /duplicate/);
});

test('fixed replay never needs current homepage state or a network', () => {
  const date = '2026-11-09';
  const bytes = JSON.stringify({ date, candidates: [] });
  assert.equal(replayWeek(date, bytes).split, 'holdout');
  assert.deepEqual(replayWeek(date, bytes), replayWeek(date, bytes));
  assert.throws(() => replayWeek('2026-11-30', bytes), /Invalid replay/);
});
