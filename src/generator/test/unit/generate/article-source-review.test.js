const test = require('node:test');
const assert = require('node:assert/strict');
const { sourceReviewInput, withEditorSourceAnchors, reviewArticleSources, BRIEFING_CHECKS } = require('../../../quality/article-source-review');

const { buildArticleCapsule } = require('../../../select/article-capsules');

const editor = { sections: [{ sources: [{ url: 'https://example.com/a' }],
  public_article: { headline: 'Change', body_markdown: 'Generic advice' }, claims: ['internal claims'] }] };
const capsules = { selected_capsules: [{ url: 'https://example.com/a', what_changed: 'Repeated summary',
  article_source_reading: { documents: [{ evidence_id: 'body:1', url: 'https://example.com/a', text: 'Actual conditions' }] } }] };
const verdict = (publishable = true, omissions = []) => ({ section_index: 0, publishable, reason: 'Reviewed',
  briefing_checks: Object.fromEntries(BRIEFING_CHECKS.map(key => [key,
    { applicable: true, satisfied: true, evidence: 'Generic advice', reason: 'Synthetic review decision' }])),
  source_review: { core_change: 'Actual conditions', article_explanation: 'Generic advice',
    material_omissions: omissions, unaddressed_source_conflicts: [] } });

test('source review isolates public prose from candidate summaries and internal claims', () => {
  const input = sourceReviewInput(editor, capsules);
  assert.equal(input.length, 1);
  assert.doesNotMatch(JSON.stringify(input), /Repeated summary|internal claims/);
  assert.match(JSON.stringify(input), /Actual conditions/);
});

function gerritReviewFixture() {
  const url = 'https://android-review.googlesource.com/c/platform/example/+/123';
  const revision = 'a'.repeat(40);
  const document = { url, revision, truncated: false, parts: 2 };
  const first = [
    'Official Gerrit metadata (UTC timestamps):',
    JSON.stringify({ change_number: 123, project: 'platform/example', revision, status: 'NEW' }, null, 2),
    '', 'Complete revision patch (commit message and diff):',
    'diff --git a/Controller.kt b/Controller.kt', '@@ -1,2 +1,2 @@',
    '-    warn("old diagnostic")', '+    warn("new diagnostic")', '     return FAIL', ''
  ].join('\n');
  const second = [
    'diff --git a/src/test/ControllerTest.kt b/src/test/ControllerTest.kt', '@@ -1,1 +1,2 @@',
    '     assertEquals(FAIL, result)', '+    assertTrue(warnings.isNotEmpty())'
  ].join('\n');
  const candidate = { url, gerrit_commit_sha: revision, article_source_reading: { status: 'read', documents: [
    { ...document, part: 1, evidence_id: 'source-body:implementation', text: first },
    { ...document, part: 2, evidence_id: 'source-body:tests', text: second }
  ] } };
  const issue = { sections: [{ ...editor.sections[0], source_candidate_url: url, sources: [{ url }] }] };
  return { issue, candidate, report: { selected_capsules: [candidate] } };
}

test('the Gerrit review samples named diff sides and tests without dropping source documents', () => {
  const { issue, candidate, report } = gerritReviewFixture();
  const [input] = sourceReviewInput(issue, report);
  assert.deepEqual(input.source_documents, candidate.article_source_reading.documents);
  assert.match(input.gerrit_patch_evidence.scope, /Selected lines only/);
  for (const [pattern, expected] of [
    [/old diagnostic/, ['source-body:implementation', 'deletion', false]],
    [/new diagnostic/, ['source-body:implementation', 'addition', false]],
    [/return FAIL/, ['source-body:implementation', 'context', false]],
    [/assertTrue/, ['source-body:tests', 'addition', true]]
  ]) {
    const row = input.gerrit_patch_evidence.lines.find(line => pattern.test(line.text));
    assert.deepEqual([row.evidence_id, row.kind, Boolean(row.test_assertion)], expected);
    const original = input.source_documents.find(doc => doc.evidence_id === row.evidence_id);
    assert.equal(original.text.split('\n')[row.line - 1], row.text);
  }
  candidate.article_source_reading.documents.pop();
  const [partial] = sourceReviewInput(issue, report);
  assert.equal(partial.gerrit_patch_evidence, undefined);
  assert.equal(partial.source_documents.length, 1);
});

