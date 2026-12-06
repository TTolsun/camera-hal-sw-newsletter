'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readArticleSources } = require('../../../reporter/article-source-reader');
const { buildArticleCapsule } = require('../../../select/article-capsules');

test('the host requirement survives an unrelated earlier CTS Verifier section', async () => {
  const candidate = { source_id: 'aosp-camera-compatibility',
    url: 'https://android.googlesource.com/platform/cts/+/refs/tags/android-cts-20_r1',
    source_extraction: { compatibility: { version: '20_r1',
      host_reference: 'https://source.android.com/docs/whatsnew/android-20-release' } } };
  await readArticleSources({ selected_articles: [candidate] }, { fetchImpl: async () =>
    new Response('<article>CTS Verifier audio tests. ' + 'text '.repeat(900) + 'Python version must be 3.12 or higher.</article>') });
  const [primary, background] = candidate.article_source_reading.documents;
  assert.match(primary.text, /audio tests/);
  assert.match(background.text, /Python version must be 3\.12/);
  assert.equal(background.truncated, true);
});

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
