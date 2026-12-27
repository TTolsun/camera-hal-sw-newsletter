const test = require('node:test');
const assert = require('node:assert/strict');
const { bindPrimaryReadingNotes, primaryReadingReceipt } = require('../../../reporter/primary-reading-provenance');
const section = { source_verification_notes: ['Verified against primary commit message.', 'Evidence ID source-body:sample used.'] };
const candidate = { url: 'https://example.com/change', article_source_reading: { status: 'read', documents: [
  { evidence_id: 'source-body:sample', url: 'https://example.com/change', text: 'Patch content', truncated: false }
] } };

test('merge fact localization requires the same primary project, change, branch and date', () => {
  const { formatPrimaryMergeFact } = require('../../../publish/orchestrator-reporter-normalize');
  const url = 'https://android-review.googlesource.com/c/platform/test/+/123';
  const header = { project: 'platform/test', change_number: 123, branch: 'main', status: 'MERGED',
    submitted: '2026-05-01 01:02:03.000000000' };
  const doc = { url, truncated: false, evidence_id: 'source-body:sample',
    text: 'Official Gerrit metadata (UTC timestamps):\n' + JSON.stringify(header, null, 2) + '\n\nComplete revision patch' };
  const item = { url, gerrit_change_status: 'MERGED', article_source_reading: { status: 'read', documents: [doc] } };
  const fact = 'Gerrit change 123이 main 브랜치에 병합됨(status=MERGED, 2026-05-01).';
  assert.match(formatPrimaryMergeFact(fact, item), /2026-05-01.*main.*병합.*123/);
  for (const other of [fact.replace('123', '124'), fact.replace('main', 'other'), fact.replace('01)', '02)'),
    fact + ' Linked bugs confirmed.', 'Linked issue ' + fact]) {
    assert.equal(formatPrimaryMergeFact(other, item), other);
  }
  doc.truncated = true;
  assert.equal(formatPrimaryMergeFact(fact, item), fact);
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

test('a primary reading receipt binds the exact complete revision and never attests to its linked documents', () => {
  const url = 'https://android-review.googlesource.com/c/platform/test/+/123';
  const revision = 'a'.repeat(40);
  const meta = { project: 'platform/test', change_number: 123, revision, status: 'MERGED' };
  const first = { url, revision, part: 1, parts: 2, truncated: false, evidence_id: 'source-body:a',
    text: 'Official Gerrit metadata (UTC timestamps):\n' + JSON.stringify(meta, null, 2) + '\n\nComplete revision patch' };
  const second = { ...first, part: 2, evidence_id: 'source-body:b', text: 'remaining diff' };
  const source = { url, gerrit_commit_sha: revision, linked_evidence_summary: { has_unresolved_evidence: true },
    article_source_reading: { status: 'read', documents: [second, first] } };
  const receipt = primaryReadingReceipt(source);
  assert.equal(receipt.revision, revision);
  assert.deepEqual(receipt.labels.slice(0, 3), ['Source URL: ' + url, 'Evidence ID: source-body:a', 'Evidence ID: source-body:b']);
  assert.match(receipt.labels[3], /^Linked evidence: unresolved/);
  const patch = '\ndiff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -1 +1 @@\n-old\n+new\n';
  const full = { ...source, article_source_reading: { status: 'read', documents: [first, { ...second, text: patch }] } };
  const detail = 'Primary source: 원문 Gerrit 변경 123의 커밋 메시지, 메타데이터(status=MERGED), 전체 코드 diff(+1/-1)를 직접 확인 완료함.';
  const bindDetail = (note, labels = receipt.labels, candidate = full) => bindPrimaryReadingNotes({
    sources: [{ url }], source_verification_notes: [...labels, note]
  }, candidate).at(-1);
  assert.match(bindDetail(detail), /status=MERGED를 확인함\. 커밋 메시지와 패치 전문\(\+1\/-1\)을 열람함/);
  for (const invalid of [detail.replace('+1', '+9'), detail.replace('MERGED', 'NEW'),
    detail.replace('123', '456'), detail + ' All linked Gerrit changes were verified.']) {
    assert.equal(bindDetail(invalid), invalid);
  }
  assert.equal(bindDetail(detail, receipt.labels.slice(1)), detail);
  const note = 'Primary source: Gerrit Change 123 패치 및 커밋 메시지 확인 완료 (status=MERGED).';
  const draft = { sources: [{ url }], source_verification_notes: [note] };
  assert.deepEqual(bindPrimaryReadingNotes(draft, source), [note, ...receipt.labels]);
  for (const bad of [note.replace('123', '124'), note.replace('MERGED', 'NEW'), 'All linked Gerrit changes were verified.']) {
    assert.deepEqual(bindPrimaryReadingNotes({ ...draft, source_verification_notes: [bad] }, source), [bad]);
  }
  for (const docs of [[first], [first, first], [first, { ...second, revision: 'b'.repeat(40) }],
    [first, { ...second, truncated: true }], [first, { ...second, url: url + '4' }]]) {
    assert.equal(primaryReadingReceipt({ ...source, article_source_reading: { status: 'read', documents: docs } }), null);
  }
});