test('editor source projection tolerates an absent reporter and ignores unmatched capsule receipts', () => {
  const { withEditorGerritEvidence } = require('../../../reporter/gerrit-patch-evidence');
  const { candidate } = gerritReviewFixture();
  const input = { candidates: [{ ...candidate, primary_source_boundary: { evidence_ids: ['unverified'] } }] };
  assert.deepEqual(withEditorGerritEvidence(input), input);
  assert.deepEqual(withEditorGerritEvidence(input, [{ ...candidate, url: 'https://example.com/other' }]), input);
  const [output] = withEditorGerritEvidence(input, [candidate]).candidates;
  assert.ok(output.gerrit_patch_evidence);
  assert.deepEqual(output.article_source_reading, candidate.article_source_reading);
});

test('pre-editor source criteria cannot restore a patch rejected by the reporter revision binding', async () => {
  const { withEditorGerritEvidence } = require('../../../reporter/gerrit-patch-evidence');
  const { candidate, issue, report } = gerritReviewFixture();
  const { gerrit_commit_sha: _sourceRevision, ...capsule } = candidate;
  const conflicting = { ...candidate, gerrit_commit_sha: 'b'.repeat(40) };
  const input = withEditorGerritEvidence({ candidates: [capsule] }, [conflicting]);
  assert.equal(input.candidates[0].gerrit_patch_evidence, undefined);
  const prepared = await withEditorSourceAnchors(input, () => assert.fail('Conflicting revision must not produce an anchor request'), new Map());
  assert.equal(prepared.candidates[0].source_only_writing_criteria, undefined);
  await reviewArticleSources(issue, report, {}, async (_system, _prompt, schema) => {
    assert.ok(schema.properties.article_quality.items.required.includes('primary_fragments'));
    return { article_quality: [{ ...verdict(false), primary_fragments: [] }] };
  }, { anchorCache: new Map(), primaryCandidates: [conflicting],
    requestAnchors: () => assert.fail('The article reviewer cannot select anchors on the conflicting revision') });
});

test('Gerrit fragment limit remains enforced at runtime without a wire array bound', async () => {
  const { issue, report } = gerritReviewFixture();
  const response = verdict();
  for (const check of Object.values(response.briefing_checks)) {
    check.applicable = false;
    check.satisfied = false;
  }
  response.primary_fragments = Array.from({ length: 17 }, () => ({ check: 'scope_and_behavior' }));
  const reviewed = await reviewArticleSources(issue, report, { article_quality: [verdict()] }, async (system, prompt, schema) => {
    assert.equal(schema.properties.article_quality.items.properties.primary_fragments.maxItems, undefined);
    return { article_quality: [response] };
  });
  assert.equal(reviewed.article_quality[0].publishable, false);
  assert.deepEqual(reviewed.article_quality[0].source_review.locator_issues,
    [{ check: 'primary_fragments', reason_code: 'unexpected_source_fragment' }]);
});

