'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildHtml, buildMarkdown } = require('../../render/newsletter-renderer');
const { lintBodyMarkdown } = require('../../reporter/public-body-markdown');
const { guideMismatch } = require('../../translate/translation-checks');

const ko = '### 버전 비교\n\n모듈 · 범위\n\nTestCodec · Android 12–14\n\nTestService · Android 13–15\n\n### 실무 체크리스트\n\n빌드를 확인합니다.\n\n오류를 비교합니다.';
const en = '### Version comparison\n\nModule · Range\n\nTestCodec · Android 12–14\n\nTestService · Android 13–15\n\n### Practical checklist\n\nCheck the build.\n\nCompare errors.';

function issue(body) {
  return { date: '2026-01-05', public_contract_version: 'story-v2', sections: [{
    headline: 'Example', public_article: { story_contract_version: 2, headline: 'Example',
      lead: 'A test release.', camera_hal_takeaway: 'Check your version.', body_markdown: body,
      source_links: [{ url: 'https://example.org', title: 'Example' }] }
  }] };
}

test('both editions produce semantic guides without accepting free-form Markdown', () => {
  for (const body of [ko, en]) {
    assert.deepEqual(lintBodyMarkdown(body), []);
    const html = buildHtml(issue(body));
    assert.match(html, /<th scope="col">/);
    assert.match(html, /<td>TestCodec<\/td><td>Android 12–14<\/td>/);
    assert.match(html, /<ul class="reader-checks"><li>/);
    assert.match(buildMarkdown(issue(body)), /\| --- \| --- \|\n\| TestCodec \| Android 12–14 \|/);
  }
  assert.ok(lintBodyMarkdown(ko.replace('TestCodec', '<a>')).length);
  assert.ok(lintBodyMarkdown(ko.replace('TestCodec ·', 'TestCodec |')).length);
  assert.ok(lintBodyMarkdown(ko.replace('TestCodec ·', 'TestCodec')).length);
  assert.doesNotMatch(buildHtml(issue('One.\n\n### Notes\n\nVersion · Detail')), /reader-comparison/);
});

test('translation must preserve each comparison row, cell and checklist item', () => {
  assert.equal(guideMismatch(ko, en), false);
  const prose = '### 실무 점검 포인트\n\n설정을 확인합니다.\n\n로그를 대조합니다.';
  assert.equal(guideMismatch(prose, '### What to check in practice\n\nCheck settings.\n\nCompare logs.'), false);
  assert.equal(guideMismatch(prose, '### Practical checklist\n\nCheck settings.\n\nCompare logs.'), true);
  for (const variant of [en.replace('Version comparison', 'Details'), en.replace('12–14', '13–15'),
    en.replace('TestService', 'TestCodec'), en.replace(' · Range', ''), en.replace('\n\nCompare errors.', '')]) {
    assert.equal(guideMismatch(ko, variant), true);
  }
});

test('two dated GKI references stay linked and keep the build suffix in the table', () => {
  const draft = issue('One.\n\nTwo.');
  draft.reference_articles = [1, 2].map(n => ({
    title: 'Android GKI android20-7.1 - android20-7.1-2029-05_r' + n + ' - GKI 7.1.' + n,
    url: 'https://source.android.com/docs/core/architecture/kernel/gki-android20-7_1-release-builds#r' + n,
    published_date: '2029-05-01', source: 'GKI', note: 'Check tag.'
  }));
  assert.match(buildMarkdown(draft), /\| 2029-05-01 \| android20-7.1-2029-05_r2 \| 7.1.2 \|/);
  assert.match(buildHtml(draft), /release-builds#r2/);
  draft.reference_articles[1].published_date = '';
  assert.doesNotMatch(buildHtml(draft), /reader-comparison/);
});
