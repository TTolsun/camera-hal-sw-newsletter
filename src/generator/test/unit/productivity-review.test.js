'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildShortlistReport, policyPrimaryCandidate, policySupportingCandidate } =
  require('../../../shared/test/helpers/selection-builders');
const { reviewProductivity } = require('../../select/productivity-review');

const cameras = ['CameraX Surface recovery', 'Camera2 RAW layout', 'Camera service reboot',
  'Physical camera metadata', 'Preview buffer timeout'].map((title, i) => policyPrimaryCandidate(i, { title }));
const tool = (index, title, behavior_change, extra = {}) => policySupportingCandidate(index, {
  title, behavior_change, api_or_component: 'AI coding agent', source_kind: 'release_note_item',
  reliability: 'official', evidence_level: 'primary', has_dated_evidence: true, ...extra
});
const announcement = tool(0, 'New coding assistant', 'Better coding benchmarks at lower prices.');
const change = tool(1, 'Code review permissions', 'Changed default permissions. Use --review to override.');
const other = tool(2, 'Debugging CLI update', 'Added --debug for debugging.');
const report = items => buildShortlistReport('2026-05-04', [...cameras, ...items]);

test('one actionable workflow can displace the last camera story and stays in reporter input', () => {
  for (const items of [[other, announcement, change], [change, announcement, other]]) {
    const output = report(items);
    const urls = output.selected_articles.map(c => c.url);
    assert.equal(urls.length, 5);
    assert.equal(urls.filter(url => cameras.some(c => c.url === url)).length, 4);
    assert.ok(urls.includes(change.url));
    assert.ok(output.shortlisted_candidates.some(c => c.url === change.url));
    assert.ok(!output.reserve_candidates.some(c => items.some(item => item.url === c.url)));
  }
});

test('no automatic slot for marketing, stale or unverified claims', () => {
  const baseline = report([]).selected_articles.map(c => c.url);
  assert.equal(baseline.length, 5);
  for (const item of [announcement, { ...change, main_article_source_allowed: false },
    { ...change, evidence_validation_status: 'not_checked' }, { ...change, source_gap_risk: true }]) {
    assert.deepEqual(report([item]).selected_articles.map(c => c.url), baseline);
  }
  assert.equal(reviewProductivity({ ...change, freshness_window: 'fallback' }).priority, 0);
  assert.equal(reviewProductivity({ ...change, freshness_window: 'primary', reliability: 'community' }).priority, 0);
  assert.equal(report([announcement]).productivity_review[0].priority, 0);
  const separated = { ...change, freshness_window: 'primary',
    behavior_change: 'Changed default permissions.\nAdded --color for help text.' };
  assert.equal(reviewProductivity(separated).priority, 0);
  const runner = { ...change, freshness_window: 'primary', api_or_component: 'CI runner',
    title: 'Pipeline failure detection', behavior_change: 'Fixed detection of failed tests piped to a log.' };
  assert.ok(reviewProductivity(runner).signals.includes('test_failure'));
});