test('Gerrit reviews verify the claimed source fragment and allow genuinely absent diagnostics', async () => {
  const { issue, candidate, report } = gerritReviewFixture();
  candidate.article_source_reading.documents[0].text += '\nA note repeats old diagnostic verbatim.';
  const [input] = sourceReviewInput(issue, report);
  const known = input.gerrit_patch_evidence.lines.find(line => /new diagnostic/.test(line.text));
  const passage = input.public_passages[0].id;
  const document = input.source_documents.find(doc => doc.evidence_id === known.evidence_id);
  const lines = document.text.split('\n');
  const fragment = {
    passage_id: passage, evidence_id: known.evidence_id, source_url: document.url, part: document.part,
    start_line: known.line, end_line: known.line, quote: 'new diagnostic'
  };
  const multiline = { ...fragment, quote: lines.slice(known.line - 2, known.line).join('\n') };
  const duplicate = { ...fragment, start_line: known.line - 1, end_line: known.line - 1, quote: 'old diagnostic' };
  for (const [value, accepted] of [
    [fragment, true], [{ ...fragment, start_line: known.line - 1 }, true],
    [{ passage_id: passage, evidence_id: known.evidence_id, quote: fragment.quote }, true],
    [multiline, true], [duplicate, true],
    [{ ...duplicate, start_line: undefined, end_line: undefined }, false],
    [{ ...duplicate, start_line: known.line, end_line: known.line }, false],
    [{ ...multiline, quote: lines[known.line - 2] + '\n' + lines[known.line] }, false],
    [{ ...fragment, source_url: 'https://example.com/foreign' }, false],
    [{ ...fragment, part: document.part + 1 }, false],
    [{ ...fragment, quote: 'invented quote' }, false], [{ ...fragment, evidence_id: 'source-body:foreign' }, false],
    [{ ...fragment, passage_id: '9:headline:0' }, false], [null, false]
  ]) {
    let calls = 0;
    const result = await reviewArticleSources(issue, report, { article_quality: [verdict()] }, async (system, prompt, schema) => {
      if (++calls === 2) assert.match(prompt, /이전 위치 표기 오류는 기사 결함이 아닙니다/);
      assert.match(prompt, /source_documents/);
      assert.match(prompt, /primary_fragments/);
      assert.ok(schema.properties.article_quality.items.required.includes('primary_fragments'));
      const response = verdict();
      for (const check of Object.values(response.briefing_checks)) check.evidence_passage_ids = [passage];
      response.primary_fragments = [
        { ...fragment, check: 'effect_boundaries' }, { ...fragment, check: 'public_verification' }
      ];
      if (value) response.primary_fragments.push({ ...value, check: 'scope_and_behavior' });
      Object.assign(response.briefing_checks.effect_boundaries, {
        source_behavior: 'New warning, same return.', article_behavior: 'Describes a warning.'
      });
      Object.assign(response.briefing_checks.diagnostic_attribution, { applicable: false, satisfied: false,
        evidence_passage_ids: [], reason: 'The article proposes no diagnostic.' });
      return { article_quality: [response] };
    });
    assert.equal(result.article_quality[0].publishable, accepted);
    const review = result.article_quality[0].source_review;
    assert.equal(calls, accepted ? 1 : 2);
    assert.deepEqual(review.material_omissions, []);
    if (accepted) {
      const [span] = review.briefing_checks.scope_and_behavior.primary_fragments;
      assert.equal(span.start_line, value.quote === duplicate.quote || value.quote === multiline.quote ? known.line - 1 : known.line);
      assert.equal(span.end_line, value.quote === duplicate.quote ? known.line - 1 : known.line);
    } else {
      assert.equal(review.locator_only, true);
      assert.ok(review.locator_issues.some(item => item.reason_code === 'invalid_primary_fragment'));
    }
  }
});

test('internal QA cannot supply a missing public test condition or source limitation', () => {
  const section = structuredClone(editor.sections[0]);
  section.public_article = {
    headline: 'Image test changes', lead: 'A new image test is available.',
    body_markdown: 'The test name is test_display_sample.', camera_hal_takeaway: 'Check the image test.',
    reader_checkpoints: ['ICC profile and 1 percent gamut threshold'],
    editorial_story: { not_to_overclaim: 'Deployment was not checked', editor_take: 'Internal judgment' },
    decision_metadata: { action: ['Watch'] },
    source_links: [{ title: 'Sample image test', url: 'https://example.com/a' }]
  };
  const before = structuredClone(section);
  const input = sourceReviewInput({ sections: [section] }, capsules);
  assert.deepEqual(Object.keys(input[0].public_article).sort(),
    ['headline', 'lead', 'body_markdown', 'camera_hal_takeaway', 'source_links'].sort());
  assert.doesNotMatch(JSON.stringify(input), /ICC profile|Deployment was not checked|Internal judgment|decision_metadata/);
  assert.deepEqual(section, before);
});

test('legacy public paragraphs remain reviewable without leaking their QA', () => {
  const input = sourceReviewInput({ sections: [{ ...editor.sections[0], public_article: {
    headline: 'Legacy story', body_paragraphs: ['First public fact.', 'Second public condition.'],
    reader_checkpoints: ['Internal checklist']
  } }] }, capsules);
  assert.deepEqual(input[0].public_article.body_paragraphs, ['First public fact.', 'Second public condition.']);
  assert.doesNotMatch(JSON.stringify(input), /Internal checklist/);
});

