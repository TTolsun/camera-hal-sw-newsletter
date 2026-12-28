'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { cameraReview } = require('../../../domain/camera-review');
const { releaseSignal } = require('../../../domain/release-signals');
const { triageCandidatePool } = require('../../../collect/candidate-triage');
const { parseDatedArticleCards } = require('../../../collect/dated-article-card-parsing');
const { resolveDatedArticlePage } = require('../../../collect/dated-article-page-parsing');

test('camera failure review needs dated merged evidence and ignores metadata-only matches', () => {
  const item = { title: 'Update output', reliability: 'official', has_dated_evidence: true,
    relevance_bucket: 'direct_aosp_camera', gerrit_change_status: 'MERGED',
    gerrit_commit_body: 'When the previous session ends the output fails with ERROR_DISCONNECTED.' };
  assert.deepEqual(cameraReview(item), ['camera_failure', 'trigger', 'observable', 'state_transition']);
  for (const change of [{ reliability: 'community' }, { has_dated_evidence: false },
    { gerrit_change_status: 'NEW' }, { gerrit_commit_body: 'Reformat the session helper.' }]) {
    assert.deepEqual(cameraReview({ ...item, ...change }), []);
  }
});

test('review reservation preserves both limits and records why a candidate lost a slot', async () => {
  const items = ['camera', 'camera', 'camera', 'other', 'other'].map((source_id, i) =>
    ({ source_id, title: 'Story ' + i, url: 'https://example.org/' + i }));
  const result = await triageCandidatePool(items, {
    maxFinal: 4, maxPerSource: item => item.source_id === 'camera' ? 2 : 1,
    keywordFallback: items, reviewItems: new Set([items[2]]),
    callLlm: async () => ({ selected: [{ id: 'c1' }, { id: 'c2' }, { id: 'c4' }, { id: 'c5' }] })
  });
  assert.deepEqual(result.candidates, [items[0], items[3], items[2]]);
  assert.equal(result.report.not_selected.find(row => row.url === items[4].url).source_limit, 1);
});

test('official coding tool model defaults are evidence, arbitrary model mentions are not', () => {
  const item = { url: 'https://github.com/anthropics/claude-code/releases/tag/v1.0',
    version_or_release: 'v1.0', source_kind: 'release_note_item',
    behavior_change: 'Added Claude Example 1.2, now the default Example model.' };
  assert.equal(releaseSignal(item), 'model_release');
  assert.equal(releaseSignal({ ...item, behavior_change: 'Updated screenshots of Claude Example 1.2' }), '');
  assert.equal(releaseSignal({ ...item, url: 'https://example.org/v1.0' }), '');
});

test('the full weekly fallback respects the AndroidX exception without raising the total cap', () => {
  const { prepareTriage } = require('../../../cli/collect-news-candidates');
  const pool = Array.from({ length: 100 }, (_, index) => ({
    source_id: index < 50 ? 'androidx-gerrit-camera-changes' : 'source-' + Math.floor(index / 10),
    url: 'https://example.org/' + index, title: 'Different ' + index,
    source_priority: 'high', publishedAt: '2026-10-13', has_dated_evidence: true
  }));
  const { coverageForAnchorDate } = require('../../../common/coverage-week');
  const { keywordFallback, maxPerSource } = prepareTriage(pool, new Date('2026-10-19'), coverageForAnchorDate('2026-10-19'));
  assert.equal(keywordFallback.length, 50);
  assert.equal(maxPerSource(pool[0]), 20);
  assert.equal(maxPerSource(pool[50]), 8);
  assert.equal(keywordFallback.filter(item => item.source_id === pool[0].source_id).length, 20);
});

test('only a vendor model launch with technical evidence receives review priority', () => {
  const item = { title: 'Claude Test 2.0', url: 'https://www.anthropic.com/new',
    summary: 'Launching the model for code review.' };
  assert.equal(releaseSignal(item), 'model_release');
  assert.equal(releaseSignal({ ...item, summary: 'Launching a marketing campaign.' }), '');
  assert.equal(releaseSignal({ ...item, url: 'https://www.anthropic.com.example.org/new' }), '');
});

test('separate listing dates bind to one article headline and never the category', () => {
  const opts = { pathPrefix: '/news', articleOrigin: 'https://www.anthropic.com' };
  const tile = '<article><header><a href="/news/tag">Label</a><time>May 5, 2026</time></header>' +
    '<a href="/model"><h2>Release</h2></a></article>';
  const list = '<li data-listing-row="row"><a href="/news/post"><h3>Post</h3></a><time>May 6, 2026</time></li>';
  assert.deepEqual(parseDatedArticleCards(tile + list, opts).map(x => x.path), ['/news/post', '/model']);
  assert.equal(parseDatedArticleCards(tile.replace('/model', 'https://example.org/model'), opts).length, 0);
  assert.equal(parseDatedArticleCards(tile + tile.replace('May 5', 'May 6'), opts).length, 0);
  const html = '<h1>Title</h1><h2>Intro</h2><dt>Published</dt><dd><time datetime="2026-05-05">May 5, 2026</time></dd>';
  assert.equal(resolveDatedArticlePage(html).published_date, '2026-05-05');
  const conflicting = resolveDatedArticlePage(html.replace('05-05', '05-04'));
  assert.equal(conflicting.published_date, '');
  assert.equal(conflicting.date_conflict, true);
});
