const assert = require('node:assert/strict');
const test = require('node:test');

const {
  selectEvidenceFetchTargetGroups
} = require('../../../gemini-source-discovery-boundary');

function selectEvidenceFetchTargets(candidates, clusterReport, options) {
  return selectEvidenceFetchTargetGroups(candidates, clusterReport, options).selected;
}
const {
  validateCandidateEvidence
} = require('../../../validate-candidate-evidence');

function candidate(index, overrides = {}) {
  return {
    id: `candidate-${index}`,
    title: `Camera candidate ${index}`,
    url: `https://example.com/camera-${index}`,
    finalSelectionEligibility: 'main',
    source_quality_bucket: 'strong_candidate',
    duplicate_of_selected_source: false,
    source_gap_risk: false,
    ...overrides
  };
}

test('a dated workflow release gets a fetch within the cap, never by ignoring a source gap', () => {
  const workflow = candidate('workflow', {
    url: 'https://github.com/anthropics/claude-code/releases/tag/v1.2.3',
    reliability: 'official', has_dated_evidence: true, version_or_release: 'v1.2.3',
    source_kind: 'release_note_item', source_quality_bucket: 'weak_candidate',
    main_article_source_allowed: true, finalSelectionEligibility: 'short',
    behavior_change: 'Added a way to resume workflows that failed or were stopped.'
  });
  const other = candidate('other');
  const first = row => selectEvidenceFetchTargets([other, row], {}, { maxTargets: 1 }).map(item => item.id);
  assert.deepEqual(first(workflow), [workflow.id]);
  assert.deepEqual(first({ ...workflow, source_gap_risk: true }), [other.id]);
  assert.deepEqual(first({ ...workflow, has_dated_evidence: false }), [other.id]);
  assert.deepEqual(first({ ...workflow, finalSelectionEligibility: 'watchlist' }), [other.id]);
});

test('evidence fetch target selection is capped and skips weak watchlist candidates', () => {
  const candidates = [
    ...Array.from({ length: 20 }, (_, index) => candidate(index)),
    candidate('weak', {
      id: 'weak-watchlist',
      finalSelectionEligibility: 'watchlist',
      source_quality_bucket: 'weak_candidate'
    })
  ];
  const targets = selectEvidenceFetchTargets(candidates, { clusters: [] }, { maxTargets: 12 });
  const targetIds = new Set(targets.map(item => item.id));

  assert.equal(targets.length, 12);
  assert.equal(targetIds.has('weak-watchlist'), false);

  const evidence = validateCandidateEvidence(candidates, {
    sources: targets.map(item => ({
      id: item.id,
      url: item.url,
      title: item.title,
      source_fetch_used: true,
      source_fetch_status: 'success',
      validation_mode: 'source_fetch',
      claims: [{ claim: item.title, evidence_text: `${item.title} source evidence.` }]
    }))
  }, { newsletterDate: '2026-05-16' });
  const skipped = evidence.report.candidates.find(item => item.candidate_id === 'weak-watchlist');

  assert.equal(skipped.validation_mode, 'skipped');
  assert.equal(skipped.source_fetch_status, 'skipped');
  assert.equal(skipped.evidence_validation_status, 'not_checked');
});

// 위 테스트는 maxTargets를 직접 넘겨 캡이 동작하는지를 본다. 이 테스트가 보는 것은 프로덕션이
// 실제로 쓰는 기본값이다. discovery 경계가 캡 값을 따로 넘기지 않으므로 기본값 경로가 곧 발행
// 파이프라인의 경로다.
//
// 캡이 12였을 때 2026-09-07 실행은 출처 7개를 잘랐고 그중 6개가 발행 가능 후보였다. 그 호에
// 실린 기사 5건 중 2건이 잘린 쪽이라 원문을 한 번도 받지 못한 채 main으로 나갔다(#1108).
test('the default evidence fetch cap reaches beyond the twelve sources that ran short (#1108)', () => {
  const candidates = Array.from({ length: 30 }, (_, index) => candidate(index));

  const targets = selectEvidenceFetchTargets(candidates, { clusters: [] });

  // 캡이 세는 단위는 사본 수가 아니라 출처 수다(selected 길이는 캡을 넘을 수 있다). 사본 수로
  // 재면 같은 URL의 사본이 여럿인 입력에서 이 단언이 캡과 무관하게 흔들린다.
  assert.equal(new Set(targets.map(item => item.url)).size, 24);
});