test('unsupported public state or effect verdicts block even when omission arrays are empty', async () => {
  const { technicalEvidencePrecisionPrompt } = require('../../../reporter/technical-briefing-contract');
  const issue = structuredClone(editor);
  issue.sections[0].public_article.camera_hal_takeaway = 'Check the observation before inferring a cause.';
  for (const reason of ['Review mail does not establish current merge status',
    'Vendor benchmark does not establish the proposed C++ workflow effect']) {
    const rejected = { ...verdict(false), reason };
    const result = await reviewArticleSources(issue, capsules, { article_quality: [verdict()] },
      async (system, prompt) => {
        assert.match(system, /최소 대조 예시 1/);
        assert.match(system, /최소 대조 예시 2/);
        assert.match(system, /source에 없는 항목을 material_omissions로 만들지/);
        assert.doesNotMatch(prompt, /internal claims/);
        assert.ok(system.includes(technicalEvidencePrecisionPrompt()));
        assert.match(system, /제목·리드·요지에 독립적으로 쓰인 효과도 원문과 대조/);
        assert.match(prompt, /Actual conditions/);
        assert.match(prompt, /0:camera_hal_takeaway:0/);
        assert.match(prompt, /Check the observation before inferring a cause/);
        return { article_quality: [rejected] };
      });
    assert.equal(result.article_quality[0].publishable, false);
    assert.match(result.article_quality[0].reason, new RegExp(reason.replace(/\+/g, '\\+')));
  }
});

test('source review findings can block but never override an earlier rejection', async () => {
  const fact = { article_quality: [verdict()] };
  const blocked = await reviewArticleSources(editor, capsules, fact, async () => ({ article_quality: [verdict(true, ['Condition missing'])] }));
  assert.equal(blocked.article_quality[0].publishable, false);
  const retained = await reviewArticleSources(editor, capsules, { article_quality: [verdict(false)] }, async () => ({ article_quality: [verdict()] }));
  assert.equal(retained.article_quality[0].publishable, false);
});

test('only the affected source review retries bad locators without rewriting the draft', async () => {
  const second = 'https://example.com/second';
  const issue = { sections: [...editor.sections, { ...editor.sections[0], sources: [{ url: second }] }] };
  const before = structuredClone(issue);
  const pack = { selected_capsules: [...capsules.selected_capsules, {
    url: second, article_source_reading: { documents: [{ evidence_id: 'body:second', url: second, text: 'Second source' }] }
  }] };
  const calls = [];
  const result = await reviewArticleSources(issue, pack, { article_quality: [verdict(), { ...verdict(), section_index: 1 }] },
    async (_system, prompt) => {
      const [row] = JSON.parse(prompt.split('\n')[0]);
      calls.push(row.section_index);
      const response = { ...verdict(), section_index: row.section_index };
      if (calls.length === 1) response.briefing_checks.scope_and_behavior.evidence = 'unrelated passage';
      if (calls.length === 2) assert.match(prompt, /invalid_public_passage/);
      return { article_quality: [response] };
    });
  assert.deepEqual(calls, [0, 0, 1]);
  assert.deepEqual(issue, before);
  assert.ok(result.article_quality.every(item => item.publishable && !item.source_review.locator_issues));
});

test('actual source-review findings remain actionable even when a locator is invalid', async () => {
  let calls = 0;
  const response = verdict(true, ['The requested input is missing.']);
  response.briefing_checks.scope_and_behavior.evidence = 'unrelated passage';
  const result = await reviewArticleSources(editor, capsules, { article_quality: [verdict()] },
    async () => { calls++; return { article_quality: [response] }; });
  const review = result.article_quality[0].source_review;
  assert.equal(calls, 1);
  assert.equal(review.locator_only, false);
  assert.deepEqual(review.material_omissions, ['The requested input is missing.']);
  assert.equal(result.article_quality[0].publishable, false);
});

