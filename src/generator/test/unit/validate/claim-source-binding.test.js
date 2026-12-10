const assert = require('node:assert/strict');
const test = require('node:test');

const {
  buildAllowedClaimEvidence,
  bindReleaseExcerptNotes,
  buildEvidenceIndex,
  normalizeSeedPackStatus,
  stableLinkedEvidenceItemId,
  stableSourceExtractionItemId,
  validateArticleClaims
} = require('../../../quality/claim-source-binding');
const { readJsonFixture } = require('../../../../shared/test/helpers/fixture-loader');

test('release reading notes bind only cited excerpts from the selected dated release', () => {
  const url = 'https://example.com/releases#1.0';
  const row = { text: 'New Camera API.', source_text: 'New Camera API.', evidence_id: 'row-one' };
  const source = { url, source_extraction: {
    source_type: 'release_note', mode: 'versioned_release_row', source: { url },
    release: { version: '1.0', date: '2026-05-06', sections: [{ items: [row] }] },
    extraction_quality: { used_versioned_release_row_extractor: true, used_fallback: false }
  } };
  const draft = { sources: [{ url }], source_verification_notes: ['연결된 이슈 내용은 미확인.'],
    claims: [{ claim_type: 'fact', source_urls: [url], evidence_ids: ['row-one', 'unknown'] }] };
  const notes = bindReleaseExcerptNotes(draft, source);
  assert.ok(notes.includes('Evidence ID: row-one'));
  assert.ok(notes.includes('Source URL: ' + url));
  assert.ok(!notes.includes('Evidence ID: unknown'));
  assert.deepEqual(bindReleaseExcerptNotes({ ...draft, source_verification_notes: notes }, source), notes);
  assert.deepEqual(bindReleaseExcerptNotes({ ...draft, sources: [{ url: url + '1' }] }, source), draft.source_verification_notes);
});

function section(overrides = {}) {
  return {
    headline: 'CameraX 1.6.1 release',
    confirmed_facts: ['CameraX 1.6.1 release date: 2026-05-06.'],
    evidence_summary: 'Version: CameraX 1.6.1; release date: 2026-05-06; API/component: CameraX.',
    article_sections: {
      verified_facts: ['CameraX 1.6.1 release date: 2026-05-06.'],
      background_context: 'CameraX sits above camera2.',
      hal_driver_impact: 'Treat this as framework-adjacent compatibility evidence.',
      action_items: ['Run Camera ITS checks.'],
      team_share_points: 'Use as a compatibility watch item.'
    },
    sources: [{
      title: 'CameraX release notes',
      url: 'https://developer.android.com/jetpack/androidx/releases/camera#1.6.1'
    }],
    ...overrides
  };
}

test('AI development tool claims bind with the canonical native workflow enum while invalid enums stay blocked', () => {
  const url = 'https://example.com/coding-tool';
  const fact = 'The sample coding tool exposes an adjustable effort setting for code review.';
  const cand = { url, title: 'Coding tool update', source_extraction: {
    evidence_blocks: [{ text: fact, links: [{ url }] }]
  } };
  const evidence = buildAllowedClaimEvidence(cand).find(item => item.text.includes(fact));
  const base = { sources: [{ url }], article_sections: { verified_facts: [fact] }, claims: [{
    claim_id: 'coding-claim', text: fact, claim_type: 'fact', evidence_ids: [evidence.evidence_id],
    source_urls: [url], impact_level: 'native_tooling_workflow', overclaim_risk: 'low'
  }] };
  const result = validateArticleClaims({ candidate: cand, section: base, strict: true });
  assert.equal(result.claim_results[0].bound, true);
  assert.equal(result.status, 'available');
  const invalid = structuredClone(base);
  invalid.claims[0].impact_level = 'invented_tooling_layer';
  const rejected = validateArticleClaims({ candidate: cand, section: invalid, strict: true });
  assert.equal(rejected.status, 'needs_fix');
});

test('framework evidence advertises its claim boundary while direct HAL misclassification stays blocking', () => {
  const url = 'https://example.com/camera-change';
  const fact = 'CameraService keeps a visible client connected when camera mute is supported.';
  const cand = {
    url, title: 'CameraService privacy policy', relevance_bucket: 'direct_aosp_camera',
    impact_claim_level: 'direct_hal_contract',
    source_extraction: { evidence_blocks: [{ text: fact, links: [{ url }] }] }
  };
  const evidence = buildAllowedClaimEvidence(cand).find(item => item.text.includes(fact));
  assert.ok(evidence);
  assert.equal(evidence.supports_direct_hal_contract, false);
  const claim = {
    claim_id: 'privacy-claim', text: fact, claim_type: 'fact',
    evidence_ids: [evidence.evidence_id], source_urls: [url], overclaim_risk: 'low'
  };
  for (const impact of ['camera_framework_behavior', 'direct_hal_contract']) {
    const result = validateArticleClaims({
      candidate: cand, strict: true,
      section: { sources: [{ url }], article_sections: { verified_facts: [fact] },
        claims: [{ ...claim, impact_level: impact }] }
    });
    assert.equal(result.claim_results[0].issues.some(issue =>
      issue.reason_code === 'direct_hal_claim_without_direct_evidence'), impact === 'direct_hal_contract');
    if (impact === 'camera_framework_behavior') assert.equal(result.claim_results[0].bound, true);
  }
  const directFact = 'The Camera HAL API contract changes the stream configuration requirements.';
  const direct = buildAllowedClaimEvidence({
    url, source_extraction: { evidence_blocks: [{ text: directFact, links: [{ url }] }] }
  }).find(item => item.text.includes(directFact));
  assert.equal(direct.supports_direct_hal_contract, true);
});

test('revision-pinned CameraX quirk evidence cannot alone support a normative HAL contract classification', () => {
  const url = 'https://android-review.googlesource.com/c/platform/frameworks/support/+/123';
  const halUrl = 'https://example.com/hardware/ICameraDeviceSession.aidl';
  const revision = 'a'.repeat(40);
  const implementation = 'camera/camera-test/src/main/java/androidx/camera/test/quirk/ExampleQuirk.kt';
  const testPath = 'camera/camera-test/src/test/java/androidx/camera/test/quirk/ExampleQuirkTest.kt';
  const symptom = 'The author observed a vendor HAL hang during the camera request.';
  const primaryId = 'source-body:quirk';
  const metadata = { change_number: 123, project: 'platform/frameworks/support', status: 'MERGED',
    revision, files: [implementation, testPath] };
  const primary = { url, evidence_id: primaryId, revision, truncated: false, part: 1, parts: 1,
    text: `Official Gerrit metadata (UTC timestamps):\n${JSON.stringify(metadata, null, 2)}\n\nComplete revision patch (commit message and diff):\nFrom ${revision} synthetic\n${symptom}\n` +
      metadata.files.map(file => `diff --git a/${file} b/${file}\n+Synthetic change\n`).join('') };
  const candidate = { url, gerrit_commit_sha: revision, summary: symptom,
    article_source_reading: { status: 'read', documents: [primary] },
    source_extraction: { evidence_blocks: [primary] },
    linked_evidence: [
      { evidence_id: 'independent:mention', url: halUrl, fetch_status: 'resolved', source_text: 'See ICameraDeviceSession.aidl for the vendor HAL.' },
      { evidence_id: 'independent:normative', url: halUrl, fetch_status: 'resolved',
        source_text: 'The Camera HAL API contract requires a stream status response to configuration requests.' }
    ] };
  const flags = Object.fromEntries(buildAllowedClaimEvidence(candidate).map(item => [item.evidence_id, item.supports_direct_hal_contract]));
  assert.equal(flags[primaryId], false);
  assert.equal(flags['independent:mention'], false);
  assert.equal(flags['independent:normative'], true);
  assert.ok(Object.entries(flags).some(([id, supported]) => id.includes('source-summary') && supported === false));

  const verify = ({ impact = 'direct_hal_contract', evidenceIds = [primaryId], sourceUrls = [url], fact = symptom } = {}) =>
    validateArticleClaims({
      candidate, strict: true,
      section: {
        sources: [{ url }], article_sections: { verified_facts: [fact] },
        claims: [{ claim_id: 'synthetic-fact', claim_type: 'fact', text: fact, impact_level: impact,
          evidence_ids: evidenceIds, source_urls: sourceUrls }]
      }
    }).claim_results[0];
  assert.ok(verify().issues.some(issue => issue.reason_code === 'direct_hal_claim_without_direct_evidence' &&
    issue.claim_id === 'synthetic-fact' && issue.field === 'impact_level'));
  assert.equal(verify({ impact: 'app_api_or_framework_adjacent' }).bound, true);
  assert.ok(verify({ evidenceIds: [primaryId, 'independent:mention'], sourceUrls: [url, halUrl] }).issues.some(issue =>
    issue.reason_code === 'direct_hal_claim_without_direct_evidence'));
  assert.equal(verify({
    evidenceIds: ['independent:normative'], sourceUrls: [halUrl],
    fact: candidate.linked_evidence[1].source_text
  }).bound, true);

  for (const changed of [
    { ...primary, text: primary.text.replace('diff --git a/' + implementation, 'diff --git a/elsewhere') },
    { ...primary, truncated: true },
    { ...primary, parts: 2 }
  ]) {
    const outsideScope = { ...candidate, article_source_reading: { status: 'read', documents: [changed] } };
    assert.equal(buildAllowedClaimEvidence(outsideScope).find(item => item.evidence_id === primaryId).supports_direct_hal_contract, true);
  }
});