test('evidence fetch target selection uses deterministic priority instead of input order', () => {
  const canonical = candidate('canonical', {
    id: 'canonical',
    title: 'Canonical Camera source',
    url: 'https://example.com/canonical',
    finalSelectionEligibility: 'watchlist',
    source_quality_bucket: 'weak_candidate',
    source_quality_score: 0.1,
    reliability: 'community',
    published_date: '2026-05-01'
  });
  const shuffled = [
    candidate('low-first', {
      id: 'low-first',
      source_quality_score: 0.05,
      reliability: 'community',
      published_date: '2026-05-16'
    }),
    candidate('review-high', {
      id: 'review-high',
      source_quality_bucket: 'review_candidate',
      source_quality_score: 0.99,
      reliability: 'official',
      published_date: '2026-05-16'
    }),
    candidate('strong-community-new', {
      id: 'strong-community-new',
      source_quality_score: 0.7,
      reliability: 'community',
      published_date: '2026-05-20'
    }),
    candidate('strong-official-old', {
      id: 'strong-official-old',
      source_quality_score: 0.7,
      reliability: 'official',
      published_date: '2026-05-01'
    }),
    candidate('strong-official-new', {
      id: 'strong-official-new',
      source_quality_score: 0.7,
      reliability: 'official',
      published_date: '2026-05-20'
    }),
    candidate('strong-high', {
      id: 'strong-high',
      source_quality_score: 0.95,
      reliability: 'community',
      published_date: '2026-05-10'
    }),
    ...Array.from({ length: 14 }, (_, index) => candidate(`filler-${index}`, {
      id: `filler-${index}`,
      source_quality_bucket: index % 2 === 0 ? 'review_candidate' : 'strong_candidate',
      source_quality_score: 0.2,
      reliability: 'community',
      published_date: '2026-04-01'
    })),
    canonical
  ];

  const targets = selectEvidenceFetchTargets(shuffled, {
    clusters: [{
      duplicate_count: 1,
      canonical_url: canonical.url,
      canonical_title: canonical.title
    }]
  }, { maxTargets: 12 });

  // eligibility -> bucket -> score -> reliability -> published_date -> canonical -> stable_key 순.
  // filler 세 건은 앞의 여섯 키가 전부 같아 stable_key 사전순으로 갈린다.
  assert.deepEqual(targets.slice(0, 7).map(item => item.id), [
    'strong-high',
    'strong-official-new',
    'strong-official-old',
    'strong-community-new',
    'filler-1',
    'filler-11',
    'filler-13'
  ]);
  assert.equal(targets.length, 12);
  // bucket이 score보다 앞선다. score 0.05짜리 strong_candidate가 score 0.99짜리
  // review_candidate를 이긴다.
  assert.equal(targets.some(item => item.id === 'low-first'), true);
  assert.equal(targets.some(item => item.id === 'review-high'), false);
  // weak_candidate 대표는 strong_candidate 12건에 밀린다(대표 여부는 순위를 정하지 않는다).
  assert.equal(targets.some(item => item.id === 'canonical'), false);
});

test('duplicate canonical candidate is fetched when the cap has room, even outside the strong final-eligible subset', () => {
  const canonical = candidate('canonical', {
    id: 'canonical',
    title: 'Canonical Camera source',
    url: 'https://example.com/canonical',
    finalSelectionEligibility: 'watchlist',
    source_quality_bucket: 'weak_candidate'
  });
  const duplicate = candidate('duplicate', {
    id: 'duplicate',
    title: 'Duplicate Camera source',
    url: 'https://example.com/duplicate',
    duplicate_of_selected_source: true
  });

  const targets = selectEvidenceFetchTargets([canonical, duplicate], {
    clusters: [{
      duplicate_count: 1,
      canonical_url: canonical.url,
      canonical_title: canonical.title
    }]
  }, { maxTargets: 12 });

  assert.deepEqual(targets.map(item => item.id), ['canonical']);
});

// 실측 2026-09-14 모양(#1136): 같은 릴리스 페이지의 두 anchor. 클러스터 키는 fragment를 지워
// 둘을 한 클러스터로 묶고 대표(#1.7.0-alpha03)만 fetch한다. 형제(#1.6.2)는 fetch 대상이 아니다.
function releasePageSiblings() {
  const canonical = candidate('canonical', {
    id: 'camerax-1.7.0-alpha03',
    title: 'CameraX Release Notes - CameraX 1.7.0-alpha03',
    url: 'https://developer.android.com/jetpack/androidx/releases/camera#1.7.0-alpha03'
  });
  const sibling = candidate('sibling', {
    id: 'camerax-1.6.2',
    title: 'CameraX Release Notes - CameraX 1.6.2',
    url: 'https://developer.android.com/jetpack/androidx/releases/camera#1.6.2',
    summary: 'CameraX 1.6.2 point release.',
    duplicate_of_selected_source: true
  });
  return { canonical, sibling };
}