test('source-only criteria are batched, grounded, and reused after a public repair without seeing the draft', async () => {
  const url = 'https://example.com/synthetic#update';
  const quote = 'A successful refresh returns the updated generation counter.';
  const doc = { url, evidence_id: 'release-note:' + url, part: 1 };
  const pack = sourceText => ({ selected_capsules: [{ url, source_extraction: {
    source_type: 'release_note', source: { url }, release: {
      version: 'update', sections: [{ heading: 'Refresh', items: [{ source_text: sourceText }] }]
    }
  } }] });
  const relatedUrl = 'https://example.com/synthetic#related';
  const issue = { sections: [{ ...editor.sections[0], source_candidate_url: url, sources: [{ url }, { url: relatedUrl }] }] };
  const withRelated = sourceText => {
    const report = pack(sourceText);
    const [primary] = report.selected_capsules;
    const related = structuredClone(primary);
    related.url = related.source_extraction.source.url = relatedUrl;
    report.selected_capsules.push(related);
    return report;
  };
  const state = { article_quality: [verdict()] };
  const anchorCache = new Map();
  const readbackCache = new Map();
  let anchorCalls = 0;
  let readbackCalls = 0;
  let reviewCalls = 0;
  const requestReadback = async (_system, prompt) => {
    readbackCalls++;
    assert.doesNotMatch(prompt, /source_documents|source_only_anchors|material_omissions/);
    const [{ article_digest, public_passages }] = JSON.parse(prompt);
    const passage = public_passages.find(({ field }) => field === 'body_markdown');
    const absent = { status: 'not_found', passage_id: '', quote: '' };
    return { articles: [{ article_digest, observations: {
      condition: absent,
      observable: passage.text === quote ? { status: 'found', passage_id: passage.id, quote } : absent,
      decision_rule: absent, headline_effect: absent, takeaway_effect: absent
    } }] };
  };
  const options = { anchorCache, readbackCache, requestReadback };
  const request = async (system, prompt, schema) => {
    if (schema.properties.articles) {
      anchorCalls++;
      assert.doesNotMatch(prompt, /Generic advice|public_article|material_omissions/);
      assert.match(system, /결과를 가르는 관측값·비교 기준·임계값·테스트 단언/);
      const rows = JSON.parse(prompt);
      assert.equal(rows.length, 1);
      const [source] = rows;
      assert.deepEqual(Object.keys(source), ['source_digest', 'source_documents']);
      const criterion = { ...doc, source_url: url, kind: 'observable',
        description: 'Use the generation counter to distinguish an updated result.',
        quote: source.source_documents[0].lines.at(-1).text };
      return { articles: [{ source_digest: source.source_digest, criteria: [criterion] }] };
    }
    reviewCalls++;
    const [row] = JSON.parse(prompt.split('\n')[0]);
    const [anchor] = row.source_only_anchors;
    const response = verdict();
    const passage = row.public_passages.find(item => item.id.includes('body_markdown'));
    const observable = row.public_readback.observations.observable;
    assert.equal(observable?.quote, passage.text === quote ? quote : undefined);
    assert.match(prompt, /같은 용어가 있다는 이유로 충족 처리하지 마세요/);
    assert.match(prompt, /headline_effect와 takeaway_effect/);
    for (const check of Object.values(response.briefing_checks)) check.evidence = passage.text;
    response.anchor_assessments = [{ anchor_id: anchor.anchor_id, passage_id: passage.id,
      outcome: passage.text === 'Generic advice' ? 'material_defect' : 'satisfied',
      reason: 'The update cannot be distinguished without the generation counter.' }];
    return { article_quality: [response] };
  };
  const selected = { candidates: [...pack(quote).selected_capsules, { url: 'https://example.com/no-primary' }] };
  const prepared = await withEditorSourceAnchors(selected, request, anchorCache);
  assert.equal(prepared.candidates[0].source_only_writing_criteria.criteria[0].quote, quote);
  assert.equal(prepared.candidates[1], selected.candidates[1]);
  assert.equal(readbackCalls, 0);
  assert.equal(reviewCalls, 0);
  assert.equal(anchorCalls, 1);
  const first = await reviewArticleSources(issue, withRelated(quote), state, request, options);
  assert.equal(first.article_quality[0].publishable, false);
  assert.equal(first.article_quality[0].source_review.source_only_review.status, 'verified');
  const [finding] = first.article_quality[0].source_review.source_only_anchor_findings;
  assert.equal(finding.quote, quote);
  assert.equal(finding.anchor_id, prepared.candidates[0].source_only_writing_criteria.criteria[0].anchor_id);
  assert.equal(finding.source_url, url);
  assert.equal(finding.start_line, 3);
  assert.match(first.article_quality[0].source_review.material_omissions[0], /generation counter/);
  const repaired = structuredClone(issue);
  repaired.sections[0].public_article.body_markdown = quote;
  const second = await reviewArticleSources(repaired, withRelated(quote), state, request, options);
  assert.equal(second.article_quality[0].publishable, true);
  assert.equal(anchorCalls, 1);
  assert.equal(readbackCalls, 2);
  assert.equal(reviewCalls, 2);
  await reviewArticleSources(repaired, withRelated(quote + ' Revised source.'), state, request, options);
  assert.equal(anchorCalls, 2);
  assert.equal(readbackCalls, 2);
});

