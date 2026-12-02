const assert = require('node:assert/strict');
const test = require('node:test');
const { BRIEFING_CHECKS, reviewArticleSources } = require('../../../quality/article-source-review');
const { buildNewsletterQualityReport, sectionHasSourceGap } = require('../../../quality/newsletter-quality');
const { selectLockedArticles } = require('../../../publish/orchestrator-section-locking');
const { buildSectionRepairPlan, hasPendingSourceLocatorReview } = require('../../../publish/orchestrator-repair-plan');
const { validateFactCheck } = require('../../../publish/fact-check-postprocess');
const { addLinkedEvidenceQualityDeductions } = require('../../../quality/quality-deduction-rules');
const { sourceGapReviewInput, verifiedSourceGapReview } = require('../../../quality/source-gap-diagnostics');

const quote = 'The patch changes the request validation.';

function fixture() {
  const articles = [
    ['missing', 'The vendor build ships the change.', 'Source Gap: No product release evidence.'],
    ['bounded', 'The patch changes request validation. Product availability is unconfirmed.', 'Source Gap: Deployment is unconfirmed.'],
    ['clear', 'The patch changes request validation.', 'Reviewed source behavior.']
  ];
  const sections = articles.map(([id, body, note]) => ({
    headline: `Article ${id}`, source_candidate_url: `https://example.com/${id}`,
    sources: [{ url: `https://example.com/${id}` }], specificity_checks: [note],
    public_article: { headline: `Article ${id}`, body_markdown: body }
  }));
  const selected_capsules = sections.map((section, index) => ({
    url: section.source_candidate_url,
    article_source_reading: { status: 'read', documents: [{
      evidence_id: `source-body:test${index}`, text: quote, truncated: false, url: section.source_candidate_url
    }] }
  }));
  const prior = { status: 'PASS', must_fix: [], source_gaps: [], article_quality: sections.map((section, index) => ({
    section_index: index, publishable: true, headline: section.headline
  })) };
  return { editor: { sections }, report: { selected_capsules }, prior };
}

function reviewVerdict(index, decisions, suppliedReceipt) {
  const publishable = index !== 0;
  return { section_index: index, publishable, reason: 'Reviewed source and claim.',
    source_review: { core_change: 'Request validation changed.', article_explanation: 'The article explains the change.',
      material_omissions: [], unaddressed_source_conflicts: [],
      ...(suppliedReceipt ? { verified_source_gap_review: suppliedReceipt } : {}) },
    briefing_checks: Object.fromEntries(BRIEFING_CHECKS.map(key => [key,
      { applicable: false, satisfied: false, evidence_passage_ids: [], reason: 'Not applicable in this test.' }])),
    ...(decisions ? { source_gap_decisions: decisions } : {}) };
}

async function adjudicate(input, scopeDecision = {}) {
  let index = 0;
  return reviewArticleSources(input.editor, input.report, input.prior, async (system, prompt, schema) => {
    const current = index++;
    const required = schema.properties.article_quality.items.required;
    assert.equal(required.includes('source_gap_decisions'), current !== 2 &&
      input.report.selected_capsules[current].article_source_reading.documents[0].truncated === false);
    if (current === 2) return { article_quality: [reviewVerdict(current)] };
    const decision = current === 0
      ? { note_field: 'specificity_checks', note_index: 0, disposition: 'required_evidence_missing', reason: 'No source supports product rollout.' }
      : { note_field: 'specificity_checks', note_index: 0, disposition: 'scope_limitation', reason: 'Source confirms the patch, not rollout.',
        evidence_id: 'source-body:test1', quote, ...scopeDecision };
    return { article_quality: [reviewVerdict(current, [decision])] };
  });
}

