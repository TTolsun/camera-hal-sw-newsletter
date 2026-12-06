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

test('compatibility evidence is scoped to the matching suite, module and Android release', () => {
  const { researchTargets } = require('../../../reporter/event-research');
  const url = 'https://android.googlesource.com/platform/cts/+/refs/tags/android-cts-20.1_r2';
  const compatibility = { version: '20.1_r2', module_url: url + '/camera/provider/aidl/vts/Android.bp',
    companion: { url, tag: 'android-cts-20.1_r2' },
    host_reference: 'https://source.android.com/docs/whatsnew/android-19-release' };
  const candidate = { url, source_id: 'aosp-camera-compatibility', source_extraction: { compatibility } };
  assert.deepEqual(researchTargets(candidate), []);
  compatibility.module_url = url + '/tests/camera/Android.bp';
  compatibility.host_reference = compatibility.host_reference.replace('19', '20');
  assert.deepEqual(researchTargets(candidate).map(row => row.role), ['test', 'background']);
});