test('source-only criteria cannot promote foreign, duplicated or missing responses', async () => {
  const { sourceReviewAnchors } = require('../../../quality/source-review-anchors');
  const url = 'https://example.com/synthetic#change';
  const evidence_id = 'release-note:' + url;
  const quote = 'The updated counter distinguishes a fresh response.';
  const rows = [{ source_documents: [{ evidence_id, url, text: quote, excerpt: true }] }];
  for (const mode of ['foreign', 'duplicate', 'missing', 'empty']) {
    const [result] = await sourceReviewAnchors(rows, async (_system, prompt) => {
      const [source] = JSON.parse(prompt);
      const item = { source_digest: source.source_digest, criteria: [{
        source_url: mode === 'foreign' ? 'https://example.com/other' : url,
        evidence_id, part: 1, kind: 'observable', quote, description: 'Compare the returned counter.'
      }] };
      if (mode === 'empty') item.criteria = [];
      return { articles: mode === 'missing' ? [] : mode === 'duplicate' ? [item, item] : [item] };
    }, new Map());
    assert.deepEqual(result.criteria, []);
    assert.equal(result.status, mode === 'empty' ? 'no_applicable_criteria' : 'invalid_response');
  }
  const cache = new Map();
  const stop = new Error('Provider failed before returning criteria');
  await assert.rejects(sourceReviewAnchors(rows, async () => { throw stop; }, cache), error => error === stop);
  assert.equal(cache.size, 0);
});

test('public briefing omissions block a previously approved article and retain actionable feedback', async () => {
  const omissions = ['Public body omits the early-close condition and the next-session observation',
    'Public body omits the release and product inclusion uncertainty'];
  const result = await reviewArticleSources(editor, capsules, { article_quality: [verdict()] }, async (system) => {
    assert.match(system, /적용 범위는 조건의 교집합/);
    assert.match(system, /점검 방법이 내부 필드에만/);
    assert.match(system, /설계 제안·연구·개발 도구 소개에는 버그 재현 절차를 강요하지/);
    return { article_quality: [verdict(true, omissions)] };
  });
  assert.equal(result.article_quality[0].publishable, false);
  for (const omission of omissions) assert.ok(result.article_quality[0].reason.includes(omission));
  assert.deepEqual(result.article_quality[0].source_review.material_omissions, omissions);
});

test('missing or duplicate source-review verdicts fail closed', async () => {
  for (const rows of [[], [verdict(), verdict()], [{ ...verdict(), source_review: {} }]]) {
    await assert.rejects(reviewArticleSources(editor, capsules, {}, async () => ({ article_quality: rows })), /Incomplete/);
  }
});

test('dimension failures and invented public evidence cannot be hidden by an overall PASS', async () => {
  for (const check of [
    { applicable: true, satisfied: false, evidence: '', reason: 'Missing public verification conditions' },
    { applicable: true, satisfied: true, evidence: 'Internal-only test plan', reason: 'Evidence is not in public prose' },
    { applicable: false, satisfied: false, evidence: '', reason: '' }
  ]) {
    const review = verdict();
    review.briefing_checks.public_verification = check;
    const result = await reviewArticleSources(editor, capsules, { article_quality: [verdict()] }, async () => ({ article_quality: [review] }));
    assert.equal(result.article_quality[0].publishable, false);
    assert.match(result.article_quality[0].reason, /public_verification/);
    assert.deepEqual(result.article_quality[0].source_review.briefing_checks.public_verification, check);
  }
});

