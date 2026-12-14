const test = require('node:test');
const assert = require('node:assert/strict');
const { readArticleSources } = require('../../../reporter/article-source-reader');
const { buildArticleCapsuleReport } = require('../../../select/article-capsules');
const { sourceReviewInput, reviewArticleSources } = require('../../../quality/article-source-review');
const { primaryReadingReceipt } = require('../../../reporter/primary-reading-provenance');

const revision = 'a'.repeat(40);
const otherRevision = 'b'.repeat(40);
const shell = '<noscript>To use PolyGerrit, please enable JavaScript in your browser settings, and then refresh this page.</noscript>';
const patch = `From ${revision} Mon Sep 17 00:00:00 2001\nSubject: [PATCH] Type platform handles\n\nKeep the ownership condition.\n\ndiff --git a/camera/test.cc b/camera/test.cc\n--- a/camera/test.cc\n+++ b/camera/test.cc\n@@ -1 +1 @@\n-handle fence;\n+handle<platform> fence;\n`;
const response = (body, status = 200) => ({ status, headers: {}, text: async () => body });

function setup(host = 'android-review.googlesource.com', project = 'platform/frameworks/av') {
  const url = `https://${host}/c/${project}/+/42`;
  const candidate = { url, title: 'Camera handles', gerrit_commit_sha: revision,
    main_article_score_eligible: false, source_gap_risk: true };
  const input = { selected_articles: [{ ...candidate }], shortlisted_candidates: [{ ...candidate }] };
  const detail = { _number: 42, project, branch: 'main', status: 'NEW',
    created: '2026-10-07 12:00:00.000000000', current_revision: revision,
    revisions: { [revision]: { files: { 'camera/test.cc': {} }, commit: { message: 'Type platform handles\n\nKeep the ownership condition.\n' } } } };
  const seen = [];
  const fetchImpl = async (target, init) => {
    seen.push(target);
    assert.equal(init.redirect, 'manual');
    if (target.includes('/detail?')) return response(")]}'\n" + JSON.stringify(detail));
    if (target.endsWith(`/revisions/${revision}/patch`)) return response(Buffer.from(patch).toString('base64'));
    return response(shell);
  };
  return { input, detail, seen, fetchImpl, url };
}

test('a prior CameraX change requires a shared bug, earlier merge and same branch without polluting primary receipts', async () => {
  const { input, detail, url } = setup('android-review.googlesource.com', 'platform/frameworks/support');
  input.date = '2026-10-12';
  input.coverage_start_date = '2026-10-05';
  input.coverage_end_date = '2026-10-11';
  const priorUrl = url.replace('/42', '/41');
  const history = [{ title: 'Update preview stream', source_url: priorUrl, newsletter_article_date: '2026-10-05' }];
  Object.assign(detail, { subject: 'Handle preview stream', status: 'MERGED', submitted: '2026-10-09 12:00:00' });
  detail.revisions[revision].commit.message = 'Handle preview stream\n\nBug: 123456';
  const prior = { ...detail, _number: 41, current_revision: otherRevision, submitted: '2026-10-01 12:00:00',
    revisions: { [otherRevision]: { commit: { message: 'HAL interface requires earlier behavior\n\nBug: 123456' } } } };
  const fetchImpl = async target => {
    const record = target.includes('/41/') ? prior : detail;
    if (target.includes('/detail?')) return response(")]}'\n" + JSON.stringify(record));
    return response(Buffer.from(patch.replace(revision, record.current_revision)).toString('base64'));
  };
  await readArticleSources(input, { history, fetchImpl });
  const candidate = input.selected_articles[0];
  const [context] = candidate.article_source_reading.background_documents;
  assert.equal(context.role, 'previous_change');
  assert.equal(context.url, priorUrl);
  assert.equal(context.revision, otherRevision);
  assert.equal(primaryReadingReceipt(candidate).revision, revision);
  assert.equal(input.source_read_budget.requests, 4);
  const capsules = buildArticleCapsuleReport(input.date, input);
  const bound = capsules.selected_capsules[0].allowed_claim_evidence.find(e => e.evidence_id === context.evidence_id);
  assert.equal(bound.kind, 'background_context');
  assert.deepEqual(bound.source_urls, [priorUrl]);
  assert.equal(bound.supports_direct_hal_contract, false);
  const review = sourceReviewInput({ sections: [{ source_candidate_url: url, public_article: {} }] }, capsules);
  assert.deepEqual(review[0].source_documents.map(doc => doc.url), [url, priorUrl]);
  for (const changes of [{ branch: 'other' }, { status: 'NEW' }, { submitted: '2026-10-11 00:00:00' },
    { revisions: { [otherRevision]: { commit: { message: 'Bug: 1234567' } } } }]) {
    const original = { ...prior };
    Object.assign(prior, changes);
    await readArticleSources(input, { history, fetchImpl });
    assert.equal(candidate.article_source_reading.background_documents, undefined);
    assert.ok(!candidate.source_extraction.evidence_blocks.some(e => e.url === priorUrl));
    assert.equal(candidate.event_research.gaps[0].error, 'unconfirmed_predecessor');
    Object.assign(prior, original);
  }
});