test('only the typed and currently bound scope note avoids structural demotion and permits locking', async () => {
  const input = fixture();
  const factCheck = await adjudicate(input);
  const { sections } = input.editor;
  assert.deepEqual(sections.map(section => sectionHasSourceGap(section, factCheck)), [true, false, false]);
  assert.equal(factCheck.article_quality[0].publishable, false);
  assert.equal(factCheck.article_quality[1].publishable, true);
  assert.match(sections[1].specificity_checks[0], /^Source Gap:/);
  const qualityReport = { deductions: [], article_results: [] };
  const plan = buildSectionRepairPlan(input.editor, qualityReport, factCheck, [], { maxSectionRepairs: 1 });
  assert.equal(plan.length, 1);
  assert.equal(plan[0].action, 'replace-or-demote');
  assert.deepEqual(plan[0].sources, [sections[0].source_candidate_url]);
  assert.deepEqual(selectLockedArticles(input.editor, qualityReport, factCheck).articles, sections.slice(1));
  assert.equal(sectionHasSourceGap(sections[1], { ...factCheck, source_gaps: [`${sections[1].source_candidate_url} missing required evidence`] }), true);
  const mismatchedGap = buildNewsletterQualityReport('2026-05-08', input.editor, {}, {
    status: 'PASS', must_fix: [], source_gap_count: 0, source_gaps: ['Required product release record is missing.']
  });
  assert.equal(mismatchedGap.status, 'NEEDS_FIX');
  assert.equal(mismatchedGap.metrics.source_gap_count, 1);
  assert.ok(mismatchedGap.metrics.unresolved_section_source_gap_count > 0);
  assert.equal(sectionHasSourceGap({ ...sections[1], evidence_summary: 'Missing source for the claim.' }, factCheck), true);
});

test('stale, older, mismatched, fabricated and unavailable scope reviews fail closed', async () => {
  const input = fixture();
  const scope = input.editor.sections[1];
  const factCheck = await adjudicate(input);
  assert.equal(sectionHasSourceGap(scope, input.prior), true);
  assert.equal(sectionHasSourceGap({ ...scope, public_article: { ...scope.public_article,
    body_markdown: 'The released product ships this patch.' } }, factCheck), true);
  assert.equal(sectionHasSourceGap({ ...scope, source_candidate_hash: 'changed-source' }, factCheck), true);
  assert.equal(sectionHasSourceGap({ ...scope, article_sections: { verified_facts: ['The change is already deployed.'] } }, factCheck), true);
  assert.equal(sectionHasSourceGap({ ...scope, claims: [{ impact_level: 'direct_hal_contract' }] }, factCheck), true);
  assert.equal(sectionHasSourceGap({ ...scope, source_verification_notes: ['Product availability confirmed'] }, factCheck), true);
  assert.equal(sectionHasSourceGap({ ...scope, public_article: { ...scope.public_article,
    source_links: [{ url: 'https://example.com/other' }] } }, factCheck), true);
  for (const decision of [{ disposition: 'uncertain' }, { quote: 'Invented words' }, { evidence_id: 'source-body:test2' }, { note_index: 2 }]) {
    assert.equal(sectionHasSourceGap(scope, await adjudicate(input, decision)), true);
  }
  const raw = structuredClone(factCheck);
  assert.equal(sectionHasSourceGap(scope, validateFactCheck(raw)), true);
  input.report.selected_capsules[1].article_source_reading.documents[0].truncated = true;
  assert.equal(sectionHasSourceGap(scope, await adjudicate(input)), true);
});