function fetchedFact(source, overrides = {}) {
  return {
    id: source.id,
    url: source.url,
    title: source.title,
    source_fetch_used: true,
    source_fetch_status: 'success',
    validation_mode: 'source_fetch',
    claims: [{ claim: source.title, evidence_text: '<!doctype html> CameraX release notes page body.' }],
    ...overrides
  };
}

test('a cluster sibling on the same document inherits the canonical fetch result instead of staying not_checked', () => {
  const { canonical, sibling } = releasePageSiblings();
  const targets = selectEvidenceFetchTargets([canonical, sibling], {
    clusters: [{ duplicate_count: 1, canonical_url: canonical.url, canonical_title: canonical.title }]
  });
  assert.deepEqual(targets.map(item => item.id), [canonical.id], '형제는 fetch 대상이 아니어야 이 테스트가 의미 있다');

  const evidence = validateCandidateEvidence([canonical, sibling], {
    sources: [fetchedFact(canonical)]
  }, { newsletterDate: '2026-09-14' });
  const siblingRow = evidence.report.candidates.find(item => item.candidate_id === sibling.id);

  assert.equal(siblingRow.evidence_validation_status, 'pass');
  assert.equal(siblingRow.deep_checked, true);
  assert.equal(siblingRow.supported_claims, 1);
  assert.equal(siblingRow.evidence_inherited_from_candidate_id, canonical.id);
  assert.deepEqual(evidence.report.counts, { pass: 2 });
  const annotatedSibling = evidence.annotatedCandidates.find(item => item.id === sibling.id);
  assert.equal(annotatedSibling.evidence_validation_status, 'pass');

  const canonicalRow = evidence.report.candidates.find(item => item.candidate_id === canonical.id);
  assert.equal(canonicalRow.evidence_inherited_from_candidate_id, '', '자기 id로 받은 원문은 물려받은 것이 아니다');
});

test('a sibling inherits the canonical fetch failure as well — the document was not received', () => {
  const { canonical, sibling } = releasePageSiblings();
  const evidence = validateCandidateEvidence([canonical, sibling], {
    sources: [fetchedFact(canonical, {
      source_fetch_status: 'empty',
      source_fetch_error: 'fetch returned an empty body',
      claims: [{ claim: canonical.title, evidence_text: '' }]
    })]
  }, { newsletterDate: '2026-09-14' });
  const siblingRow = evidence.report.candidates.find(item => item.candidate_id === sibling.id);

  assert.equal(siblingRow.evidence_validation_status, 'fetch_failed_review_required');
  assert.equal(siblingRow.source_fetch_status, 'empty');
  assert.equal(siblingRow.evidence_inherited_from_candidate_id, canonical.id);
});

test('a sibling keeps its own risk flags on top of the inherited fetch', () => {
  const { canonical, sibling } = releasePageSiblings();
  const evidence = validateCandidateEvidence([canonical, { ...sibling, stale_claim_risk: 'high' }], {
    sources: [fetchedFact(canonical)]
  }, { newsletterDate: '2026-09-14' });
  const siblingRow = evidence.report.candidates.find(item => item.candidate_id === sibling.id);

  assert.equal(siblingRow.evidence_validation_status, 'blocked');
  assert.deepEqual(siblingRow.reasons, ['stale_claim_risk=high']);
});

test('a metadata-only fact is not inherited — only a real fetch of the document counts', () => {
  const { canonical, sibling } = releasePageSiblings();
  const evidence = validateCandidateEvidence([canonical, sibling], {
    sources: [fetchedFact(canonical, {
      source_fetch_used: false,
      source_fetch_status: 'skipped',
      validation_mode: 'metadata_only'
    })]
  }, { newsletterDate: '2026-09-14' });
  const siblingRow = evidence.report.candidates.find(item => item.candidate_id === sibling.id);

  assert.equal(siblingRow.evidence_validation_status, 'not_checked');
  assert.equal(siblingRow.evidence_inherited_from_candidate_id, '');
});

test('inheritance stops at the document: a different query string is a different document', () => {
  const { canonical, sibling } = releasePageSiblings();
  // android 문서의 hl은 canonicalDocumentUrl이 지우므로 같은 문서다. 다른 query는 남는다.
  const localizedCopy = candidate('localized', {
    id: 'camerax-localized-copy',
    url: 'https://developer.android.com/jetpack/androidx/releases/camera?hl=ko',
    duplicate_of_selected_source: true
  });
  const otherDocument = candidate('query', {
    id: 'camerax-list-page',
    url: 'https://developer.android.com/jetpack/androidx/releases/camera?page=2',
    duplicate_of_selected_source: true
  });
  const evidence = validateCandidateEvidence([canonical, sibling, localizedCopy, otherDocument], {
    sources: [fetchedFact(canonical)]
  }, { newsletterDate: '2026-09-14' });
  const byId = new Map(evidence.report.candidates.map(item => [item.candidate_id, item]));

  assert.equal(byId.get(sibling.id).evidence_validation_status, 'pass');
  assert.equal(byId.get(localizedCopy.id).evidence_validation_status, 'pass');
  assert.equal(byId.get(otherDocument.id).evidence_validation_status, 'not_checked', 'query가 다르면 다른 문서다');
  assert.equal(byId.get(otherDocument.id).evidence_inherited_from_candidate_id, '');
});