for (const [host, project] of [['android-review.googlesource.com', 'platform/frameworks/av'],
  ['chromium-review.googlesource.com', 'chromiumos/platform2']]) {
  test(`${host} supplies revision-bound patch evidence to capsules and source review, without promoting eligibility`, async () => {
    const { input, seen, fetchImpl, url } = setup(host, project);
    await readArticleSources(input, { fetchImpl });
    assert.equal(seen.length, 2); // selected/shortlist copies share one read
    assert.ok(seen.every(u => u.startsWith(`https://${host}/changes/42/`)));
    const c = input.selected_articles[0];
    assert.equal(c.main_article_score_eligible, false);
    assert.equal(c.source_gap_risk, true);
    assert.equal(c.article_source_reading.status, 'read');
    const capsules = buildArticleCapsuleReport('2026-10-12', input);
    const doc = capsules.selected_capsules[0].article_source_reading.documents[0];
    assert.equal(doc.url, url);
    assert.equal(doc.revision, revision);
    assert.equal(doc.truncated, false);
    assert.match(doc.text, /-handle fence;\n\+handle<platform> fence;/);
    assert.match(doc.text, /"status": "NEW"/);
    assert.doesNotMatch(doc.text, /PolyGerrit/);
    assert.ok(capsules.selected_capsules[0].allowed_claim_evidence.some(e => e.evidence_id === doc.evidence_id));
    assert.deepEqual(capsules.shortlisted_capsules[0].article_source_reading, c.article_source_reading);
    const editor = { sections: [{ source_candidate_url: url, public_article: { headline: 'Handles' } }] };
    assert.deepEqual(sourceReviewInput(editor, capsules)[0].source_documents, [doc]);
    const fact = await reviewArticleSources(editor, capsules, { article_quality: [{ section_index: 0, publishable: false }] },
      async () => ({ article_quality: [{ section_index: 0, publishable: true, reason: 'Read patch',
        briefing_checks: Object.fromEntries(['scope_and_behavior', 'public_verification', 'release_limitations', 'effect_boundaries']
          .map(key => [key, { applicable: false, satisfied: false, evidence: '', reason: 'Synthetic design review' }])),
        source_review: { core_change: 'Typed handles', article_explanation: 'Typed handles', material_omissions: [], unaddressed_source_conflicts: [] } }] }));
    assert.equal(fact.article_quality[0].publishable, false); // fetching never overrides a failed primary verdict
  });
}

test('a patch beyond the HTML excerpt limit retains its final condition in bounded documents', async () => {
  const { input, fetchImpl } = setup();
  const longPatch = patch + ' context\n'.repeat(3000) + '+if (visible && supportsMute) mute(); else block();\n';
  await readArticleSources(input, { fetchImpl: (url, init) => url.endsWith('/patch')
    ? response(Buffer.from(longPatch).toString('base64')) : fetchImpl(url, init) });
  const docs = input.selected_articles[0].article_source_reading.documents;
  assert.ok(docs.length > 1);
  assert.ok(docs.every(d => d.text.length <= 16000 && !d.truncated && d.parts === docs.length));
  assert.ok(docs.map(d => d.text).join('').endsWith(longPatch));
  assert.equal(new Set(docs.map(d => d.evidence_id)).size, docs.length);
  const capsules = buildArticleCapsuleReport('2026-10-12', input);
  assert.deepEqual(sourceReviewInput({ sections: [{ source_candidate_url: input.selected_articles[0].url }] }, capsules)[0].source_documents, docs);
});

for (const [name, mutate, error] of [
  ['wrong change', d => { d._number = 43; }, 'gerrit_change_identity_mismatch'],
  ['wrong project', d => { d.project = 'other/project'; }, 'gerrit_change_identity_mismatch'],
  ['revision drift', d => { d.current_revision = otherRevision; }, 'gerrit_revision_mismatch']
]) {
  test(`${name} cannot bind another patch to the collected candidate`, async () => {
    const { input, detail, fetchImpl, seen } = setup();
    mutate(detail);
    await readArticleSources(input, { fetchImpl });
    assert.equal(seen.length, 1);
    assert.deepEqual(input.selected_articles[0].article_source_reading, { status: 'unavailable', error, documents: [] });
  });
}