test('primary reading adjudication exempts only the scope-bound note, leaving unresolved assertions to the gate', () => {
  const url = 'https://android-review.googlesource.com/c/platform/example/+/123';
  const revision = 'a'.repeat(40);
  const header = { change_number: 123, project: 'platform/example', revision, branch: 'main',
    status: 'MERGED', submitted: '2026-05-08 01:02:03.000000000' };
  const doc = { evidence_id: 'source-body:test', url, revision, part: 1, parts: 1, truncated: false,
    text: `Official Gerrit metadata (UTC timestamps):\n${JSON.stringify(header, null, 2)}\n\nComplete revision patch (commit message and diff):\n${quote}` };
  const candidate = { url, gerrit_commit_sha: revision, article_source_reading: { status: 'read', documents: [doc] },
    linked_evidence_summary: { total_count: 1, has_unresolved_evidence: true },
    impact_classification: { impact_type: 'camera_api_change' } };
  const note = 'Primary source: Gerrit status=MERGED와 전체 diff를 확인함.';
  const unresolved = 'Linked evidence: unresolved — 외부 링크 대상은 미확인입니다.';
  const section = { source_candidate_url: url, sources: [{ url }], source_verification_notes: [
    `Source URL: ${url}`, `Evidence ID: ${doc.evidence_id}`, note, unresolved
  ] };
  const decision = { note_field: 'source_verification_notes', note_index: 2, disposition: 'primary_reading_only',
    evidence_id: doc.evidence_id, quote, reason: 'The reading claim is limited to the official change.' };
  const factCheck = (draft, primary) => {
    const row = { source_gap_check: sourceGapReviewInput(draft, primary.article_source_reading.documents, primary),
      source_documents: primary.article_source_reading.documents };
    const receipt = verifiedSourceGapReview(draft, row, [decision]);
    return { article_quality: [{ source_review: { verified_source_gap_review: receipt } }] };
  };
  const blocked = (draft, source, review) => {
    const report = { deductions: [] };
    addLinkedEvidenceQualityDeductions(report, draft, source, 'Article', review);
    return report.deductions.some(item => item.category === 'linked-evidence-overclaim' && item.blocking);
  };
  assert.equal(blocked(section, candidate), true);
  const review = factCheck(section, candidate);
  assert.equal(blocked(section, candidate, review), false);
  assert.deepEqual(section.source_verification_notes.slice(2), [note, unresolved]);
  for (const notes of [section.source_verification_notes.filter(x => !x.startsWith('Evidence ID:')),
    section.source_verification_notes.map(x => x === note ? `${note} All linked bugs were verified.` : x),
    section.source_verification_notes.map(x => x === note ? note.replace('MERGED', 'NEW') + ' Gerrit details confirmed.' : x)]) {
    const changed = { ...section, source_verification_notes: notes };
    const result = factCheck(changed, candidate);
    assert.equal(result.article_quality[0].source_review.verified_source_gap_review, null);
    assert.equal(blocked(changed, candidate, review), true);
  }
  const truncated = { ...candidate, article_source_reading: { status: 'read', documents: [{ ...doc, truncated: true }] } };
  assert.equal(blocked(section, truncated, review), true);

  const statusFact = `Gerrit change 123(Revision ${revision})이 main 브랜치에 MERGED 상태로 병합되었습니다.`;
  const metadata = { ...section, source_verification_notes: [unresolved], confirmed_facts: [statusFact] };
  assert.equal(blocked(metadata, candidate), false);
  assert.deepEqual(metadata.confirmed_facts, [statusFact]);
  for (const fact of [
    statusFact.replace('123', '124'),
    statusFact.replace(revision, 'b'.repeat(40)),
    statusFact.replace(' main ', ' release '),
    statusFact.replace('병합되었습니다', '병합되지 않았습니다'),
    statusFact + ' 상용 펌웨어에 반영되었습니다.',
    statusFact + ' Linked evidence was verified.'
  ]) {
    assert.equal(blocked({ ...metadata, confirmed_facts: [fact] }, candidate), true, fact);
  }
  assert.equal(blocked({ ...metadata, confirmed_facts: [statusFact, 'Linked evidence was verified.'] }, candidate), true);
  assert.equal(blocked(metadata, truncated), true);
  const incomplete = { ...candidate, article_source_reading: { status: 'read', documents: [{ ...doc, parts: 2 }] } };
  assert.equal(blocked(metadata, incomplete, review), true);
  assert.equal(blocked(metadata, { ...candidate, gerrit_commit_sha: 'b'.repeat(40) }, review), true);
  assert.equal(blocked({ ...metadata, sources: [{ url: 'https://example.com/other' }] }, candidate, review), true);
});

