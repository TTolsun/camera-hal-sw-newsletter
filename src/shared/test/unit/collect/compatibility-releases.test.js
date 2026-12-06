'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { compatibilityReleases } = require('../../../collect/compatibility-releases');
const { parseAndroidDeveloperArticle } = require('../../../collect/android-developer-articles');

test('the announcement keeps a late preview paragraph and distinguishes the preceding quarter', () => {
  const url = 'https://developer.android.com/blog/posts/release';
  const page = '<link rel="canonical" href="' + url + '"><h1>Android QPR2</h1><time datetime="2026-12-03"></time>' +
    '<p>Camera2 previews (QPR1)</p><p>' + 'intro '.repeat(1500) + '</p>' +
    '<p>QPR2 adds registerOnJankDataListener for camera viewfinders.</p><div class="adb--post-continue-reading-heading"></div>';
  const article = parseAndroidDeveloperArticle(page, url);
  assert.match(article.summary, /registerOnJank/);
  assert.doesNotMatch(article.summary, /QPR1/);
  assert.match(parseAndroidDeveloperArticle(page.replace('(QPR1)', 'overview'), url).behavior_change, /registerOnJank/);
  const later = parseAndroidDeveloperArticle(page.replace('QPR1', 'QPR20')
    .replace('</p><div', '</p><p>qpr2 adds Camera2 changes.</p><div'), url);
  assert.equal(later.behavior_change, 'qpr2 adds Camera2 changes.');
  assert.equal(article.source_extraction.platform.paragraphs.length, 2);
  assert.equal(parseAndroidDeveloperArticle(page.replace('2026-12-03', ''), url), null);
});

test('only timestamped matching tags with a verified module can accompany a release', async () => {
  const calls = [];
  const fetchClient = { fetchBounded: async url => {
    calls.push(url);
    const cts = url.includes('/cts/');
    if (url.endsWith('.bp')) return { ok: true, body: cts ? '"CtsCameraTestCases"' : '"VtsAidlHalCameraProvider_TargetTest"' };
    return { ok: true, body: 'refs/tags/' + url.split('/').at(-1) + ' - repo tag ' + 'a'.repeat(40) +
      ' tagger AOSP Wed Dec 02 22:43:24 2026 +0000 object ' + 'b'.repeat(40) +
      ' Android ' + (cts ? 'cts' : 'vts') + ' 20.3 release 2' };
  } };
  const args = { source: {}, text: '(CTS) 20.3 R2', fetchClient, now: new Date('2026-12-07') };
  const items = await compatibilityReleases(args);
  assert.equal(items.length, 2);
  assert.equal(items[0].source_extraction.compatibility.companion.tag, 'android-vts-20.3_r2');
  assert.equal(calls.length, 4);
  const diagnostics = [];
  assert.deepEqual(await compatibilityReleases({ ...args, text: 'CTS', onDiagnostic: row => diagnostics.push(row) }), []);
  assert.equal(diagnostics[0].reason, 'compatibility_versions_missing');
  assert.deepEqual(await compatibilityReleases({ ...args, now: new Date('2027-01-20') }), []);
  const single = await compatibilityReleases({ ...args, fetchClient: { fetchBounded: url =>
    url.includes('/cts/') ? fetchClient.fetchBounded(url) : { ok: false } } });
  assert.equal(single.length, 1);
  assert.equal(single[0].source_extraction.compatibility.companion, undefined);
});