for (const [name, body, status, error, mutate] of [
  ['HTTP failure', '', 404, 'gerrit_patch:http_404'],
  ['HTML shell', shell, 200, 'invalid_gerrit_patch_encoding'],
  ['base64 shell', Buffer.from(shell).toString('base64'), 200, 'invalid_gerrit_patch_content'],
  ['wrong patch revision', Buffer.from(patch.replace(revision, otherRevision)).toString('base64'), 200, 'invalid_gerrit_patch_content'],
  ['commit message beyond the document budget', Buffer.from(patch.replace('Keep the ownership condition.', 'x'.repeat(64000))).toString('base64'), 200, 'gerrit_source_exceeds_document_budget', d => { d.revisions[revision].commit.message = 'x'.repeat(64000); }],
  ['network byte budget', 'x'.repeat(800 * 1024), 200, 'gerrit_patch:truncated_at_byte_limit']
]) {
  test(`${name} stays unavailable without an HTML or summary fallback`, async () => {
    const { input, detail, fetchImpl } = setup();
    if (mutate) mutate(detail);
    await readArticleSources(input, { fetchImpl: (url, init) => url.endsWith('/patch') ? response(body, status) : fetchImpl(url, init) });
    const c = input.selected_articles[0];
    assert.deepEqual(c.article_source_reading, { status: 'unavailable', error, documents: [] });
    assert.deepEqual(c.source_extraction.evidence_blocks, []);
    assert.equal(c.source_gap_risk, true);
  });
}

function omittedDiffText(detail, revisionKey, patchLength) {
  const metadata = {
    change_number: 42, project: detail.project, branch: 'main', status: 'NEW',
    created: '2026-10-07 12:00:00.000000000', submitted: '', revision: revisionKey,
    files: ['camera/test.cc']
  };
  const message = detail.revisions[revisionKey].commit.message;
  return 'Official Gerrit metadata (UTC timestamps):\n' + JSON.stringify(metadata, null, 2) +
    '\n\nRevision commit message (diff omitted):\n' + message +
    `\nDiff omitted: the complete patch (${patchLength} chars) exceeds the 64000-char document budget. ` +
    'Only the commit message and file list above are source evidence; do not infer code behavior from omitted diff lines.\n';
}

test('large changes include whole implementation and test diffs without attesting to a complete patch', async () => {
  const { input, detail, fetchImpl } = setup();
  const files = ['camera/Session.kt', 'camera/SessionTest.kt', 'camera/Big.kt'];
  detail.revisions[revision].files = Object.fromEntries(files.map(f => [f, {}]));
  const body = patch.split('diff --git')[0] + files.map((f, i) =>
    'diff --git a/' + f + ' b/' + f + '\n@@ -1 +1 @@\n-old\n+' + (i === 2 ? 'x'.repeat(70000) : 'new') + '\n').join('');
  await readArticleSources(input, { fetchImpl: (url, init) => url.endsWith('/patch')
    ? response(Buffer.from(body).toString('base64')) : fetchImpl(url, init) });
  const [doc] = input.selected_articles[0].article_source_reading.documents;
  assert.deepEqual(doc.selected_diff_files, files.slice(0, 2));
  assert.equal(doc.diff_omitted, true);
  assert.match(doc.text, /SessionTest.kt\n@@ -1 \+1 @@\n-old\n\+new/);
  assert.doesNotMatch(doc.text, /diff --git a\/camera\/Big/);
});

for (const [name, message] of [
  ['plain', 'Type platform handles\n\nKeep the ownership condition.\n'],
  ['a line starting with diff --git', 'Type platform handles\n\ndiff --git a/quoted b/quoted\nKeep the ownership condition.\n']
]) {
  test(`a patch beyond the document budget keeps the whole commit message (${name}) and file list but no diff lines`, async () => {
    const { input, detail, fetchImpl } = setup();
    detail.revisions[revision].commit.message = message;
    const bigPatch = patch + '+added line\n'.repeat(8000);
    await readArticleSources(input, { fetchImpl: (url, init) => url.endsWith('/patch')
      ? response(Buffer.from(bigPatch).toString('base64')) : fetchImpl(url, init) });
    const c = input.selected_articles[0];
    assert.equal(c.article_source_reading.status, 'read');
    const docs = c.article_source_reading.documents;
    const text = docs.map(d => d.text).join('');
    assert.equal(text, omittedDiffText(detail, revision, bigPatch.length));
    assert.ok(docs.every(d => d.revision === revision && d.truncated === false && d.diff_omitted === true));
  });
}