test('missing dimension review blocks the article for retry while justified nonapplicability remains valid', async () => {
  const missing = verdict();
  delete missing.briefing_checks;
  const blocked = await reviewArticleSources(editor, capsules, { article_quality: [verdict()] }, async () => ({ article_quality: [missing] }));
  assert.equal(blocked.article_quality[0].publishable, false);
  assert.ok(blocked.article_quality[0].source_review.locator_issues.every(item => item.reason_code === 'incomplete_briefing_review'));
  const design = verdict();
  design.briefing_checks.public_verification = { applicable: false, satisfied: false, evidence: '', reason: 'Design discussion, not a bug fix' };
  const result = await reviewArticleSources(editor, capsules, { article_quality: [verdict()] }, async () => ({ article_quality: [design] }));
  assert.equal(result.article_quality[0].publishable, true);
  const supported = verdict();
  supported.briefing_checks.public_verification.reason = '';
  const supportedResult = await reviewArticleSources(editor, capsules, { article_quality: [verdict()] }, async () => ({ article_quality: [supported] }));
  assert.equal(supportedResult.article_quality[0].publishable, true);
});

test('absent source documents preserve existing checks without claiming independent review', async () => {
  const fact = { article_quality: [verdict(false)] };
  assert.equal(await reviewArticleSources(editor, {}, fact, async () => { throw Error('not expected'); }), fact);
});

test('review references bind separate public passages without copying or joining prose', async () => {
  const issue = structuredClone(editor);
  issue.sections[0].public_article.body_markdown = 'The old query advertised unsupported profiles.\n\n### Changed query\n\nThe query now returns only SDR; capture success is not established.';
  const input = sourceReviewInput(issue, capsules)[0];
  const ids = input.public_passages.filter(p => p.id.includes('body_markdown') && !p.text.startsWith('###')).map(p => p.id);
  const review = verdict();
  review.briefing_checks.scope_and_behavior = { applicable: true, satisfied: true, evidence_passage_ids: ids, reason: 'Compared before and after.' };
  for (const key of BRIEFING_CHECKS.filter(key => key !== 'scope_and_behavior')) {
    review.briefing_checks[key] = { applicable: false, satisfied: false, evidence_passage_ids: [], reason: 'Synthetic isolated criterion test.' };
  }
  const result = await reviewArticleSources(issue, capsules, { article_quality: [verdict()] }, async () => ({ article_quality: [review] }));
  assert.equal(result.article_quality[0].publishable, true);
  assert.deepEqual(result.article_quality[0].source_review.briefing_checks.scope_and_behavior.verified_passages,
    input.public_passages.filter(p => ids.includes(p.id)));
});

test('unknown, foreign, empty or unsatisfied passage references never pass', async () => {
  for (const [ids, satisfied] of [[['0:body_markdown:99'], true], [['1:body_markdown:0'], true], [[], true], [['0:body_markdown:0'], false]]) {
    const review = verdict();
    review.briefing_checks.effect_boundaries = { applicable: true, satisfied, evidence_passage_ids: ids, reason: 'Query fallback does not guarantee capture success.' };
    const result = await reviewArticleSources(editor, capsules, { article_quality: [verdict()] }, async () => ({ article_quality: [review] }));
    assert.equal(result.article_quality[0].publishable, false);
  }
});

test('each review request contains only its own article and rejects swapped verdict indices', async () => {
  const issue = { sections: [editor.sections[0], { ...editor.sections[0], sources: [{ url: 'https://example.com/b' }] }] };
  const pack = { selected_capsules: [...capsules.selected_capsules,
    { url: 'https://example.com/b', article_source_reading: { documents: [{ evidence_id: 'body:2', text: 'Other source' }] } }] };
  let count = 0;
  const result = await reviewArticleSources(issue, pack, { article_quality: [verdict(), { ...verdict(), section_index: 1 }] }, async (system, prompt) => {
    const rows = JSON.parse(prompt.split('\nbriefing_checks는')[0]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].section_index, count);
    assert.equal(rows[0].source_documents.length, 1);
    return { article_quality: [{ ...verdict(), section_index: count++ }] };
  });
  assert.equal(count, 2);
  assert.ok(result.article_quality.every(v => v.publishable));
  await assert.rejects(reviewArticleSources(issue, pack, {}, async () => ({ article_quality: [{ ...verdict(), section_index: 1 }] })), /Incomplete/);
});

