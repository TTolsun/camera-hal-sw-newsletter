const test = require('node:test');
const assert = require('node:assert/strict');
const { bindPrimaryReadingNotes, editorPrimarySourceBoundary } = require('../../../reporter/primary-reading-provenance');
const { normalizeEditorSection } = require('../../../publish/orchestrator-reporter-normalize');
const section = { source_verification_notes: ['Verified against primary commit message.', 'Evidence ID source-body:sample used.'] };
const candidate = { url: 'https://example.com/change', article_source_reading: { status: 'read', documents: [
  { evidence_id: 'source-body:sample', url: 'https://example.com/change', text: 'Patch content', truncated: false }
] } };

function gerritSource({ status = 'MERGED', diffOmitted = false } = {}) {
  const url = 'https://android-review.googlesource.com/c/platform/test/+/123';
  const revision = 'a'.repeat(40);
  const metadata = { change_number: 123, project: 'platform/test', branch: 'release/main', revision, status, submitted: '2026-05-08 01:02:03.000000000' };
  const document = { url, revision, truncated: false, parts: 2, diff_omitted: diffOmitted };
  const header = 'Official Gerrit metadata (UTC timestamps):\n' + JSON.stringify(metadata, null, 2) + '\n\n';
  return {
    url, gerrit_commit_sha: revision, linked_evidence_summary: { has_unresolved_evidence: true },
    article_source_reading: { status: 'read', documents: [
      { ...document, part: 2, evidence_id: 'source-body:next', text: 'Continuation' },
      { ...document, part: 1, evidence_id: 'source-body:first',
        text: header + (diffOmitted ? 'Revision commit message (diff omitted):' : 'Complete revision patch (commit message and diff):') }
    ] }
  };
}

test('editor boundary orders all parts of one verified Gerrit revision and keeps linked evidence unresolved', () => {
  const source = gerritSource();
  assert.deepEqual(editorPrimarySourceBoundary(source), {
    source_url: source.url,
    evidence_ids: ['source-body:first', 'source-body:next'],
    revision: source.gerrit_commit_sha,
    status: 'MERGED',
    submitted_utc: '2026-05-08 01:02:03.000000000',
    reading_scope: 'commit_message_and_diff',
    linked_evidence_unresolved: true
  });
  const proposal = editorPrimarySourceBoundary(gerritSource({ status: 'NEW', diffOmitted: true }));
  assert.equal(proposal.status, 'NEW');
  assert.equal(proposal.submitted_utc, undefined);
  assert.equal(proposal.reading_scope, 'commit_message_and_file_list');
});

test('editor boundary refuses partial, mixed, foreign or unbound fetched revisions', () => {
  const source = gerritSource();
  const [second, first] = source.article_source_reading.documents;
  for (const documents of [
    [first],
    [first, { ...second, url: source.url + '4' }],
    [first, { ...second, truncated: true }],
    [first, { ...second, revision: 'b'.repeat(40) }],
    [first, { ...second, evidence_id: first.evidence_id }],
    [{ ...first, text: first.text.replace('platform/test', 'platform/other') }, second]
  ]) {
    assert.equal(editorPrimarySourceBoundary({ ...source, article_source_reading: { status: 'read', documents } }), null);
  }
  assert.equal(editorPrimarySourceBoundary({ ...source, gerrit_commit_sha: 'b'.repeat(40) }), null);
});

test('note binding preserves both cited source-body parts without claiming an uncited part was used', () => {
  const source = gerritSource();
  const first = 'Read source-body:first.';
  const second = 'Read source-body:next.';
  assert.deepEqual(bindPrimaryReadingNotes({ source_verification_notes: [first, second] }, source), [
    first, second, `Source URL: ${source.url}`, 'Evidence ID: source-body:first', 'Evidence ID: source-body:next'
  ]);
  assert.deepEqual(bindPrimaryReadingNotes({ source_verification_notes: [first] }, source), [
    first, `Source URL: ${source.url}`, 'Evidence ID: source-body:first'
  ]);
  const foreign = 'Read source-body:foreign.';
  assert.deepEqual(bindPrimaryReadingNotes({ source_verification_notes: [first, foreign] }, source), [first, foreign]);
});

