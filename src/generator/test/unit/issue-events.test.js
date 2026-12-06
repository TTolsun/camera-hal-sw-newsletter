'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { orderEvents, decisions, eventBrief } = require('../../select/issue-events');

const release = suite => ({
  url: 'https://example.org/android-' + suite + '-20_r1',
  source_id: 'aosp-camera-compatibility', hasDatedEvidence: true, reliability: 'official',
  source_extraction: { compatibility: { version: '20_r1', module_name: 'CameraTest',
    companion: { tag: 'paired', url: 'https://example.org/android-' + (suite === 'cts' ? 'vts' : 'cts') + '-20_r1' } } }
});

test('paired tags have a terminal parent only if one is actually covered', () => {
  const a = release('cts'), b = release('vts');
  const other = { url: 'https://example.org/independent' };
  const all = [a, b, other, { url: 'https://example.org/missing' }, { url: 'https://example.org/exclude' }];
  const report = { selected_articles: [a], excluded_candidates: [{ ...all[4], exclusion_reasons: ['source gap'] }] };
  const result = decisions(all, report, [other]);
  assert.deepEqual(result.rows.map(row => row.state), ['main', 'integrated', 'brief', 'hold', 'exclude']);
  assert.equal(result.rows[1].parent, result.lead);
  const paired = reasons => decisions([a, b], { selected_articles: [a],
    excluded_candidates: [{ ...b, exclusion_reasons: reasons }] }).rows[1];
  const duplicate = 'duplicate URL or near-duplicate title';
  assert.equal(paired([duplicate]).state, 'integrated');
  assert.equal(paired([duplicate, 'selection_window=not_yet_eligible']).state, 'exclude');
  assert.equal(paired(['source gap']).reason, 'source gap');
  assert.equal(decisions([a, b], report, [], [{ url: b.url, coverage_decision: 'exclude' }]).rows[1].state, 'exclude');
  assert.deepEqual(result.rows.map(row => row.reason), ['selected_within_policy', 'paired_test_release',
    'dated_reference', 'not_planned', 'source gap']);
  assert.equal(decisions([b], report).rows[0].state, 'hold');
  const demoted = decisions([a, b], { ...report, demoted_candidates: [a] });
  assert.equal(demoted.lead, '');
  assert.deepEqual(demoted.rows.map(row => row.reason), ['editor_demoted', 'not_planned']);
  const earlier = { ...a, source_id: 'other' };
  assert.deepEqual(decisions([earlier, a], report).rows.map(row => row.state), ['exclude', 'main']);
  assert.ok(decisions(all, { selected_articles: [] }).rows.every(row => row.state === 'hold'));
});

test('event ordering compares alternatives without imposing source quotas', () => {
  const a = { source_id: 'single', url: 'https://example.org/a' };
  const b = { ...a, url: 'https://example.org/b' };
  const c = { ...b, source_id: 'other' };
  const tag = release('cts');
  assert.deepEqual(orderEvents([a, b]), [a, b]);
  assert.deepEqual(orderEvents([a, b, c, tag]), [tag, a, c, b]);
  assert.deepEqual(eventBrief([{ ...a, event_research: { evidence: [{ id: 'body' }], gaps: [{ role: 'test' }] } }])[0].unknowns, ['test']);
});