function candidate(overrides = {}) {
  return {
    title: 'CameraX release notes',
    url: 'https://developer.android.com/jetpack/androidx/releases/camera#1.6.1',
    source_candidate_hash: 'candidate-hash',
    evidence_pack_ids: ['seed-camerax-pack'],
    primary_evidence_ids: ['seed-camerax-primary-01'],
    linked_evidence_ids: ['seed-camerax-linked-01'],
    compact_evidence: {
      primary_facts: ['CameraX 1.6.1 release date: 2026-05-06.'],
      linked_context: ['CameraX remains an app-facing AndroidX library.'],
      do_not_claim: ['Do not claim direct Camera HAL API changes.'],
      evidence_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1']
    },
    ...overrides
  };
}

function seedEvidencePack(packs = []) {
  return {
    schema_version: 1,
    report_type: 'seed_evidence_pack',
    packs
  };
}

function seedPack({
  packId = 'seed-camerax-pack',
  seedId = 'seed-camerax',
  sourceId = '',
  url = 'https://developer.android.com/jetpack/androidx/releases/camera#1.6.1',
  evidenceId = 'seed-camerax-primary-01',
  linkedEvidenceId = '',
  linkedStatus,
  title = 'CameraX 1.6.1 release',
  fact = 'CameraX 1.6.1 release date: 2026-05-06.',
  linkedFact = 'CameraX linked context remains app-facing.',
  publishedAt = '2026-05-06',
  doNotClaim = []
} = {}) {
  const linkedEvidence = linkedEvidenceId
    ? [{
        evidence_id: linkedEvidenceId,
        url,
        title,
        ...(linkedStatus ? { fetch_status: linkedStatus } : {}),
        source_backed_items: [linkedFact]
      }]
    : [];
  return {
    evidence_pack_id: packId,
    seed_id: seedId,
    source_id: sourceId,
    seed_url: url,
    final_url: url,
    title,
    primary_evidence: [{
      evidence_id: evidenceId,
      url,
      title,
      published_at: publishedAt,
      source_backed_items: [fact]
    }],
    linked_evidence: linkedEvidence,
    do_not_claim: doNotClaim
  };
}

test('source extraction item id remains stable when item order changes', () => {
  const first = stableSourceExtractionItemId(
    { source_candidate_hash: 'hash-a' },
    'release-bug-fixes',
    'Fixed CameraX ListenableFuture compile error.'
  );
  const second = stableSourceExtractionItemId(
    { source_candidate_hash: 'hash-a' },
    'release-bug-fixes',
    'Fixed CameraX ListenableFuture compile error.'
  );
  assert.equal(first, second);
  // #629 후속: 슬러그(release-bug-fixes)는 verbatim 대신 짧은 해시로 임베드되어 반복 토큰을 없앤다.
  assert.match(first, /^sx:hash-a:[a-f0-9]{12}:[a-f0-9]{16}$/);
});

test('#629: two different sections of the same candidate keep DISTINCT ids after slug-hashing', () => {
  const cand = { source_candidate_hash: 'hash-a' };
  const itemText = 'Bug fixes.';
  const a = stableSourceExtractionItemId(cand, 'release-1-6-1-bug-fixes', itemText);
  const b = stableSourceExtractionItemId(cand, 'release-1-7-0-bug-fixes', itemText);
  // 같은 후보·같은 아이템 텍스트라도 섹션 슬러그가 다르면 id가 달라야 한다(병합 방지).
  assert.notEqual(a, b);
});

test('#629: evidence id is shortened — 64-hex URL hash sliced to 16, verbose repeated-token slug hashed to 8', () => {
  const longHash = 'a1b2c3d4e5f60718293a4b5c6d7e8f90112233445566778899aabbccddeeff00';
  const verboseSlug = 'release-camerax-1-6-1-may-06-2026-camerax-androidx-camera-bug-fixes-bug-fixes';
  const id = stableSourceExtractionItemId(
    { source_candidate_hash: longHash },
    verboseSlug,
    'Fixed a device-specific stream crash.'
  );
  assert.match(id, /^sx:[a-f0-9]{16}:[a-f0-9]{12}:[a-f0-9]{16}$/);
  assert.ok(id.length <= 55, `evidence id should be short, got ${id.length}: ${id}`);
  // 반복 루프 트리거였던 verbatim 슬러그가 id에 남으면 안 된다.
  assert.equal(id.includes('bug-fixes'), false);
  assert.ok(id.startsWith(`sx:${longHash.slice(0, 16)}:`));

  const linked = stableLinkedEvidenceItemId(
    { source_candidate_hash: longHash },
    { fetch_status: 'skipped', url: 'https://example.com/x', title: 'note' }
  );
  assert.match(linked, /^le:[a-f0-9]{16}:skipped:[a-f0-9]{16}:[a-f0-9]{16}$/);
});

test('#629: shortened evidence ids still bind — capsule ids are short and resolve in a freshly built index', () => {
  const cand = {
    source_candidate_hash: 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210',
    url: 'https://lore.kernel.org/linux-media/atomisp-fix',
    summary: 'atomisp CSI2 bridge memory leak fix.',
    source_extraction: {
      evidence_blocks: [
        { text: 'atomisp_csi2_bridge_parse_firmware leaks the async notifier on error paths.' }
      ]
    }
  };
  const sec = {
    headline: 'atomisp CSI2 bridge fix',
    sources: [{ title: 'lore', url: 'https://lore.kernel.org/linux-media/atomisp-fix' }]
  };
  const allowed = buildAllowedClaimEvidence(cand, sec);
  const index = buildEvidenceIndex(cand, sec);
  assert.ok(allowed.length > 0);
  for (const item of allowed) {
    assert.ok(item.evidence_id.length <= 60, `capsule evidence id should be short: ${item.evidence_id}`);
    // capsule이 LLM에 보여준 id를, 검증 시점에 새로 만든 index가 동일 문자열로 해석할 수 있어야 한다.
    assert.ok(index.byId.has(item.evidence_id), `capsule id must resolve in the binding index: ${item.evidence_id}`);
  }
});

test('#629: a claim citing a shortened synthetic source-extraction id binds end-to-end (status=bound)', () => {
  const url = 'https://lore.kernel.org/linux-media/atomisp-fix';
  const factText = 'atomisp_csi2_bridge_parse_firmware leaks the async notifier on error paths.';
  const cand = {
    title: 'atomisp CSI2 bridge fix',
    url,
    source_candidate_hash: 'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210',
    source_extraction: { evidence_blocks: [{ text: factText, url }] }
  };
  const sec = { headline: 'atomisp CSI2 bridge fix', sources: [{ title: 'lore', url }] };
  const sxId = buildAllowedClaimEvidence(cand, sec)
    .map(item => item.evidence_id)
    .find(id => id.startsWith('sx:'));
  assert.ok(sxId, 'capsule should expose a shortened sx: id');

  // capsule이 노출한 축약 id를 그대로 인용한 fact claim이 검증 인덱스에서 실제로 bound 되어야 한다
  // (byId.has 존재 확인이 아니라 end-to-end 바인딩).
  const result = validateArticleClaims({
    section: {
      ...sec,
      claims: [{
        claim_id: 'claim-1',
        text: factText,
        claim_type: 'fact',
        evidence_ids: [sxId],
        source_urls: [url],
        impact_level: 'app_api_or_framework_adjacent',
        overclaim_risk: 'low'
      }]
    },
    candidate: cand,
    strict: true
  });
  assert.equal(result.claim_results[0].status, 'bound');
});

test('source extraction item id distinguishes different Korean-only evidence text', () => {
  // Pure Korean evidence (no distinguishing Latin). Under old NFKD + 가-힣 filter both texts
  // normalized to the same empty residue and hashed to an identical id, colliding distinct
  // evidence items. NFC preserves the Korean so the ids stay apart. (Fails on old NFKD.)
  const first = stableSourceExtractionItemId(
    { source_candidate_hash: 'hash-a' },
    'evidence_blocks',
    '카메라 버퍼 관리 동작이 변경되었습니다.'
  );
  const second = stableSourceExtractionItemId(
    { source_candidate_hash: 'hash-a' },
    'evidence_blocks',
    '카메라 스트림 구성 동작이 변경되었습니다.'
  );
  assert.notEqual(first, second);
});

test('allowed claim evidence exposes only validator-allowed item ids', () => {
  const sourceText = 'CameraX 1.6.1 fixes preview behavior for foldable window resizing.';
  const claimCandidate = candidate({
    summary: 'CameraX 1.6.1 release summary.',
    behavior_change: 'CameraX preview behavior changed.',
    evidence_pack_ids: ['seed-camerax-pack'],
    primary_evidence_ids: ['seed-camerax-primary-01'],
    linked_evidence_ids: ['seed-camerax-linked-01'],
    evidence_ids: ['candidate-evidence-1'],
    source_extraction: {
      evidence_blocks: [{
        heading: 'CameraX 1.6.1',
        text: sourceText,
        links: [{ url: 'https://developer.android.com/jetpack/androidx/releases/camera#1.6.1' }]
      }]
    },
    linked_evidence: [{
      evidence_id: 'blocked-linked-1',
      fetch_status: 'failed',
      url: 'https://developer.android.com/jetpack/androidx/releases/camera#1.6.1',
      source_text: 'Failed linked context should not be exposed as allowed claim evidence.'
    }],
    unsupported_linked_evidence_ids: ['unsupported-linked-1'],
    unsupported_linked_evidence_urls: ['https://example.com/unsupported']
  });
  const seedPackData = seedEvidencePack([
    seedPack({ linkedEvidenceId: 'seed-camerax-linked-01', linkedStatus: 'allowed' })
  ]);

  const allowed = buildAllowedClaimEvidence(claimCandidate, section(), {
    seedEvidencePack: seedPackData
  });
  const allowedIds = allowed.map(item => item.evidence_id);
  const expectedIds = [...buildEvidenceIndex(claimCandidate, section(), {
    seedEvidencePack: seedPackData
  }).byId.values()]
    .filter(item => item.status === 'allowed' && item.provenance_only !== true)
    .map(item => item.id)
    .sort();

  assert.deepEqual([...allowedIds].sort(), expectedIds);
  assert.ok(allowedIds.includes('seed-camerax-primary-01'));
  assert.ok(allowedIds.includes('seed-camerax-linked-01'));
  assert.ok(allowedIds.includes('candidate-evidence-1'));
  assert.ok(allowedIds.includes(stableSourceExtractionItemId(claimCandidate, 'evidence_blocks', sourceText)));
  assert.ok(allowedIds.includes('candidate:candidate-hash:source-summary'));
  assert.equal(allowedIds.includes('seed-camerax-pack'), false);
  assert.equal(allowedIds.includes('blocked-linked-1'), false);
  assert.equal(allowedIds.includes('unsupported-linked-1'), false);
  assert.ok(allowed.every(item =>
    typeof item.evidence_id === 'string' &&
    typeof item.kind === 'string' &&
    Array.isArray(item.source_urls) &&
    typeof item.text === 'string'
  ));
});

