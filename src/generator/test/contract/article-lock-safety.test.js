const assert = require('node:assert/strict');
const test = require('node:test');
const { selectLockedArticles } = require('../../publish/orchestrator-section-locking');
const { buildNewsletterQualityReport } = require('../../quality/newsletter-quality');
const { passingFactCheck, validSections, reporterCandidatesFor } = require('../../../shared/test/helpers/quality-builders');

test('only an explicit, unique boolean approval can pass quality and lock a section', () => {
  const sections = validSections(1);
  const editor = { briefing: ['one', 'two', 'three'], sections };
  const reporter = { candidates: reporterCandidatesFor(sections) };
  const approved = { section_index: 0, publishable: true };
  const fact = passingFactCheck(sections);
  const clean = buildNewsletterQualityReport('2026-06-03', editor, reporter, fact);
  assert.equal(clean.status, 'PASS');
  assert.deepEqual(selectLockedArticles(editor, clean, fact).articles, sections);
  for (const rows of [undefined, [], [null], [approved, approved], [{ section_index: 0 }],
    [{ ...approved, publishable: 'false' }], [{ ...approved, section_index: '0' }],
    [{ ...approved, section_index: 1 }], [approved, { section_index: 2, publishable: false }]]) {
    const factCheck = { ...fact, article_quality: rows };
    const report = buildNewsletterQualityReport('2026-06-03', editor, reporter, factCheck);
    assert.equal(report.status, 'NEEDS_FIX', JSON.stringify(rows));
    assert.equal(report.unpublishable_articles[0].section_index, 0);
    assert.ok(report.unpublishable_articles[0].reason);
    assert.deepEqual(selectLockedArticles(editor, clean, factCheck).articles, []);
  }
});

test('a missing or duplicate verdict does not prevent locking a separately approved article', () => {
  const sections = validSections(2);
  const report = { article_results: sections.map(section => ({ ...section, status: 'PASS' })) };
  const first = { section_index: 0, publishable: true };
  const second = { section_index: 1, publishable: true };
  for (const rows of [[second], [first, second, first]]) {
    assert.deepEqual(selectLockedArticles({ sections }, report, { article_quality: rows }).articles, [sections[1]]);
  }
});

test('semantic rejection cannot lock an article even when numeric article results pass', () => {
  const sections = validSections(2);
  const quality = { article_results: sections.map(section => ({ ...section, status: 'PASS' })), deductions: [] };
  const factCheck = { article_quality: [
    { section_index: 0, headline: 'A different public headline', publishable: false },
    { section_index: 1, publishable: true }
  ] };
  assert.deepEqual(selectLockedArticles({ sections }, quality, factCheck).articles, [sections[1]]);
});

test('a semantic PASS with a deterministic source blocker stays eligible for repair', () => {
  const section = { headline: 'Deferred request retry', category: 'Camera',
    sources: [{ url: 'https://example.com/change' }] };
  const clean = { headline: 'Encoder range', category: 'Media',
    sources: [{ url: 'https://example.com/encoder' }] };
  const report = {
    article_results: [section, clean].map(item => ({ ...item, status: 'PASS' })),
    deductions: [{ category: 'linked-evidence-overclaim', location: section.headline,
      reason: 'Unresolved evidence was described as confirmed.', blocking: true, severity: 'hard' }]
  };
  const sections = [section, clean];
  const result = selectLockedArticles({ sections }, report, passingFactCheck(sections));
  assert.deepEqual(result.articles, [clean]);
});

test('an advisory source warning alone does not prevent locking a passing article', () => {
  const section = { headline: 'Encoder range', category: 'Media', sources: [{ url: 'https://example.com/encoder' }] };
  const report = { article_results: [{ ...section, status: 'PASS' }],
    deductions: [{ category: 'linked-evidence-limitation', location: section.headline,
      reason: 'Diagnostic context is limited.', blocking: false, severity: 'soft' }] };
  const factCheck = passingFactCheck([section]);
  assert.deepEqual(selectLockedArticles({ sections: [section] }, report, factCheck).articles, [section]);
});

test('repair and locking match the complete source set independently of category and order', () => {
  const { buildSectionRepairPlan } = require('../../publish/orchestrator-repair-plan');
  const [bad, clean] = validSections(2);
  bad.category = clean.category;
  bad.sources[0].url = 'invalid-source';
  for (const sections of [[bad, clean], [clean, bad]]) {
    const editor = { briefing: ['one', 'two', 'three'], sections };
    const fact = passingFactCheck(sections);
    const report = buildNewsletterQualityReport('2026-06-03', editor, { candidates: reporterCandidatesFor(sections) }, fact);
    for (const rows of [report.article_results, report.article_results.slice().reverse()]) {
      const quality = { ...report, article_results: rows };
      assert.deepEqual(selectLockedArticles(editor, quality, fact).articles, [clean]);
      assert.deepEqual(buildSectionRepairPlan(editor, quality, fact).map(r => [r.headline, r.action]),
        [[bad.headline, 'replace-or-demote']]);
    }
  }
});

test('missing, ambiguous or conflicting results cannot lock a section', () => {
  const sections = validSections(1);
  const row = { ...sections[0], index: 1, status: 'PASS' };
  for (const article_results of [[], [row, row], [{ ...row, index: 0 }], [{ ...row, sources: [] }],
    [{ ...row, sources: [...row.sources, { url: 'https://example.com/other' }] }]]) {
    assert.deepEqual(selectLockedArticles({ sections }, { article_results }, passingFactCheck(sections)).articles, []);
  }
});