test('fetch failure requires editor review without turning metadata into deep evidence', () => {
  const source = candidate('fetch-failed');
  const evidence = validateCandidateEvidence([source], {
    sources: [{
      id: source.id,
      url: source.url,
      title: source.title,
      source_fetch_used: true,
      source_fetch_status: 'failed',
      source_fetch_error: 'timeout',
      validation_mode: 'source_fetch',
      claims: [{ claim: source.title, evidence_text: '' }]
    }]
  }, { newsletterDate: '2026-05-16' });
  const item = evidence.report.candidates[0];
  const annotated = evidence.annotatedCandidates[0];

  assert.equal(item.deep_checked, false);
  assert.equal(item.source_fetch_used, true);
  assert.equal(item.source_fetch_status, 'failed');
  assert.equal(item.validation_mode, 'source_fetch');
  assert.equal(item.evidence_validation_status, 'fetch_failed_review_required');
  assert.equal(item.final_selection_blocked, false);
  assert.equal(item.editor_review_required, true);
  assert.equal(annotated.evidence_validation_status, 'fetch_failed_review_required');
});

test('source gap risk stays blocked even when source fetch fails', () => {
  const source = candidate('source-gap', { source_gap_risk: true });
  const evidence = validateCandidateEvidence([source], {
    sources: [{
      id: source.id,
      url: source.url,
      title: source.title,
      source_fetch_used: true,
      source_fetch_status: 'failed',
      source_fetch_error: 'timeout',
      validation_mode: 'source_fetch',
      claims: [{ claim: source.title, evidence_text: '' }]
    }]
  }, { newsletterDate: '2026-05-16' });
  const item = evidence.report.candidates[0];

  assert.equal(item.final_selection_blocked, true);
  assert.equal(item.evidence_validation_status, 'blocked');
  assert.ok(item.reasons.includes('source_gap_risk=true'));
});

// 같은 기사 URL이 registry 수집본과 gemini 발견본으로 두 번 들어오는 일은 상시로 일어난다.
// 두 사본은 id가 다르므로(수집본은 id 자체가 없다) 예전에는 서로 다른 후보로 세어졌고,
// 근거 수집 cap 12를 같은 URL이 두 칸씩 먹어 다른 출처가 밀려났다.
// cap은 "서로 다른 출처 몇 개를 확인할 것인가"를 세는 값이어야 한다.
test('evidence fetch cap counts distinct source urls, not duplicate candidate records', () => {
  const duplicatedUrlCount = 4;
  const singleUrlCount = 8;
  const candidates = [];
  for (let index = 0; index < duplicatedUrlCount; index += 1) {
    const url = `https://example.com/duplicated-${index}`;
    candidates.push(candidate(`registry-${index}`, {
      id: undefined,
      url,
      origin: 'source_registry',
      source_quality_score: 0.9
    }));
    candidates.push(candidate(`gemini-${index}`, {
      id: `gemini-${index}`,
      url,
      origin: 'gemini_discovery',
      source_quality_score: 0.9
    }));
  }
  for (let index = 0; index < singleUrlCount; index += 1) {
    candidates.push(candidate(`single-${index}`, {
      id: `single-${index}`,
      url: `https://example.com/single-${index}`,
      source_quality_score: 0.8
    }));
  }

  const targets = selectEvidenceFetchTargets(candidates, { clusters: [] }, { maxTargets: 12 });
  const distinctUrls = new Set(targets.map(item => item.url));

  // 서로 다른 URL 12개를 전부 확인할 수 있어야 한다. 중복 사본이 칸을 먹으면 8개에서 멈춘다.
  assert.equal(distinctUrls.size, duplicatedUrlCount + singleUrlCount);

  // 사본을 버리지는 않는다. 버리면 그 사본의 id로 근거를 조회할 때 fact가 없어
  // not_checked 로 조용히 통과하는 구멍이 그대로 남는다.
  assert.equal(targets.length, candidates.length);
});

