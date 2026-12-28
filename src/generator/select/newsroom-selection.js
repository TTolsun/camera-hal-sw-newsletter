const { weeklyKeyForDate } = require('../reporter/weekly-newsletter');
const { reviewProductivity, orderWithProductivity, modelAnnouncement } = require('./productivity-review');
const { cameraReview, reviewPriority } = require('../../shared/domain/camera-review');
const { orderEvents, eventKey } = require('./issue-events');
const { ensureArray } = require('../../shared/common/value-coercion');
const { compareEditorialPriority, hasDriverArticleCapacity } = require('../../shared/domain/aosp-camera-scope');
const {
  normalizeShortlistReport
} = require('./selection-diagnostics');
const {
  SHORTLIST_CAP,
  RESERVE_MIN_CANDIDATES,
  RESERVE_MAX_CANDIDATES,
  MIN_FINAL_ARTICLES,
  MAX_FINAL_ARTICLES,
  ABSOLUTE_MIN_REVIEWABLE_ARTICLES,
  MIN_NON_FALLBACK_PUBLISH_READY_ARTICLES,
  DIRECT_AOSP_CAMERA_OR_DRIVER_BUCKETS,
  MAIN_ARTICLE_SCORE_THRESHOLD,
  MIN_CAMERA_HAL_DIRECTNESS,
  MIN_SCOPE_RELEVANCE,
  LINKED_EVIDENCE_RUNTIME_BONUS,
  LINKED_EVIDENCE_WATCH_PENALTY,
  COMPOSITION_MODES
} = require('./selection-policy-constants');
const {
  normalizeUrl,
  normalizedUrlHash,
  normalizeTitle,
  titleSimilarity
} = require('../../shared/common/selection-normalizers');
const {
  text,
  number,
  publishedDate,
  selectionDateEvidence,
  selectionDate,
  datePrecision,
  freshnessAnchorDate,
  candidateUrl,
  candidateSource,
  isEvidenceUnchecked
} = require('./selection-candidate-fields');
const {
  coverageForAnchorDate,
  coverageAgeDays,
  classifyCoverageWindow
} = require('../../shared/common/coverage-week');
const {
  candidateScope,
  isForbiddenMainScope,
  exclusionReasons,
  hasConcreteApiComponent,
  hasFallbackRelevanceHint,
  hasPlatformSignalTerm,
  hasAiValue,
  hasCameraPlatformValue,
  hasCppFallbackValue,
  optionalAiCppBonus,
  scoreCandidate,
  scoreFilterReasons
} = require('./selection-candidate-scoring');
const {
  selectionWarnings,
  selectionErrors,
  reviewCompositionGatePasses,
  publishReadyGateReasonSummary,
  publishReadyGateReasonCodes,
  publishGatePasses,
  summarizeExclusionReasons,
  summarizeBuckets,
  groupSummary,
  compositionSummary,
  candidatePoolPreflightSummary,
  candidatePoolShortageReasonCodes,
  sourceParserHintsFromShortage,
  selectionShortageHints,
  compositionMode,
  compositionReason
} = require('./selection-composition-gates');
const {
  cameraReleasePageKey,
  cameraReleaseVersionRank,
  hasSourceExtractionBullet,
  selectedHasSameCameraReleasePage
} = require('./camera-release-notes');
const {
  buildCoverageLookup,
  isPlannedNonMain
} = require('./coverage-reconciliation');
const {
  BUCKETS
} = require('../../shared/domain/aosp-camera-scope');
const {
  ANDROID_NATIVE_TOOLING_GROUP_KEY,
  NATIVE_TOOLING_WORKFLOW_TYPE,
  attachRelatedContextToSelected,
  excludeParentRoundupContainers,
  candidateGroupKey,
  groupCoverageSummary,
  seriesKey,
  seriesPatchNumber
} = require('../../shared/common/article-groups');
const {
  dateQualityForCandidate,
  monthRangeOverlapsWindow
} = require('../../shared/common/date-signals');
const {
  articleIdentityKey
} = require('../../shared/common/article-identity');
const {
  annotateArticleExposure,
  everCoveredAsNewsletterArticle,
  newsletterArticleRecordCount,
  readExposureHistory
} = require('../reporter/article-exposure-history');
const {
  applyHomepageHeadlineSelection,
  candidateDateEvidence,
  candidateQualityFlags,
  computeHeadlineScore,
  readHomepageHeadlineState
} = require('../reporter/homepage-headline');
const {
  POLICY_REL_PATH,
  articlePolicy,
  candidatePoolPreflightPolicy,
  getCatchUpPolicy,
  getHeadlinePolicy,
  getMailingListPatchMainArticlePolicy,
  getPublishModePolicy,
  getPublishReadyCompositionPolicy,
  getSelectionWindowPolicy
} = require('../../shared/common/newsletter-policy');
const { resolvePublishMode } = require('./publish-mode');
const {
  applyMailingListPatchEligibilityToCandidate
} = require('./mailing-list-patch-eligibility');

const publishReadyCompositionPolicy = getPublishReadyCompositionPolicy();

// month 정밀도 후보(AOSP Site Updates의 월별 묶음 행)는 그 달 어느 날의 변경인지 알 수 없어
// 날짜가 달의 1일로 채워진다. 나이는 계속 1일 기준(가장 오래된 쪽)으로 보수적으로 재서 main
// 선정 창 등급을 느슨하게 만들지 않는다. 다만 stale 탈락만은 달 범위 겹침으로 구제한다 —
// 수집(withinLookback)도 같은 겹침 판정을 쓰는데 선정만 1일 기준 점으로 잘라내면 같은 후보가
// 수집에는 들어오고 선정에서 통째로 사라진다. 실측 2026-08-10: AOSP Camera ITS 문서 갱신
// 2건("sub-camera testing 가이드", "scene0 fast-FAIL 설명")이 40일령으로 계산돼 reference
// 창(35일) 밖으로 밀려 참고 섹션에도 남지 않았다.
// 겹침 판정 방식만 같고 창 길이는 서로 다른 knob이다(수집=runtimeConfig.lookbackDays,
// 선정=policy.referenceContextDays). 두 값을 계약으로 묶지는 않는다.
// 창 상한만 coverage 주의 끝(E, coverage_end_exclusive_at)으로 바꾼다 — 실행일(오늘)을
// 상한으로 쓰면 같은 후보가 실행 요일에 따라 구제 여부가 흔들린다. coverage 앵커는 실행
// 요일과 무관하게 고정되므로 이 겹침 판정도 고정된다.
function monthRangeStillInReferenceWindow(candidate, coverage, policy) {
  if (datePrecision(candidate) !== 'month') return false;
  const windowEndMs = new Date(coverage.coverage_end_exclusive_at).getTime();
  const windowStartMs = windowEndMs - policy.referenceContextDays * 24 * 60 * 60 * 1000;
  return monthRangeOverlapsWindow(selectionDate(candidate), windowStartMs, windowEndMs);
}

// 선정 창(primary/fallback/reference/stale)의 시간 anchor는 실행일(오늘)이 아니라 직전
// 완결 UTC ISO 주(coverage)다 — 같은 기사가 실행 요일에 따라 다른 창에 떨어지는 mislabel을
// 막는다. classifyCoverageWindow가 나이 등급을 매기고, 여기서는 문구·month 겹침 구제만 얹는다.
// newsletterDate가 비었거나 형식이 안 맞으면(레거시 호출부 호환) 오늘(KST)로 채운다 — 이
// 함수 자체는 항상 이렇게 동작했고, anchor 누락을 막는 책임은 상위 진입점
// (selectFinalArticlesWithDiagnostics)의 throw가 진다.
function freshnessWindowMetadata(candidate, newsletterDate, policy = getSelectionWindowPolicy(), options = {}) {
  const anchorDate = freshnessAnchorDate(newsletterDate);
  const coverage = coverageForAnchorDate(anchorDate, options.coverageWeekKeyOverride);
  const publishedAt = selectionDate(candidate);
  const ageDays = coverageAgeDays(publishedAt, coverage);
  // primarySelectionDays는 coverage 주(ISO 7일) 구조 자체라 분류에 쓰지 않는다 — fallback/
  // reference 경계만 정책값을 그대로 넘겨 노브가 실제로 동작하게 한다(기본 21/35).
  const classification = classifyCoverageWindow(publishedAt, coverage, {
    fallbackDays: policy.fallbackSelectionDays,
    referenceDays: policy.referenceContextDays
  });
  const precision = datePrecision(candidate);
  const precisionNote = precision === 'month' ? 'month-level date precision; ' : '';
  const dateEvidence = selectionDateEvidence(candidate);
  const dateLabel = dateEvidence.date_field === 'effective_date' ? 'effective_date' : 'published';
  const coverageWeekLabel = `coverage week ${coverage.coverage_week_key} (${coverage.coverage_start_date} to ${coverage.coverage_end_date})`;

  if (classification === 'unknown') {
    return {
      freshness_window: 'unknown',
      days_since_published: null,
      selection_window_reason: 'missing or invalid published date'
    };
  }

  if (classification === 'not_yet_eligible') {
    return {
      freshness_window: 'not_yet_eligible',
      days_since_published: ageDays,
      selection_window_reason: `${precisionNote}${dateLabel} date is after ${coverageWeekLabel} ends; not yet eligible for this coverage week`
    };
  }

  if (classification === 'primary') {
    return {
      freshness_window: 'primary',
      days_since_published: ageDays,
      selection_window_reason: `${precisionNote}within ${coverageWeekLabel} (based on ${dateLabel})`
    };
  }

  if (classification === 'fallback') {
    return {
      freshness_window: 'fallback',
      days_since_published: ageDays,
      selection_window_reason: `${precisionNote}${ageDays} day(s) before ${coverageWeekLabel}; within fallback window (based on ${dateLabel})`
    };
  }

  if (classification === 'reference') {
    return {
      freshness_window: 'reference',
      days_since_published: ageDays,
      selection_window_reason: `${precisionNote}${ageDays} day(s) before ${coverageWeekLabel}; within reference window (based on ${dateLabel})`
    };
  }

  if (monthRangeStillInReferenceWindow(candidate, coverage, policy)) {
    return {
      freshness_window: 'reference',
      days_since_published: ageDays,
      selection_window_reason: `${precisionNote}month range still overlaps ${coverageWeekLabel}'s reference window (based on ${dateLabel})`
    };
  }

  return {
    freshness_window: 'stale',
    days_since_published: ageDays,
    selection_window_reason: `${precisionNote}older than ${coverageWeekLabel}'s reference window (based on ${dateLabel})`
  };
}

// Gerrit 변경 후보(#1033)와 AOSP 릴리스 드롭 후보는 제목도 URL도 절대 겹치지 않는다 - 드롭 후보는
// 저장소당 집계 1건이고 Gerrit 후보는 변경 1건이다. 같은 변경인지 알 수 있는 건 Change-Id와 commit
// SHA뿐이라, 그 둘로만 판단한다.
function coveredChangeKeys(candidate) {
  return new Set([
    ...ensureArray(candidate.covered_gerrit_change_ids),
    ...ensureArray(candidate.covered_commit_shas)
  ].map(value => text(value).toLowerCase()).filter(Boolean));
}

function releaseDropCoversGerritChange(dropCandidate, gerritCandidate) {
  const changeId = text(gerritCandidate.gerrit_change_id).toLowerCase();
  const commitSha = text(gerritCandidate.gerrit_commit_sha).toLowerCase();
  if (!changeId && !commitSha) return false;
  const covered = coveredChangeKeys(dropCandidate);
  if (covered.size === 0) return false;
  return (changeId && covered.has(changeId)) || (commitSha && covered.has(commitSha));
}

// 어느 쪽이 드롭이고 어느 쪽이 Gerrit인지는 호출 순서로 정해지지 않는다. 양방향으로 본다.
function coverSameGerritChange(left, right) {
  return releaseDropCoversGerritChange(left, right) || releaseDropCoversGerritChange(right, left);
}

function candidatesAreDuplicate(left, right) {
  // 같은 패치 시리즈(lore.kernel.org cover letter + 각 패치, patchwork.libcamera.org 시리즈 조각)는
  // URL/title이 모두 달라도 하나의 main 기사로 묶어야 한다. 시리즈 키가 같으면 즉시 중복으로 본다.
  const leftSeries = seriesKey(left);
  if (leftSeries && leftSeries === seriesKey(right)) return true;
  if (coverSameGerritChange(left, right)) return true;
  const leftUrl = normalizeUrl(candidateUrl(left));
  const rightUrl = normalizeUrl(candidateUrl(right));
  if (leftUrl && rightUrl && leftUrl === rightUrl) return true;
  if (normalizeTitle(left.title) && normalizeTitle(left.title) === normalizeTitle(right.title)) return true;
  if (titleSimilarity(left.title, right.title) >= 0.82) return true;
  const leftSource = normalizeTitle(candidateSource(left));
  const rightSource = normalizeTitle(candidateSource(right));
  return leftSource &&
    leftSource === rightSource &&
    publishedDate(left) &&
    publishedDate(left) === publishedDate(right) &&
    titleSimilarity(left.title, right.title) >= 0.68;
}