test('editor normalization rewrites only exact primary merge metadata and retains article claims and prose', () => {
  const source = gerritSource();
  const revision = source.gerrit_commit_sha;
  const atomic = `Gerrit Change 123(커밋 ${revision})이 2026년 5월 8일 MERGED 상태로 병합되었습니다.`;
  const alternatives = [
    atomic.replace('123', '124'),
    atomic.replace(revision, revision.slice(0, 12)),
    atomic.replace(revision, 'b'.repeat(40)),
    atomic.replace('8일', '9일'),
    atomic.replace('MERGED', 'NEW'),
    atomic.replace('병합되었습니다.', '병합된 것으로 보입니다.'),
    atomic.replace('상태로', '상태로 보이지만 linked bug도'),
    `AndroidX ${atomic}`,
    `${atomic} 링크된 문제도 해결됐습니다.`,
    `원문에 따르면 ${atomic}`,
    atomic + '\n',
    'A supported fact about request handling.'
  ];
  const section = {
    sources: [{ url: source.url, title: 'Synthetic primary source' }],
    headline: 'Synthetic patch',
    public_article: { headline: 'Synthetic patch', body_markdown: atomic },
    claims: [{ text: atomic, claim_type: 'fact' }],
    confirmed_facts: [atomic, ...alternatives]
  };
  const normalized = normalizeEditorSection(section, 0, { candidates: [source] });
  assert.deepEqual(normalized.confirmed_facts, [
    `Gerrit change 123 2026-05-08 MERGED (revision ${revision}).`, ...alternatives
  ]);
  const control = normalizeEditorSection(section, 0, {
    candidates: [{ ...source, article_source_reading: { status: 'unavailable' } }]
  });
  assert.deepEqual(normalized.public_article, control.public_article);
  assert.deepEqual(normalized.claims, section.claims);
  assert.deepEqual(normalizeEditorSection(normalized, 0, { candidates: [source] }).confirmed_facts, normalized.confirmed_facts);

  for (const candidate of [
    gerritSource({ status: 'NEW' }),
    { ...source, article_source_reading: { status: 'unavailable' } },
    { ...source, article_source_reading: { status: 'read', documents: source.article_source_reading.documents.slice(1) } }
  ]) {
    assert.deepEqual(normalizeEditorSection(section, 0, { candidates: [candidate] }).confirmed_facts, section.confirmed_facts);
  }
  const unbound = { ...section, sources: [{ url: 'https://example.com/unbound' }], source_candidate_url: source.url };
  assert.deepEqual(normalizeEditorSection(unbound, 0, { candidates: [source] }).confirmed_facts, section.confirmed_facts);
});

test('editor normalizes a localized merge date only for an atomic fact matching its source branch and date', () => {
  const source = gerritSource();
  const fact = 'Gerrit change 123(release/main 브랜치)가 2026년 5월 8일 MERGED 상태로 병합되었습니다.';
  const alternatives = [fact.replace('release/main', 'other'), fact.replace('8일', '9일'),
    fact.replace('123', '124'), fact.replace('MERGED', 'NEW'), `${fact} All linked bugs were verified.`,
    `${fact} 외부 이슈도 확인했습니다.`, `원문에 따르면 ${fact}`];
  const draft = { sources: [{ url: source.url }], headline: 'Primary source', confirmed_facts: [fact, ...alternatives] };
  const normalize = (value, candidate) => normalizeEditorSection(value, 0, { candidates: [candidate] });
  const normalized = normalize(draft, source);
  assert.deepEqual(normalized.confirmed_facts, [fact.replace('2026년 5월 8일', '2026-05-08'), ...alternatives]);
  assert.deepEqual(normalize(normalized, source).confirmed_facts, normalized.confirmed_facts);
  for (const candidate of [gerritSource({ diffOmitted: true }), gerritSource({ status: 'NEW' }),
    { ...source, article_source_reading: { ...source.article_source_reading, documents: source.article_source_reading.documents.slice(1) } }]) {
    assert.deepEqual(normalize(draft, candidate).confirmed_facts, draft.confirmed_facts);
  }
  assert.deepEqual(normalize({ ...draft, sources: [{ url: 'https://example.com/another-source' }] }, source).confirmed_facts,
    draft.confirmed_facts);
});

test('editor scopes a primary diff note only with a complete matching receipt and accurate change counts', () => {
  const source = gerritSource();
  const [second, first] = source.article_source_reading.documents;
  first.text += '\ndiff --git a/A.kt b/A.kt\n--- a/A.kt\n+++ b/A.kt\n@@ -1,2 +1,3 @@\n-old\n+new';
  second.text = ' first line\n+new second line\n context\n-- \npatch version';
  const primary = 'Primary source: 원문 Gerrit 변경의 status=MERGED와 전체 diff(+2/-1)를 확인하였으며 연결된 외부 링크 내용은 미확인 상태입니다.';
  const unresolved = 'Linked evidence: unresolved — 링크 대상의 내용은 확인하지 못함.';
  const labels = [`Source URL: ${source.url}`, 'Evidence ID: source-body:first', 'Evidence ID: source-body:next'];
  const normalize = (notes, candidate = source) => normalizeEditorSection({
    sources: [{ url: source.url }], headline: 'Primary source', source_verification_notes: notes
  }, 0, { candidates: [candidate] }).source_verification_notes;
  assert.deepEqual(normalize([...labels, primary, unresolved]), [...labels, primary.replace('전체 diff', 'diff'), unresolved]);
  for (const note of [primary.replace('+2', '+3'), primary.replace('MERGED', 'NEW'),
    primary.replace('미확인', '확인'), `${primary} All linked URLs were verified.`,
    primary.replace('원문 Gerrit', 'https://example.com 외부 자료와 Gerrit')]) {
    assert.deepEqual(normalize([...labels, note, unresolved]), [...labels, note, unresolved]);
  }
  for (const parts of [labels.slice(0, 2), [...labels, 'Source URL: https://example.com/other'],
    labels.map(label => label.replace('source-body:next', 'source-body:first'))]) {
    assert.deepEqual(normalize([...parts, primary, unresolved]), [...parts, primary, unresolved]);
  }
  const truncated = structuredClone(source);
  truncated.article_source_reading.documents[1].truncated = true;
  for (const invalid of [truncated, gerritSource({ diffOmitted: true })]) {
    assert.deepEqual(normalize([...labels, primary, unresolved], invalid), [...labels, primary, unresolved]);
  }
});