// 그룹 순위를 '먼저 들어온 사본'으로 정하면 같은 URL에 강한 사본이 있어도 약한 사본 등급으로
// 그룹 전체가 밀린다. 2026-08-24 실데이터의 lore .../natalie.klaus 쌍이 정확히 이 모양이었다
// (registry review_candidate 0.758 + gemini strong_candidate 0.81).
test('a duplicated source is ranked by its strongest copy, not by the first one seen', () => {
  const url = 'https://example.com/mixed-strength';
  const weakFirst = candidate('registry-weak', {
    id: undefined,
    url,
    source_quality_bucket: 'review_candidate',
    source_quality_score: 0.2
  });
  const strongSecond = candidate('gemini-strong', {
    id: 'gemini-strong',
    url,
    source_quality_bucket: 'strong_candidate',
    source_quality_score: 0.9
  });
  const fillers = Array.from({ length: 12 }, (_, index) => candidate(`filler-${index}`, {
    id: `filler-${index}`,
    url: `https://example.com/filler-${index}`,
    source_quality_bucket: 'strong_candidate',
    source_quality_score: 0.5
  }));

  const targets = selectEvidenceFetchTargets([weakFirst, strongSecond, ...fillers], { clusters: [] }, { maxTargets: 12 });
  const distinctUrls = new Set(targets.map(item => item.url));

  // 약한 사본 등급으로 정렬하면 filler 12개에 밀려 이 출처가 통째로 잘린다.
  assert.equal(distinctUrls.has(url), true);
  // 살아남은 그룹은 사본을 전부 데려온다.
  assert.equal(targets.filter(item => item.url === url).length, 2);
});

// 한 그룹 안에서 사본을 합칠 때 쓰는 키는 근거 조회 id와 같아야 한다. candidateKey로 합치면
// id 없는 사본은 URL로 묶여 하나가 사라지는데, 근거 조회 id는 stableId([url, title])이라
// 제목이 다르면 서로 다른 id다 — 사라진 사본은 끝내 fact를 못 받고 not_checked 로 통과한다.
test('copies that resolve to different fact ids are both kept in the same source group', () => {
  const url = 'https://example.com/same-page';
  const targets = selectEvidenceFetchTargets([
    candidate('first', { id: undefined, url, title: 'Camera release notes' }),
    candidate('second', { id: undefined, url, title: 'Camera release notes (mirror)' })
  ], { clusters: [] }, { maxTargets: 12 });

  assert.equal(targets.length, 2);
  assert.equal(new Set(targets.map(item => item.title)).size, 2);
});

// 같은 문서가 www 유무·끝 슬래시·Android 문서의 hl 파라미터만 다르게 들어올 수 있다.
// raw URL로 묶으면 이런 쌍이 다시 두 칸을 먹는 원래 버그로 돌아간다.
test('source grouping normalizes host, trailing slash, and the android locale parameter', () => {
  const pairs = [
    ['https://www.example.com/camera-a/', 'https://example.com/camera-a'],
    ['https://developer.android.com/jetpack/camera?hl=ko', 'https://developer.android.com/jetpack/camera']
  ];
  for (const [left, right] of pairs) {
    const targets = selectEvidenceFetchTargets([
      candidate('left', { id: undefined, url: left }),
      candidate('right', { id: 'gemini-right', url: right })
    ], { clusters: [] }, { maxTargets: 1 });

    // 한 칸만 허용해도 두 사본이 함께 나온다 = 같은 출처 한 그룹으로 세었다는 뜻이다.
    assert.equal(targets.length, 2, `${left} 와 ${right} 가 한 그룹으로 묶여야 한다`);
  }
});

// cap 초과와 중복 사본이 동시에 있을 때, 잘리는 단위가 사본이 아니라 그룹이어야 한다.
// 그룹이 반쪽만 잘리면 남은 사본은 원문 없이 통과하고 잘린 사본은 fact를 잃는다.
test('when the cap truncates, it drops whole sources and never a partial copy set', () => {
  const maxTargets = 12;
  const distinctUrlCount = 20;
  const candidates = [];
  for (let index = 0; index < distinctUrlCount; index += 1) {
    const url = `https://example.com/source-${index}`;
    candidates.push(candidate(`registry-${index}`, { id: undefined, url, source_quality_score: 0.5 }));
    if (index % 2 === 0) {
      candidates.push(candidate(`gemini-${index}`, { id: `gemini-${index}`, url, source_quality_score: 0.5 }));
    }
  }

  const targets = selectEvidenceFetchTargets(candidates, { clusters: [] }, { maxTargets });
  const distinctUrls = new Set(targets.map(item => item.url));

  assert.equal(distinctUrls.size, maxTargets);
  for (const url of distinctUrls) {
    const expectedMemberCount = candidates.filter(item => item.url === url).length;
    assert.equal(targets.filter(item => item.url === url).length, expectedMemberCount, `${url} 그룹이 통째로 들어와야 한다`);
  }
});