test('pack fallback is migration-only and reports derived_evidence_mapping', () => {
  const result = validateArticleClaims({
    section: section({
      claims: [{
        claim_id: 'claim-1',
        text: 'CameraX 1.6.1 release date: 2026-05-06.',
        claim_type: 'fact',
        evidence_ids: ['seed-camerax-pack'],
        source_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1'],
        impact_level: 'app_api_or_framework_adjacent',
        overclaim_risk: 'low'
      }]
    }),
    candidate: candidate(),
    strict: true
  });
  assert.equal(result.claim_results[0].derived_evidence_mapping, true);
  assert.ok(result.claim_results[0].issues.some(item =>
    item.reason_code === 'derived_evidence_mapping' &&
    item.blocking === false
  ));
});

test('version mismatch prevents coverage even when text is similar', () => {
  const result = validateArticleClaims({
    section: section({
      claims: [{
        claim_id: 'claim-1',
        text: 'CameraX release date: 2026-05-06.',
        claim_type: 'fact',
        evidence_ids: ['seed-camerax-primary-01'],
        source_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1'],
        impact_level: 'app_api_or_framework_adjacent',
        overclaim_risk: 'low'
      }]
    }),
    candidate: candidate({
      compact_evidence: {
        primary_facts: ['CameraX release date: 2026-05-06.'],
        evidence_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1']
      }
    }),
    strict: true
  });
  assert.ok(result.uncovered_facts.some(item => item.reason_code === 'missing_matching_fact_claim'));
});

test('release-note fragment mismatch fails for anchor-specific evidence', () => {
  const result = validateArticleClaims({
    section: section({
      claims: [{
        claim_id: 'claim-1',
        text: 'CameraX 1.6.1 release date: 2026-05-06.',
        claim_type: 'fact',
        evidence_ids: ['seed-camerax-primary-01'],
        source_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.0'],
        impact_level: 'app_api_or_framework_adjacent',
        overclaim_risk: 'low'
      }]
    }),
    candidate: candidate(),
    strict: true
  });
  assert.ok(result.claim_results[0].issues.some(item => item.reason_code === 'source_url_fragment_mismatch'));
});

test('do_not_claim blocks direct HAL fact claims without direct evidence', () => {
  const result = validateArticleClaims({
    section: section({
      claims: [{
        claim_id: 'claim-1',
        text: 'CameraX 1.6.1 changes direct Camera HAL API behavior.',
        claim_type: 'fact',
        evidence_ids: ['seed-camerax-primary-01'],
        source_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1'],
        impact_level: 'direct_hal_contract',
        overclaim_risk: 'high'
      }]
    }),
    candidate: candidate(),
    strict: true
  });
  const reasons = result.claim_results[0].issues.map(item => item.reason_code);
  assert.ok(reasons.includes('do_not_claim_violation'));
  assert.ok(reasons.includes('direct_hal_claim_without_direct_evidence'));
});

test('stale candidate impact_claim_level does not satisfy direct HAL claim evidence', () => {
  const result = validateArticleClaims({
    section: section({
      headline: 'Google AI Studio native Android tooling update',
      article_sections: {
        ...section().article_sections,
        hal_driver_impact: 'No direct HAL runtime impact is confirmed; treat this as Android app tooling context.'
      },
      claims: [{
        claim_id: 'claim-1',
        text: 'Google AI Studio changes Camera HAL runtime behavior.',
        claim_type: 'fact',
        evidence_ids: ['ai-studio-primary-01'],
        source_urls: ['https://developers.googleblog.com/ai-studio-native-android-apps'],
        impact_level: 'direct_hal_contract',
        overclaim_risk: 'high'
      }]
    }),
    candidate: candidate({
      title: 'Google AI Studio native Android app generation',
      url: 'https://developers.googleblog.com/ai-studio-native-android-apps',
      relevance_bucket: 'cpp_ai_tooling_fallback',
      impact_claim_level: 'direct_hal_change',
      primary_evidence_ids: ['ai-studio-primary-01'],
      compact_evidence: {
        primary_facts: ['Google AI Studio can generate native Android apps from a prompt.'],
        linked_context: ['Generated apps can use Android APIs such as Camera, GPS, and Bluetooth.'],
        do_not_claim: [],
        evidence_urls: ['https://developers.googleblog.com/ai-studio-native-android-apps']
      }
    }),
    strict: true
  });
  const reasons = result.claim_results[0].issues.map(item => item.reason_code);
  assert.ok(reasons.includes('direct_hal_claim_without_direct_evidence'));
  assert.ok(reasons.includes('do_not_claim_violation'));
});

test('article_sections.do_not_claim blocks direct HAL fact claims', () => {
  const result = validateArticleClaims({
    section: section({
      article_sections: {
        ...section().article_sections,
        do_not_claim: ['Do not claim direct Camera HAL API changes from this source.']
      },
      claims: [{
        claim_id: 'claim-1',
        text: 'CameraX 1.6.1 changes direct Camera HAL API behavior.',
        claim_type: 'fact',
        evidence_ids: ['seed-camerax-primary-01'],
        source_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1'],
        impact_level: 'direct_hal_contract',
        overclaim_risk: 'high'
      }]
    }),
    candidate: candidate({
      compact_evidence: {
        primary_facts: ['CameraX 1.6.1 release date: 2026-05-06.'],
        linked_context: ['CameraX remains an app-facing AndroidX library.'],
        do_not_claim: [],
        evidence_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1']
      }
    }),
    strict: true
  });
  const reasons = result.claim_results[0].issues.map(item => item.reason_code);
  assert.ok(reasons.includes('do_not_claim_violation'));
});

test('article_sections.known_limitations blocks direct runtime overclaim when limitation says no direct evidence', () => {
  const result = validateArticleClaims({
    section: section({
      article_sections: {
        ...section().article_sections,
        known_limitations: ['No direct HAL API evidence is stated by the source.']
      },
      claims: [{
        claim_id: 'claim-1',
        text: 'CameraX 1.6.1 changes direct Camera HAL API behavior.',
        claim_type: 'fact',
        evidence_ids: ['seed-camerax-primary-01'],
        source_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1'],
        impact_level: 'direct_hal_contract',
        overclaim_risk: 'high'
      }]
    }),
    candidate: candidate({
      compact_evidence: {
        primary_facts: ['CameraX 1.6.1 release date: 2026-05-06.'],
        linked_context: ['CameraX remains an app-facing AndroidX library.'],
        do_not_claim: [],
        evidence_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1']
      }
    }),
    strict: true
  });
  const reasons = result.claim_results[0].issues.map(item => item.reason_code);
  assert.ok(reasons.includes('do_not_claim_violation'));
});

test('article_sections.watch_items does not become a do_not_claim guardrail', () => {
  const result = validateArticleClaims({
    section: section({
      article_sections: {
        ...section().article_sections,
        watch_items: ['Watch direct HAL API evidence in future releases.']
      },
      claims: [{
        claim_id: 'claim-1',
        text: 'CameraX 1.6.1 changes direct Camera HAL API behavior.',
        claim_type: 'fact',
        evidence_ids: ['seed-camerax-primary-01'],
        source_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1'],
        impact_level: 'direct_hal_contract',
        overclaim_risk: 'high'
      }]
    }),
    candidate: candidate({
      compact_evidence: {
        primary_facts: ['CameraX 1.6.1 release date: 2026-05-06.'],
        linked_context: ['CameraX remains an app-facing AndroidX library.'],
        do_not_claim: [],
        evidence_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1']
      }
    }),
    strict: true
  });
  const reasons = result.claim_results[0].issues.map(item => item.reason_code);
  assert.ok(reasons.includes('direct_hal_claim_without_direct_evidence'));
  assert.equal(reasons.includes('do_not_claim_violation'), false);
});