test('a locator-only review does not send an already supported article to the prose repair pass', () => {
  const { editor } = fixture();
  const section = { ...editor.sections[2] };
  const draft = { sections: [section] };
  const review = { article_quality: [{ section_index: 0, publishable: false, source_review: { locator_only: true } }],
    recommended_fixes: [`${section.headline} could be more concise.`] };
  assert.equal(hasPendingSourceLocatorReview(review), true);
  assert.deepEqual(buildSectionRepairPlan(draft, { deductions: [] }, review), []);
  const realHardFailure = { deductions: [{ category: 'source-integrity', blocking: true,
    location: section.headline, reason: 'Source binding does not match.' }] };
  assert.equal(buildSectionRepairPlan(draft, realHardFailure, review).length, 1);
});

test('final source review keeps an unchanged locator failure without new calls, and reviews changed claims or sources', async () => {
  const input = fixture();
  const editor = { sections: [input.editor.sections[2]] };
  const report = { selected_capsules: [input.report.selected_capsules[2]] };
  const factCheck = { article_quality: [{ section_index: 0, publishable: true }] };
  let calls = 0;
  const request = async () => {
    calls += 1;
    const v = { ...reviewVerdict(0), publishable: true };
    Object.assign(v.briefing_checks.scope_and_behavior, { applicable: true, satisfied: true, evidence_passage_ids: ['unknown'] });
    return { article_quality: [v] };
  };
  const verdictCache = new Map();
  const priorLocatorReview = await reviewArticleSources(editor, report, factCheck, request, { verdictCache });
  assert.equal(calls, 2);
  assert.equal(hasPendingSourceLocatorReview(priorLocatorReview), true);
  const retained = await reviewArticleSources(editor, report, priorLocatorReview, request, { verdictCache });
  assert.equal(calls, 2);
  assert.deepEqual(retained.article_quality, priorLocatorReview.article_quality);
  const changedArticle = structuredClone(editor);
  changedArticle.sections[0].public_article.body_markdown += ' New public claim.';
  await reviewArticleSources(changedArticle, report, factCheck, request, { verdictCache });
  assert.equal(calls, 4);
  const changedSource = structuredClone(report);
  changedSource.selected_capsules[0].article_source_reading.documents[0].text += '\nNew primary evidence.';
  await reviewArticleSources(editor, changedSource, factCheck, request, { verdictCache });
  assert.equal(calls, 6);
});

test('same-attempt final review keeps exact positive and semantic verdicts and only reviews changed articles', async () => {
  const { editor, report, prior } = fixture();
  const calls = [];
  const request = async (_prompt, input) => {
    const [{ section_index: index }] = JSON.parse(input.split('\n')[0]);
    calls.push(index);
    return { article_quality: [reviewVerdict(index, [])] };
  };
  const options = { verdictCache: new Map() };
  const first = await reviewArticleSources(editor, report, prior, request, options);
  assert.deepEqual(calls, [0, 1, 2]);
  assert.deepEqual(first.article_quality.map(item => item.publishable), [false, true, true]);
  calls.length = 0;
  const unchanged = await reviewArticleSources(editor, report, first, request, options);
  assert.deepEqual(unchanged, first);
  assert.deepEqual(calls, []);
  const changed = structuredClone(editor);
  changed.sections[1].public_article.body_markdown += ' New public claim.';
  await reviewArticleSources(changed, report, first, request, options);
  assert.deepEqual(calls, [1]);
  calls.length = 0;
  const newPrimary = structuredClone(first);
  newPrimary.article_quality[2].publishable = false;
  const renewed = await reviewArticleSources(changed, report, newPrimary, request, options);
  assert.deepEqual(calls, [2]);
  assert.equal(renewed.article_quality[2].publishable, false);
  calls.length = 0;
  const blocked = { ...renewed, must_fix: [{ location: 'sections[0].public_article.headline' }] };
  const blockedReviewed = await reviewArticleSources(changed, report, blocked, request, options);
  assert.deepEqual(calls, [0, 1, 2]);
  calls.length = 0;
  const reordered = { sections: [changed.sections[0], changed.sections[2], changed.sections[1]] };
  await reviewArticleSources(reordered, report, blockedReviewed, request, options);
  assert.deepEqual(calls, [1, 2]);
});