test('compact wire checks retain the ordinary verdict and enforce public passage binding and cardinality', async () => {
  const initial = verdict();
  const wire = BRIEFING_CHECKS.map(check => ({
    check, applicable: true, satisfied: true, evidence_passage_ids: ['0:body_markdown:0'], reason: 'Verified'
  }));
  for (const [checks, accepted] of [
    [wire, true], [wire.slice(1), false], [[wire[1], ...wire.slice(1)], false],
    [[{ ...wire[0], check: 'unknown' }, ...wire.slice(1)], false],
    [[{ ...wire[0], evidence_passage_ids: undefined, evidence: 'Generic advice' }, ...wire.slice(1)], false],
    [[{ ...wire[0], evidence_passage_ids: ['1:body_markdown:0'] }, ...wire.slice(1)], false]
  ]) {
    const response = { ...initial, briefing_checks: checks, source_behavior: 'Actual conditions', article_behavior: 'Generic advice' };
    const result = await reviewArticleSources(editor, capsules, { article_quality: [initial] }, async (system, prompt, schema) => {
      assert.match(prompt, /briefing_checks는 check/);
      const { properties } = schema.properties.article_quality.items;
      assert.equal(properties.briefing_checks.type, 'ARRAY');
      assert.equal(properties.headline, undefined);
      return { article_quality: [response] };
    });
    const reviewed = result.article_quality[0];
    assert.equal(reviewed.publishable, accepted);
    if (accepted) {
      assert.equal(reviewed.headline, 'Change');
      assert.deepEqual(Object.keys(reviewed.source_review.briefing_checks), BRIEFING_CHECKS);
      assert.equal(reviewed.source_review.briefing_checks.effect_boundaries.source_behavior, 'Actual conditions');
      assert.deepEqual(reviewed.source_review.briefing_checks.scope_and_behavior.verified_passages,
        [{ id: '0:body_markdown:0', text: 'Generic advice' }]);
    }
  }
});

test('malformed passage references and missing behavioral comparisons fail closed', async () => {
  for (const check of [
    { applicable: true, satisfied: true, evidence_passage_ids: '0:body_markdown:0', evidence: 'Generic advice', reason: 'Invalid reference type' },
    { applicable: true, satisfied: true, evidence_passage_ids: ['0:body_markdown:0'], reason: 'No behavior comparison' }
  ]) {
    const review = verdict();
    review.briefing_checks.effect_boundaries = check;
    const result = await reviewArticleSources(editor, capsules, { article_quality: [verdict()] }, async () => ({ article_quality: [review] }));
    assert.equal(result.article_quality[0].publishable, false);
    assert.ok(result.article_quality[0].source_review.locator_issues.some(item => item.reason_code === 'incomplete_briefing_review'));
  }
});

test('a test assertion presented as a field measurement blocks the public article for repair', async () => {
  const review = verdict();
  review.briefing_checks.diagnostic_attribution = { applicable: true, satisfied: false,
    evidence_passage_ids: ['0:lead:0'], reason: 'The test asserts output ordering. No device latency was measured.' };
  const result = await reviewArticleSources(editor, capsules, { article_quality: [verdict()] },
    async () => ({ article_quality: [review] }));
  assert.equal(result.article_quality[0].publishable, false);
  assert.match(result.article_quality[0].reason, /diagnostic_attribution/);
});

test('release-note review requires matching source identity and actual quoted source text', () => {
  const section = editor.sections[0];
  const url = section.source_candidate_url || section.sources[0].url;
  const sourceText = 'An official release excerpt. '.repeat(8) + 'Only with an attached surface.';
  const extraction = { source_type: 'release_note', source: { url }, release: {
    version: '1.0.0', date: '2026-11-18', sections: [
      { heading: 'Input surfaces', items: [{ source_text: sourceText }, { text: 'Unverified summary.' }] }
    ]
  } };
  const input = source => sourceReviewInput(editor, {
    shortlisted_capsules: [buildArticleCapsule({ url, source_extraction: source })]
  });
  const [row] = input(extraction);
  assert.equal(row.source_documents[0].text, ['1.0.0', '2026-11-18', 'Input surfaces', sourceText].join('\n'));
  assert.doesNotMatch(row.source_documents[0].text, /Unverified summary/);
  assert.deepEqual(input({ ...extraction, source: { url: url + '/other' } }), []);
  assert.deepEqual(input({ ...extraction, release: { sections: [] } }), []);
});