test('non-allowed linked evidence status ids fail fact claims', () => {
  for (const [field, evidenceId] of [
    ['failed_linked_evidence_ids', 'linked-failed-1'],
    ['skipped_linked_evidence_ids', 'linked-skipped-1'],
    ['unsupported_linked_evidence_ids', 'linked-unsupported-1']
  ]) {
    const result = validateArticleClaims({
      section: section({
        claims: [{
          claim_id: `claim-${evidenceId}`,
          text: 'CameraX 1.6.1 release date: 2026-05-06.',
          claim_type: 'fact',
          evidence_ids: [evidenceId],
          source_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1'],
          impact_level: 'app_api_or_framework_adjacent',
          overclaim_risk: 'low'
        }]
      }),
      candidate: candidate({
        [field]: [evidenceId],
        [`${field.replace(/_ids$/, '')}_urls`]: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1']
      }),
      strict: true
    });
    const issue = result.claim_results[0].issues.find(item => item.reason_code === 'blocked_or_failed_evidence_id');
    assert.ok(issue, field);
    assert.equal(issue.blocking, true);
  }
});

test('linked evidence fallback id is stable across item reordering', () => {
  const linkedItem = {
    fetch_status: 'skipped',
    url: 'https://example.com/linked/context',
    source_text: 'Linked evidence resolve skipped: policy_disabled.'
  };
  const first = stableLinkedEvidenceItemId(candidate(), linkedItem);
  const second = stableLinkedEvidenceItemId(candidate({
    source_aware_linked_evidence: [
      { fetch_status: 'resolved', url: 'https://example.com/other', source_text: 'Other evidence.' },
      linkedItem
    ]
  }), linkedItem);
  assert.equal(first, second);
  assert.match(first, /^le:candidate-hash:skipped:[a-f0-9]{16}:[a-f0-9]{16}$/);
});

test('claim source URL must match the referenced evidence item URL', () => {
  const result = validateArticleClaims({
    section: section({
      claims: [{
        claim_id: 'claim-1',
        text: 'CameraX 1.6.1 linked context is app-facing AndroidX evidence.',
        claim_type: 'fact',
        evidence_ids: ['linked-a'],
        source_urls: ['https://example.com/linked-b'],
        impact_level: 'app_api_or_framework_adjacent',
        overclaim_risk: 'low'
      }]
    }),
    candidate: candidate({
      url: 'https://example.com/candidate',
      linked_evidence_ids: ['linked-a', 'linked-b'],
      compact_evidence: {
        linked_context: ['CameraX 1.6.1 linked context is app-facing AndroidX evidence.']
      },
      source_aware_linked_evidence: [
        {
          evidence_id: 'linked-a',
          fetch_status: 'resolved',
          url: 'https://example.com/linked-a',
          source_text: 'CameraX 1.6.1 linked context is app-facing AndroidX evidence.'
        },
        {
          evidence_id: 'linked-b',
          fetch_status: 'resolved',
          url: 'https://example.com/linked-b',
          source_text: 'CameraX 1.6.1 alternate evidence.'
        }
      ]
    }),
    strict: true
  });
  assert.ok(result.claim_results[0].issues.some(item => item.reason_code === 'evidence_source_url_mismatch'));
});

test('URL-less linked evidence item can fall back to candidate source URL', () => {
  const linkedItem = {
    fetch_status: 'resolved',
    source_text: 'CameraX 1.6.1 release date: 2026-05-06.'
  };
  const evidenceId = stableLinkedEvidenceItemId(candidate(), linkedItem);
  const result = validateArticleClaims({
    section: section({
      claims: [{
        claim_id: 'claim-1',
        text: 'CameraX 1.6.1 release date: 2026-05-06.',
        claim_type: 'fact',
        evidence_ids: [evidenceId],
        source_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1'],
        impact_level: 'app_api_or_framework_adjacent',
        overclaim_risk: 'low'
      }]
    }),
    candidate: candidate({
      source_aware_linked_evidence: [linkedItem]
    }),
    strict: true
  });
  assert.equal(result.claim_results[0].issues.some(item => item.reason_code === 'evidence_source_url_mismatch'), false);
});

test('release-date evidence cannot support stream buffer runtime fact claims', () => {
  const result = validateArticleClaims({
    section: section({
      article_sections: {
        ...section().article_sections,
        verified_facts: ['CameraX 1.6.1 release date: 2026-05-06.']
      },
      claims: [{
        claim_id: 'claim-1',
        text: 'CameraX 1.6.1 changes stream buffer runtime behavior.',
        claim_type: 'fact',
        evidence_ids: ['seed-camerax-primary-01'],
        source_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1'],
        impact_level: 'stream_buffer_metadata',
        overclaim_risk: 'medium'
      }]
    }),
    candidate: candidate(),
    strict: true
  });
  const reasons = result.claim_results[0].issues.map(item => item.reason_code);
  assert.ok(reasons.includes('runtime_claim_without_runtime_evidence'));
  assert.ok(reasons.includes('stream_buffer_metadata_without_stream_buffer_metadata_evidence'));
  assert.ok(result.claim_results[0].issues.some(item =>
    item.reason_code === 'stream_buffer_metadata_without_stream_buffer_metadata_evidence' &&
    item.support_checked_evidence_ids.includes('seed-camerax-primary-01') &&
    item.support_missing_terms.includes('stream')
  ));
});

test('SARIF "Results" does not trigger a stream_buffer false positive (word boundary, not substring)', () => {
  // 회귀: STREAM_BUFFER_TERMS의 'result'가 "SARIF (Static Analysis Results Interchange Format)"의
  // "results"에 부분 문자열로 걸려, 카메라/HAL과 무관한 정적 분석 도구(GCC) 기사를 stream/buffer
  // overclaim으로 오탐하던 false positive. 단어 경계 매칭으로 'result' 단독 단어만 잡아야 한다.
  const result = validateArticleClaims({
    section: section({
      article_sections: {
        ...section().article_sections,
        verified_facts: ['GCC 16 adds SARIF (Static Analysis Results Interchange Format) output.']
      },
      claims: [{
        claim_id: 'claim-1',
        text: 'GCC 16 adds SARIF (Static Analysis Results Interchange Format) output.',
        claim_type: 'fact',
        evidence_ids: ['seed-camerax-primary-01'],
        source_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1'],
        impact_level: 'native_tooling_workflow',
        overclaim_risk: 'low'
      }]
    }),
    candidate: candidate(),
    strict: true
  });
  const reasons = result.claim_results[0].issues.map(item => item.reason_code);
  assert.equal(reasons.includes('stream_buffer_metadata_without_stream_buffer_metadata_evidence'), false);
});

test('safe risk_note and recommendation wording may mention non-allowed evidence without hard failure', () => {
  for (const claimType of ['risk_note', 'recommendation']) {
    const result = validateArticleClaims({
      section: section({
        claims: [{
          claim_id: `claim-${claimType}`,
          text: 'Linked evidence fetch failed, so direct HAL impact is not confirmed.',
          claim_type: claimType,
          evidence_ids: ['linked-failed-1'],
          source_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1'],
          impact_level: 'app_api_or_framework_adjacent',
          overclaim_risk: 'low'
        }]
      }),
      candidate: candidate({
        failed_linked_evidence_ids: ['linked-failed-1'],
        failed_linked_evidence_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1']
      }),
      strict: true
    });
    const issue = result.claim_results[0].issues.find(item => item.reason_code === 'blocked_or_failed_evidence_id');
    assert.ok(issue, claimType);
    assert.equal(issue.blocking, false);
  }
});

test('unsafe limitation wording cannot present failed evidence as direct HAL support', () => {
  const result = validateArticleClaims({
    section: section({
      claims: [{
        claim_id: 'claim-1',
        text: 'Failed linked evidence confirms direct HAL impact.',
        claim_type: 'limitation',
        evidence_ids: ['linked-failed-1'],
        source_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1'],
        impact_level: 'direct_hal_contract',
        overclaim_risk: 'high'
      }]
    }),
    candidate: candidate({
      failed_linked_evidence_ids: ['linked-failed-1'],
      failed_linked_evidence_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1']
    }),
    strict: true
  });
  const issue = result.claim_results[0].issues.find(item => item.reason_code === 'blocked_or_failed_evidence_id');
  assert.ok(issue);
  assert.equal(issue.blocking, true);
});

test('seed evidence pack primary item supports only the bound candidate evidence index', () => {
  const result = validateArticleClaims({
    section: section({
      claims: [{
        claim_id: 'claim-1',
        text: 'CameraX 1.6.1 release date: 2026-05-06.',
        claim_type: 'fact',
        evidence_ids: ['seed-camerax-primary-01'],
        source_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1'],
        impact_level: 'app_api_or_framework_adjacent',
        overclaim_risk: 'low'
      }]
    }),
    candidate: candidate({
      primary_evidence_ids: [],
      linked_evidence_ids: [],
      compact_evidence: {
        evidence_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1']
      }
    }),
    seedEvidencePack: seedEvidencePack([seedPack()]),
    strict: true
  });
  assert.equal(result.claim_results[0].status, 'bound');
  assert.deepEqual(result.claim_results[0].invalid_evidence_ids, []);
});

test('missing seed evidence pack preserves candidate-local validation behavior', () => {
  const result = validateArticleClaims({
    section: section({
      claims: [{
        claim_id: 'claim-1',
        text: 'CameraX 1.6.1 release date: 2026-05-06.',
        claim_type: 'fact',
        evidence_ids: ['seed-camerax-primary-01'],
        source_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1'],
        impact_level: 'app_api_or_framework_adjacent',
        overclaim_risk: 'low'
      }]
    }),
    candidate: candidate(),
    strict: true
  });
  assert.equal(result.claim_results[0].status, 'bound');
  assert.equal(result.issues.some(item => /^seed_evidence_pack_/.test(item.reason_code)), false);
});