// 중복 클러스터가 슬롯 수만큼 있어도 클러스터 밖 후보가 슬롯을 받는다.
// 사유는 compareEvidenceTargets 주석이 정본이다.
test('a strong candidate outside every duplicate cluster still gets a slot', () => {
  const maxTargets = 12;
  const clusterCanonicals = Array.from({ length: maxTargets }, (_, index) => candidate(`cluster-${index}`, {
    id: `cluster-${index}`,
    url: `https://example.com/cluster-${index}`,
    title: `Clustered camera source ${index}`,
    source_quality_bucket: 'review_candidate',
    source_quality_score: 0.2
  }));
  const outsider = candidate('outsider', {
    id: 'outsider',
    url: 'https://example.com/outsider',
    title: 'Unclustered camera source',
    source_quality_bucket: 'strong_candidate',
    source_quality_score: 0.95
  });

  const targets = selectEvidenceFetchTargets([...clusterCanonicals, outsider], {
    clusters: clusterCanonicals.map(item => ({
      duplicate_count: 1,
      canonical_url: item.url,
      canonical_title: item.title
    }))
  }, { maxTargets });

  assert.equal(targets.some(item => item.id === 'outsider'), true);
});

// 대표 우선 의도 자체는 남아야 한다. 다른 조건이 같으면 클러스터 대표가 앞선다.
// 대표의 stable_key를 일부러 사전순 뒤에 둔다. 앞에 두면 마지막 키인 stable_key만으로도
// 같은 결과가 나와서 canonical_rank를 지워도 통과하는 빈 단언이 된다.
test('cluster canonical still wins when quality signals tie', () => {
  const canonical = candidate('canonical', {
    id: 'zeta-canonical',
    url: 'https://example.com/canonical',
    title: 'Canonical camera source'
  });
  const plain = candidate('plain', {
    id: 'alpha-plain',
    url: 'https://example.com/plain',
    title: 'Plain camera source'
  });

  const targets = selectEvidenceFetchTargets([plain, canonical], {
    clusters: [{ duplicate_count: 1, canonical_url: canonical.url, canonical_title: canonical.title }]
  }, { maxTargets: 1 });

  assert.deepEqual(targets.map(item => item.id), ['zeta-canonical']);
});

// canonical_rank의 서열 위치를 잠근다. published_date보다 위로 올리면 오래된 대표가 최신
// 비대표를 이겨서 이 단언이 실패한다.
test('a newer non-canonical source outranks an older cluster canonical', () => {
  const canonical = candidate('canonical', {
    id: 'canonical',
    url: 'https://example.com/canonical',
    title: 'Canonical camera source',
    source_quality_score: 0.5,
    reliability: 'community',
    published_date: '2026-05-01'
  });
  const newer = candidate('newer', {
    id: 'newer',
    url: 'https://example.com/newer',
    title: 'Newer camera source',
    source_quality_score: 0.5,
    reliability: 'community',
    published_date: '2026-05-20'
  });

  const targets = selectEvidenceFetchTargets([canonical, newer], {
    clusters: [{ duplicate_count: 1, canonical_url: canonical.url, canonical_title: canonical.title }]
  }, { maxTargets: 1 });

  assert.deepEqual(targets.map(item => item.id), ['newer']);
});

// 발행할 수 없는 후보가 슬롯을 쓰고 발행할 후보가 밀리면 안 된다.
// 사유는 compareEvidenceTargets 주석이 정본이다.
test('a publishable candidate outranks a stronger candidate that cannot be published', () => {
  const unpublishable = candidate('unpublishable', {
    id: 'unpublishable',
    url: 'https://example.com/unpublishable',
    title: 'Watchlist camera source',
    finalSelectionEligibility: 'watchlist',
    source_quality_bucket: 'strong_candidate',
    source_quality_score: 0.99
  });
  const publishable = candidate('publishable', {
    id: 'publishable',
    url: 'https://example.com/publishable',
    title: 'Publishable camera source',
    finalSelectionEligibility: 'main',
    source_quality_bucket: 'review_candidate',
    source_quality_score: 0.1
  });

  const targets = selectEvidenceFetchTargets([unpublishable, publishable], {
    clusters: [{
      duplicate_count: 1,
      canonical_url: unpublishable.url,
      canonical_title: unpublishable.title
    }]
  }, { maxTargets: 1 });

  assert.deepEqual(targets.map(item => item.id), ['publishable']);
});

