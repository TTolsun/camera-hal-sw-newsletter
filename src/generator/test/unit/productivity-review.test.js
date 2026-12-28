'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildShortlistReport, policyPrimaryCandidate, policySupportingCandidate } =
  require('../../../shared/test/helpers/selection-builders');
const { reviewProductivity } = require('../../select/productivity-review');

const cameras = ['CameraX Surface recovery', 'Camera2 RAW layout', 'Camera service reboot',
  'Physical camera metadata', 'Preview buffer timeout'].map((title, i) => policyPrimaryCandidate(i, { title }));
const tool = (index, title, behavior_change, extra = {}) => policySupportingCandidate(index, {
  title, behavior_change, api_or_component: 'AI coding agent', source_kind: 'release_note_item',
  reliability: 'official', evidence_level: 'primary', has_dated_evidence: true, ...extra
});
const announcement = tool(0, 'New coding assistant', 'Better coding benchmarks at lower prices.');
const change = tool(1, 'Code review permissions', 'Changed default permissions. Use --review to override.');
const other = tool(2, 'Debugging CLI update', 'Added --debug for debugging.');
const report = items => buildShortlistReport('2026-05-04', [...cameras, ...items]);

test('only a unique official release match supplies model comparisons beyond the normal cutoff', async () => {
  const { readArticleSources } = require('../../reporter/article-source-reader');
  const { modelAnnouncement } = require('../../select/productivity-review');
  const release = tool(3, 'Claude Code', 'Added Claude Opus 7.2, now the default model. Use --model to override.', {
    source_id: 'claude-code-changelog', url: 'https://github.com/anthropics/claude-code/releases/tag/v1.2.3'
  });
  const post = tool(4, 'Claude Opus 7.2', 'Coding results', {
    source_id: 'anthropic-news', url: 'https://www.anthropic.com/news/new-opus'
  });
  const selected = report([release, post]).selected_articles.find(item => item.url === release.url);
  assert.deepEqual(selected.model_announcement.models, ['opus 7.2']);
  const valid = { ...post, freshness_window: 'primary' };
  for (const patch of [{ title: 'Claude Opus 7.20' }, { manual_seed: true }, { freshness_window: 'fallback' },
    { url: 'https://www.anthropic.com.example.org/news/post' }, { source_gap_risk: true }]) {
    assert.equal(modelAnnouncement(selected, [{ ...valid, ...patch }]), undefined);
  }
  assert.equal(modelAnnouncement(selected, [valid, { ...valid, url: valid.url + '-other' }]), undefined);
  const html = '<article><p>Claude Opus 7.2</p><table><tr><th></th><th>Opus 7.2</th><th>Opus 7.1</th></tr>' +
    '<tr><td>Agentic coding</td><td>61%</td><td>62%</td></tr></table>' +
    '<p>Unless otherwise noted, highest effort.</p><p>' + 'x'.repeat(17000) +
    '</p><p>Opus 7.2 in our monorepo.</p></article>';
  async function read(primary, page) {
    const candidate = structuredClone(selected);
    await readArticleSources({ selected_articles: [candidate] }, {
      fetchImpl: async url => new Response(String(url) === release.url ? primary : page)
    });
    return candidate.article_source_reading.documents;
  }
  const docs = await read(release.behavior_change, html);
  assert.equal(docs[1]?.role, 'model_evaluation');
  assert.match(docs[1].text, /Opus 7.2.*Opus 7.1[\s\S]*61%.*62%[\s\S]*highest effort[\s\S]*monorepo/);
  assert.equal((await read('Added Claude Opus 7.20', html)).length, 1);
  assert.equal((await read(release.behavior_change, html.replaceAll('7.2', '7.20'))).length, 1);
});

test('one actionable workflow can displace the last camera story and stays in reporter input', () => {
  for (const items of [[other, announcement, change], [change, announcement, other]]) {
    const output = report(items);
    const urls = output.selected_articles.map(c => c.url);
    assert.equal(urls.length, 5);
    assert.equal(urls.filter(url => cameras.some(c => c.url === url)).length, 4);
    assert.ok(urls.includes(change.url));
    assert.ok(output.shortlisted_candidates.some(c => c.url === change.url));
    assert.ok(!output.reserve_candidates.some(c => items.some(item => item.url === c.url)));
  }
});