test('#651: a stray unresolved evidence_id is salvaged when the claim keeps valid supporting evidence', () => {
  const result = validateArticleClaims({
    section: section({
      claims: [{
        claim_id: 'claim-1',
        text: 'CameraX 1.6.1 release date: 2026-05-06.',
        claim_type: 'fact',
        // One valid supporting id + one stray hallucinated/mis-copied id.
        evidence_ids: ['seed-camerax-primary-01', 'hallucinated-evidence-id-xyz'],
        source_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1'],
        impact_level: 'app_api_or_framework_adjacent',
        overclaim_risk: 'low'
      }]
    }),
    candidate: candidate(),
    strict: true
  });
  // The claim is still genuinely source-bound by the valid id, so a single stray id
  // must NOT drop the whole article. The unknown_evidence_id is demoted to advisory.
  assert.notEqual(result.claim_results[0].status, 'needs_fix');
  const unknownIssue = result.claim_results[0].issues.find(item => item.reason_code === 'unknown_evidence_id');
  assert.ok(unknownIssue, 'the stray id is still reported for transparency');
  assert.equal(unknownIssue.blocking, false);
  assert.equal(unknownIssue.salvaged_redundant_evidence_id, true);
  assert.ok(result.claim_results[0].invalid_evidence_ids.includes('hallucinated-evidence-id-xyz'));
});

test('#651: an unknown evidence_id still fails closed when the claim has no other valid support', () => {
  const result = validateArticleClaims({
    section: section({
      claims: [{
        claim_id: 'claim-1',
        text: 'CameraX 1.6.1 release date: 2026-05-06.',
        claim_type: 'fact',
        evidence_ids: ['hallucinated-evidence-id-xyz'],
        source_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1'],
        impact_level: 'app_api_or_framework_adjacent',
        overclaim_risk: 'low'
      }]
    }),
    candidate: candidate(),
    strict: true
  });
  assert.equal(result.claim_results[0].status, 'needs_fix');
  const unknownIssue = result.claim_results[0].issues.find(item => item.reason_code === 'unknown_evidence_id');
  assert.ok(unknownIssue);
  assert.equal(unknownIssue.blocking, true);
});

test('#651: salvage does NOT apply when another blocking issue (source mismatch) is present', () => {
  const result = validateArticleClaims({
    section: section({
      claims: [{
        claim_id: 'claim-1',
        text: 'CameraX 1.6.1 release date: 2026-05-06.',
        claim_type: 'fact',
        evidence_ids: ['seed-camerax-primary-01', 'hallucinated-evidence-id-xyz'],
        // Wrong source URL for the valid evidence id -> source mismatch (a separate blocker).
        source_urls: ['https://example.com/wrong-source#1.6.1'],
        impact_level: 'app_api_or_framework_adjacent',
        overclaim_risk: 'low'
      }]
    }),
    candidate: candidate(),
    strict: true
  });
  // A real binding problem remains, so the article must still fail closed.
  assert.equal(result.claim_results[0].status, 'needs_fix');
  const unknownIssue = result.claim_results[0].issues.find(item => item.reason_code === 'unknown_evidence_id');
  assert.ok(unknownIssue);
  assert.equal(unknownIssue.blocking, true);
});

test('missing evidence id mapping fixture remains unresolved', () => {
  const fixture = readJsonFixture('seed-evidence/bad/missing-evidence-id-mapping.json');
  const missingEvidenceId = fixture.section.claims[0].evidence_ids[0];
  const result = validateArticleClaims({
    section: section(fixture.section),
    candidate: candidate(fixture.candidate),
    seedEvidencePack: fixture.seed_evidence_pack,
    strict: true
  });

  assert.equal(result.claim_results[0].status, 'needs_fix');
  assert.equal(result.claim_results[0].invalid_evidence_ids.includes(missingEvidenceId), true);
  assert.ok(result.claim_results[0].issues.some(item => item.reason_code === fixture.expected.reason));
});

test('keyword hint fixture cannot be used as source-backed evidence', () => {
  const fixture = readJsonFixture('seed-evidence/bad/keyword-hint-used-as-fact.json');
  const keywordEvidenceId = fixture.section.claims[0].evidence_ids[0];
  const result = validateArticleClaims({
    section: section(fixture.section),
    candidate: candidate(fixture.candidate),
    seedEvidencePack: fixture.seed_evidence_pack,
    strict: true
  });

  assert.equal(result.claim_results[0].status, 'needs_fix');
  assert.equal(result.claim_results[0].invalid_evidence_ids.includes(keywordEvidenceId), true);
  assert.ok(result.claim_results[0].issues.some(item => item.reason_code === fixture.expected.reason));
});

test('seed pack can merge by primary_evidence_ids without pack id or ref', () => {
  const result = validateArticleClaims({
    section: section({
      claims: [{
        claim_id: 'claim-1',
        text: 'CameraX 1.6.1 release date: 2026-05-06.',
        claim_type: 'fact',
        evidence_ids: ['seed-camerax-primary-01'],
        source_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1'],
        impact_level: 'app_api_or_framework_adjacent',
        overclaim_risk: 'low'
      }]
    }),
    candidate: candidate({
      source_extraction_ref: '',
      evidence_pack_ids: [],
      seed_ids: [],
      primary_evidence_ids: ['seed-camerax-primary-01'],
      linked_evidence_ids: []
    }),
    seedEvidencePack: seedEvidencePack([seedPack()]),
    strict: true
  });

  assert.equal(result.claim_results[0].status, 'bound');
  assert.deepEqual(result.claim_results[0].invalid_evidence_ids, []);
});

test('seed pack can match by linked_evidence_ids but missing linked status is unsupported', () => {
  const result = validateArticleClaims({
    section: section({
      claims: [{
        claim_id: 'claim-1',
        text: 'CameraX linked context remains app-facing.',
        claim_type: 'fact',
        evidence_ids: ['seed-camerax-linked-01'],
        source_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1'],
        impact_level: 'app_api_or_framework_adjacent',
        overclaim_risk: 'low'
      }]
    }),
    candidate: candidate({
      source_extraction_ref: '',
      evidence_pack_ids: [],
      seed_ids: [],
      primary_evidence_ids: [],
      linked_evidence_ids: ['seed-camerax-linked-01']
    }),
    seedEvidencePack: seedEvidencePack([
      seedPack({ linkedEvidenceId: 'seed-camerax-linked-01' })
    ]),
    strict: true
  });

  assert.equal(result.claim_results[0].status, 'needs_fix');
  assert.ok(result.claim_results[0].blocked_evidence_ids.includes('seed-camerax-linked-01'));
  assert.ok(result.claim_results[0].issues.some(item => item.reason_code === 'blocked_or_failed_evidence_id'));
  assert.equal(result.claim_results[0].evidence_statuses[0].normalized_status, 'unsupported');
});

test('unique URL seed pack fallback is diagnostic-only and does not merge evidence', () => {
  const result = validateArticleClaims({
    section: section({
      claims: [{
        claim_id: 'claim-1',
        text: 'CameraX 1.6.1 release date: 2026-05-06.',
        claim_type: 'fact',
        evidence_ids: ['seed-camerax-primary-01'],
        source_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1'],
        impact_level: 'app_api_or_framework_adjacent',
        overclaim_risk: 'low'
      }]
    }),
    candidate: candidate({
      source_extraction_ref: '',
      evidence_pack_ids: [],
      seed_ids: [],
      primary_evidence_ids: [],
      linked_evidence_ids: []
    }),
    seedEvidencePack: seedEvidencePack([seedPack()]),
    strict: true
  });

  assert.ok(result.issues.some(item => item.reason_code === 'seed_evidence_pack_url_fallback_rejected'));
  assert.ok(result.claim_results[0].invalid_evidence_ids.includes('seed-camerax-primary-01'));
});

test('shared release-note URL-only seed pack match is rejected without disambiguating evidence', () => {
  const sharedUrl = 'https://developer.android.com/jetpack/androidx/releases/camera';
  const result = validateArticleClaims({
    section: section({
      confirmed_facts: ['Release note source evidence exists.'],
      evidence_summary: 'Official release note source evidence.',
      article_sections: {
        verified_facts: ['Release note source evidence exists.'],
        background_context: 'CameraX sits above camera2.',
        hal_driver_impact: 'Treat as adjacent source context.',
        action_items: ['Review source evidence.'],
        team_share_points: 'Use only matched evidence.'
      },
      claims: [{
        claim_id: 'claim-1',
        text: 'Release note source evidence exists.',
        claim_type: 'fact',
        evidence_ids: ['seed-a-primary-01'],
        source_urls: [sharedUrl],
        impact_level: 'app_api_or_framework_adjacent',
        overclaim_risk: 'low'
      }],
      sources: [{ title: 'CameraX release notes', url: sharedUrl }]
    }),
    candidate: candidate({
      title: 'Release notes',
      url: sharedUrl,
      version_or_release: '',
      published_date: '',
      publishedAt: '',
      api_or_component: '',
      evidence_pack_ids: [],
      seed_ids: [],
      primary_evidence_ids: [],
      linked_evidence_ids: [],
      compact_evidence: { evidence_urls: [sharedUrl] }
    }),
    seedEvidencePack: seedEvidencePack([
      seedPack({
        packId: 'seed-a-pack',
        seedId: 'seed-a',
        url: sharedUrl,
        evidenceId: 'seed-a-primary-01',
        title: 'Release 1.0',
        fact: 'Release note source evidence exists.'
      }),
      seedPack({
        packId: 'seed-b-pack',
        seedId: 'seed-b',
        url: sharedUrl,
        evidenceId: 'seed-b-primary-01',
        title: 'Release 2.0',
        fact: 'Other release evidence exists.'
      })
    ]),
    strict: true
  });
  assert.ok(result.issues.some(item => item.reason_code === 'seed_evidence_pack_url_only_shared_page_rejected'));
  assert.ok(result.claim_results[0].invalid_evidence_ids.includes('seed-a-primary-01'));
});

