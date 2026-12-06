'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readArticleSources } = require('../../../reporter/article-source-reader');
const { buildArticleCapsule } = require('../../../select/article-capsules');

test('secondary research uses remaining budget, scopes URLs and replaces stale evidence on reread', async () => {
  const url = 'https://developer.android.com/blog/posts/platform';
  const related = 'https://developer.android.com/reference/android/view/SurfaceView';
  const candidate = { url, source_id: 'android-developers-blog', source_extraction: {
    platform: { links: [related, related + '#method', 'https://evil.example/post'] }
  } };
  const report = { selected_articles: [candidate], shortlisted_candidates: [candidate, { url: 'https://example.org/primary' }] };
  const calls = [];
  await readArticleSources(report, { fetchImpl: async target => {
    calls.push(target);
    return new Response('<article>' + 'x'.repeat(3000) + ' registerOnJankDataListener</article>');
  } });
  assert.deepEqual(calls, [url + '?hl=en', 'https://example.org/primary', related]);
  const record = buildArticleCapsule(candidate).event_research.evidence[1];
  assert.equal(record.role, 'background');
  assert.ok(record.excerpt && record.offset > 0);
  assert.equal(report.source_read_budget.requests, 3);
  await readArticleSources(report, { fetchImpl: async target => target === related
    ? new Response('', { status: 403 }) : new Response('<article>updated</article>') });
  assert.equal(candidate.event_research.gaps[0].url, related);
  assert.ok(!JSON.stringify(buildArticleCapsule(candidate)).includes(record.id));
});