// not_checked 는 "자격이 없어 안 봤다"와 "cap에 밀려 못 봤다"를 구분하지 못한다. 앞은 정상이고
// 뒤는 발행될 기사가 근거 없이 나가는 경로라, 리포트만 보고는 어느 쪽인지 알 수 없었다.
test('candidates dropped by the fetch cap are reported apart from ineligible ones', () => {
  const maxTargets = 2;
  const candidates = Array.from({ length: 4 }, (_, index) => candidate(`in-${index}`, {
    id: `in-${index}`,
    url: `https://example.com/in-${index}`,
    source_quality_score: 0.9 - index / 100
  }));
  const ineligible = candidate('out', {
    id: 'out',
    url: 'https://example.com/out',
    finalSelectionEligibility: 'watchlist',
    source_quality_bucket: 'weak_candidate'
  });

  const groups = selectEvidenceFetchTargetGroups([...candidates, ineligible], { clusters: [] }, { maxTargets });

  assert.deepEqual(groups.selected.map(item => item.id), ['in-0', 'in-1']);
  assert.deepEqual(groups.capDropped.map(item => item.id), ['in-2', 'in-3']);

  const evidence = validateCandidateEvidence([...candidates, ineligible], {
    sources: groups.selected.map(item => ({
      id: item.id,
      url: item.url,
      title: item.title,
      source_fetch_used: true,
      source_fetch_status: 'success',
      validation_mode: 'source_fetch',
      claims: [{ claim: item.title, evidence_text: `${item.title} source evidence.` }]
    }))
  }, { newsletterDate: '2026-05-16', capDroppedCandidates: groups.capDropped });

  const byId = new Map(evidence.report.candidates.map(item => [item.candidate_id, item]));

  // cap에 밀린 후보만 표시된다. 자격이 없어 안 본 후보와 원문을 받은 후보는 그대로다.
  assert.equal(byId.get('in-2').evidence_fetch_cap_dropped, true);
  assert.equal(byId.get('in-3').evidence_fetch_cap_dropped, true);
  assert.equal(byId.get('in-0').evidence_fetch_cap_dropped, false);
  assert.equal(byId.get('out').evidence_fetch_cap_dropped, false);

  // reasons는 게이트 사유 전용으로 남는다. 비차단 진단은 섞이지 않는다.
  assert.deepEqual(byId.get('in-2').reasons, []);

  // 진단일 뿐이라 발행을 막지 않는다.
  assert.equal(byId.get('in-2').final_selection_blocked, false);
  assert.equal(byId.get('in-2').evidence_validation_status, 'not_checked');

  // counts는 status 히스토그램이라 합계가 후보 수와 같아야 한다.
  const countsTotal = Object.values(evidence.report.counts).reduce((sum, value) => sum + value, 0);
  assert.equal(countsTotal, 5);
  assert.deepEqual(evidence.report.evidence_fetch_cap, { dropped: 2, dropped_publishable: 2 });
});

// dropped에는 자격 없는 클러스터 대표가 섞인다. 그건 정상이라 따로 세어야
// "발행될 수 있었는데 근거를 못 받았다"를 읽을 수 있다.
test('the cap report separates publishable drops from ineligible cluster canonicals', () => {
  const publishable = Array.from({ length: 3 }, (_, index) => candidate(`pub-${index}`, {
    id: `pub-${index}`,
    url: `https://example.com/pub-${index}`,
    source_quality_score: 0.9 - index / 100
  }));
  const canonical = candidate('canonical', {
    id: 'canonical',
    url: 'https://example.com/canonical',
    title: 'Canonical camera source',
    finalSelectionEligibility: 'watchlist',
    source_quality_bucket: 'weak_candidate'
  });

  const groups = selectEvidenceFetchTargetGroups([...publishable, canonical], {
    clusters: [{ duplicate_count: 1, canonical_url: canonical.url, canonical_title: canonical.title }]
  }, { maxTargets: 2 });
  const evidence = validateCandidateEvidence([...publishable, canonical], { sources: [] }, {
    newsletterDate: '2026-05-16',
    capDroppedCandidates: groups.capDropped
  });

  // 밀린 것은 발행 가능 1건 + 자격 없는 대표 1건.
  assert.deepEqual(evidence.report.evidence_fetch_cap, { dropped: 2, dropped_publishable: 1 });
});

