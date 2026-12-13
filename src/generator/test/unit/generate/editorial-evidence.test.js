const test = require('node:test');
const assert = require('node:assert/strict');
const { decisionContext, engineeringGuidance } = require('../../../editor/decision-context');
const { editorialEvidence, evidenceMarkdown } = require('../../../diagnostics/editorial-evidence');
const { backgroundInput } = require('../../../publish/orchestrator-editor-validation');
const { reuseIdenticalSourceReview } = require('../../../quality/article-source-review');

test('prior coverage is a framing hint only when specific terms overlap and URL differs', () => {
  const candidate = { title: 'Include analysis in HDR aspect ratio check', url: 'new' };
  const previous = [{ week: '2025-W20', url: 'old', headline: '이전 보도', terms: new Set(['hdr', '화면비']) }];
  const result = decisionContext([candidate], previous);
  assert.match(result, /이전 보도/);
  assert.doesNotMatch(decisionContext([{ ...candidate, url: 'old' }], previous), /이전 보도/);
  assert.doesNotMatch(decisionContext([{ ...candidate, title: 'HDR encoding' }], previous), /이전 보도/);
  assert.match(engineeringGuidance(), /고정 조건/);
});

test('background projection keeps identity and limitations without mutating full evidence', () => {
  const candidate = { title: 'one', url: 'a', url_hash: 'h', summary_truncated: true,
    article_source_reading: { documents: [{ text: 'diff' }] }, do_not_claim: ['no release'] };
  const projected = backgroundInput({ selected_capsules: [candidate] }).candidates[0];
  assert.deepEqual(projected, { title: 'one', url: 'a', url_hash: 'h', summary_truncated: true, do_not_claim: ['no release'] });
  assert.equal(candidate.article_source_reading.documents[0].text, 'diff');
});

test('run-local source review cache requires identical prose, contract and evidence even across attempts', async () => {
  const cache = new Map();
  let calls = 0;
  const next = () => reuseIdenticalSourceReview(async () => ({ n: ++calls }), cache);
  const first = await next()('rules', 'text', 'revision');
  first.n = 8;
  assert.equal((await next()('rules', 'text', 'revision')).n, 1);
  assert.equal((await next()('rules', 'changed', 'revision')).n, 2);
  assert.equal((await next()('rules', 'text', 'changed')).n, 3);
  assert.equal((await next()('new', 'text', 'revision')).n, 4);
});

test('diagnosis separates fetch failures, parsing, triage, insufficient evidence and reviewed decisions', () => {
  const input = { failures: [{ source_id: 'a' }], extraction_issues_by_source: { b: [{ reason: 'date_unresolved' }] },
    collection_counts_by_source: { a: {}, b: {}, c: { raw_collected_count: 3, filter_counts: { triage: 1 } } },
    candidates: [{ source_id: 'c', url: 'item' }, { source_id: 'c', url: 'ref' }] };
  const draft = { sections: [{ source_candidate_url: 'item', public_article: {
    camera_hal_takeaway: '오버헤드가 축소됐다.', body_markdown: 'ISP 결함으로 추정했다.' } }] };
  const review = { article_quality: [{ section_index: 0, source_review: { briefing_checks: {
    public_verification: { applicable: true, satisfied: true, evidence_passage_ids: [] }
  } } }] };
  const result = editorialEvidence(input, { excluded_candidates: [{ url: 'ref', exclusion_reasons: ['reference_only'] }] }, draft, review);
  assert.equal(result.advisory, true);
  assert.equal(result.articles[0].briefing.public_verification, 'unverified');
  assert.deepEqual(result.articles[0].review_flags, ['performance', 'hardware_attribution']);
  assert.deepEqual(result.sources[2].outcomes, { selected: 1, evidence_insufficient: 1 });
  assert.match(evidenceMarkdown(result), /fetch_failed[\s\S]*date_unresolved[\s\S]*triage 1/);
  assert.deepEqual(editorialEvidence({}, {}, {}, {}).articles, []);
});

test('diagnostics flag unsupported driver calculations and literal translations in body prose', () => {
  const draft = { sections: [{ public_article: {
    body_markdown: '드라이버가 관심 영역 ROI 계산에 실패했습니다. 단일 진실 공급원 적용'
  } }] };
  const result = editorialEvidence({}, {}, draft, {});
  assert.deepEqual(result.articles[0].review_flags, ['hardware_attribution', 'literal_translation']);
});