for (const [name, mutate] of [
  ['missing', d => { delete d.revisions[revision].commit; }],
  ['non-string', d => { d.revisions[revision].commit = { message: 7 }; }],
  ['empty', d => { d.revisions[revision].commit = { message: '  ' }; }]
]) {
  test(`an over-budget patch with a ${name} commit message in the detail stays unavailable`, async () => {
    const { input, detail, fetchImpl } = setup();
    mutate(detail);
    await readArticleSources(input, { fetchImpl: (url, init) => url.endsWith('/patch')
      ? response(Buffer.from(patch + '+added line\n'.repeat(8000)).toString('base64')) : fetchImpl(url, init) });
    assert.deepEqual(input.selected_articles[0].article_source_reading,
      { status: 'unavailable', error: 'gerrit_source_exceeds_document_budget', documents: [] });
  });
}

test('cache does not attach a successful revision read to a conflicting shortlist revision', async () => {
  const { input, fetchImpl } = setup();
  input.shortlisted_candidates[0].gerrit_commit_sha = otherRevision;
  await readArticleSources(input, { fetchImpl });
  assert.equal(input.selected_articles[0].article_source_reading.status, 'read');
  assert.equal(input.shortlisted_candidates[0].article_source_reading.error, 'gerrit_revision_mismatch');
});

test('PolyGerrit shell at an unsupported host is not source evidence', async () => {
  const input = { selected_articles: [{ url: 'https://review.example.com/c/project/+/42' }] };
  await readArticleSources(input, { fetchImpl: async () => response(shell) });
  assert.deepEqual(input.selected_articles[0].article_source_reading, { status: 'unavailable', error: 'polygerrit_shell', documents: [] });
});

test('Gerrit API redirects remain restricted to the original origin', async () => {
  const { input } = setup();
  let calls = 0;
  await readArticleSources(input, { fetchImpl: async () => {
    calls++;
    return { status: 302, headers: new Headers({ location: 'https://other.example/patch' }) };
  } });
  assert.equal(calls, 1);
  assert.match(input.selected_articles[0].article_source_reading.error, /unsupported_source_redirect/);
});

test('a failed reread removes stale patch evidence but preserves independent extraction evidence', async () => {
  const { input, fetchImpl } = setup();
  input.selected_articles[0].source_extraction = { evidence_blocks: [{ evidence_id: 'independent', text: 'Collected metadata' }] };
  await readArticleSources(input, { fetchImpl });
  const first = input.selected_articles[0].article_source_reading.documents;
  await readArticleSources(input, { fetchImpl });
  assert.deepEqual(input.selected_articles[0].article_source_reading.documents, first);
  assert.equal(input.selected_articles[0].source_extraction.evidence_blocks.length, 2);
  await readArticleSources(input, { fetchImpl: async () => response(shell) });
  assert.equal(input.selected_articles[0].article_source_reading.status, 'unavailable');
  assert.deepEqual(input.selected_articles[0].source_extraction.evidence_blocks.map(b => b.evidence_id), ['independent']);
});

test('unsupported Gerrit paths and malformed project escapes do not fetch HTML', async () => {
  const input = { selected_articles: ['/q/camera', '/c/%ZZ/+/42', '/c/project/+/42/2'].map(p => ({ url: 'https://android-review.googlesource.com' + p })) };
  await readArticleSources(input, { fetchImpl: async () => { throw Error('must not fetch'); } });
  assert.ok(input.selected_articles.every(c => c.article_source_reading.error === 'unsupported_gerrit_change_url'));
});

test('seeded Gerrit changes pinned to a revision read the patch and keep seed provenance', async () => {
  // seed로 들어왔거나 seed와 병합된 변경도 같은 리비전의 patch를 읽는다. 막으면 diff 없이 기사가 쓰인다.
  const { input, seen, fetchImpl } = setup();
  const seedFields = { manual_seed: true, seed_ids: ['seed-01'], source_extraction_ref: 'seed-evidence-pack.json#/packs/0',
    compact_evidence: { primary_facts: ['Reviewed seed'] } };
  for (const candidate of [...input.selected_articles, ...input.shortlisted_candidates]) Object.assign(candidate, seedFields);
  await readArticleSources(input, { fetchImpl });
  assert.equal(seen.length, 2);
  const c = input.selected_articles[0];
  assert.equal(c.article_source_reading.status, 'read');
  assert.deepEqual(c.compact_evidence, seedFields.compact_evidence);
  assert.equal(c.source_extraction_ref, seedFields.source_extraction_ref);

  // 리비전이 고정되지 않은 seed는 여전히 다시 읽지 않는다.
  const unpinned = setup();
  for (const candidate of [...unpinned.input.selected_articles, ...unpinned.input.shortlisted_candidates]) {
    Object.assign(candidate, seedFields, { gerrit_commit_sha: '' });
  }
  await readArticleSources(unpinned.input, { fetchImpl: async () => { throw Error('must not fetch'); } });
  assert.equal(unpinned.input.selected_articles[0].article_source_reading, undefined);
});