// 중복 두 후보 중 새 후보를 대표로 세울 때 어떤 규칙이 이겼는지 그대로 적는다. 규칙이 셋인데
// 사유 문구가 하나로 고정돼 있으면, CameraX와 무관한 대체까지 "CameraX release-note"라고 기록된다.
function duplicatePreferenceReason(candidate, existing) {
  if (releaseDropCoversGerritChange(candidate, existing)) {
    return 'landed AOSP release drop covers the same Change-Id as the Gerrit change candidate';
  }
  if (seriesKey(candidate) && seriesKey(candidate) === seriesKey(existing)) {
    return 'lower patch number in the same series supersedes the earlier representative';
  }
  return 'duplicate CameraX release-note body candidate supersedes discovery row';
}

function shouldPreferDuplicateCandidate(candidate, existing) {
  // 릴리스 드롭이 같은 변경을 이미 실어 왔다면 landed 쪽을 대표로 남긴다. 제안 후보를 남기고 드롭을
  // 버리면 그 드롭이 함께 세던 나머지 camera 커밋이 통째로 사라진다(드롭은 저장소당 집계 1건이다).
  if (releaseDropCoversGerritChange(candidate, existing)) return true;
  if (releaseDropCoversGerritChange(existing, candidate)) return false;
  // 같은 패치 시리즈면 patch 번호가 낮은 쪽(cover letter 0)을 대표로 남긴다.
  const candidateSeries = seriesKey(candidate);
  if (candidateSeries && candidateSeries === seriesKey(existing)) {
    return seriesPatchNumber(candidate) < seriesPatchNumber(existing);
  }
  const candidateCameraPage = cameraReleasePageKey(candidate);
  const existingCameraPage = cameraReleasePageKey(existing);
  if (candidateCameraPage && existingCameraPage && candidateCameraPage === existingCameraPage) {
    if (hasSourceExtractionBullet(candidate) && !hasSourceExtractionBullet(existing)) return true;
    if (!hasSourceExtractionBullet(candidate) && hasSourceExtractionBullet(existing)) return false;
    const candidateRank = cameraReleaseVersionRank(candidate);
    const existingRank = cameraReleaseVersionRank(existing);
    return candidateRank.kind < existingRank.kind ||
      (candidateRank.kind === existingRank.kind && candidateRank.weight > existingRank.weight);
  }
  return false;
}

function decorateCandidate(rawCandidate, newsletterDate, options = {}) {
  // Upgrade strong-evidence project mailing-list patches to main-article
  // eligible here, at the single per-candidate decoration point, so the
  // upgraded source quality flows through the shortlist, reporter input,
  // editor validation, and the quality gate alike.
  const candidate = applyMailingListPatchEligibilityToCandidate(
    rawCandidate,
    options.mailingListPatchPolicy || getMailingListPatchMainArticlePolicy()
  );
  const selectionWindowPolicy = options.selectionWindowPolicy || getSelectionWindowPolicy();
  const scope = candidateScope(candidate);
  const score_breakdown = scoreCandidate(candidate, newsletterDate, options.coverageWeekKeyOverride);
  const headline = computeHeadlineScore({
    ...candidate,
    ...scope,
    score_breakdown
  }, options.headlinePolicy || getHeadlinePolicy());
  const score_filter_reasons = scoreFilterReasons(score_breakdown);
  const windowMetadata = freshnessWindowMetadata(candidate, newsletterDate, selectionWindowPolicy, {
    coverageWeekKeyOverride: options.coverageWeekKeyOverride
  });
  return {
    ...candidate,
    ...scope,
    article_group_key: candidate.article_group_key ||
      (scope.relevance_bucket === BUCKETS.CPP_AI_TOOLING_FALLBACK &&
        text(scope.tooling_workflow_type || candidate.tooling_workflow_type) === NATIVE_TOOLING_WORKFLOW_TYPE
        ? ANDROID_NATIVE_TOOLING_GROUP_KEY
        : candidateGroupKey({ ...candidate, ...scope })),
    tooling_workflow_type: text(candidate.tooling_workflow_type || scope.tooling_workflow_type),
    native_workflow_evidence_score: number(candidate.native_workflow_evidence_score ?? scope.native_workflow_evidence_score),
    ...windowMetadata,
    camera_review_signals: cameraReview({ ...candidate, ...scope }),
    url: candidateUrl(candidate),
    published_date: publishedDate(candidate),
    effective_date: text(candidate.effective_date || candidate.effectiveDate),
    date_source: text(candidate.date_source),
    date_confidence: number(candidate.date_confidence),
    date_evidence_url: text(candidate.date_evidence_url || candidate.dateEvidenceUrl),
    date_quality: dateQualityForCandidate(candidate),
    source: candidateSource(candidate),
    selected: false,
    selected_for_editor: false,
    article_identity_key: articleIdentityKey({ ...candidate, ...scope }),
    deterministic_score: score_breakdown.total,
    score_breakdown,
    headline_score: headline.headline_score,
    headline_score_breakdown: headline.score_breakdown,
    date_evidence: candidateDateEvidence(candidate),
    quality_flags: candidateQualityFlags(candidate),
    main_article_score_eligible: score_filter_reasons.length === 0,
    score_filter_reasons,
    exclusion_reasons: hasDriverArticleCapacity([], { ...candidate, ...scope })
      ? exclusionReasons(candidate)
      : [...exclusionReasons(candidate), 'driver_topic_excluded'],
    normalized_url: normalizeUrl(candidateUrl(candidate)),
    url_hash: normalizedUrlHash(candidateUrl(candidate)),
    ai_slot_candidate: hasAiValue(candidate),
    camera_platform_candidate: hasCameraPlatformValue(candidate),
    cpp_fallback_candidate: hasCppFallbackValue(candidate),
    optional_ai_cpp_candidate: optionalAiCppBonus(candidate) > 0
  };
}

// Tests can reveal product issues. Deprioritize only explicit test maintenance
// backed by a test path, or an author's cleanup label, never a test path alone.
function maintenanceRank(item) {
  if (item.gerrit_change_status !== 'MERGED' || item.relevance_bucket !== BUCKETS.DIRECT_AOSP_CAMERA) return 0;
  if (/^\[(?:cleanup|refactor)\]/i.test(item.title)) return 1;
  return Number(/\/src\/(?:androidTest|test)\//.test(item.api_or_component) &&
    /\b(?:test (?:teardown|backgrounding|setup|fixtures?)|test-only|unit tests?)\b/i.test(item.title));
}

function deterministicCandidateSort(a, b) {
  const bothNativeToolingGroup = a.article_group_key === ANDROID_NATIVE_TOOLING_GROUP_KEY &&
    b.article_group_key === ANDROID_NATIVE_TOOLING_GROUP_KEY;
  if (bothNativeToolingGroup) {
    const sourceQualityRank = value => text(value.source_quality_status) === 'allowed' ? 1 : 0;
    const datedOfficialRank = value => (text(value.reliability) === 'official' && publishedDate(value)) ? 1 : 0;
    const childRank = value => text(value.sourceType || value.source_type) === 'roundup_child' || text(value.parentUrl || value.parent_url) ? 1 : 0;
    return sourceQualityRank(b) - sourceQualityRank(a) ||
      number(b.source_gap_risk === false) - number(a.source_gap_risk === false) ||
      datedOfficialRank(b) - datedOfficialRank(a) ||
      number(b.native_workflow_evidence_score) - number(a.native_workflow_evidence_score) ||
      childRank(b) - childRank(a) ||
      number(b.context_usage_allowed === true) - number(a.context_usage_allowed === true) ||
      normalizeUrl(candidateUrl(a)).localeCompare(normalizeUrl(candidateUrl(b))) ||
      normalizeTitle(a.title).localeCompare(normalizeTitle(b.title));
  }
  return compareEditorialPriority(a, b) ||
    cameraReleaseVersionRank(a).kind - cameraReleaseVersionRank(b).kind ||
    cameraReleaseVersionRank(b).weight - cameraReleaseVersionRank(a).weight ||
    maintenanceRank(a) - maintenanceRank(b) ||
    b.deterministic_score - a.deterministic_score ||
    b.score_breakdown.camera_hal_directness - a.score_breakdown.camera_hal_directness ||
    b.score_breakdown.scope_relevance - a.score_breakdown.scope_relevance ||
    b.score_breakdown.evidence_specificity - a.score_breakdown.evidence_specificity ||
    reviewPriority(b.camera_review_signals) - reviewPriority(a.camera_review_signals) ||
    normalizeTitle(a.title).localeCompare(normalizeTitle(b.title));
}

function selectionWindowExclusionReason(candidate) {
  const window = text(candidate.freshness_window);
  if (window === 'reference') return 'reference_not_main';
  if (window === 'stale') return 'stale_not_main';
  if (window === 'unknown') return 'unknown_not_main';
  if (window === 'not_yet_eligible') return 'not_yet_eligible_not_main';
  return '';
}

function appendSelectionWindowExclusion(candidate) {
  const reason = selectionWindowExclusionReason(candidate);
  if (!reason) return candidate;
  const marker = `selection_window=${reason}`;
  return {
    ...candidate,
    selection_window_exclusion_reason: reason,
    exclusion_reasons: [...new Set([...ensureArray(candidate.exclusion_reasons), marker])]
  };
}

function isMainSelectionWindow(candidate) {
  return ['primary', 'fallback'].includes(text(candidate.freshness_window));
}

function partitionSelectionWindows(candidates) {
  const primary = [];
  const fallback = [];
  const reference = [];
  const windowExcluded = [];
  const notYetEligible = [];

  for (const candidate of ensureArray(candidates)) {
    const window = text(candidate.freshness_window);
    if (window === 'primary') {
      primary.push(candidate);
    } else if (window === 'fallback') {
      fallback.push(candidate);
    } else if (window === 'not_yet_eligible') {
      // E(coverage 주 끝) 이후에 발행된 후보는 stale/reference와 다른 이유로 제외된다 —
      // 오래된 게 아니라 아직 이 coverage 주에 들어오지 않았을 뿐이다. 참고 섹션에도
      // 넣지 않는다(참고는 지난 신호를 보여주는 자리이지, 아직 오지 않은 다음 주 신호를
      // 미리 보여주는 자리가 아니다). 별도 진단 카운트(not_yet_eligible_count)로만 남긴다.
      notYetEligible.push(appendSelectionWindowExclusion(candidate));
    } else {
      const excluded = appendSelectionWindowExclusion(candidate);
      windowExcluded.push(excluded);
      if (window === 'reference') {
        reference.push(excluded);
      }
    }
  }

  return {
    primary,
    fallback,
    reference,
    windowExcluded,
    notYetEligible
  };
}

