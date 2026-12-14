'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { normalizedUrlHash } = require('../../../shared/common/selection-normalizers');
const { normalizeReporterReport } = require('../../select/selection-diagnostics');
const { capsuleInputForCandidates } = require('../../select/article-capsules');
const { buildArticlesForSignalReport } = require('../../diagnostics/hal-signal-quality-report');

test('monthly notices, path case and duplicate query values identify evidence independently of tracking', () => {
  const base = 'https://security.samsungmobile.com/securityUpdate.smsb?';
  const nov = base + 'month=11&year=2026';
  const dec = base + 'year=2026&month=12';
  const tracked = base + 'month=12&utm_source=rss&year=2026';
  assert.notEqual(normalizedUrlHash(nov), normalizedUrlHash(dec));
  assert.notEqual(normalizedUrlHash(dec), normalizedUrlHash(dec.toLowerCase()));
  assert.equal(normalizedUrlHash(tracked), normalizedUrlHash(dec));
  assert.notEqual(normalizedUrlHash(dec), normalizedUrlHash(dec + '&month=11'));
  const candidates = [{ url: nov, marker: 11 }, { url: dec, marker: 12 }];
  for (const rows of [candidates, candidates.slice().reverse()]) {
    const find = shortlisted_capsules => capsuleInputForCandidates('2026-12-01', [{ url: tracked }], { shortlisted_capsules }).candidates[0];
    assert.equal(find(rows).marker, 12);
    assert.equal(find([...rows, { url: tracked, marker: 99 }]).marker, undefined);
  }
});

test('Media3 reserve and CameraX evidence never borrow another release', () => {
  for (const library of ['media3', 'camera']) {
    const base = 'https://developer.android.com/jetpack/androidx/releases/' + library;
    const [first, second] = ['1.4.0', '1.5.0'].map(version => ({ title: 'Same', url: base + '#' + version, normalized_url: base }));
    const shortlist = { selected_articles: [first], reserve_candidates: [{ ...second, reserve_candidate: true }] };
    const reporter = normalizeReporterReport({ candidates: [first, second] }, shortlist);
    assert.deepEqual(reporter.candidates.map(c => c.final_selected), [true, false]);
    assert.equal(reporter.candidates[1].reserve_candidate, true);
    assert.equal(capsuleInputForCandidates('2026-12-01', [second], { selected_capsules: [first] }).candidates[0].url, second.url);
    const diagnose = shortlisted_candidates => buildArticlesForSignalReport({
      editor_draft: { sections: [{ headline: 'Same', sources: [{ url: second.url }] }] }, shortlisted_candidates
    })[0];
    assert.equal(diagnose(shortlist).url, second.url);
    assert.equal(diagnose({ selected_articles: [first] }).url, undefined);
  }
});
