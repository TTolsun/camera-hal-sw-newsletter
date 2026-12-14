'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readArticleSources } = require('../../../reporter/article-source-reader');
const { buildArticleCapsule } = require('../../../select/article-capsules');

test('guide reads require matching primary text and origin, and never supply release dates', async () => {
  const candidate = { source_id: 'claude-code-changelog', url: 'https://github.com/anthropics/claude-code/releases/tag/v1.2.3' };
  const guide = 'https://www.gnu.org/software/bash/manual/html_node/Pipelines.html';
  const calls = [];
  const report = { selected_articles: [candidate, { ...candidate, url: 'https://example.org/fake' }] };
  let marker = 'pipefail';
  const fetchImpl = async url => {
    calls.push(url);
    return new Response(url === guide ? marker : 'Piped test output');
  };
  await readArticleSources(report, { fetchImpl });
  assert.deepEqual(calls, [candidate.url, 'https://example.org/fake', guide]);
  assert.equal(candidate.event_research.dated_by, null);
  assert.deepEqual(candidate.event_research.evidence.map(e => e.role), ['primary', 'background']);
  marker = 'Unrelated text';
  await readArticleSources(report, { fetchImpl });
  assert.equal(candidate.event_research.gaps[0].error, 'no_relevant_excerpt');
  assert.equal(candidate.source_extraction.evidence_blocks.length, 1);
});

test('only relevant platform guides are requested and the read ceiling protects primary evidence', async () => {
  const { backgroundTarget } = require('../../../reporter/engineering-research');
  const camera = { source_id: 'androidx-gerrit-camera-changes',
    url: 'https://android-review.googlesource.com/c/platform/frameworks/support/+/300' };
  assert.equal(backgroundTarget(camera, 'JPEG_R'), null);
  assert.equal(backgroundTarget(camera, 'JPEG_R HLG_10_BIT').url,
    'https://developer.android.com/media/platform/hdr-image-format');
  const selected_articles = Array.from({ length: 24 }, (_, i) => ({
    source_id: 'patchwork-libcamera-patches', url: 'https://patchwork.libcamera.org/patch/' + (i + 1) + '/'
  }));
  const report = { selected_articles };
  await readArticleSources(report, { fetchImpl: async () => new Response('CameraConfiguration') });
  assert.equal(report.source_read_budget.requests, 24);
  for (const candidate of selected_articles) {
    assert.equal(candidate.article_source_reading.status, 'read');
    assert.equal(candidate.event_research.gaps[0].status, 'skipped');
    assert.equal(candidate.event_research.gaps[0].url, 'https://docs.libcamera.org/master/guides/pipeline-handler.html');
  }
});

test('the host requirement survives an unrelated earlier CTS Verifier section', async () => {
  const candidate = { source_id: 'aosp-camera-compatibility',
    url: 'https://android.googlesource.com/platform/cts/+/refs/tags/android-cts-20_r1',
    source_extraction: { compatibility: { version: '20_r1',
      host_reference: 'https://source.android.com/docs/whatsnew/android-20-release' } } };
  await readArticleSources({ selected_articles: [candidate] }, { fetchImpl: async url => {
    if (url === candidate.url) return new Response('<article>primary tag</article>');
    assert.equal(url, candidate.source_extraction.compatibility.host_reference + '?hl=en');
    return new Response('<article>CTS Verifier audio tests. ' + 'text '.repeat(900) + 'Python version must be 3.12 or higher.</article>');
  } });
  const [primary, background] = candidate.article_source_reading.documents;
  assert.match(primary.text, /primary tag/);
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

test('alias URLs and redirects retain primary identity without manufacturing a date', async () => {
  const url = 'https://developer.android.com/blog/posts/camera';
  const candidate = { articleUrl: url + '#section', source_id: 'android-developers-blog', behavior_change: 'SDK 37',
    source_extraction: { platform: { links: ['https://developer.android.com/sdk/api_diff/37/changes/android.hardware.camera2.CameraDevice'] } } };
  const report = { selected_articles: [candidate] };
  const calls = [];
  await readArticleSources(report, { fetchImpl: async target => {
    calls.push(target);
    if (target.endsWith('?hl=en')) return Response.redirect(url + '/en');
    return new Response('<article>' + 'unrelated '.repeat(300) + '</article>');
  } });
  assert.equal(report.source_read_budget.requests, calls.length);
  assert.equal(calls.length, 6);
  assert.equal(candidate.event_research.dated_by, null);
  assert.equal(candidate.event_research.evidence[0].role, 'primary');
  assert.equal(candidate.event_research.gaps.length, 4);
  await readArticleSources(report, { fetchImpl: async () => new Response('', { status: 404 }) });
  assert.equal(candidate.event_research.gaps.filter(row => row.error === 'primary_unavailable').length, 4);
});

test('related patches cannot consume the final primary read', async () => {
  const candidates = Array.from({ length: 24 }, (_, i) => ({ url: 'https://patchwork.libcamera.org/patch/' + (i + 1) + '/' }));
  await readArticleSources({ shortlisted_candidates: candidates }, { fetchImpl: async () =>
    new Response('<article>body<table><tr><th>Related</th><td><a href="/cover/99/">Cover</a></td></tr></table></article>') });
  assert.ok(candidates.every(c => c.article_source_reading.status === 'read'));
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