test('generated section facts cannot disambiguate shared URL seed packs', () => {
  const sharedUrl = 'https://developer.android.com/jetpack/androidx/releases/camera';
  const result = validateArticleClaims({
    section: section({
      confirmed_facts: ['CameraX 1.6.1 release date: 2026-05-06.'],
      evidence_summary: 'Version: CameraX 1.6.1; release date: 2026-05-06; API/component: CameraX.',
      article_sections: {
        verified_facts: ['CameraX 1.6.1 release date: 2026-05-06.'],
        background_context: 'CameraX sits above camera2.',
        hal_driver_impact: 'Treat as adjacent source context.',
        action_items: ['Review source evidence.'],
        team_share_points: 'Use only matched evidence.'
      },
      claims: [{
        claim_id: 'claim-1',
        text: 'CameraX 1.6.1 release date: 2026-05-06.',
        claim_type: 'fact',
        evidence_ids: ['seed-a-primary-01'],
        source_urls: [sharedUrl],
        impact_level: 'app_api_or_framework_adjacent',
        overclaim_risk: 'low'
      }],
      sources: [{ title: 'CameraX release notes', url: sharedUrl }]
    }),
    candidate: candidate({
      title: 'Release notes',
      url: sharedUrl,
      version_or_release: '',
      published_date: '',
      publishedAt: '',
      api_or_component: '',
      evidence_pack_ids: [],
      seed_ids: [],
      primary_evidence_ids: [],
      linked_evidence_ids: [],
      compact_evidence: { evidence_urls: [sharedUrl] }
    }),
    seedEvidencePack: seedEvidencePack([
      seedPack({
        packId: 'seed-a-pack',
        seedId: 'seed-a',
        url: sharedUrl,
        evidenceId: 'seed-a-primary-01',
        title: 'CameraX 1.6.1',
        fact: 'CameraX 1.6.1 release date: 2026-05-06.'
      }),
      seedPack({
        packId: 'seed-b-pack',
        seedId: 'seed-b',
        url: sharedUrl,
        evidenceId: 'seed-b-primary-01',
        title: 'CameraX 1.6.0',
        fact: 'CameraX 1.6.0 release date: 2026-04-01.'
      })
    ]),
    strict: true
  });

  assert.ok(result.issues.some(item => item.reason_code === 'seed_evidence_pack_url_only_shared_page_rejected'));
  assert.ok(result.claim_results[0].invalid_evidence_ids.includes('seed-a-primary-01'));
});

test('title fallback seed pack match is diagnostic-only and does not merge evidence', () => {
  const result = validateArticleClaims({
    section: section({
      claims: [{
        claim_id: 'claim-1',
        text: 'CameraX 1.6.1 release date: 2026-05-06.',
        claim_type: 'fact',
        evidence_ids: ['seed-camerax-primary-01'],
        source_urls: ['https://example.com/fallback-pack#1.6.1'],
        impact_level: 'app_api_or_framework_adjacent',
        overclaim_risk: 'low'
      }],
      sources: [{ title: 'Fallback source', url: 'https://example.com/candidate-only' }]
    }),
    candidate: candidate({
      title: 'CameraX 1.6.1 release',
      source_id: 'androidx-camera',
      url: 'https://example.com/candidate-only',
      compact_evidence: { evidence_urls: ['https://example.com/candidate-only'] },
      source_extraction_ref: '',
      evidence_pack_ids: [],
      seed_ids: [],
      primary_evidence_ids: [],
      linked_evidence_ids: []
    }),
    seedEvidencePack: seedEvidencePack([
      seedPack({
        packId: 'seed-camerax-pack',
        seedId: 'seed-camerax',
        sourceId: 'androidx-camera',
        url: 'https://example.com/fallback-pack#1.6.1'
      })
    ]),
    strict: true
  });

  assert.ok(result.issues.some(item => item.reason_code === 'seed_evidence_pack_title_fallback_rejected'));
  assert.ok(result.claim_results[0].invalid_evidence_ids.includes('seed-camerax-primary-01'));
});

test('source extraction ref out of range is diagnostic-only and does not merge evidence', () => {
  const result = validateArticleClaims({
    section: section({
      claims: [{
        claim_id: 'claim-1',
        text: 'CameraX 1.6.1 release date: 2026-05-06.',
        claim_type: 'fact',
        evidence_ids: ['seed-camerax-primary-01'],
        source_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1'],
        impact_level: 'app_api_or_framework_adjacent',
        overclaim_risk: 'low'
      }]
    }),
    candidate: candidate({
      source_extraction_ref: 'seed-evidence-pack.json#/packs/9',
      evidence_pack_ids: [],
      seed_ids: [],
      primary_evidence_ids: [],
      linked_evidence_ids: []
    }),
    seedEvidencePack: seedEvidencePack([seedPack()]),
    strict: true
  });

  assert.ok(result.issues.some(item => item.reason_code === 'seed_evidence_pack_ref_out_of_range'));
  assert.ok(result.claim_results[0].invalid_evidence_ids.includes('seed-camerax-primary-01'));
});

test('source extraction ref conflicting evidence_pack_ids does not merge evidence', () => {
  const result = validateArticleClaims({
    section: section({
      claims: [{
        claim_id: 'claim-1',
        text: 'CameraX 1.6.1 release date: 2026-05-06.',
        claim_type: 'fact',
        evidence_ids: ['seed-camerax-primary-01'],
        source_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1'],
        impact_level: 'app_api_or_framework_adjacent',
        overclaim_risk: 'low'
      }]
    }),
    candidate: candidate({
      source_extraction_ref: 'seed-evidence-pack.json#/packs/0',
      evidence_pack_ids: ['different-pack'],
      primary_evidence_ids: [],
      linked_evidence_ids: [],
      seed_ids: []
    }),
    seedEvidencePack: seedEvidencePack([seedPack()]),
    strict: true
  });

  assert.ok(result.issues.some(item => item.reason_code === 'seed_evidence_pack_ref_metadata_mismatch'));
  assert.ok(result.claim_results[0].invalid_evidence_ids.includes('seed-camerax-primary-01'));
});

test('source extraction ref metadata mismatch is soft when ref contract is valid', () => {
  const result = validateArticleClaims({
    section: section({
      claims: [{
        claim_id: 'claim-1',
        text: 'CameraX 1.6.1 release date: 2026-05-06.',
        claim_type: 'fact',
        evidence_ids: ['seed-camerax-primary-01'],
        source_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1'],
        impact_level: 'app_api_or_framework_adjacent',
        overclaim_risk: 'low'
      }]
    }),
    candidate: candidate({
      title: 'Different candidate title',
      source_id: 'different-source',
      source_extraction_ref: 'seed-evidence-pack.json#/packs/0',
      evidence_pack_ids: ['seed-camerax-pack']
    }),
    seedEvidencePack: seedEvidencePack([
      seedPack({ sourceId: 'androidx-camera' })
    ]),
    strict: true
  });

  assert.equal(result.claim_results[0].status, 'bound');
  assert.ok(result.issues.some(item =>
    item.reason_code === 'seed_evidence_pack_ref_metadata_mismatch' &&
    item.blocking === false
  ));
});

test('ambiguous seed pack match does not merge pack evidence', () => {
  const result = validateArticleClaims({
    section: section({
      claims: [{
        claim_id: 'claim-1',
        text: 'CameraX 1.6.1 release date: 2026-05-06.',
        claim_type: 'fact',
        evidence_ids: ['seed-a-primary-01'],
        source_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1'],
        impact_level: 'app_api_or_framework_adjacent',
        overclaim_risk: 'low'
      }]
    }),
    candidate: candidate({
      seed_ids: ['seed-a', 'seed-b'],
      evidence_pack_ids: [],
      primary_evidence_ids: [],
      linked_evidence_ids: []
    }),
    seedEvidencePack: seedEvidencePack([
      seedPack({ packId: 'seed-a-pack', seedId: 'seed-a', evidenceId: 'seed-a-primary-01' }),
      seedPack({ packId: 'seed-b-pack', seedId: 'seed-b', evidenceId: 'seed-b-primary-01' })
    ]),
    strict: true
  });
  assert.ok(result.issues.some(item => item.reason_code === 'seed_evidence_pack_ambiguous'));
  assert.ok(result.claim_results[0].invalid_evidence_ids.includes('seed-a-primary-01'));
});

test('source mismatched evidence ids are reported separately from invalid ids', () => {
  const result = validateArticleClaims({
    section: section({
      claims: [{
        claim_id: 'claim-1',
        text: 'CameraX 1.6.1 release date: 2026-05-06.',
        claim_type: 'fact',
        evidence_ids: ['seed-camerax-primary-01'],
        source_urls: ['https://example.com/wrong-source#1.6.1'],
        impact_level: 'app_api_or_framework_adjacent',
        overclaim_risk: 'low'
      }]
    }),
    candidate: candidate(),
    strict: true
  });

  assert.ok(result.claim_results[0].source_mismatched_evidence_ids.includes('seed-camerax-primary-01'));
  assert.equal(result.claim_results[0].invalid_evidence_ids.includes('seed-camerax-primary-01'), false);
});