function summarizeSelectionWindowExclusions(excluded) {
  const counts = new Map();
  for (const candidate of ensureArray(excluded)) {
    const reason = text(candidate.selection_window_exclusion_reason);
    if (!reason) continue;
    counts.set(reason, (counts.get(reason) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason));
}

function buildEligibleShortlist(rawCandidates, newsletterDate, cap = SHORTLIST_CAP, options = {}) {
  const excluded = [];
  const eligible = [];
  const decorateOptions = {
    selectionWindowPolicy: options.selectionWindowPolicy,
    coverageWeekKeyOverride: options.coverageWeekKeyOverride
  };
  const inputs = ensureArray(rawCandidates).map(item => decorateCandidate(item, newsletterDate, decorateOptions));
  if (options.issuePlanning) inputs.sort((a, b) => deterministicCandidateSort(a, b) || candidateUrl(a).localeCompare(candidateUrl(b)));
  for (const candidate of inputs) {
    if (candidate.exclusion_reasons.length > 0) {
      excluded.push(appendSelectionWindowExclusion(candidate));
      continue;
    }
    const duplicateIndex = eligible.findIndex(existing => candidatesAreDuplicate(existing, candidate) ||
      (options.issuePlanning && eventKey(candidate) && eventKey(existing) === eventKey(candidate) &&
        (existing.freshness_window === candidate.freshness_window ||
          (isMainSelectionWindow(existing) && isMainSelectionWindow(candidate)))));
    if (duplicateIndex >= 0) {
      const previous = eligible[duplicateIndex];
      const pairedWindows = options.issuePlanning && eventKey(candidate).startsWith('compatibility:') &&
        eventKey(previous) === eventKey(candidate) && previous.freshness_window !== candidate.freshness_window;
      if (pairedWindows ? candidate.freshness_window === 'primary' : shouldPreferDuplicateCandidate(candidate, previous)) {
        excluded.push(appendSelectionWindowExclusion({
          ...eligible[duplicateIndex],
          exclusion_reasons: [pairedWindows ? 'duplicate URL or near-duplicate title' : duplicatePreferenceReason(candidate, previous)]
        }));
        eligible[duplicateIndex] = candidate;
        continue;
      }
      excluded.push(appendSelectionWindowExclusion({
        ...candidate,
        exclusion_reasons: ['duplicate URL or near-duplicate title']
      }));
      continue;
    }
    eligible.push(candidate);
  }

  eligible.sort(deterministicCandidateSort);
  const windows = partitionSelectionWindows(eligible);
  if (options.issuePlanning) {
    windows.primary = orderEvents(windows.primary);
    windows.fallback = orderEvents(windows.fallback);
  }
  const mainSelectionCandidates = [...windows.primary, ...windows.fallback];

  return {
    shortlist: mainSelectionCandidates.slice(0, cap),
    selectionPools: {
      primary: windows.primary,
      fallback: windows.fallback
    },
    excluded: excluded.concat(windows.windowExcluded).concat(windows.notYetEligible),
    referenceContextCandidates: windows.reference.slice(0, cap),
    windowCandidateCounts: {
      primary: windows.primary.length,
      fallback: windows.fallback.length,
      reference: windows.reference.length,
      excluded: windows.windowExcluded.length,
      not_yet_eligible: windows.notYetEligible.length
    },
    notYetEligibleCount: windows.notYetEligible.length
  };
}

function pushUnique(selected, candidate, slot) {
  if (!candidate) return false;
  if (!hasDriverArticleCapacity(selected, candidate)) return false;
  if (selectedHasSameCameraReleasePage(selected, candidate)) return false;
  if (selected.some(existing => candidatesAreDuplicate(existing, candidate))) return false;
  const isFallback = text(candidate.freshness_window) === 'fallback';
  selected.push({
    ...candidate,
    selected: true,
    selected_for_editor: true,
    fallback_window_promoted: isFallback,
    selection_window_stage: isFallback ? 'fallback' : 'primary',
    selection_slot: slot
  });
  return true;
}

function reserveCandidates(shortlist, selected, options = {}) {
  const minReserve = options.minReserve ?? RESERVE_MIN_CANDIDATES;
  const maxReserve = options.maxReserve ?? RESERVE_MAX_CANDIDATES;
  const selectedUrls = new Set(ensureArray(selected).map(candidate => candidate.normalized_url));
  const reserve = [];
  const mainSelectionCandidates = ensureArray(shortlist).filter(candidate =>
    isMainSelectionWindow(candidate) && hasDriverArticleCapacity([], candidate) && !reviewProductivity(candidate));
  const primaryReserveCandidates = mainSelectionCandidates.filter(candidate => text(candidate.freshness_window) === 'primary');
  const fallbackReserveCandidates = mainSelectionCandidates.filter(candidate => text(candidate.freshness_window) === 'fallback');
  for (const candidate of primaryReserveCandidates) {
    if (reserve.length >= maxReserve) break;
    if (selectedUrls.has(candidate.normalized_url)) continue;
    if (candidate.main_article_score_eligible === false) continue;
    if (isForbiddenMainScope(candidate)) continue;
    reserve.push({
      ...candidate,
      selected: false,
      selected_for_editor: false,
      final_selected: false,
      fallback_window_reserve: false,
      reserve_candidate: true,
      selection_stage: 'deterministic-reserve',
      selection_window_stage: 'primary_reserve',
      selection_slot: 'reserve'
    });
  }
  if (reserve.length < minReserve) {
    for (const candidate of fallbackReserveCandidates) {
      if (reserve.length >= maxReserve) break;
      if (selectedUrls.has(candidate.normalized_url)) continue;
      if (reserve.some(existing => existing.normalized_url === candidate.normalized_url)) continue;
      if (candidate.main_article_score_eligible === false) continue;
      reserve.push({
        ...candidate,
        selected: false,
        selected_for_editor: false,
        final_selected: false,
        fallback_window_reserve: true,
        reserve_candidate: true,
        selection_stage: 'deterministic-reserve',
        selection_window_stage: 'fallback_reserve',
        selection_slot: isForbiddenMainScope(candidate)
          ? 'thin-week-watchlist-reserve'
          : 'reserve'
      });
    }
  }
  return reserve;
}

// 소스 정책이 main을 명시적으로 차단한 후보(#1126). main 슬롯에서만 빼고 reserve·참고 레인에는
// 남겨야 하므로 main_article_score_eligible(공유 길목)에 섞지 않고 별도 술어로 둔다.
//
// 명시적 `=== false`인 이유: 승급 가드(coverage-reconciliation.js isDeterministicallyMainEligible)는
// LLM이 reserve에서 main으로 올릴 때 "명시적 허용"을 요구해 `!== true`지만, 결정론 선정은
// "명시적 차단"만 존중한다. 플래그가 없는 후보(discovery 경로, 맨몸 테스트 fixture)를 로컬과
// 프로덕션이 다르게 다루지 않기 위해서다. editor hard block(editor-output-contract.js)도
// 신호가 있을 때만 판정하므로 같은 방향이다.
//
// flat 필드를 읽는 이유: 수집기와 메일링 리스트 승급이 canonical source_quality와 flat 필드를
// 함께 쓰고(sourceQualityFlatFields), normalizeSourceQuality는 canonical이 없으면 부분 필드로
// 재분류해 파이프라인이 persist한 적 없는 판정(true든 false든)을 만들어 내므로 여기서 부르면
// 안 된다.
function isBlockedByMainArticleSourcePolicy(candidate) {
  return candidate.main_article_source_allowed === false;
}

// main 슬롯 게이트 두 곳(selectFinalArticlesFromPool의 mainEligible, release-class catch-up pool)이
// 공유하는 술어 묶음. main_article_score_eligible(점수 게이트)이 덮지 않는 main 전용 술어는
// 소스 정책 차단(#1126)과 원문 미수신(#1108, isEvidenceUnchecked — 정의는
// selection-candidate-fields.js, 승급 가드와 공유) 둘이다. 둘 다 명시적 신호가 있을 때만 차단해
// 플래그 없는 후보를 로컬과 프로덕션이 다르게 다루지 않는다. reserve 루프는 이 술어를 보지
// 않으므로 걸러진 후보는 reserve·참고 레인에 남는다.
function isMainSlotEligible(candidate) {
  return candidate.main_article_score_eligible !== false &&
    !isBlockedByMainArticleSourcePolicy(candidate) &&
    !isEvidenceUnchecked(candidate);
}

// 관측(#1108): 주어진 풀에서 원문 미수신 하나 때문에 main 자격을 잃는 후보. 다른 main 술어는
// 통과한 후보만 센다 — 어차피 main이 못 되던 후보까지 세면 이 게이트의 몫이 아니게 된다.
// "슬롯을 잃었다"가 아니라 "자격을 잃었다"다: 풀에는 슬롯 경쟁까지 가지 않는 후보도 있다.
function evidenceUncheckedMainBlocked(candidates) {
  return ensureArray(candidates).filter(candidate =>
    candidate.main_article_score_eligible !== false &&
    !isBlockedByMainArticleSourcePolicy(candidate) &&
    isEvidenceUnchecked(candidate)
  );
}

// Rank official camera service fixes with main stories ahead of short items.
// The input has passed main eligibility. Preserve policy order within tiers.
function prioritizeConfirmedFixes(eligible) {
  const serviceFix = item => item.reliability === 'official' && item.hasDatedEvidence === true &&
    item.evidence_signal_kind === 'dated-release-evidence' && item.datePrecision === 'day' &&
    item.impact_classification?.impact_type === 'security_component_camera_related' &&
    item.source_extraction?.bullets?.some(line =>
      /\b(?:S?CameraService|CameraXService)\b/i.test(line) && /\bCVE-\d{4}-\d+\b/.test(line) &&
      /\b(?:fix(?:ed|es)?|patch(?:ed)?)\b/i.test(line));
  if (!eligible.some(serviceFix)) return eligible;
  const primary = item => item.finalSelectionEligibility !== 'short' || serviceFix(item);
  return [...eligible.filter(primary), ...eligible.filter(item => !primary(item))];
}

function selectFinalArticlesFromPool(shortlist, options = {}) {
  const maxArticles = options.maxArticles ?? MAX_FINAL_ARTICLES;
  const candidates = ensureArray(shortlist).map(candidate =>
    candidate.score_breakdown ? candidate : decorateCandidate(candidate, options.date || '', {
      selectionWindowPolicy: options.selectionWindowPolicy,
      coverageWeekKeyOverride: options.coverageWeekKeyOverride
    })
  );
  const selected = [];
  // 메인 AI/GCC 기사와 별개로 Android 보조 기사의 기존 상한은 유지한다.
  const pushWithinSupportingCap = (candidate, slot) => {
    if (compositionSummary([...selected, candidate]).supporting_main_article_count
      > publishReadyCompositionPolicy.supportingMainMaxAllowed) return;
    pushUnique(selected, candidate, slot);
  };
  // 소스 정책 차단을 여기서 거르므로 선정이 차단 후보를 main에 넣어 생기던 selected > rendered는
  // 사라진다. editor hard block에는 capsule 시점에만 계산되는 다른 사유가 남아 있다.
  const mainEligible = candidates.filter(isMainSlotEligible).sort(deterministicCandidateSort);
  const ordered = options.issuePlanning ? orderEvents(mainEligible) : prioritizeConfirmedFixes(mainEligible);
  for (const candidate of orderWithProductivity(ordered, maxArticles)) {
    if (selected.length >= maxArticles) break;
    // Android native tooling roundup의 관련 항목은 한 메인 기사로 묶는다.
    if (candidateGroupKey(candidate) === ANDROID_NATIVE_TOOLING_GROUP_KEY &&
      selected.some(item => candidateGroupKey(item) === ANDROID_NATIVE_TOOLING_GROUP_KEY)) continue;
    const slot = candidate.cpp_fallback_candidate ? 'native-tooling-main' :
      candidate.camera_platform_candidate ? 'camera-platform' : 'platform-adjacent';
    pushWithinSupportingCap(candidate, slot);
  }

  return selected.slice(0, maxArticles);
}

function fallbackWindowReason(primarySelectedCount, minArticles) {
  return `primary window selected ${primarySelectedCount} article(s), below min ${minArticles}`;
}

function selectFinalArticlesWithDiagnostics(shortlist, options = {}) {
  const minArticles = options.minArticles ?? MIN_FINAL_ARTICLES;
  const rawCandidates = ensureArray(shortlist);
  const alreadyWindowed = rawCandidates.some(candidate => text(candidate.freshness_window));
  const hasCoverageAnchor = Boolean(options.date) || Boolean(options.coverageWeekKeyOverride);
  // coverage 앵커 없이 조용히 오늘로 폴백하면 같은 후보가 실행 요일에 따라 다른
  // freshness_window로 mislabel된다 — coverage 정합의 전제가 깨진다. 후보가 이미
  // freshness_window를 갖고 있으면(상위에서 decorate를 마쳤으면) 여기서 다시 anchor가
  // 필요하지 않으므로 그 경우는 통과시킨다.
  if (!alreadyWindowed && rawCandidates.length > 0 && !hasCoverageAnchor) {
    throw new Error(
      'selectFinalArticlesWithDiagnostics requires options.date (coverage anchor, YYYY-MM-DD) ' +
      'or options.coverageWeekKeyOverride; silently defaulting to the run date risks mislabeling the coverage week.'
    );
  }
  const enforceSelectionWindow = alreadyWindowed || hasCoverageAnchor;
  if (!enforceSelectionWindow) {
    const selected = selectFinalArticlesFromPool(rawCandidates, options);
    return {
      selected,
      diagnostics: {
        primary_window_candidate_count: 0,
        primary_window_selected_count: selected.length,
        fallback_window_candidate_count: 0,
        fallback_window_consulted: false,
        fallback_window_used: false,
        fallback_window_reason: '',
        fallback_candidates_promoted: []
      }
    };
  }
  const decoratedCandidates = rawCandidates.map(candidate =>
    candidate.score_breakdown && text(candidate.freshness_window)
      ? candidate
      : decorateCandidate(candidate, options.date || '', {
        selectionWindowPolicy: options.selectionWindowPolicy,
        coverageWeekKeyOverride: options.coverageWeekKeyOverride
      })
  );
  const primaryCandidates = decoratedCandidates.filter(candidate => text(candidate.freshness_window) === 'primary');
  const fallbackCandidates = decoratedCandidates.filter(candidate => text(candidate.freshness_window) === 'fallback');
  const primarySelected = selectFinalArticlesFromPool(primaryCandidates, options);
  const fallbackNeeded = primarySelected.length < minArticles;
  const selectionPool = fallbackNeeded
    ? [...primaryCandidates, ...fallbackCandidates]
    : primaryCandidates;
  const selected = fallbackNeeded
    ? selectFinalArticlesFromPool(selectionPool, options)
    : primarySelected;
  const fallbackCandidatesPromoted = selected.filter(candidate => candidate.fallback_window_promoted === true);

  return {
    selected,
    diagnostics: {
      primary_window_candidate_count: primaryCandidates.length,
      primary_window_selected_count: primarySelected.length,
      fallback_window_candidate_count: fallbackCandidates.length,
      fallback_window_consulted: fallbackNeeded && fallbackCandidates.length > 0,
      fallback_window_used: fallbackCandidatesPromoted.length > 0,
      fallback_window_reason: fallbackNeeded
        ? fallbackWindowReason(primarySelected.length, minArticles)
        : '',
      fallback_candidates_promoted: fallbackCandidatesPromoted.map(candidate => ({
        title: candidate.title,
        url: candidate.url,
        normalized_url: candidate.normalized_url,
        freshness_window: candidate.freshness_window,
        days_since_published: candidate.days_since_published
      }))
    }
  };
}

function selectFinalArticles(shortlist, options = {}) {
  return selectFinalArticlesFromPool(shortlist, options);
}

function shortlistCandidateKey(candidate) {
  return text(candidate?.article_identity_key) || text(candidate?.normalized_url) || normalizeUrl(candidateUrl(candidate)) || candidateUrl(candidate) || text(candidate?.title);
}

// catchUpPool은 #879 레버 A로 들어온다. 이 후보들은 아직 승급되지 않았지만, 승급 여부가 정해지는
// 시점(coverage 재조정 뒤 2차 pass)에는 reporter가 이미 돌아 있다. 그때 capsule이 없으면 승급이
// 불가능하므로 — capsule 없이 올리면 selected에는 있는데 rendered에는 없는 그룹이 생겨 커버리지
// 등식이 깨진다 — 여기서 미리 reporter 입력에 실어 둔다.
//
// 필수 그룹의 맨 뒤에 붙인다. cap을 넘으면 아래 truncate가 뒤에서부터 자르므로 pool이 가장 먼저
// 밀리고, 결정론 편성(selected)과 재조정 승급 후보(reserve)를 밀어내지 않는다. 밀려서 빠진 주는
// 2차 pass가 shortlist_cap_no_capsule로 보고한다 — pool 후보가 이 함수의 반환값(reporter 입력)에
// 없다는 사실을 그대로 적은 용량 사유다. 실측 2026-09-14가 그 주였다: primary 창만으로
// selected 5 + reserve 7 = cap 12가 차서 fallback 창 pool 후보 1건이 밀렸다. (그 후보는 원문
// 미수신이라 #1108 게이트 뒤에는 pool에 들어오지 못하고, 같은 주 재생은 pool_size 0 /
// evidence_unchecked_skips 1로 찍힌다. 같은 릴리스 페이지의 대표 수신 결과를 물려받는 #1136
// 뒤에 discovery부터 다시 돌리면 그 후보는 pass다.)
function shortlistWithFinalCandidates(shortlist, selected, reserve, catchUpPool = [], cap = SHORTLIST_CAP) {
  const requiredCandidates = [
    ...ensureArray(selected),
    ...ensureArray(reserve),
    ...ensureArray(catchUpPool)
  ];
  const requiredByKey = new Map();
  for (const candidate of requiredCandidates) {
    const key = shortlistCandidateKey(candidate);
    if (key && !requiredByKey.has(key)) {
      requiredByKey.set(key, candidate);
    }
  }
  const requiredKeys = new Set(requiredByKey.keys());
  const combined = [];
  const seen = new Set();
  const addCandidate = (candidate) => {
    const key = shortlistCandidateKey(candidate);
    if (!key || seen.has(key)) return;
    seen.add(key);
    combined.push(requiredByKey.get(key) || candidate);
  };

  for (const candidate of ensureArray(shortlist)) addCandidate(candidate);
  for (const candidate of requiredCandidates) addCandidate(candidate);

  const limit = Number.isSafeInteger(cap) && cap > 0 ? cap : SHORTLIST_CAP;
  if (combined.length <= limit) return combined;

  let optionalDropCount = combined.length - limit;
  const kept = [];
  for (let index = combined.length - 1; index >= 0; index -= 1) {
    const candidate = combined[index];
    const key = shortlistCandidateKey(candidate);
    if (optionalDropCount > 0 && !requiredKeys.has(key)) {
      optionalDropCount -= 1;
      continue;
    }
    kept.push(candidate);
  }

  return kept.reverse().slice(0, limit);
}

function catchUpCandidateHasEvidence(candidate) {
  return Boolean(
    text(candidate.version_or_release) ||
    text(candidate.api_or_component) ||
    text(candidate.behavior_change) ||
    text(candidate.evidence_summary)
  );
}

// release 채널 후보(#825): collectionModeHint가 release-note-watch인 소스에서 온 후보.
// 릴리스 이벤트는 빈도가 낮고 반감기가 길어 catch-up에서 별도 상한(release-class 레인)을 갖는다.
function isReleaseClassCandidate(candidate = {}) {
  return text(candidate.source_collection_mode || candidate.sourceCollectionMode) === 'release-note-watch';
}

// release-class 레인이 아무것도 승급하지 않으면 산출물에 흔적이 전혀 남지 않아, 나중에
// "자격 있는 릴리스가 없었다"와 "자리가 없었다"를 구분할 수 없다(#838, 실측 2026-08-03).
// 레인이 열려 있는 한 아래 사유 중 하나를 항상 기록한다.
//
// 순서가 곧 계약이다. 승급이 있었으면 다른 사유는 성립하지 않으므로 admitted가 최우선이고
// (레인이 꺼진 주에도 일반 레인이 릴리스를 가져갈 수 있다), 자리가 없어 후보를 평가조차
// 못 한 주는 중복보다 먼저 보고한다 — 슬롯 기아는 이 진단이 찾으려는 신호 자체라 중복
// 스킵 1건에 가려지면 안 된다. 마지막 반환은 사실과 어긋나는 사유를 재사용하는 대신
// 분류 실패임을 그대로 드러낸다(pool_size > 0인데 no_eligible_candidate를 찍지 않는다).
//
// release_class_cap_skips는 자리도 자격도 있었는데 호당 상한을 이미 다 쓴 경우다. 정책이
// 의도대로 집행된 상태이므로, 후보가 없었다거나 자리가 없었다는 사유로 보이면 안 된다.
// 상한 소진은 pool/자리 문제보다 뒤, 필터 스킵보다 앞에 온다 — 필터를 통과해 실제로 상한에
// 부딪힌 후보가 있었다는 사실이 통과조차 못 한 후보 뒤에 가려지면 안 된다.
//
// planned_non_main_skips / not_in_reporter_output_skips / shortlist_cap_skips는 2차
// pass(#879)만 채운다. 1차 observation에는 그 키가 없어 세 검사가 항상 거짓이므로 1차 사유는
// 그대로다. 게이트 판정(편집 계획)을 배선 사실(reporter가 그 기사를 쓰지 않음)보다 먼저
// 보고한다 — 게이트가 집행됐다는 사실이 배선 문제 뒤에 가려지면 안 된다.
//
// not_in_reporter_output과 shortlist_cap_no_capsule은 같은 사실(capsule이 없다)의 두 원인이라
// 나란히 둔다. 2차 pass는 두 원인을 창이 아니라 shortlist(reporter 입력) 포함 여부로 가른다.
// 전자는 shortlist에 있었는데 reporter 산출물에 없다는 결함 신호이고(당시 이름
// not_in_reporter_input — 입력에는 있었으므로 이름이 조건과 반대였다), 후자는 shortlist cap에
// 밀려 reporter 입력에 아예 없었다는 용량 사실이다. 결함 신호를 용량 사실보다 먼저 보고한다.
//
// 용량 사실은 duplicate_release_page보다 앞에 둔다. #879 레버 A 이전에는 reference 창 후보가
// 원리상 capsule을 못 받아 용량 사유(당시 이름 reference_window_no_capsule)가 늘 참이었고, 그래서
// 맨 뒤에 두어 그 주에만 성립한 사실(duplicate_release_page)을 덮지 않게 했다. 레버 A가 pool
// 후보를 reporter 입력에 실으면서 그 전제가 사라졌다 — 이제 이 사유가 뜨는 주는 실제로 cap이
// 후보를 밀어낸 주이고, 그건 duplicate_release_page보다 먼저 알아야 할 용량 신호다.
function releaseClassBlockedReason(observation) {
  if (observation.admitted > 0) return '';
  if (!observation.lane_enabled) return 'lane_disabled';
  if (observation.pool_size === 0) return 'no_eligible_candidate';
  if (observation.lineup_reached_max) return 'lineup_at_max';
  if (observation.release_class_cap_skips > 0) return 'release_class_cap_reached';
  if (observation.planned_non_main_skips > 0) return 'editorial_plan_not_main';
  if (observation.not_in_reporter_output_skips > 0) return 'not_in_reporter_output';
  if (observation.shortlist_cap_skips > 0) return 'shortlist_cap_no_capsule';
  if (observation.release_page_skips > 0) return 'duplicate_release_page';
  return 'unclassified';
}

// 선정 창 제외 표식을 지운다. catch-up 레인은 #825가 릴리스에 창 밖 여유 슬롯을 내준 경로라,
// 이 레인을 타는 후보에게 "창 때문에 main에서 빠졌다"는 표식이 남아 있으면 뒤 단계가 그 표식을
// 근거로 되돌리려 든다(editor group-coverage가 selection_window_reference_not_main이라는 성립
// 불가한 사유로 강등을 시도한다).
//
// 승급본(toCatchUpArticle)과 reporter 입력용 pool 항목(catchUpPoolShortlistEntry)이 같은 규칙을
// 써야 한다. 한쪽만 지우면 같은 후보가 단계에 따라 다른 자격을 갖는다.
function withoutSelectionWindowExclusion(candidate) {
  const cleared = { ...candidate };
  cleared.exclusion_reasons = ensureArray(candidate.exclusion_reasons)
    .filter(reason => !/^selection_window=/.test(text(reason)));
  delete cleared.selection_window_exclusion_reason;
  delete cleared.fallback_window_promoted;
  return cleared;
}

// #879 레버 A: release-class catch-up pool 후보를 reporter 입력(shortlisted_candidates)에 싣는
// 모양. 아직 승급된 것이 아니므로 선택 플래그는 전부 false다 — 여기서 하는 일은 "나중에 자리가
// 비면 쓸 capsule을 미리 만들어 두는 것"뿐이다.
//
// freshness_window는 그대로 둔다. 이 후보가 어느 창에서 왔는지는 진단이 답해야 하는 사실이고,
// reserve 구성은 이 배열이 아니라 selectionCandidatePool(primary+fallback)에서 나오므로 창 값을
// 남겨도 reserve로 새지 않는다.
function catchUpPoolShortlistEntry(candidate) {
  return {
    ...withoutSelectionWindowExclusion(candidate),
    catch_up_pool_candidate: true,
    selected: false,
    selected_for_editor: false,
    final_selected: false,
    reserve_candidate: false
  };
}

// reference/fallback 창 후보를 catch-up main 기사 모양으로 바꾼다.
function toCatchUpArticle(candidate, lane) {
  const cleared = withoutSelectionWindowExclusion(candidate);
  return {
    ...cleared,
    freshness_window: 'fallback',
    coverage_type: 'catch_up',
    catch_up_lane: lane || 'fill_open_slots',
    catch_up_age_days: Number(candidate.days_since_published),
    catch_up_origin_window: text(candidate.freshness_window) || 'reference',
    selected: true,
    selected_for_editor: true,
    final_selected: true,
    final_selection_eligibility: 'main'
  };
}

// catch-up 승급 판정만 담는 순수 함수. 입력을 변형하지 않고 "이 라인업에 무엇을 올릴지"만
// 돌려준다. 판정을 라인업에서 떼어 놓아야 같은 규칙을 서로 다른 라인업에 다시 적용할 수 있다
// (#879: 결정론 선정 직후 1차, coverage 재조정 뒤 2차).
//
// 이 함수가 담는 것은 중복 가드(릴리스 페이지·후보 중복)와 레인 상한(일반/release-class,
// mainArticleCount.max)뿐이다. pool 자격은 여기서 다시 보지 않는다 — 버킷·나이·근거·재게재
// 가드(everCoveredAsNewsletterArticle)는 buildCatchUpPool이, 점수 하한
// (main_article_score_eligible)은 1차 pass 호출부가 적용한다. 즉 자격 판정은 1차 pass에서만
// 일어난다. 두 pass가 갈라지지 않는 이유는 이 함수가 모든 규칙을 갖고 있어서가 아니라, 2차
// pass가 pool을 다시 만들지 않고 1차가 persist한 pool(release_class_catch_up_pool)을 그대로
// 입력으로 받기 때문이다. 그래서 2차 pass에 pool을 재구성하는 경로를 만들면 그 순간 두 pass의
// 자격 기준이 갈라진다.
//
// releaseClassAlreadyAdmitted는 이미 라인업에 들어 있는 release 채널 catch-up 승급 수다. 2차
// pass가 호당 상한(maxReleaseClassArticles)을 1차 승급분과 합산해 지키게 한다. 세는 기준은
// 레인 라벨이 아니라 후보의 release 채널 여부다(호출부 참고).
function admitCatchUpCandidates({
  selected = [],
  pool = [],
  generalTake = 0,
  maxReleaseClassArticles = 0,
  releaseClassAlreadyAdmitted = 0
} = {}) {
  // The catch-up lane must enforce the same release-note dedup that pushUnique applies to primary
  // selection (#500). Otherwise a fresh main article and an older catch-up article from the same
  // CameraX release-note page are both promoted, sharing one source URL across sections, which
  // trips the "Duplicate source URL"/"Shared release-note URL" hard fails on thin days. The growing
  // lineup is checked so two catch-up candidates from the same page cannot slip through together.
  const accepted = [];
  const laneByCandidate = new Map();
  let generalAdmitted = 0;
  let releaseClassAdmitted = releaseClassAlreadyAdmitted;
  let releasePageSkips = 0;
  let releaseClassCapSkips = 0;
  let lineupReachedMax = false;
  for (const candidate of ensureArray(pool)) {
    const lineup = [...ensureArray(selected), ...accepted];
    if (lineup.length >= articlePolicy.mainArticleCount.max) {
      lineupReachedMax = true;
      break;
    }
    if (!hasDriverArticleCapacity(lineup, candidate)) continue;
    if (selectedHasSameCameraReleasePage(lineup, candidate)) {
      if (isReleaseClassCandidate(candidate)) releasePageSkips += 1;
      continue;
    }
    if (lineup.some(existing => candidatesAreDuplicate(existing, candidate))) continue;
    // 일반 레인은 기존 계약 유지: reference 창 후보만 채운다.
    if (generalAdmitted < generalTake && text(candidate.freshness_window) === 'reference') {
      accepted.push(candidate);
      laneByCandidate.set(candidate, 'fill_open_slots');
      generalAdmitted += 1;
      // 일반 레인이 가져간 release 채널 후보도 release-class 상한을 소진한다. 상한을 레인
      // 라벨로 세면, reference 창 릴리스를 일반 레인이 먼저 가져간 주에 release-class 레인이
      // 상한을 아직 안 쓴 것으로 보고 릴리스를 한 건 더 올린다. 세는 기준은 1차
      // observation.admitted와 같은 release 채널 여부다 — 진단이 "일반 레인이 가져간 릴리스도
      // 이 레인의 승급"이라고 보고하는데 집행만 다르게 세면 두 값이 어긋난다.
      //
      // 반대로 일반 레인 자체를 상한으로 막지는 않는다. 그 레인은 thin week의 빈 슬롯을
      // 채우는 레인이고, maxReleaseClassArticles=0(레인 끔)이어도 릴리스를 가져갈 수 있어야
      // 한다. 그래서 이 상한이 보장하는 것은 "release-class 레인이 내주는 여유 슬롯 수"이지
      // 호당 릴리스 총량이 아니다.
      if (isReleaseClassCandidate(candidate)) releaseClassAdmitted += 1;
      continue;
    }
    if (isReleaseClassCandidate(candidate)) {
      if (releaseClassAdmitted >= maxReleaseClassArticles) {
        releaseClassCapSkips += 1;
        continue;
      }
      accepted.push(candidate);
      laneByCandidate.set(candidate, 'release_class');
      releaseClassAdmitted += 1;
    }
  }
  return {
    admitted: accepted.map(candidate => toCatchUpArticle(candidate, laneByCandidate.get(candidate))),
    release_page_skips: releasePageSkips,
    release_class_cap_skips: releaseClassCapSkips,
    lineup_reached_max: lineupReachedMax
  };
}

// #879: release-class catch-up 2차 pass.
//
// 1차 판정은 결정론 선정 직후에 돈다. 그때의 라인업은 대개 mainArticleCount.max라
// blocked_reason=lineup_at_max로 끝나는데, 라인업은 그 뒤에도 계속 줄어든다 — coverage
// 재조정이 편집 계획대로 그룹을 강등하기 때문이다. 그래서 자리가 실제로는 비었는데도 자격
// 있는 릴리스가 pool에 남는다(실측 2026-08-10·08-17·08-24: 판정 시점 5건 → 발행 2/1/1건,
// pool_size 1, 3주 연속 admitted 0). 문제는 비교식이 아니라 판정 시점이므로, 줄어든 라인업에
// 1차와 같은 pool·같은 함수·같은 상한을 한 번만 더 적용한다.
//
// 일반(thin-week) 레인은 열지 않는다(generalTake 0). 일반 레인은 reference 창 후보로 target을
// 채우는 레인이라, 재조정이 방금 강등한 자리를 reference 창 후보로 되메우면 편집 계획 판단을
// 뒤집게 된다. 2차 pass는 #825가 릴리스에만 내준 여유 슬롯 규칙만 재적용한다.
//
// reportedCandidates는 이 시점에 이미 기사 본문이 작성된 후보다. 그 밖의 후보를 main으로
// 올리면 editor가 쓸 capsule이 없어 "selected에는 있는데 rendered에는 없는" 그룹이 생기고,
// 커버리지 등식이 깨져 발행 전체가 diagnostics-only로 떨어진다. 재조정의 reserve 승급도 같은
// 제약 아래 동작한다(reserve는 reporter 입력에 포함된다).
//
// shortlistedCandidates는 reporter 입력 그 자체(shortlisted_candidates)다. capsule이 없는
// 후보의 원인을 가르는 데만 쓴다 — 이 목록에 없으면 shortlist cap에 밀린 용량 사실이고, 있는데
// reportedCandidates에 없으면 reporter가 그 기사를 쓰지 않은 결함 신호다. 승급 판정에는 관여하지
// 않는다.
//
// editorialPlanReport는 재조정이 방금 집행한 그 계획이다. pool 후보도 reporter 입력에 있으면
// 계획의 채점 대상이므로, 계획이 main이 아닌 등급을 매겨 재조정이 main에서 뺀 후보를 이 레인이
// 다시 올리면 coverage 권한(#724, 항상 ON)을 우회하게 된다. 계획이 채점하지 않은 후보는 그대로
// 둔다 — 계획에 없는 것과 계획이 거절한 것은 다른 사실이다.
function admitReleaseClassCatchUpAfterReconciliation({
  selected = [],
  poolCandidates = [],
  reportedCandidates = [],
  shortlistedCandidates = [],
  editorialPlanReport = null,
  catchUpPolicy = getCatchUpPolicy()
} = {}) {
  const maxReleaseClassArticles = Number(catchUpPolicy?.maxReleaseClassArticles) || 0;
  const laneEnabled = catchUpPolicy?.enabled === true && maxReleaseClassArticles > 0;
  const selectedKeys = new Set(ensureArray(selected).map(item => articleIdentityKey(item)));
  // syncReporterSelectionToMain과 같은 URL 정규화를 쓴다. 그 함수가 main 플래그를 다시 세우는
  // 기준이므로, 기준이 다르면 여기서 올린 기사가 그 단계에서 선택되지 않는다.
  const reportedUrls = new Set(ensureArray(reportedCandidates)
    .map(candidate => normalizeUrl(candidateUrl(candidate)))
    .filter(Boolean));
  const shortlistedUrls = new Set(ensureArray(shortlistedCandidates)
    .map(candidate => normalizeUrl(candidateUrl(candidate)))
    .filter(Boolean));
  const coverageLookup = buildCoverageLookup(editorialPlanReport);
  // 2차 pass가 실제로 들여다본 pool: 1차가 persist한 pool에서 이번 라인업에 이미 들어 있는
  // 후보만 뺀 것. 관측의 pool_size는 이 길이여야 한다. 아래 필터 뒤 길이를 쓰면 자격 있는
  // 릴리스가 남아 있던 주에도 pool_size 0 / no_eligible_candidate가 찍혀, 읽는 사람이 "두
  // pass 사이에 pool이 비었다"는 사실이 아닌 결론을 내린다(#838이 막으려던 사유 혼동).
  const poolBeforeFilters = laneEnabled
    ? ensureArray(poolCandidates).filter(candidate => !selectedKeys.has(articleIdentityKey(candidate)))
    : [];
  // 필터는 유지한다. 계획이 거절한 후보를 올리면 게이트 우회이고, reporter 산출물에 없는 후보를
  // 올리면 capsule이 없어 커버리지 등식이 깨진다. 다만 왜 떨어졌는지는 각각 세어 남긴다.
  //
  // capsule이 없는 후보는 원인이 둘이라 갈라 센다. pool 후보는 shortlistWithFinalCandidates가
  // 필수 그룹의 맨 뒤에 실으므로 shortlist cap(SHORTLIST_CAP)을 넘기는 주에 가장 먼저 밀린다 —
  // reporter 입력에 아예 없었던 용량 사실이다. 반면 shortlist에는 있었는데 reporter 산출물에
  // 없다면 있어야 할 기사가 빠진 결함 신호다. 하나로 접으면 용량 때문에 결함 신호가 울린다.
  //
  // 가르는 기준은 창이 아니라 shortlist 포함 여부다. 창으로 가르면 primary 창만으로 cap이 찬
  // 주의 fallback 창 pool 후보가 용량 때문에 밀렸는데도 결함 신호로 찍힌다(실측 2026-09-14:
  // selected 5 + reserve 7 = 12, 19일령 fallback 창 릴리스 1건이 결함 신호로 찍혔다).
  //
  // pool_size에서 capsule 없는 후보를 빼지는 않는다. 빼면 그 주 pool에 자격 있는 릴리스가
  // 있었는데도 pool_size 0 / no_eligible_candidate가 찍혀, "그 주엔 릴리스가 없었다"는 사실과
  // 다른 결론을 읽게 된다(#838이 없애려던 사유 혼동 그 자체). pool_size는 이 pass가 실제로
  // 들여다본 후보 수로 두고, 못 올린 이유는 사유 코드가 말한다.
  let plannedNonMainSkips = 0;
  let notInReporterOutputSkips = 0;
  let shortlistCapSkips = 0;
  const pool = poolBeforeFilters.filter(candidate => {
    if (isPlannedNonMain(coverageLookup, candidate)) {
      plannedNonMainSkips += 1;
      return false;
    }
    // 막는 조건은 capsule 유무다. 창은 보지 않는다 — #879 레버 A가 pool 후보를 창과 무관하게
    // shortlist에 실으므로, 창은 capsule 유무도 그 부재의 원인도 말해 주지 않는다.
    const url = normalizeUrl(candidateUrl(candidate));
    if (!reportedUrls.has(url)) {
      if (!shortlistedUrls.has(url)) shortlistCapSkips += 1;
      else notInReporterOutputSkips += 1;
      return false;
    }
    return true;
  });
  const admission = admitCatchUpCandidates({
    selected,
    pool,
    generalTake: 0,
    maxReleaseClassArticles,
    // 1차가 이미 릴리스에 내준 슬롯 수. 레인 라벨이 아니라 release 채널 여부로 센다 — reference
    // 창 릴리스는 일반(fill_open_slots) 레인이 먼저 가져갈 수 있고, 그걸 미승급으로 세면 2차
    // pass가 상한을 다 쓴 호에 한 건을 더 올린다(1차 observation.admitted와 같은 기준).
    // catch-up 승급분으로 범위를 좁힌다. 상한은 catch-up이 릴리스에 내주는 여유 슬롯 예산이라
    // (#825), 신선도 창 안에서 정규 선정된 릴리스까지 세면 예산이 조용히 줄어든다.
    releaseClassAlreadyAdmitted: ensureArray(selected)
      .filter(item => text(item.coverage_type) === 'catch_up' && isReleaseClassCandidate(item)).length
  });
  const admitted = admission.admitted;
  const observation = {
    lane_enabled: laneEnabled,
    pool_size: poolBeforeFilters.length,
    admitted: admitted.filter(isReleaseClassCandidate).length,
    planned_non_main_skips: plannedNonMainSkips,
    not_in_reporter_output_skips: notInReporterOutputSkips,
    shortlist_cap_skips: shortlistCapSkips,
    release_page_skips: admission.release_page_skips,
    release_class_cap_skips: admission.release_class_cap_skips,
    lineup_reached_max: admission.lineup_reached_max
  };
  return {
    admitted,
    // 1차와 같은 {pool_size, admitted, blocked_reason} 세 키를 유지한다(1차에만 있는
    // evidence_unchecked_skips는 게이트 직전 pool에서 세는 값이라 여기엔 없다). 두 pass를 나란히
    // 놓고 "판정 시점이 달라서 결과가 달라졌다"를 그대로 읽을 수 있어야 한다.
    observation: {
      pool_size: observation.pool_size,
      admitted: observation.admitted,
      blocked_reason: releaseClassBlockedReason(observation)
    }
  };
}

// date는 이 호의 이슈 날짜다. 게재 이력 필터가 쿨다운 검사와 같은 as-of 기준을 써야 같은 date
// 재실행이 그 호가 catch-up 레인으로 낸 기사를 자기 이력으로 배제하지 않는다.
function buildCatchUpPool(referenceCandidates, exposureHistory, catchUpPolicy = getCatchUpPolicy(), date) {
  if (!catchUpPolicy || catchUpPolicy.enabled !== true) return [];
  const eligibleBuckets = new Set(ensureArray(catchUpPolicy.eligibleBuckets));
  const maxAge = Number(catchUpPolicy.maxAgeDays) || 0;
  const history = exposureHistory || { articles: [] };
  return ensureArray(referenceCandidates).filter(candidate => {
    // month 정밀도 후보는 날짜가 달의 1일로 채워진 값이라 그 달 어느 날인지 모른다. catch-up이
    // main 기사로 올리면 모르는 날짜가 기사 날짜로 발행된다. 참고 레인까지만 남긴다.
    if (datePrecision(candidate) === 'month') return false;
    const bucket = text(candidate.relevance_bucket || candidateScope(candidate).relevance_bucket);
    if (!eligibleBuckets.has(bucket)) return false;
    const age = Number(candidate.days_since_published);
    if (!Number.isFinite(age) || age > maxAge) return false;
    // 후보를 그대로 넘긴다 — URL identity와 패치 시리즈 키를 어떻게 유도할지는 노출 이력 모듈이
    // 정한다. 여기서 identity만 뽑아 넘기면 시리즈 대조가 이 레인에서만 빠진다.
    if (everCoveredAsNewsletterArticle(candidate, history, { date })) return false;
    if (!catchUpCandidateHasEvidence(candidate)) return false;
    return true;
  });
}

// 수집(01) 또는 병합 단계가 만든 후보 payload가 top-level에 실어 온 coverage lineage다.
// collectedCandidates가 배열(레거시 호출부·테스트 fixture)이면 이 필드들은 애초에 없으므로
// 전부 빈 값으로 떨어진다 — buildShortlistReport 자체는 그 값 없이도 동작해 왔으므로 안전하다.
function collectedCoverageLineage(collectedCandidates) {
  const coverage = collectedCandidates && typeof collectedCandidates === 'object' && !Array.isArray(collectedCandidates)
    ? collectedCandidates.coverage
    : null;
  const hasCoverage = coverage && typeof coverage === 'object';
  return {
    coverage_week_key: hasCoverage ? String(coverage.coverage_week_key || '') : '',
    coverage_start_date: hasCoverage ? String(coverage.coverage_start_date || '') : '',
    coverage_end_date: hasCoverage ? String(coverage.coverage_end_date || '') : '',
    generation_anchor_date: String(collectedCandidates?.generation_anchor_date || ''),
    carry_forward_status: String(collectedCandidates?.carry_forward_status || ''),
    carry_source: collectedCandidates?.carry_source || null,
    not_yet_eligible_overflow: collectedCandidates?.not_yet_eligible_overflow === true
  };
}

const REPUBLICATION_COOLDOWN_EXCLUSION_REASON = 'published as a main article within the republication cooldown';

// 이미 main 기사로 발행된 URL을 쿨다운 안에 다시 올리지 못하게, 선정 상류에서 걷어낸다.
//
// 상류인 이유: reconcileCoverage가 reserve를 main으로 승급시키므로(gemini-newsroom-newsletter.js)
// selected만 걸러서는 구멍이 남는다. selected와 reserve가 함께 읽는 selectionPools에서 빼야 두
// 통로가 같이 닫힌다.
//
// 술어가 쿨다운(21일)인 이유: everCoveredAsNewsletterArticle은 시간 제한이 없어서, 같은 URL로
// 내용이 갱신되는 페이지(developer.android.com/latest-updates, ASB overview — 둘 다 실제 이력에
// 있다)를 영원히 못 쓰게 만든다. 그건 쓸 수 있는 기사를 막는 결함이다.
//
// main_article_score_eligible에 이력 사유를 섞지 않은 것도 의도다: 그건 점수 게이트이고 catch-up
// 레인이 재사용하는 공유 길목이라, 좁히면 이 이슈와 무관한 판정까지 함께 좁아진다.
function withoutRepublicationCooldown(eligible, exposureHistory, date, cap) {
  const selectionPools = eligible.selectionPools;
  if (!exposureHistory) return { shortlist: eligible.shortlist, selectionPools, blocked: [] };
  const blocked = [];
  const blockedKeys = new Set();
  const poolCandidates = [
    ...ensureArray(selectionPools?.primary),
    ...ensureArray(selectionPools?.fallback)
  ];
  for (const candidate of poolCandidates) {
    const key = articleIdentityKey(candidate);
    if (blockedKeys.has(key)) continue;
    if (!annotateArticleExposure(candidate, exposureHistory, { date }).published_within_cooldown) continue;
    blockedKeys.add(key);
    blocked.push({
      ...candidate,
      exclusion_reasons: [
        ...ensureArray(candidate.exclusion_reasons),
        REPUBLICATION_COOLDOWN_EXCLUSION_REASON
      ]
    });
  }
  if (blocked.length === 0) return { shortlist: eligible.shortlist, selectionPools, blocked };
  const keep = candidates => ensureArray(candidates)
    .filter(candidate => !blockedKeys.has(articleIdentityKey(candidate)));
  const primary = keep(selectionPools?.primary);
  const fallback = keep(selectionPools?.fallback);
  return {
    // shortlist는 cap을 필터 뒤에 적용해 다시 만든다. buildEligibleShortlist가 이미 자른 결과에서
    // 빼기만 하면 cap에 걸린 주에 빈자리가 cap 밖 후보로 채워지지 않아, eligible_candidate_count와
    // 거기서 파생되는 eligible_composition_summary·selection_shortage_hints·
    // candidate_pool_preflight가 실제 후보 풀보다 작게 보고된다(2026-08-03 실측: 12 → 9).
    //
    // selected_articles와 reserve_candidates는 cap 없는 selectionPools를 읽으므로 이 순서와
    // 무관하다. 반면 shortlisted_candidates는 보고 전용이 아니다 — 이 shortlist에서 파생돼
    // reporter LLM 입력(reporterInputFromShortlist)과 렌더되는 참고 기사(render/reference-
    // articles.js)로 가고, select/article-capsules.js와 quality/candidate-claim-matching.js도
    // 같은 값을 읽는다. 그래서 cap 순서가 편성은 안 바꿔도 참고 기사 목록은 바꾼다.
    shortlist: [...primary, ...fallback].slice(0, cap),
    selectionPools: { primary, fallback },
    blocked
  };
}

// 관측 객체는 건수와 URL만 싣는다. url을 쓰는 이유는 eligible_candidate_urls와 같다 — issue.json의
// source_candidate_url이 정규화 전 형태라 그대로 조인된다.
function evidenceUncheckedMainBlockedObservation(blockedCandidates) {
  const candidateUrls = [...new Set(
    ensureArray(blockedCandidates).map(candidate => text(candidate.url)).filter(Boolean)
  )];
  return { count: candidateUrls.length, candidate_urls: candidateUrls };
}

function buildShortlistReport(date, collectedCandidates, options = {}) {
  const { preference, feedbackFor } = require('../../shared/domain/editorial-feedback');
  const feedback = feedbackFor(date, options.feedback);
  const rawCandidates = ensureArray(collectedCandidates?.candidates || collectedCandidates).map(item => {
    const entry = preference(item, feedback);
    return entry ? { ...item, review_preference: entry.kind, review_reason: entry.reason } : item;
  });
  const coverageLineage = collectedCoverageLineage(collectedCandidates);
  const cap = options.cap ?? SHORTLIST_CAP;
  const selectionWindowPolicy = options.selectionWindowPolicy || getSelectionWindowPolicy();
  const eligible = buildEligibleShortlist(rawCandidates, date, cap, {
    issuePlanning: options.issuePlanning,
    selectionWindowPolicy,
    coverageWeekKeyOverride: options.coverageWeekKeyOverride
  });
  const {
    referenceContextCandidates,
    windowCandidateCounts,
    notYetEligibleCount
  } = eligible;
  const exposureHistory = options.exposureHistory ||
    (options.root ? readExposureHistory(options.root, date) : null);
  const cooldownFiltered = withoutRepublicationCooldown(eligible, exposureHistory, date, cap);
  const shortlist = cooldownFiltered.shortlist;
  const selectionPools = cooldownFiltered.selectionPools;
  const excluded = eligible.excluded.concat(cooldownFiltered.blocked);
  const selectionCandidatePool = [
    ...ensureArray(selectionPools?.primary),
    ...ensureArray(selectionPools?.fallback)
  ];
  const selectionResult = selectFinalArticlesWithDiagnostics(selectionCandidatePool, {
    ...options,
    date,
    selectionWindowPolicy
  });
  let selected = attachRelatedContextToSelected(selectionResult.selected, [
    rawCandidates,
    shortlist,
    excluded,
    referenceContextCandidates
  ]);
  // parent-roundup 컨테이너 페이지는 standalone main에서 제외한다(자식 개별 기사는 유지). 제외된
  // 컨테이너는 selected에서 빠져 reserve/watch로 남고, editor가 묶음글 URL을 기사 source로 쓰다
  // blocked_context로 막히는 일을 애초에 없앤다.
  selected = excludeParentRoundupContainers(selected).kept;
  for (const item of selected) {
    const announcement = modelAnnouncement(item, selectionCandidatePool.filter(isMainSlotEligible));
    if (announcement) item.model_announcement = announcement;
  }
  const headlinePolicy = options.headlinePolicy || getHeadlinePolicy();
  const homepageHeadlineState = options.homepageHeadlineState ||
    readHomepageHeadlineState(options.root || process.cwd(), { date, policy: headlinePolicy });
  const headlineSelection = applyHomepageHeadlineSelection({
    date,
    selectedArticles: selected,
    eligibleCandidates: selectionCandidatePool,
    currentState: homepageHeadlineState,
    policy: headlinePolicy,
    newsletterUrl: options.newsletterUrl || `newsletters/${weeklyKeyForDate(date)}/index.html`
  });
  selected = headlineSelection.selected_articles;
  const windowDiagnostics = selectionResult.diagnostics;
  let reserve = reserveCandidates(selectionCandidatePool, selected, options);
  const catchUpPolicy = options.catchUpPolicy || getCatchUpPolicy();
  let catchUpSelected = [];
  const catchUpTarget = Number(catchUpPolicy.targetMainArticles) || articlePolicy.mainArticleCount.min;
  // release-class 레인(#825): release 채널 후보는 주간 발행 주기와 신선도 창 사이에 끼면
  // thin week가 올 때까지 영원히 기회가 없다(실측: libcamera v0.7.2 — W29 소스 미등록,
  // W30/W31은 primary 창 밖 fallback 창인데 fallback은 primary가 min을 못 채울 때만 참조돼
  // 3주 연속 어느 선정 산출물에도 등장 0). 릴리스는 빈도가 낮고 반감기가 길므로, 신규
  // 선정이 target을 채운 주에도 mainArticleCount.max 아래 여유 슬롯을 정책 상한만큼 내준다.
  // 일반 레인과 같은 pool 필터(main_article_score_eligible 포함)·중복 가드·게재 이력을
  // 그대로 지나므로 품질 게이트 약화는 없다. 일반(thin-week) 레인은 기존대로 reference 창만
  // 보고, release-class 레인만 fallback 창 후보까지 본다(fallback 창이 릴리스가 실제로
  // 갇히는 지점이다).
  // 위 실측의 libcamera 릴리스는 #1252 이후 이 레인으로 main에 오르지 않는다. libcamera 프로젝트
  // 출처는 기술 동향 참고 대상이라 trend_reference_project blocker가 isMainSlotEligible에서
  // 걸린다(Android Camera HAL을 직접 다루는 근거가 있을 때만 예외). 이 레인은 다른 릴리스 채널을
  // 위해 남는다.
  const maxReleaseClassArticles = Number(catchUpPolicy.maxReleaseClassArticles) || 0;
  const thinWeek = selected.length < catchUpTarget;
  // #879: 1차 판정이 실제로 본 release-class pool. 2차 pass(coverage 재조정 뒤)가 같은 pool을
  // 다시 봐야 하는데, 이 pool을 만든 fallback/reference 창 후보 목록은 선정 단계 지역 변수라
  // 그대로 두면 재조정 시점에 재구성할 수 없다. 재구성 대신 그대로 실어 두 pass가 서로 다른
  // pool을 보는 일을 구조적으로 없앤다.
  let releaseClassPool = [];
  // #1108 관측의 catch-up 레인 몫. 레인이 꺼진 주는 빈 배열이다.
  let evidenceUncheckedCatchUpBlocked = [];
  const releaseClassObservation = {
    lane_enabled: catchUpPolicy.enabled === true && maxReleaseClassArticles > 0,
    pool_size: 0,
    admitted: 0,
    // 릴리스 페이지 dedup만 센다. 일반 중복(candidatesAreDuplicate)은 같은 함수로
    // shortlist 단계(buildEligibleShortlist)가 먼저 걸러 사실상 여기까지 오지 않으므로,
    // 그 가드를 사유에 섞으면 이름과 실제가 어긋난다. 제목 유사도 판정이 비추이적이라
    // 드물게 도달할 수는 있는데, 그때는 카운터가 오르지 않아 unclassified로 떨어진다 —
    // 틀린 사유를 찍는 대신 분류 실패가 그대로 드러난다.
    release_page_skips: 0,
    release_class_cap_skips: 0,
    // #1108: 게이트 직전 pool에 있던 release-class 후보 중 원문 미수신 하나 때문에 빠진 수.
    // 사유 코드에는 섞지 않는다(enum·순서 불변) — pool_size 0 옆에 나란히 실려야 "릴리스가
    // 없던 주"와 "릴리스가 있었는데 원문을 못 받은 주"가 커밋 이력에서 갈린다(실측 2026-09-14
    // CameraX 1.6.2). 2차 pass는 게이트 뒤 pool을 읽으므로 이 값을 다시 세지 않는다.
    evidence_unchecked_skips: 0,
    lineup_reached_max: false
  };
  if (catchUpPolicy.enabled === true && (thinWeek || maxReleaseClassArticles > 0)) {
    const selectedKeys = new Set(selected.map(item => articleIdentityKey(item)));
    const poolSourceCandidates = maxReleaseClassArticles > 0
      ? [...ensureArray(selectionPools?.fallback), ...ensureArray(referenceContextCandidates)]
      : referenceContextCandidates;
    const poolBeforeMainSlotGate = buildCatchUpPool(poolSourceCandidates, exposureHistory, catchUpPolicy, date)
      .filter(candidate => !selectedKeys.has(articleIdentityKey(candidate)));
    // 관측은 게이트 직전 pool에서 센다. 게이트 뒤에서는 자격을 잃은 후보가 보이지 않는다.
    evidenceUncheckedCatchUpBlocked = evidenceUncheckedMainBlocked(poolBeforeMainSlotGate);
    releaseClassObservation.evidence_unchecked_skips =
      evidenceUncheckedCatchUpBlocked.filter(isReleaseClassCandidate).length;
    // Thin-week guard: only promote catch-up candidates that clear the same deterministic
    // selection floor as fresh main articles. The normal path (selectFinalArticlesFromPool)
    // already selects from mainEligible; catch-up otherwise bypasses it and pads the lineup
    // with weak fillers that the fact-checker later drops. isMainSlotEligible is the same
    // predicate set the normal path applies (#1126 source policy, #1108 unchecked evidence).
    const pool = poolBeforeMainSlotGate.filter(isMainSlotEligible);
    pool.sort(deterministicCandidateSort);
    releaseClassPool = pool.filter(isReleaseClassCandidate);
    releaseClassObservation.pool_size = releaseClassPool.length;
    const openSlots = thinWeek ? Math.max(0, catchUpTarget - selected.length) : 0;
    const generalTake = Math.max(0, Math.min(catchUpPolicy.maxCatchUpArticles, openSlots));
    const admission = admitCatchUpCandidates({
      selected,
      pool,
      generalTake,
      maxReleaseClassArticles
    });
    releaseClassObservation.release_page_skips = admission.release_page_skips;
    releaseClassObservation.release_class_cap_skips = admission.release_class_cap_skips;
    releaseClassObservation.lineup_reached_max = admission.lineup_reached_max;
    // 승급 수는 레인 라벨이 아니라 후보의 release 채널 여부로 센다. reference 창 릴리스는
    // 일반 레인이 먼저 가져갈 수 있는데, 그걸 미승급으로 세면 진단이 사실과 어긋난다.
    // PR body의 release-class 건수(pr-body-diagnostic-sections.js)는 레인 라벨로 세므로
    // 그 주에는 두 수가 다를 수 있다. 서로 다른 질문에 답하는 값이라 의도된 차이다.
    releaseClassObservation.admitted = admission.admitted.filter(isReleaseClassCandidate).length;
    catchUpSelected = admission.admitted;
    selected = [...selected, ...catchUpSelected];
    // 승급된 catch-up 후보는 reserve에서 뺀다. release-class 레인이 fallback 창을 쓰면서
    // reserve의 fallback 좌석과 같은 후보를 잡을 수 있게 됐는데, 그대로 두면 같은 기사가
    // selected_articles와 reserve_candidates(그리고 article-capsules의 reserve_capsules)에
    // 동시에 실려 리뷰 산출물이 자기모순이 된다(선례: gemini-newsroom-newsletter.js의
    // coverage-reconciliation 승급 eviction).
    if (catchUpSelected.length > 0) {
      const catchUpKeys = new Set(catchUpSelected.map(item => articleIdentityKey(item)));
      reserve = reserve.filter(candidate => !catchUpKeys.has(articleIdentityKey(candidate)));
      // #879: 2차 pass가 보는 건 1차가 남긴 후보뿐이다. 1차 승급분을 남겨 두면, 그 기사를
      // coverage 재조정이 강등한 주에 2차 pass가 같은 기사를 다시 올려 편집 계획 판단을
      // 뒤집는다. 강등된 기사는 재조정이 이미 판정한 대상이라 catch-up이 되살릴 자리가 아니다.
      releaseClassPool = releaseClassPool.filter(candidate => !catchUpKeys.has(articleIdentityKey(candidate)));
    }
  }
  const warnings = selectionWarnings(selected, { exposureHistory, date });
  const errors = selectionErrors(selected);
  const composition = compositionSummary(selected);
  const eligibleComposition = compositionSummary(shortlist);
  // 파서 힌트는 "수집·파싱이 이 버킷을 만들어 냈는가"에 답하는 값이다(렌더 라벨도 Source/parser
  // recovery hint다). 재게재 차단은 후보가 없어서가 아니라 이미 발행해서 빠진 것이므로, 차단분을
  // 되돌린 구성으로 만든다. 안 그러면 한 버킷의 유일한 후보가 막힌 주에
  // OFFICIAL_SOURCE_NEEDS_PARSER_REPAIR가 새로 붙어 멀쩡한 파서를 고치라고 지시한다.
  //
  // 풀 충분성 힌트는 다른 질문이라 차단 뒤 구성(eligibleComposition)을 본다. 되돌린 구성으로
  // 함께 계산하면 그 주 eligible 후보가 전부 쿨다운에 걸려도 "후보를 더 모아라"가 사라진다.
  const shortageHints = selectionShortageHints(
    compositionSummary([...shortlist, ...cooldownFiltered.blocked]),
    eligibleComposition);
  const groupCoverage = groupCoverageSummary({
    selectedGroupKeys: selected.map(candidateGroupKey),
    renderedGroupKeys: [],
    demotedGroups: []
  });
  const preflightSummary = candidatePoolPreflightSummary(shortlist, selected, reserve);
  const shortageReasonCodes = candidatePoolShortageReasonCodes(preflightSummary);
  const mode = compositionMode(selected, errors);
  const reviewGatePassed = errors.length === 0 && reviewCompositionGatePasses(composition);
  const publishGateReasonSummary = publishReadyGateReasonSummary(composition);
  const publishGateReasonCodes = publishGateReasonSummary.map(reason => reason.code);
  const publishGatePassed = reviewGatePassed && publishGateReasonCodes.length === 0;
  const publishModeResult = resolvePublishMode(composition, getPublishModePolicy());
  const publishReady = publishGatePassed && warnings.length === 0 && mode !== COMPOSITION_MODES.NEEDS_FIX;
  const reserveUrls = new Set(reserve.map(candidate => candidate.normalized_url));
  // #879 레버 A: 2차 pass가 볼 pool 후보에게 capsule을 미리 만들어 준다. 이 pool은 1차 pass가
  // 남긴 것과 같은 배열이라(release_class_catch_up_pool) 두 단계가 같은 후보 집합을 본다.
  const catchUpPoolShortlist = releaseClassPool.map(catchUpPoolShortlistEntry);
  const reportShortlist = shortlistWithFinalCandidates(shortlist, selected, reserve, catchUpPoolShortlist, cap);
  const markedShortlist = reportShortlist.map(candidate => {
    const candidateKey = shortlistCandidateKey(candidate);
    const match = selected.find(item => shortlistCandidateKey(item) === candidateKey);
    if (match) {
      return {
        ...match,
        primary_selected: true,
        reserve_candidate: false
      };
    }
    const reserveMatch = reserve.find(item => item.normalized_url === candidate.normalized_url);
    return reserveMatch || {
      ...candidate,
      selected: false,
      selected_for_editor: false,
      reserve_candidate: reserveUrls.has(candidate.normalized_url)
    };
  });

  return normalizeShortlistReport({
    schema_version: 3,
    ...(options.issuePlanning ? { issue_planning: true } : {}),
    date,
    generated_at: new Date().toISOString(),
    input_candidate_count: rawCandidates.length,
    eligible_candidate_count: shortlist.length,
    // shortlist 전체를 후보 단위로 남긴다. 합계만으로는 '자격은 통과했는데 점수·슬롯에서
    // 밀린 후보'가 어느 것인지 커밋 이력만 보고 짚을 수 없다.
    //
    // "shortlist에 있다 = main 슬롯을 받을 수 있다"는 아니다. 소스 정책이 차단한 후보(#1126)는
    // shortlist에 남지만 main 슬롯을 받지 못한다. 그 구분은 이 목록이 아니라
    // candidate_diagnostics 행의 source_policy_blockers가 맡는다. 목록을 좁히지 않는 이유는
    // eligible_candidate_count(= shortlist.length)와 길이가 같아야 하는 계약이 있고, 그 수와
    // 구성 요약·부족 힌트가 같은 shortlist에서 나오기 때문이다.
    //
    // url 을 쓰는 이유: issue.json 의 source_candidate_url 이 같은 형태라(정규화 전)
    // 발행 기사와 바로 조인된다. normalized_url 로 내보내면 조인이 어긋난다.
    productivity_review: selectionCandidatePool.flatMap(item => {
      const review = reviewProductivity(item);
      return review ? [{ url: item.url, ...review, main_slot_eligible: isMainSlotEligible(item),
        selected: selected.some(article => article.url === item.url) }] : [];
    }),
    // The reporter shortlist is capped. Main selection reads the entire pool.
    outside_shortlist: selectionCandidatePool.slice(cap).map((item, index) => ({
      url: item.url,
      pool_rank: cap + index + 1,
      shortlist_cap: cap,
      bucket: item.relevance_bucket,
      main_slot_eligible: isMainSlotEligible(item),
      selected_by_ranker: selectionResult.selected.some(article => article.url === item.url)
    })),
    eligible_candidate_urls: shortlist
      .map(candidate => candidate.url || candidate.normalized_url || '')
      .filter(url => url !== ''),
    deterministic_selected_count: selected.length,
    selected_article_count: selected.length,
    selected_group_count: groupCoverage.selected_group_count,
    rendered_group_count: null,
    explicitly_demoted_group_count: 0,
    selected_representative_group_keys: groupCoverage.selected_representative_group_keys,
    rendered_group_keys: [],
    explicitly_demoted_group_keys: [],
    selected_group_summary: groupSummary(selected),
    primary_selected_article_count: selected.length,
    reserve_candidate_count: reserve.length,
    demoted_candidate_count: 0,
    composition_mode: mode,
    selection_composition_mode: mode,
    composition_reason: compositionReason(mode, composition),
    publish_mode: publishModeResult.mode,
    publish_mode_detail: publishModeResult,
    composition_summary: composition,
    eligible_composition_summary: eligibleComposition,
    selection_shortage_hints: shortageHints,
    primary_window_candidate_count: windowDiagnostics.primary_window_candidate_count,
    primary_window_selected_count: windowDiagnostics.primary_window_selected_count,
    fallback_window_candidate_count: windowDiagnostics.fallback_window_candidate_count,
    fallback_window_consulted: windowDiagnostics.fallback_window_consulted,
    fallback_window_used: windowDiagnostics.fallback_window_used,
    fallback_window_reason: windowDiagnostics.fallback_window_reason,
    fallback_candidates_promoted: windowDiagnostics.fallback_candidates_promoted,
    selection_window_candidate_counts: windowCandidateCounts,
    not_yet_eligible_count: notYetEligibleCount,
    // 수집 단계가 계산한 대상 주(coverage)와 carry-forward 판정을 그대로 옮긴다(coverage
    // lineage). generation-status·selection-report·PR 본문이 이 값을 그대로 인용하므로,
    // 여기서 빠지면 하류 전부가 다시 'unknown'으로 샌다.
    ...coverageLineage,
    selection_window_exclusion_summary: summarizeSelectionWindowExclusions(excluded),
    candidate_pool_preflight_passed: shortageReasonCodes.length === 0,
    candidate_shortage_reviewable: shortageReasonCodes.length > 0,
    candidate_shortage_summary: preflightSummary,
    shortage_reason_codes: shortageReasonCodes,
    source_parser_hints: sourceParserHintsFromShortage(preflightSummary, shortageHints),
    editor_review_required: !publishReady && (mode !== COMPOSITION_MODES.NORMAL || shortageReasonCodes.length > 0),
    ai_selected_article_count: selected.filter(candidate => candidate.ai_slot_candidate).length,
    optional_ai_cpp_selected_article_count: selected.filter(candidate => candidate.optional_ai_cpp_candidate).length,
    relevance_bucket_summary: summarizeBuckets(shortlist),
    selected_relevance_bucket_summary: summarizeBuckets(selected),
    selected_article_group_summary: groupSummary(selected),
    reserve_relevance_bucket_summary: summarizeBuckets(reserve),
    shortlist_cap: cap,
    absolute_min_reviewable_articles: ABSOLUTE_MIN_REVIEWABLE_ARTICLES,
    min_non_fallback_publish_ready_articles: MIN_NON_FALLBACK_PUBLISH_READY_ARTICLES,
    min_final_articles: MIN_FINAL_ARTICLES,
    review_gate_passed: reviewGatePassed,
    publish_gate_passed: publishGatePassed,
    publish_ready_composition_policy: {
      primaryCameraStackMinRequired: publishReadyCompositionPolicy.primaryCameraStackMinRequired,
      directAospCameraOrDriverMinRequired: publishReadyCompositionPolicy.directAospCameraOrDriverMinRequired,
      supportingMainMaxAllowed: publishReadyCompositionPolicy.supportingMainMaxAllowed,
      directAospCameraOrDriverBuckets: [...DIRECT_AOSP_CAMERA_OR_DRIVER_BUCKETS]
    },
    publish_gate_reason_codes: publishGateReasonCodes,
    publish_gate_reason_summary: publishGateReasonSummary,
    underfilled: warnings.length > 0,
    publish_ready: publishReady,
    selection_policy: {
      min_final_articles: MIN_FINAL_ARTICLES,
      candidate_pool_preflight: candidatePoolPreflightPolicy,
      absolute_min_reviewable_articles: ABSOLUTE_MIN_REVIEWABLE_ARTICLES,
      min_non_fallback_publish_ready_articles: MIN_NON_FALLBACK_PUBLISH_READY_ARTICLES,
      publish_ready_composition: {
        primaryCameraStackMinRequired: publishReadyCompositionPolicy.primaryCameraStackMinRequired,
        directAospCameraOrDriverMinRequired: publishReadyCompositionPolicy.directAospCameraOrDriverMinRequired,
        supportingMainMaxAllowed: publishReadyCompositionPolicy.supportingMainMaxAllowed,
        directAospCameraOrDriverBuckets: [...DIRECT_AOSP_CAMERA_OR_DRIVER_BUCKETS]
      },
      max_final_articles: MAX_FINAL_ARTICLES,
      policy_config: POLICY_REL_PATH.replace(/\\/g, '/'),
      article_policy: articlePolicy,
      headline_policy: headlinePolicy,
      shortlist_target_range: '8-12 candidates before Gemini reporter/editor prompts.',
      main_article_score_threshold: MAIN_ARTICLE_SCORE_THRESHOLD,
      minimum_camera_hal_directness: MIN_CAMERA_HAL_DIRECTNESS,
      minimum_scope_relevance: MIN_SCOPE_RELEVANCE,
      selection_window_policy: {
        primarySelectionDays: selectionWindowPolicy.primarySelectionDays,
        fallbackSelectionDays: selectionWindowPolicy.fallbackSelectionDays,
        referenceContextDays: selectionWindowPolicy.referenceContextDays,
        enforcement: 'main_selection_enforced'
      },
      editorial_scope: 'Exynos Camera HAL and Custom SoC development, with supporting topics allowed by Newsletter Policy.',
      priority_order: articlePolicy.editorialPriority,
      supporting_main: `Supporting main buckets are allowed when the required Primary Camera Stack count is satisfied: ${articlePolicy.supportingMainBuckets.join(', ')}.`,
      forbidden_main: `Forbidden buckets are not promoted to main article selection: ${articlePolicy.forbiddenMainBuckets.join(', ')}.`
    },
    primary_selected_articles: selected,
    shortlisted_candidates: markedShortlist,
    selected_articles: selected,
    reserve_candidates: reserve,
    // Add verified reference-only rows after all main/catch-up passes.
    reference_context_candidates: [...referenceContextCandidates, ...excluded.filter(item =>
      item.dated_build_reference && item.reference_only && item.freshness_window === 'primary' &&
      item.main_article_source_allowed === false && item.source_gap_risk === false &&
      item.exclusion_reasons.every(reason => ['reference_only=true', 'main_eligible=false'].includes(reason)))],
    demoted_candidates: [],
    excluded_candidates: excluded,
    release_class_catch_up: {
      pool_size: releaseClassObservation.pool_size,
      admitted: releaseClassObservation.admitted,
      blocked_reason: releaseClassBlockedReason(releaseClassObservation),
      evidence_unchecked_skips: releaseClassObservation.evidence_unchecked_skips
    },
    // #879: 2차 pass 입력. 커밋되는 selection-report.json은 allow-list라 이 후보 목록이 실리지
    // 않는다(진단 3종만 실린다).
    release_class_catch_up_pool: releaseClassPool,
    // 재게재 차단은 exclusion_reason_summary에도 실리지만 그쪽은 상위 10개로 잘린다(사유 하나에
    // 후보 1~2건이면 늘 뒤로 밀린다). 선례(#838의 release_class_catch_up)와 같은 이유로 전용
    // 자리를 둔다: 전체 shortlistReport가 담기는 shortlisted-candidates.json은 커밋되지 않으므로,
    // 이 값이 selection-report.json까지 가야 과차단을 커밋 이력만으로 판정할 수 있다.
    republication_cooldown_blocked: {
      // 게이트가 돌고 아무것도 안 막은 주와 이력이 아예 안 실린 주를 구별한다. 둘 다 count 0으로
      // 접히면 #963의 실패 유형(배선이 끊겨 게이트가 조용히 죽음)이 건강한 주와 산출물이
      // 바이트 동일이라, 배선이 다시 회귀해도 커밋 이력으로 판정할 수 없다.
      history_loaded: Boolean(exposureHistory),
      // history_loaded는 production에서 항상 참이다 — readExposureHistory가 파일 부재 시
      // seedExposureHistoryFromNewsletters로 시드 객체를 돌려주므로 null이 되지 않는다. 그래서
      // 그 필드는 "배선이 됐는가"에만 답한다. state가 비거나 stale이 된 주를 건강한 주와 구별하려면
      // 게이트가 볼 데이터가 몇 건인지도 함께 남겨야 한다.
      history_main_article_count: newsletterArticleRecordCount(exposureHistory),
      count: cooldownFiltered.blocked.length,
      urls: cooldownFiltered.blocked.map(candidate => text(candidate.url)).filter(Boolean)
    },
    // #1108: 원문 미수신으로 main 자격을 잃은 후보. 일반 레인 풀(selectionCandidatePool = primary·
    // fallback 창)과 catch-up 레인(게이트 직전 pool) 몫을 합치고 URL로 중복을 지운다. 선례
    // (#838·#963)와 같은 이유로 전용 자리를 둔다: shortlisted-candidates.json은 커밋되지 않으므로
    // 이 값이 selection-report.json·generation-status.json까지 가야 다음 호에서 게이트가 본 규모를
    // 커밋 이력만으로 잴 수 있다.
    evidence_unchecked_main_blocked: evidenceUncheckedMainBlockedObservation([
      ...evidenceUncheckedMainBlocked(selectionCandidatePool),
      ...evidenceUncheckedCatchUpBlocked
    ]),
    catch_up_used_count: catchUpSelected.length,
    catch_up_articles: catchUpSelected.map(item => ({
      title: item.title, url: item.url, catch_up_age_days: item.catch_up_age_days,
      catch_up_lane: item.catch_up_lane
    })),
    selection_warnings: warnings,
    selection_errors: errors,
    headline_decision: headlineSelection.headline_decision,
    headline_latest_inclusion: headlineSelection.headline_latest_inclusion,
    removed_due_to_headline_inclusion: headlineSelection.removed_due_to_headline_inclusion || [],
    homepage_headline_state: headlineSelection.homepage_headline_state,
    headline_policy: headlinePolicy,
    exclusion_reason_summary: summarizeExclusionReasons(excluded)
  });
}

function omitLinkedEvidencePromptFields(candidate = {}) {
  const {
    linked_evidence_summary,
    linkedEvidenceSummary,
    impact_classification,
    impactClassification,
    linked_evidence,
    linkedEvidence,
    linkedEvidenceContext,
    linked_evidence_context,
    raw_excerpt,
    rawExcerpt,
    resolved,
    ...promptCandidate
  } = candidate;
  if (promptCandidate.score_breakdown && typeof promptCandidate.score_breakdown === 'object') {
    const {
      base_total,
      linked_evidence_runtime_bonus,
      linked_evidence_watch_penalty,
      linked_evidence_adjustment,
      ...scoreBreakdown
    } = promptCandidate.score_breakdown;
    return {
      ...promptCandidate,
      score_breakdown: scoreBreakdown
    };
  }
  return promptCandidate;
}

function reporterInputFromShortlist(shortlistReport) {
  const selectedUrls = new Set(ensureArray(shortlistReport.selected_articles).map(candidate => candidate.normalized_url));
  const shortlisted = ensureArray(shortlistReport.shortlisted_candidates);
  const baseIds = shortlisted.map(candidate =>
    text(candidate.source_candidate_hash) ||
    text(candidate.url_hash) ||
    (candidateUrl(candidate) ? normalizedUrlHash(candidateUrl(candidate)) : '') ||
    text(candidate.article_identity_key) ||
    'candidate'
  );
  const baseIdCounts = baseIds.reduce((counts, id) => {
    counts.set(id, (counts.get(id) || 0) + 1);
    return counts;
  }, new Map());
  return {
    date: shortlistReport.date,
    candidates: shortlisted.map((candidate, index) => {
      const baseId = baseIds[index];
      const candidateId = baseIdCounts.get(baseId) > 1 ? `${baseId}-${index + 1}` : baseId;
      return {
        ...omitLinkedEvidencePromptFields(candidate),
        candidate_id: candidateId,
        selected: false,
        final_selected: selectedUrls.has(candidate.normalized_url),
        selected_for_editor: selectedUrls.has(candidate.normalized_url)
      };
    })
  };
}

module.exports = {
  ABSOLUTE_MIN_REVIEWABLE_ARTICLES,
  MIN_NON_FALLBACK_PUBLISH_READY_ARTICLES,
  COMPOSITION_MODES,
  SHORTLIST_CAP,
  RESERVE_MIN_CANDIDATES,
  RESERVE_MAX_CANDIDATES,
  MIN_FINAL_ARTICLES,
  MAX_FINAL_ARTICLES,
  MAIN_ARTICLE_SCORE_THRESHOLD,
  LINKED_EVIDENCE_RUNTIME_BONUS,
  LINKED_EVIDENCE_WATCH_PENALTY,
  MIN_CAMERA_HAL_DIRECTNESS,
  admitCatchUpCandidates,
  admitReleaseClassCatchUpAfterReconciliation,
  buildCatchUpPool,
  buildShortlistReport,
  candidatePoolPreflightSummary,
  candidatePoolShortageReasonCodes,
  candidatesAreDuplicate,
  compositionMode,
  compositionSummary,
  decorateCandidate,
  exclusionReasons,
  hasConcreteApiComponent,
  hasFallbackRelevanceHint,
  hasPlatformSignalTerm,
  freshnessWindowMetadata,
  normalizeTitle,
  normalizeUrl,
  normalizedUrlHash,
  publishGatePasses,
  publishReadyGateReasonCodes,
  publishReadyGateReasonSummary,
  reviewCompositionGatePasses,
  reporterInputFromShortlist,
  scoreCandidate,
  selectFinalArticles,
  selectFinalArticlesWithDiagnostics,
  selectionErrors,
  selectionShortageHints,
  selectionWarnings,
  summarizeExclusionReasons,
  titleSimilarity
};
