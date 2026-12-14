'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readerSignal, orderEvents } = require('../../select/issue-events');
const { buildShortlistReport } = require('../../select/newsroom-selection');
const { buildReferenceArticlesForIssue } = require('../../render/reference-articles');
const { readRuntimeConfig } = require('../../../shared/common/runtime-config');
const { orderedWeeklySections } = require('../../render/weekly-newsletter-page');
const { applyIssueOrder, reviewOmissions } = require('../../select/issue-events');
const { protectedTokens } = require('../../translate/translation-checks');

test('translation protects the entire kernel tag including the build suffix', () => {
  const tag = 'android20-7.2-2029-05_r1';
  assert.deepEqual(protectedTokens('GKI ' + tag + ' release'), [tag]);
});

test('an unmentioned CVE is reported only for its own bulletin', () => {
  const url = 'https://example.org/security';
  const selected = [{ url, hasDatedEvidence: true, reliability: 'official',
    impact_classification: { impact_type: 'security_component_camera_related' },
    source_extraction: { bullets: ['CVE-2025-12345'] },
    article_source_reading: { documents: [{ url, text: 'CVE-2025-12345 CVE-2025-12346' },
      { url: url + '/other', text: 'CVE-2025-12347' }] } }];
  const notes = reviewOmissions([{ source_candidate_url: url, public_article: { body_markdown: 'CVE-2025-12345' } }], selected);
  assert.equal(notes.length, 1);
  assert.match(notes[0], /CVE-2025-12346/);
});

test('render preserves the reviewed lead even when an editor lists platform articles first', () => {
  const camera = { source_candidate_url: 'https://example.org/camera', relevance_bucket: 'direct_aosp_camera' };
  const bulletin = { source_candidate_url: 'https://example.org/patch', relevance_bucket: 'android' };
  const sections = applyIssueOrder([camera, bulletin], [{ url: bulletin.source_candidate_url }, { url: camera.source_candidate_url }]);
  assert.equal(orderedWeeklySections(sections)[0].source_candidate_url, bulletin.source_candidate_url);
  assert.equal(orderedWeeklySections([bulletin, camera])[0], camera);
  assert.equal(orderedWeeklySections([{ ...sections[1], coverage_type: 'catch_up' }, sections[0]])[0].source_candidate_url, camera.source_candidate_url);
});
const { readArticleSources } = require('../../reporter/article-source-reader');

test('event planning remains opt-in and prioritizes broad security fixes without banning device fixes', () => {
  assert.equal(readRuntimeConfig({}).issuePlanning, false);
  assert.equal(readRuntimeConfig({ NEWSROOM_ISSUE_PLANNING: 'true' }).issuePlanning, true);
  const device = { title: 'Disable capture on Acme Z5', api_or_component: 'compat/quirk',
    hasDatedEvidence: true, reliability: 'official', finalSelectionEligibility: 'main' };
  const general = { ...device, title: 'Update shared capture path' };
  const security = { ...device, finalSelectionEligibility: 'short',
    impact_classification: { impact_type: 'security_component_camera_related' },
    source_extraction: { bullets: ['CVE-2025-10000'] } };
  assert.deepEqual(orderEvents([device, general, security]), [security, general, device]);
  assert.equal(readerSignal({ ...device, behavior_change: 'Affects multiple devices' }), '');
  assert.equal(readerSignal(security), 'security');
  assert.deepEqual(orderEvents([device]), [device]);
});

test('a suggestion cannot manufacture eligibility or overcome an explicit source gap', () => {
  const url = 'https://example.org/item';
  const item = { url, title: 'Example', source_gap_risk: true, dated_build_reference: true,
    reference_only: true, main_eligible: false };
  const report = buildShortlistReport('2026-01-05', [item], { issuePlanning: true, feedback: [
    { url, reason: 'integration', scope: 'issue', reviewed: '2026-01-05', kind: 'interest' }
  ] });
  assert.deepEqual(report.selected_articles, []);
  assert.deepEqual(buildReferenceArticlesForIssue(report), []);
});

test('a verified GKI build requires a second matching release row even on a large page', async () => {
  const name = 'android16-6.12-2025-05_r1';
  const url = 'https://source.android.com/docs/core/architecture/kernel/gki-android16-6_12-release-builds#may';
  const html = '<h3 id="may">May</h3>Branch: android16-6.12-2025-05 Version: 6.12.12' +
    '<h4>Release build</h4><tr><td>2025-05-09</td><td><a href="https://android.googlesource.com/kernel/common/+/refs/tags/' +
    name + '">tag</a></td></tr>' + ' '.repeat(800000);
  const candidate = { dated_build_reference: true, source_id: 'gki-android16-6-12', source: 'Android',
    title: 'GKI 6.12.12', url, version_or_release: name, published_date: '2025-05-09',
    behavior_change: 'Release build ' + name + ' (6.12.12) released 2025-05-09.',
    freshness_window: 'primary', relevance_bucket: 'android', has_dated_evidence: true,
    finalSelectionEligibility: 'short', main_article_source_allowed: false, source_gap_risk: false };
  const report = { reference_context_candidates: [candidate], issue_planning: true };
  const render = () => buildReferenceArticlesForIssue(report).map(item => item.url);
  assert.deepEqual(render(), []);
  const fetchImpl = async () => new Response(html);
  await readArticleSources(report, { fetchImpl });
  assert.deepEqual(render(), [url]);
  candidate.published_date = '2025-05-10';
  await readArticleSources(report, { fetchImpl });
  assert.deepEqual(render(), []);
});