test('seed pack do_not_claim guardrails are additive', () => {
  const result = validateArticleClaims({
    section: section({
      claims: [{
        claim_id: 'claim-1',
        text: 'CameraX 1.6.1 changes direct Camera HAL API behavior.',
        claim_type: 'fact',
        evidence_ids: ['seed-camerax-primary-01'],
        source_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1'],
        impact_level: 'direct_hal_contract',
        overclaim_risk: 'high'
      }]
    }),
    candidate: candidate({
      do_not_claim: [],
      compact_evidence: {
        primary_facts: ['CameraX 1.6.1 release date: 2026-05-06.'],
        evidence_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1']
      }
    }),
    seedEvidencePack: seedEvidencePack([
      seedPack({
        doNotClaim: ['Do not claim direct Camera HAL API changes.']
      })
    ]),
    strict: true
  });
  assert.ok(result.claim_results[0].issues.some(item => item.reason_code === 'do_not_claim_violation'));
});

test('seed pack status normalization maps failed_or_blocked to blocked', () => {
  assert.equal(normalizeSeedPackStatus('failed_or_blocked'), 'blocked');
});

function koreanFactSection(verifiedFact, claimText, overrides = {}) {
  return section({
    headline: '한국어 사실 커버리지 테스트',
    confirmed_facts: [],
    evidence_summary: '',
    article_sections: {
      verified_facts: [verifiedFact],
      background_context: 'Google AI Studio는 Android 앱 개발 도구입니다.',
      hal_driver_impact: '프레임워크 인접 호환성 증거로 다룹니다.',
      action_items: ['참조 기기에서 검증 항목을 실행한다.'],
      team_share_points: '팀 공유용 호환성 관찰 항목.'
    },
    claims: [{
      claim_id: 'claim-ko',
      text: claimText,
      claim_type: 'fact',
      evidence_ids: ['seed-camerax-primary-01'],
      source_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1'],
      impact_level: 'app_api_or_framework_adjacent',
      overclaim_risk: 'low'
    }],
    ...overrides
  });
}

test('Korean paraphrase of a verified fact is covered by a similar fact claim', () => {
  // 같은 사실의 조사/어미만 다른 paraphrase("네이티브…지원" vs "전체…제공")는
  // 어절 Jaccard로는 0.72 미만이지만 hybrid(문자 bigram) similarity로 커버되어야 한다.
  const result = validateArticleClaims({
    section: koreanFactSection(
      '네이티브 Android 앱을 빌드하는 도구를 지원합니다.',
      '전체 Android 앱을 빌드할 수 있는 네이티브 도구를 제공합니다.'
    ),
    candidate: candidate(),
    strict: true
  });
  assert.equal(
    result.uncovered_facts.some(item => item.field === 'article_sections.verified_facts[0]'),
    false
  );
});

test('a verified fact is not falsely covered by a claim about a different fact in the same article', () => {
  const result = validateArticleClaims({
    section: koreanFactSection(
      '네이티브 Android 앱을 빌드하는 도구를 지원합니다.',
      '카메라 입력 기반 객체 감지와 이미지 세분화를 수행합니다.'
    ),
    candidate: candidate(),
    strict: true
  });
  assert.ok(result.uncovered_facts.some(item =>
    item.field === 'article_sections.verified_facts[0]' &&
    item.reason_code === 'missing_matching_fact_claim'
  ));
});

test('claims sharing only generic Korean modifiers do not falsely cover a fact', () => {
  const result = validateArticleClaims({
    section: koreanFactSection(
      '전체 Android 앱 빌드를 위한 도구를 지원합니다.',
      '전체 Android 보안 패치 배포 일정을 안내합니다.'
    ),
    candidate: candidate(),
    strict: true
  });
  assert.ok(result.uncovered_facts.some(item =>
    item.field === 'article_sections.verified_facts[0]' &&
    item.reason_code === 'missing_matching_fact_claim'
  ));
});

test('protected version token blocks coverage despite high character overlap', () => {
  // 문자 overlap이 매우 높아도(버전만 다름) protected-token guard가 먼저 차단해야 한다.
  const result = validateArticleClaims({
    section: koreanFactSection(
      'CameraX 1.6.1 릴리스 날짜는 2026-05-06입니다.',
      'CameraX 1.6.0 릴리스 날짜는 2026-05-06입니다.'
    ),
    candidate: candidate({
      compact_evidence: {
        primary_facts: ['CameraX 1.6.0 릴리스 날짜는 2026-05-06입니다.'],
        evidence_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1']
      }
    }),
    strict: true
  });
  assert.ok(result.uncovered_facts.some(item =>
    item.field === 'article_sections.verified_facts[0]' &&
    item.reason_code === 'missing_matching_fact_claim'
  ));
});