test('no automatic slot for marketing, stale or unverified claims', () => {
  const baseline = report([]).selected_articles.map(c => c.url);
  assert.equal(baseline.length, 5);
  for (const item of [announcement, { ...change, main_article_source_allowed: false },
    { ...change, evidence_validation_status: 'not_checked' }, { ...change, source_gap_risk: true }]) {
    assert.deepEqual(report([item]).selected_articles.map(c => c.url), baseline);
  }
  assert.equal(reviewProductivity({ ...change, freshness_window: 'fallback' }).priority, 0);
  assert.equal(reviewProductivity({ ...change, freshness_window: 'primary', reliability: 'community' }).priority, 0);
  assert.equal(report([announcement]).productivity_review[0].priority, 0);
  const separated = { ...change, freshness_window: 'primary',
    behavior_change: 'Changed default permissions.\nAdded --color for help text.' };
  assert.equal(reviewProductivity(separated).priority, 0);
  const runner = { ...change, freshness_window: 'primary', api_or_component: 'CI runner',
    title: 'Pipeline failure detection', behavior_change: 'Fixed detection of failed tests piped to a log.' };
  assert.ok(reviewProductivity(runner).signals.includes('test_failure'));
});

test('preserves coding chart scope, customer attribution and evidence through reporter input', async () => {
  const { readArticleSources } = require('../../reporter/article-source-reader');
  const { buildArticleCapsule } = require('../../select/article-capsules');
  const release = tool(5, 'Claude Code', 'Added Claude Opus 7.2, now the default model. Use --model to override.', {
    source_id: 'claude-code-changelog', url: 'https://github.com/anthropics/claude-code/releases/tag/v1.2.3'
  });
  const post = tool(6, 'Claude Opus 7.2', 'Agent scores', {
    source_id: 'anthropic-news', url: 'https://www.anthropic.com/news/new-opus'
  });
  const article = report([release, post]).selected_articles.find(item => item.url === release.url);
  const page = '<article><p>Claude Opus 7.2 released</p><p>FrontierCode 3.0 Score vs. cost</p>' +
    '<p>At Medium effort Opus 7.2 scores 44% at lower cost</p>' +
    '<p>Math Score vs. cost</p><p>At Medium effort Opus 7.2 scores 99% at lower cost</p>' +
    '<p>' + 'x'.repeat(17000) + '</p><div><img alt="Example logo"></div>' +
    '<blockquote><p>Opus 7.2 helped root-cause analysis of four incidents</p></blockquote>' +
    '<p>Opus 7.2 ran regression tests with fewer tokens</p>' +
    '<p>Opus 7.20 in our monorepo</p></article>';
  await readArticleSources({ selected_articles: [article] }, {
    fetchImpl: async url => new Response(url === release.url ? release.behavior_change : page)
  });
  const capsule = buildArticleCapsule(article);
  const evidence = capsule.article_source_reading.documents.find(doc => doc.role === 'model_evaluation');
  assert.match(evidence.text, /FrontierCode 3.0 Score vs. cost\nAt Medium effort.*44%/);
  assert.match(evidence.text, /\[logo: Example\]\nOpus 7.2 helped root-cause/);
  assert.match(evidence.text, /regression tests with fewer tokens/);
  assert.doesNotMatch(evidence.text, /99%|monorepo/);
  assert.ok(capsule.allowed_claim_evidence.some(doc => doc.evidence_id === evidence.evidence_id));
});

test('other official providers use only their own dated versioned materials', () => {
  const { modelAnnouncement } = require('../../select/productivity-review');
  const base = { ...change, freshness_window: 'primary' };
  const cli = { ...base, source_id: 'codex-releases', url: 'https://github.com/openai/codex/releases/tag/rust-v1.2.3',
    behavior_change: 'Added support for GPT-8.2, now the default model. Use --model to override.' };
  const news = { ...base, title: 'Introducing GPT-8.2', source_id: 'openai-news', url: 'https://openai.com/index/launch/' };
  assert.equal(modelAnnouncement(cli, [news]).url, news.url);
  assert.equal(modelAnnouncement(cli, [{ ...news, title: 'GPT-8.2-Codex' }]), undefined);
  const google = { ...base, title: 'Gemini 7.1 Pro', source_id: 'google-deepmind-blog', url: 'https://deepmind.google/blog/release/' };
  assert.equal(modelAnnouncement(google, []).url, google.url);
  assert.equal(modelAnnouncement(cli, [{ ...google, title: 'GPT-8.2' }]), undefined);
});