test('existing primary evidence reference receives canonical fetched-document labels without rewriting claims', () => {
  const notes = bindPrimaryReadingNotes(section, candidate);
  assert.deepEqual(notes.slice(0, 2), section.source_verification_notes);
  assert.deepEqual(notes.slice(2), ['Source URL: https://example.com/change', 'Evidence ID: source-body:sample']);
  assert.deepEqual(bindPrimaryReadingNotes({ source_verification_notes: notes }, candidate), notes);
  const blanket = { source_verification_notes: [...section.source_verification_notes, 'All linked bugs were verified.'] };
  assert.ok(bindPrimaryReadingNotes(blanket, candidate).includes('All linked bugs were verified.'));
});

test('combined labels are split only when they bind to the same fully fetched source', () => {
  const combined = 'Source URL: https://example.com/change, Evidence ID: source-body:sample';
  const article = { source_verification_notes: [combined, 'All linked bugs were verified.'] };
  assert.deepEqual(bindPrimaryReadingNotes(article, candidate), [
    'Source URL: https://example.com/change', 'Evidence ID: source-body:sample', 'All linked bugs were verified.'
  ]);
  for (const invalid of [combined.replace('/change', '/other'), combined.replace(':sample', ':other'), combined + ', all links verified']) {
    assert.deepEqual(bindPrimaryReadingNotes({ source_verification_notes: [invalid] }, candidate), [invalid]);
  }
  const truncated = { ...candidate, article_source_reading: { status: 'read', documents: [
    { ...candidate.article_source_reading.documents[0], truncated: true }
  ] } };
  assert.deepEqual(bindPrimaryReadingNotes(article, truncated), article.source_verification_notes);
});

test('unfetched, truncated, mismatched and ambiguous evidence never receives provenance labels', () => {
  for (const change of [
    { status: 'unavailable' },
    { documents: [{ ...candidate.article_source_reading.documents[0], truncated: true }] },
    { documents: [{ ...candidate.article_source_reading.documents[0], url: 'https://example.com/other' }] }
  ]) {
    assert.deepEqual(bindPrimaryReadingNotes(section, { ...candidate, article_source_reading: { ...candidate.article_source_reading, ...change } }), section.source_verification_notes);
  }
  for (const extra of ['Evidence ID source-body:other used.', 'Source URL: https://example.com/other']) {
    const conflicting = { source_verification_notes: [...section.source_verification_notes, extra] };
    assert.deepEqual(bindPrimaryReadingNotes(conflicting, candidate), conflicting.source_verification_notes);
  }
});

test('only an exact fetched primary Gerrit reading statement is scoped, never another change or linked claims', () => {
  const url = 'https://android-review.googlesource.com/c/platform/test/+/123';
  const source = { ...candidate, url, article_source_reading: { status: 'read', documents: [
    { ...candidate.article_source_reading.documents[0], url }
  ] } };
  const notes = ['Verified against Gerrit change 123 documents.', 'Evidence ID source-body:sample used.',
    'Verified against Gerrit change 999 documents.', 'All linked Gerrit changes were verified.'];
  const result = bindPrimaryReadingNotes({ source_verification_notes: notes }, source);
  assert.equal(result[0], 'Primary source: Verified against Gerrit change 123 documents.');
  assert.equal(result[2], notes[2]);
  assert.equal(result[3], notes[3]);
});

test('the unchanged linked-evidence gate still blocks blanket confirmation after primary binding', () => {
  const { addLinkedEvidenceQualityDeductions } = require('../../../quality/quality-deduction-rules');
  const source = { ...candidate, linked_evidence_summary: { total_count: 1, has_unresolved_evidence: true },
    impact_classification: { impact_type: 'runtime_behavior_change', camera_pipeline_impact: true, recommended_article_type: 'main' } };
  for (const blanket of [false, true]) {
    const article = { ...section, source_verification_notes: [...section.source_verification_notes,
      ...(blanket ? ['All linked Gerrit changes were verified.'] : [])] };
    article.source_verification_notes = bindPrimaryReadingNotes(article, source);
    const state = { deductions: [] };
    addLinkedEvidenceQualityDeductions(state, article, source, 'Synthetic article');
    assert.equal(state.deductions.some(item => item.category === 'linked-evidence-overclaim'), blanket);
  }
});