test('only article_sections.verified_facts requires claim coverage; confirmed_facts and evidence_summary do not', () => {
  const result = validateArticleClaims({
    section: section({
      headline: 'canonical verified_facts coverage 계약',
      confirmed_facts: ['레거시 확정 사실: 어떤 claim으로도 커버되지 않는 내용.'],
      evidence_summary: '어떤 claim으로도 커버되지 않는 별도의 요약 텍스트입니다.',
      article_sections: {
        verified_facts: ['Google AI Studio는 프롬프트 기반 앱 빌드를 지원합니다.'],
        background_context: 'Google AI Studio 배경 맥락.',
        hal_driver_impact: '프레임워크 인접 영향.',
        action_items: ['검증 항목을 실행한다.'],
        team_share_points: '공유 포인트.'
      },
      claims: [{
        claim_id: 'claim-vf',
        text: 'Google AI Studio는 프롬프트 기반 앱 빌드를 지원합니다.',
        claim_type: 'fact',
        evidence_ids: ['seed-camerax-primary-01'],
        source_urls: ['https://developer.android.com/jetpack/androidx/releases/camera#1.6.1'],
        impact_level: 'app_api_or_framework_adjacent',
        overclaim_risk: 'low'
      }]
    }),
    candidate: candidate(),
    strict: true
  });
  // verified_facts[0]은 동일 claim으로 커버되고, 레거시 confirmed_facts/evidence_summary는
  // 더 이상 coverage 대상이 아니므로 uncovered가 없어야 한다.
  assert.deepEqual(result.uncovered_facts, []);
  assert.equal(
    result.uncovered_facts.some(item =>
      /^confirmed_facts\[/.test(item.field) || item.field === 'evidence_summary'
    ),
    false
  );
});

// #944: Claude Blog·Anthropic News 같은 산문 기사는 릴리스 노트가 아니라
// source_extraction.workflow가 유일한 본문 근거다. capsule(article-capsules.js)은 이 문단을
// LLM 프롬프트에 실어 보내므로, 바인딩 인덱스에도 같은 근거가 있어야 생성 측과 검증 측이 같은
// 근거를 본다.
//
// 아래 후보는 실제 생산자(dated-article-index-resolver.js workflowEvidence)가 내는 모양 그대로다.
// 손으로 만든 깨끗한 한 문장이 아니라 실측 모양을 쓴다.
//   - sections는 MAX_WORKFLOW_SECTIONS=2개이고 heading은 둘 다 빈 문자열이다(생산자가 heading을
//     채우지 않는다). 그래서 두 섹션의 section_key가 'workflow' 하나로 같아진다. 그래도 근거
//     2건이 각각 독립 evidence_id를 받고 각각 바인딩돼야 한다. addEvidence는 id가 겹치면 drop이
//     아니라 merge라(claim-source-binding.js:298) 두 문단이 조용히 근거 1건으로 합쳐질 수 있는
//     자리다.
//   - 문단 길이는 WORKFLOW_EVIDENCE_BUDGET=1500자 예산 안의 산문 길이다(2026-08-24 실측 후보
//     12건 범위 205~1444자). 둘째 문단은 예산 절단으로 단어 중간에서 끊긴 꼬리를 그대로 담는다.
//   - behavior_change는 sections[0] 안의 문장이다. 생산자가 앵커 밀도 1위 문장을
//     behavior_change로, 그 문장을 둘러싼 문단을 sections[0]으로 만들기 때문에 항상 성립한다
//     (2026-08-24 실측 후보 12/12 확인).
const WORKFLOW_ARTICLE_URL = 'https://claude.com/blog/ai-ci-cd-on-call';
const WORKFLOW_PARAGRAPH_FIRST = 'Teams told us the hardest part was not writing the code but proving it still worked. The nightly build now uploads its logs, trace output and metrics into a single artifact bundle, and the reviewer sees that bundle attached to the pull request before the approval gate opens. When a regression shows up, the same bundle is what the on-call engineer opens first, so the debug loop starts from evidence instead of from a guess.';
const WORKFLOW_PARAGRAPH_SECOND = 'Verification is where most of the time went. We asked the agents to run the full test suite on every change, then to summarise the failures in the language the reviewing engineer already uses, so nobody has to read raw CI output to decide whether a build is safe to ship. That summary is what the approval gate reads, and it is also what the incident r';
const WORKFLOW_BEHAVIOR_CHANGE = 'The nightly build now uploads its logs, trace output and metrics into a single artifact bundle, and the reviewer sees that bundle attached to the pull request before the approval gate opens.';

function workflowCandidate(overrides = {}) {
  return {
    title: 'How we run CI/CD and on-call with agents',
    url: WORKFLOW_ARTICLE_URL,
    source_candidate_hash: 'workflow-candidate-hash',
    summary: 'Teams told us the hardest part was not writing the code but proving it still worked.',
    behavior_change: WORKFLOW_BEHAVIOR_CHANGE,
    source_extraction: {
      workflow: {
        sections: [
          { heading: '', items: [{ text: WORKFLOW_PARAGRAPH_FIRST }] },
          { heading: '', items: [{ text: WORKFLOW_PARAGRAPH_SECOND }] }
        ]
      }
    },
    ...overrides
  };
}

function workflowSection() {
  return {
    headline: 'How we run CI/CD and on-call with agents',
    sources: [{ title: 'Claude Blog', url: WORKFLOW_ARTICLE_URL }]
  };
}

function workflowClaim(claimId, claimText, evidenceId) {
  return {
    claim_id: claimId,
    text: claimText,
    claim_type: 'fact',
    evidence_ids: [evidenceId],
    source_urls: [WORKFLOW_ARTICLE_URL],
    impact_level: 'app_api_or_framework_adjacent',
    overclaim_risk: 'low'
  };
}

test('#944: both workflow sections surface as separate allowed evidence despite one shared section_key', () => {
  const cand = workflowCandidate();
  const allowed = buildAllowedClaimEvidence(cand, workflowSection());
  const workflowItems = allowed.filter(item => item.kind === 'source_extraction_item');
  assert.equal(
    workflowItems.length,
    2,
    `두 workflow 문단은 각각 근거 1건이어야 한다(section_key가 같아도 merge되면 안 된다): ${JSON.stringify(allowed)}`
  );
  assert.equal(
    new Set(workflowItems.map(item => item.evidence_id)).size,
    2,
    'workflow 근거 2건은 서로 다른 evidence_id를 받아야 한다'
  );
  assert.ok(workflowItems.some(item => item.text.includes('artifact bundle')));
  assert.ok(workflowItems.some(item => item.text.includes('full test suite')));
  for (const item of workflowItems) assert.ok(item.source_urls.includes(WORKFLOW_ARTICLE_URL));
});

test('#944: capsule call shape and validation call shape resolve the same workflow evidence_id', () => {
  // 진짜 불변식은 "capsule이 LLM에게 보여준 id를 검증기가 그대로 해석한다"이다. 두 쪽은 section
  // 인자를 다르게 넘긴다 — capsule은 빈 객체를(article-capsules.js:473
  // buildAllowedClaimEvidence(candidate, {}, ...)), 검증은 sources[]가 든 실제 article section을
  // (claim-source-binding.js:1375 buildEvidenceIndex(candidate, section)) 넘긴다. 그래서 같은
  // 인자로 같은 함수를 두 번 부르는 동어반복이 아니라, 서로 다른 두 호출 형태 사이의 id 일치다.
  const cand = workflowCandidate();
  const capsuleEvidence = buildAllowedClaimEvidence(cand, {});
  const validationIndex = buildEvidenceIndex(cand, workflowSection());
  const capsuleWorkflowIds = capsuleEvidence
    .filter(item => item.kind === 'source_extraction_item')
    .map(item => item.evidence_id);
  assert.equal(capsuleWorkflowIds.length, 2);
  for (const id of capsuleWorkflowIds) {
    assert.ok(
      validationIndex.byId.has(id),
      `capsule이 보여준 workflow evidence_id를 검증 index가 해석하지 못했다: ${id} / index ids: ${[...validationIndex.byId.keys()]}`
    );
  }
});

test('#944: two claims citing the two workflow paragraphs each bind independently', () => {
  const cand = workflowCandidate();
  const firstId = stableSourceExtractionItemId(cand, 'workflow', WORKFLOW_PARAGRAPH_FIRST);
  const secondId = stableSourceExtractionItemId(cand, 'workflow', WORKFLOW_PARAGRAPH_SECOND);
  assert.notEqual(firstId, secondId, '문단이 다르면 evidence_id도 달라야 한다');
  const result = validateArticleClaims({
    section: {
      ...workflowSection(),
      claims: [
        workflowClaim('claim-workflow-1', WORKFLOW_PARAGRAPH_FIRST, firstId),
        workflowClaim('claim-workflow-2', WORKFLOW_PARAGRAPH_SECOND, secondId)
      ]
    },
    candidate: cand,
    strict: true
  });
  assert.equal(result.claim_results.length, 2);
  assert.deepEqual(
    result.claim_results.map(item => item.status),
    ['bound', 'bound'],
    `두 claim 모두 bound여야 한다: ${JSON.stringify(result.claim_results.map(item => item.issues))}`
  );
  assert.deepEqual(result.claim_results[0].resolved_evidence_ids, [firstId]);
  assert.deepEqual(result.claim_results[1].resolved_evidence_ids, [secondId]);
});

test('#944: a candidate WITHOUT workflow evidence still fails binding for the same claim', () => {
  // 게이트 약화 방지 잠금. workflow 근거를 인덱스에 넣는 변경이 "근거 없이도 통과"로
  // 번지면 안 된다. 근거가 실제로 없는 후보는 같은 claim에서 여전히 미바인딩이어야 한다.
  const withWorkflow = workflowCandidate();
  const firstId = stableSourceExtractionItemId(withWorkflow, 'workflow', WORKFLOW_PARAGRAPH_FIRST);
  const withoutWorkflow = workflowCandidate({ source_extraction: {} });
  const result = validateArticleClaims({
    section: {
      ...workflowSection(),
      claims: [workflowClaim('claim-workflow-1', WORKFLOW_PARAGRAPH_FIRST, firstId)]
    },
    candidate: withoutWorkflow,
    strict: true
  });
  assert.notEqual(result.claim_results[0].status, 'bound');
  assert.equal(result.claim_results[0].bound, false);
  assert.deepEqual(result.claim_results[0].resolved_evidence_ids, []);
  assert.ok(result.claim_results[0].issues.some(item =>
    item.reason_code === 'unknown_evidence_id' && item.blocking !== false
  ));
});

test('#944: workflow evidence does not satisfy the direct_hal_contract evidence gate on its own', () => {
  // 리뷰 지적("workflow 산문을 인덱스에 넣으면 direct_hal 하드 블로커가 새로 뚫린다")에 대한 잠금.
  // 이 게이트는 필터가 아니라 grounding 검사다 — DIRECT_HAL_WORDING이 근거 텍스트에 실제로
  // 있어야 통과한다. workflow 문단은 소스 본문 그대로이고 HAL 문구가 없으므로, 근거로 인정되더라도
  // direct_hal_contract claim은 여전히 막혀야 한다.
  const cand = workflowCandidate();
  const firstId = stableSourceExtractionItemId(cand, 'workflow', WORKFLOW_PARAGRAPH_FIRST);
  const result = validateArticleClaims({
    section: {
      ...workflowSection(),
      claims: [{
        ...workflowClaim('claim-workflow-1', WORKFLOW_PARAGRAPH_FIRST, firstId),
        impact_level: 'direct_hal_contract'
      }]
    },
    candidate: cand,
    strict: true
  });
  assert.ok(
    result.claim_results[0].issues.some(item =>
      item.reason_code === 'direct_hal_claim_without_direct_evidence' && item.blocking !== false
    ),
    `HAL 문구 없는 workflow 근거로 direct_hal_contract를 주장하면 막혀야 한다: ${JSON.stringify(result.claim_results[0].issues)}`
  );
});

test('#944: workflow section_key uses its own prefix, not the release prefix', () => {
  // workflow 컨테이너에는 version/date/component가 없고 heading도 비어 있다. 접두가 'release'로
  // 떨어지면 같은 페이지에서 나온 릴리스 근거와 workflow 근거가 한 키를 나눠 쓰게 된다.
  const cand = workflowCandidate();
  const index = buildEvidenceIndex(cand, workflowSection());
  const workflowId = stableSourceExtractionItemId(cand, 'workflow', WORKFLOW_PARAGRAPH_FIRST);
  assert.ok(
    index.byId.has(workflowId),
    `workflow section_key는 'workflow'여야 한다; index ids: ${[...index.byId.keys()]}`
  );
  assert.equal(
    index.byId.has(stableSourceExtractionItemId(cand, 'release', WORKFLOW_PARAGRAPH_FIRST)),
    false,
    "workflow 근거가 'release' 접두 키로 들어가면 안 된다"
  );
  // texts는 workflow 컨테이너 값만 담는다(이 컨테이너에는 version/date/component가 없다).
  assert.deepEqual(index.byId.get(workflowId).texts, [WORKFLOW_PARAGRAPH_FIRST]);
});

// 이슈 #1226: fact-check가 보는 근거(allowed_claim_evidence)는 작성 단계가 본 capsule의 그 배열이다.
// 요약이 수집 단계에서 500자로 잘렸다면, 그 요약을 담은 근거 항목에 잘림 표시가 있어야 fact-check가
// 잘린 근거만 보고 "모순 없음"으로 판정하지 않는다.
test('allowed claim evidence marks the items that carry a summary cut at collection (#1226)', () => {
  const url = 'https://lore.kernel.org/linux-media/imx681-report';
  const summary = 'Test report v7. 1) The first sta';
  const cand = {
    title: 'IMX681 v7 test report',
    url,
    source_candidate_hash: 'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789',
    summary,
    summary_truncated: true,
    source_extraction: { evidence_blocks: [{ text: 'A block read from the full page body.', url }] }
  };
  const sec = section({ sources: [{ title: 'lore', url }] });
  const allowed = buildAllowedClaimEvidence(cand, sec);
  const marked = allowed.filter(item => item.summary_truncated === true);
  assert.ok(marked.length > 0, 'the item built from the summary must be marked');
  for (const item of marked) assert.ok(item.text.includes(summary), 'only items that carry the summary are marked');
  assert.ok(
    allowed.some(item => item.kind === 'source_extraction_item' && !('summary_truncated' in item)),
    'evidence read from the full page body stays unmarked'
  );

  const uncut = buildAllowedClaimEvidence({ ...cand, summary_truncated: false }, sec);
  for (const item of uncut) assert.ok(!('summary_truncated' in item));
});
