'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { feedbackFor, feedbackReport, preference } = require('../../../domain/editorial-feedback');
const { releaseSignal } = require('../../../domain/release-signals');
const { resolveAiCodingReleaseItems } = require('../../../collect/ai-coding-releases');
const { reserveReview, traceCollection } = require('../../../collect/reader-review');
const { dedupe } = require('../../../cli/collect-news-candidates');

test('bounded previews retain an actionable late test fix but not an unrelated UI bullet', async () => {
  const fix = 'Fixed failed Android Gradle tests marked as successful when piped through another command';
  const release = { tag_name: 'v1.2.3', html_url: 'https://github.com/anthropics/claude-code/releases/tag/v1.2.3',
    draft: false, prerelease: false, published_at: '2026-01-04T01:00:00Z',
    body: '- Added a theme with new colors for the toolbar\n'.repeat(18) + '- ' + fix };
  const [item] = await resolveAiCodingReleaseItems(JSON.stringify([release]),
    { id: 'claude-code-changelog', category: 'ai-coding' }, { fetchClient: {}, now: new Date('2026-01-05') });
  assert.equal(item.behavior_change, fix);
  assert.equal(releaseSignal(item), 'test_failure');
  assert.equal(releaseSignal({ ...item, url: 'https://example.com/v1.2.3' }), '');
  assert.equal(releaseSignal({ ...item, behavior_change: 'Added a theme' }), '');
});

test('review keeps a matched version, never enlarges the pool or evicts protected coverage', () => {
  const a = { source_id: 'one', url: 'https://example.org/index', source_kind: 'release_note_item',
    version_or_release: 'a', title: 'Release A' };
  const b = { ...a, version_or_release: 'b', title: 'Release B' };
  const other = { source_id: 'two', url: 'https://example.org/other' };
  assert.deepEqual(dedupe([a, a, b]), [a, b]);
  const result = reserveReview([a, other], [a, b, other], new Set([b]), 2, 1);
  assert.deepEqual(result.selected, [other, b]);
  assert.deepEqual(reserveReview([a], [a, b], new Set([a, b]), 1, 1).selected, [a]);
  const trace = traceCollection([{ items: [a, b] }, { items: [a], reason: 'source_cap' }, { items: [], reason: 'triage' }]);
  const request = { url: a.url, kind: 'missed', reason: 'integration', version: 'b', reviewed: '2026-01-05', scope: 'issue' };
  assert.equal(preference(a, [request]), undefined);
  assert.equal(preference(b, [request]), request);
  assert.equal(feedbackReport([request], [], trace)[0].outcome, 'source_cap');
  assert.equal(feedbackReport([request], [a])[0].outcome, 'no_source_match');
  assert.equal(feedbackFor('2026-01-12', [request]).length, 0);
  assert.throws(() => feedbackFor('2026-01-05', [{ ...request, kind: 'force' }]));
});