// cap이 자를 때 잘리는 단위는 그룹이다. 그룹의 사본 하나만 capDropped에 담기면 나머지 사본은
// 표시 없이 not_checked로 남아 이 변경이 없애려던 혼동이 그대로 재현된다.
test('every copy of a dropped source is reported as cap dropped', () => {
  const droppedUrl = 'https://example.com/dropped';
  const keeper = candidate('keeper', { id: 'keeper', url: 'https://example.com/keeper', source_quality_score: 0.9 });
  const copies = [
    candidate('registry-dropped', { id: undefined, url: droppedUrl, source_quality_score: 0.1 }),
    candidate('gemini-dropped', { id: 'gemini-dropped', url: droppedUrl, source_quality_score: 0.1 })
  ];

  const groups = selectEvidenceFetchTargetGroups([keeper, ...copies], { clusters: [] }, { maxTargets: 1 });
  const evidence = validateCandidateEvidence([keeper, ...copies], { sources: [] }, {
    newsletterDate: '2026-05-16',
    capDroppedCandidates: groups.capDropped
  });

  assert.equal(groups.capDropped.length, 2);
  const droppedFlags = evidence.report.candidates
    .filter(item => item.url === droppedUrl)
    .map(item => item.evidence_fetch_cap_dropped);
  assert.deepEqual(droppedFlags, [true, true]);
});

// 후보 레코드는 발행 자격을 camelCase와 snake_case 두 표기로 들고 온다. 근거 수집이 한쪽만
// 보면 다른 표기로 온 후보가 전부 자격 없음으로 떨어져, 슬롯 순위 1순위와 dropped_publishable
// 집계가 동시에 틀린다.
test('publishability is read from either the camelCase or the snake_case field', () => {
  const snakeOnly = {
    id: 'snake-only',
    title: 'Snake case camera candidate',
    url: 'https://example.com/snake-only',
    final_selection_eligibility: 'main',
    source_quality_bucket: 'review_candidate',
    duplicate_of_selected_source: false,
    source_gap_risk: false
  };
  const unpublishable = candidate('watchlist', {
    id: 'watchlist',
    url: 'https://example.com/watchlist',
    title: 'Watchlist camera source',
    finalSelectionEligibility: 'watchlist',
    source_quality_bucket: 'strong_candidate',
    source_quality_score: 0.99
  });

  // 자격이 슬롯 순위 1순위다. snake_case를 못 읽으면 강한 watchlist 후보에게 진다.
  const groups = selectEvidenceFetchTargetGroups([unpublishable, snakeOnly], {
    clusters: [{
      duplicate_count: 1,
      canonical_url: unpublishable.url,
      canonical_title: unpublishable.title
    }]
  }, { maxTargets: 1 });
  assert.deepEqual(groups.selected.map(item => item.id), ['snake-only']);

  // 밀린 쪽 집계에서도 같은 표기를 읽어야 한다. snake_case를 못 읽으면 dropped는 1인데
  // dropped_publishable이 0으로 남아, 발행 가능한 후보를 놓친 사실이 리포트에서 사라진다.
  const stronger = candidate('stronger', {
    id: 'stronger',
    url: 'https://example.com/stronger',
    source_quality_score: 0.99
  });
  const dropped = selectEvidenceFetchTargetGroups([stronger, snakeOnly], { clusters: [] }, { maxTargets: 1 });
  const evidence = validateCandidateEvidence([stronger, snakeOnly], { sources: [] }, {
    newsletterDate: '2026-05-16',
    capDroppedCandidates: dropped.capDropped
  });

  assert.deepEqual(dropped.capDropped.map(item => item.id), ['snake-only']);
  assert.deepEqual(evidence.report.evidence_fetch_cap, { dropped: 1, dropped_publishable: 1 });
});

// 빈 본문은 근거 불충분이 아니라 fetch 문제다. 실패와 같은 층으로 다루지 않으면 원문을
// 못 받았다는 같은 사실이 한쪽은 선정을 통과하고 다른 쪽은 하드 제외로 갈린다(#1108).
// 여기서 켜지는 후보 단위 editor_review_required를 읽는 코드는 src/에 없다. 리포트와 후보
// payload에 값으로 남을 뿐이라, 사람이 검토하는 게이트가 아니라 "차단되지 않았다"는 표시다.
test('an empty source body is treated like a fetch failure instead of blocking selection', () => {
  const source = candidate('empty-body');
  const evidence = validateCandidateEvidence([source], {
    sources: [{
      id: source.id,
      url: source.url,
      title: source.title,
      source_fetch_used: true,
      source_fetch_status: 'empty',
      source_fetch_error: 'fetch returned an empty body',
      validation_mode: 'source_fetch',
      claims: [{ claim: source.title, evidence_text: '' }]
    }]
  }, { newsletterDate: '2026-05-16' });
  const item = evidence.report.candidates[0];

  assert.equal(item.deep_checked, false);
  assert.equal(item.evidence_validation_status, 'fetch_failed_review_required');
  assert.equal(item.final_selection_blocked, false);
  assert.equal(item.editor_review_required, true);
  assert.ok(item.reasons.includes('source_fetch_failed'));
});
