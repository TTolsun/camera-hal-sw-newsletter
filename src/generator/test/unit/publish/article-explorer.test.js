'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { tempRoot, writeJson, writeText } = require('../../../../shared/test/helpers/fs');
const { publicArticles, relatedArticles, writeArticleExplorer } = require('../../../publish/article-explorer');
const { findArticles, validRow, resultHtml } = require('../../../../../articles/assets/js/article-search');
const { languagePaths } = require('../../../../../articles/assets/js/site-header');
const { articleExplorer } = require('../../../../shared/config/newsletter-policy.json');

function issue(i, headline = 'CameraX capture', id = 'story-' + i) {
  const weeklyKey = (2000 + Math.floor(i / 52)) + '-W' + String(1 + i % 52).padStart(2, '0');
  const date = new Date(Date.UTC(2000, 0, 3 + i * 7)).toISOString().slice(0, 10);
  const html = 'newsletters/' + weeklyKey + '/index.html';
  const item = { id, headline, lead: '버퍼 관리와 C++', takeaway: 'Compare capture results.',
    href: html + '#camera-' + i, tags: ['Android'], image: null, internal: 'PRIVATE' };
  return { weeklyKey, date, html, internal: 'PRIVATE',
    reader_brief: { locale: 'ko', schema_version: 1, intro: '', items: [item] } };
}

test('search uses validated public fields and preserves language-specific article anchors', () => {
  const source = issue(2);
  const fallback = publicArticles([source], 'en')[0];
  assert.equal(fallback.locale, 'ko');
  assert.match(resultHtml({ ...fallback, other: [] }, '../', true), /Korean only/);
  source.en = { html: 'en/' + source.html, reader_brief: { ...source.reader_brief, locale: 'en',
    items: [{ ...source.reader_brief.items[0], href: 'en/' + source.html + '#english' }] } };
  const [row] = publicArticles([source], 'en');
  assert.ok(row.href.endsWith('#english'));
  assert.equal(row.locale, 'en');
  assert.ok(!JSON.stringify(row).includes('PRIVATE'));
  assert.equal(validRow({ ...row, href: 'javascript:alert(1)' }), false);
  assert.equal(validRow({ ...row, href: source.html + '#ko' }), false);
  assert.doesNotMatch(resultHtml({ ...row, headline: '<img>', other: [] }, '../', true), /<img>/);
  const repeated = resultHtml({ ...row, headline: 'Same', lead: 'Same', takeaway: 'Same', other: [] }, '../', true);
  assert.equal(repeated.match(/Same/g).length, 1);
  delete source.reader_brief;
  assert.deepEqual(publicArticles([source], 'ko'), []);
});

test('keyword ranking, normalized Korean and C++, topic and chronology are independent', () => {
  const source = [issue(1, 'CameraX: HDR'), issue(2, '카메라 버퍼 관리'), issue(3, 'V4L2')];
  source[2].reader_brief.items[0].tags = ['Driver'];
  source[2].reader_brief.items[0].lead = 'CameraX test';
  source[1].reader_brief.items[0].takeaway = 'CameraX';
  const rows = publicArticles(source, 'ko');
  const ids = (q, options) => findArticles(rows, { q, ...options }).map(item => item.id);
  assert.equal(ids('CAMERAX')[0], 'story-1');
  assert.equal(ids('버퍼   관리')[0], 'story-2');
  assert.deepEqual(ids('C++'), ['story-2', 'story-1']);
  assert.deepEqual(ids('CameraX', { sort: 'latest' }), ['story-3', 'story-2', 'story-1']);
  assert.deepEqual(ids('CameraX', { topic: 'driver' }), ['story-3']);
  assert.deepEqual(ids('cameraX', { sort: 'oldest', timeline: true }), ['story-1', 'story-2', 'story-3']);
  assert.deepEqual(ids('2000-W03'), ['story-2']);
  assert.deepEqual(ids('no such keyword'), []);
  assert.deepEqual(ids('!!!'), []);
});

test('standalone dates and week keys match publication metadata exactly', () => {
  const rows = publicArticles([issue(0), issue(1, 'Recap 2000-W01 and 2000-01-03')], 'ko');
  const ids = q => findArticles(rows, { q }).map(row => row.id);
  assert.deepEqual(ids('2000-01-01'), []);
  assert.deepEqual(ids('2000-01-03'), ['story-0']);
  assert.deepEqual(ids(' 2000-w01 '), ['story-0']);
  assert.deepEqual(ids('Recap 2000-W01'), ['story-1']);
});

test('duplicate IDs retain older publication links and never recommend themselves', () => {
  const rows = publicArticles([issue(1), issue(2), issue(3, 'CameraX metadata', 'story-2')], 'ko');
  const results = findArticles(rows, { q: 'CameraX' });
  assert.equal(results.length, 2);
  assert.equal(results[0].other[0].href, rows[1].href);
  const links = relatedArticles(rows);
  assert.deepEqual(links.get(rows[0].href).map(row => row.id), ['story-1']);
  assert.deepEqual(links.get(rows[2].href), []);
  const isolated = { ...rows[0], keywords: [] };
  assert.deepEqual(relatedArticles([isolated, rows[2]]).get(isolated.href), []);
});

test('topic pages, year indexes and related links are assembled only from published anchors', () => {
  const site = tempRoot('explore-');
  const entries = [issue(1), issue(55)];
  writeJson(path.join(site, 'data/newsletters-weekly.json'), entries);
  for (const entry of entries) {
    const id = entry.reader_brief.items[0].href.split('#')[1];
    writeText(path.join(site, entry.html), '<html><head></head><body><section id="' + id + '"><section>body</section></section></body></html>');
  }
  writeArticleExplorer(site);
  const read = file => fs.readFileSync(path.join(site, file), 'utf8');
  assert.ok(read(entries[1].html).includes('../../' + entries[0].html + '#camera-1'));
  assert.ok(read('topics/android/index.html').includes(entries[1].html + '#camera-55'));
  assert.match(read('en/topics/android/index.html'), /Korean only/);
  for (const year of ['2000', '2001']) {
    const data = JSON.parse(read('data/search/ko/' + year + '.json'));
    assert.equal(data.items.length, 1);
    assert.equal(data.items[0].date.slice(0, 4), year);
  }
  writeText(path.join(site, entries[0].html), '<section></section>');
  assert.throws(() => writeArticleExplorer(site), /Missing public article anchors/);
});

test('navigation carries search state and topic pagination across language changes', () => {
  for (const page of ['topics/', 'topics/camera-hal/', 'topics/cpp/oldest-2.html', 'search.html']) {
    const suffix = '?q=C%2B%2B&topic=cpp&page=2';
    assert.equal(languagePaths({ basePath: '/site/', pathname: '/site/' + page, search: suffix }).en, '/site/en/' + page + suffix);
  }
});

test('1000 issues support bounded related links and chronological search', t => {
  const inputs = Array.from({ length: 1000 }, (_, i) => issue(i));
  const rows = publicArticles(inputs, 'ko');
  const start = performance.now();
  const hits = findArticles(rows, { q: 'CameraX', sort: 'oldest' });
  t.diagnostic('1000 articles, search in ms: ' + (performance.now() - start).toFixed(1));
  assert.equal(hits.length, 1000);
  assert.equal(hits[0].id, 'story-0');
  const related = relatedArticles(rows);
  for (const row of rows) {
    const prior = related.get(row.href);
    assert.ok(prior.length <= articleExplorer.relatedLimit);
    assert.ok(prior.every(other => other.date < row.date && other.id !== row.id));
  }
});
