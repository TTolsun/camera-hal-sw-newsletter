// Orchestrator section repair-plan helpers.
//
// Single responsibility: derive the deterministic section repair plan from
// editor / quality-report / fact-check inputs — repair-policy classification,
// section<->result matching, plan construction, and plan membership queries.
// Pure transforms on their arguments only — no generationRunState, no fs, no
// module globals — extracted verbatim from gemini-newsroom-newsletter.js.

const { ensureArray } = require('../../shared/common/value-coercion');
const {
  normalizeTitle,
  sectionUrls
} = require('../../shared/common/section-identity');
const {
  deductionMatchesSection,
  sectionHasSourceGap
} = require('../quality/newsletter-quality');
const { articlePolicy } = require('../../shared/common/newsletter-policy');
const {
  REPAIRABLE_STORY_BODY_ISSUE_TYPES
} = require('../reporter/public-article-contract');
const {
  stringOrEmpty,
  sectionLabel
} = require('./orchestrator-shared-helpers');

function finalArticleSlotDistribution(sections) {
  const distribution = {
    android_camera_platform_api: 0,
    camerax_aosp_camera_compatibility: 0,
    linux_camera_libcamera_v4l2: 0,
    ai_camera_path_hal_workflow: 0,
    cpp_toolchain_fallback: 0,
    other: 0
  };
  for (const section of ensureArray(sections)) {
    const body = [
      section.category,
      section.headline,
      section.evidence_summary,
      section.article_sections?.hal_driver_impact,
      section.article_type,
      ensureArray(section.sources).map(source => `${source.title} ${source.url}`).join(' ')
    ].join(' ');
    if (/AI|agent|LLM|NPU|GPU|on-device|inference|model/i.test(body) &&
      /camera|HAL|stream|buffer|ImageAnalysis|workflow|latency|thermal|power/i.test(body)) {
      distribution.ai_camera_path_hal_workflow += 1;
    } else if (/libcamera|V4L2|Linux camera|media controller/i.test(body)) {
      distribution.linux_camera_libcamera_v4l2 += 1;
    } else if (/CameraX|AOSP Camera|CDD|CTS|VTS|Camera ITS|compatibility/i.test(body)) {
      distribution.camerax_aosp_camera_compatibility += 1;
    } else if (/Android Camera|Camera2|platform API|Camera HAL|request|result|metadata|stream|buffer/i.test(body)) {
      distribution.android_camera_platform_api += 1;
    } else if (/C\+\+|LLVM|Clang|NDK|toolchain/i.test(body)) {
      distribution.cpp_toolchain_fallback += 1;
    } else {
      distribution.other += 1;
    }
  }
  return distribution;
}

function deductionRepairPolicy(deduction = {}) {
  const category = stringOrEmpty(deduction.category);
  const reason = stringOrEmpty(deduction.reason);
  const reasonCode = stringOrEmpty(deduction.reason_code || deduction.reasonCode);
  const haystack = `${category} ${reason}`;
  const neverRepairableClaimReasons = new Set([
    'missing_claims',
    'missing_fact_claim',
    'missing_fact_evidence_ids',
    'missing_source_urls',
    'unknown_evidence_id',
    'keyword_hint_is_not_evidence',
    'gemini_proposal_is_not_evidence',
    'provenance_id_without_item_evidence',
    'blocked_or_failed_evidence_id',
    'source_url_mismatch',
    'evidence_source_url_mismatch',
    'source_url_fragment_mismatch',
    'missing_matching_fact_claim',
    'fact_claim_not_supported_by_evidence_text',
    'runtime_claim_without_runtime_evidence',
    'stream_buffer_metadata_without_stream_buffer_metadata_evidence'
  ]);
  const repairableClaimReasons = new Set([
    'direct_hal_claim_without_direct_evidence',
    'do_not_overstate_violation',
    'invalid_impact_level',
    'do_not_claim_violation'
  ]);
  // Story Contract v2 issue code 전수 등록(#849). 마지막 unknown-code 분기가 기본값으로
  // repair-section을 주기 때문에, v2 코드를 여기서 명시로 가르지 않으면 "등록을 잊어도
  // 우연히 통과하는" 함정이 남는다. 본문 lint 위반은 같은 소스 안에서 문구·블록만 고치면
  // 되는 텍스트 수리다.
  //
  // 목록 자체는 품질 리포트가 감점을 방출할 때 쓰는 것과 같은 정본을 가져온다. 여기에
  // 사본을 두면 한쪽만 늘어났을 때 방출된 코드가 미등록으로 떨어져 기본값에 얹힌다.
  const repairableBodyMarkdownReasons = new Set(REPAIRABLE_STORY_BODY_ISSUE_TYPES);
  // 마커 패밀리 불일치와 story 필드 결손(본문·editorial_story 포함)은 텍스트 patch로
  // 고칠 수 없는 구조 실패다. editor 단계의 v2 per-article demote(#850)와 같은 판정을
  // 이 레인에서도 유지한다 — 여기서 repair-section을 허용하면 LLM이 결손 필드를
  // 지어내는 경로가 다시 열린다.
  const neverRepairableStoryContractReasons = new Set([
    'story_contract_version_mismatch',
    'story_contract_version_family_mismatch',
    'unsupported_public_contract_version',
    'unsupported_generation_contract_version',
    'unsupported_story_contract_version',
    'missing_public_article',
    'missing_story_public_article_field',
    'empty_editorial_story_field',
    'missing_body_markdown'
  ]);
  if (repairableBodyMarkdownReasons.has(reasonCode)) {
    return {
      failure_type: reasonCode,
      action: 'repair-section',
      allow_rewrite: true,
      reason: reasonCode === 'insufficient_public_body_paragraphs'
        ? 'body_markdown paragraph shortage can only be repaired by replacing the whole /public_article/body_markdown field with a longer body; block patches cannot add paragraphs'
        : 'same-source body_markdown or headline text repair is allowed once (block patch or full body_markdown replace)'
    };
  }
  if (neverRepairableStoryContractReasons.has(reasonCode)) {
    return {
      failure_type: reasonCode,
      action: 'replace-or-demote',
      allow_rewrite: false,
      reason: 'story contract marker mismatch or missing body_markdown is a structural failure and must be demoted or replaced'
    };
  }
  if (neverRepairableClaimReasons.has(reasonCode)) {
    return {
      failure_type: reasonCode,
      action: 'replace-or-demote',
      allow_rewrite: false,
      reason: 'claim evidence, source binding, or coverage failure must be demoted or replaced'
    };
  }
  if (repairableClaimReasons.has(reasonCode)) {
    return {
      failure_type: reasonCode,
      action: 'repair-section',
      allow_rewrite: true,
      reason: reasonCode === 'do_not_claim_violation'
        ? 'same-source repair may only remove the unsupported assertion or rewrite it as risk_note/limitation without changing evidence ids or source URLs'
        : 'same-source claim wording or impact classification repair is allowed once'
    };
  }
  if (/source gap|source_gap|watchlist|watch page|ineligible|main_eligible=false|missing dated evidence|no dated release/i.test(haystack)) {
    return {
      failure_type: 'source-gap',
      action: 'replace-or-demote',
      allow_rewrite: false,
      reason: 'source gap or ineligible source must be demoted or replaced'
    };
  }
  if (/duplicate|source URL is used across main sections/i.test(haystack)) {
    return {
      failure_type: 'duplicate',
      action: 'replace-section',
      allow_rewrite: false,
      reason: 'duplicate source or article must be replaced'
    };
  }
  if (/scope-relevance|generic_tech_watchlist|expanded AOSP Camera \/ driver \/ SoC \/ native relevance|lacks article-level AOSP Camera/i.test(haystack)) {
    return {
      failure_type: 'scope-demotion',
      action: 'replace-or-demote',
      allow_rewrite: false,
      reason: 'structured scope demotion must open replacement or reserve path'
    };
  }
  if (/hal-depth|hal-relevance|weak HAL|Camera HAL perspective|engineering depth/i.test(haystack)) {
    return {
      failure_type: 'weak-hal-relevance',
      action: 'replace-section',
      allow_rewrite: false,
      reason: 'weak HAL relevance should use a stronger candidate'
    };
  }
  if (/actionability|action item/i.test(haystack)) {
    return {
      failure_type: 'missing-actionability',
      action: 'repair-section',
      allow_rewrite: true,
      reason: 'same-source actionability repair is allowed once'
    };
  }
  if (/required-fields|evidence-specificity/i.test(haystack)) {
    return {
      failure_type: category || 'evidence',
      action: 'repair-section',
      allow_rewrite: true,
      reason: 'same-source evidence or required-field repair is allowed once'
    };
  }
  return {
    failure_type: category || 'unknown',
    action: 'repair-section',
    allow_rewrite: true,
    reason: 'section-scoped repair is allowed'
  };
}

function mergeRepairPolicies(policies) {
  const priority = ['replace-or-demote', 'replace-section', 'repair-section'];
  const items = ensureArray(policies);
  return items.sort((a, b) => priority.indexOf(a.action) - priority.indexOf(b.action))[0] || null;
}

function recommendedFixMentionsSection(item, section) {
  const haystack = normalizeTitle(item);
  const labels = [
    section.headline,
    section.category,
    ...ensureArray(section.sources).flatMap(source => [source.title, source.url])
  ].map(normalizeTitle).filter(Boolean);
  return labels.some(label => haystack.includes(label) || label.includes(haystack));
}

function articleResultMatchesSection(result, section) {
  const resultUrls = new Set(ensureArray(result?.sources).map(source => stringOrEmpty(source?.url)).filter(Boolean));
  if (ensureArray(section.sources).some(source => resultUrls.has(stringOrEmpty(source.url)))) return true;
  const resultLabels = [
    result?.headline,
    result?.category
  ].map(normalizeTitle).filter(Boolean);
  if (resultLabels.length === 0) return false;
  const sectionLabels = [
    section.headline,
    section.category,
    ...ensureArray(section.sources).flatMap(source => [source.title, source.url])
  ].map(normalizeTitle).filter(Boolean);
  return sectionLabels.some(sectionLabel =>
    resultLabels.some(resultLabel =>
      resultLabel === sectionLabel ||
      resultLabel.includes(sectionLabel) ||
      sectionLabel.includes(resultLabel)
    )
  );
}

function articleResultForSection(section, qualityReport) {
  return ensureArray(qualityReport?.article_results)
    .find(result => articleResultMatchesSection(result, section)) || null;
}

function buildSectionRepairPlan(editor, qualityReport, factCheck, eligibilityFindings = [], options = {}) {
  const maxSectionRepairs = Number.isInteger(options.maxSectionRepairs) ? options.maxSectionRepairs : Infinity;
  const sectionPlans = ensureArray(editor.sections).map((section, sectionIndex) => {
    const deductions = ensureArray(qualityReport?.deductions)
      .filter(deduction => deductionMatchesSection(deduction, section));
    const recommendedFixes = ensureArray(factCheck?.recommended_fixes)
      .filter(item => recommendedFixMentionsSection(item, section));
    const sectionEligibilityFindings = eligibilityFindings.filter(finding => finding.section === section);
    const hasSourceGap = sectionHasSourceGap(section, factCheck);
    const hasReporterEligibilityBlock = sectionEligibilityFindings.length > 0;
    const articleResult = articleResultForSection(section, qualityReport);
    const qualityVerdict = ensureArray(factCheck?.article_quality)
      .find(item => item.section_index === sectionIndex && item.publishable === false);
    const semanticRejection = qualityVerdict && qualityVerdict.source_review?.locator_only !== true ? qualityVerdict : null;
    const policies = [
      ...deductions.map(deductionRepairPolicy),
      ...(qualityVerdict?.source_review?.locator_only === true ? [] : recommendedFixes)
        .map(item => deductionRepairPolicy({ category: 'recommended-fix', reason: item }))
    ];
    // Semantic failures block publication independently of numeric deductions.
    // Give them the same bounded repair opportunity; source blockers below
    // still take precedence and cannot be repaired by rewriting prose.
    if (semanticRejection) {
      policies.push({
        failure_type: 'article-quality',
        action: 'repair-section',
        allow_rewrite: true,
        reason: semanticRejection.reason || 'repair the rejected public explanation using the existing source evidence'
      });
    }
    if (articleResult?.status === 'DEMOTE') {
      policies.push({
        failure_type: 'scope-demotion',
        action: 'replace-or-demote',
        allow_rewrite: false,
        reason: `article gate status DEMOTE requires replacement path (${articleResult.repair_action || 'demote-or-replace'})`
      });
    } else if (articleResult?.status === 'FAIL' && articleResult.repair_action === 'repair-section') {
      // 게이트가 이 FAIL을 same-source 보존 수정(repair-section)으로 판정한 경우(예: actionability_level
      // 같은 필드 단위 fact-check must_fix — source-gap/binding 실패가 아님)는 structural
      // replace-or-demote로 승격하지 않는다. 승격하면 기사가 1개뿐일 때 결정론 demote가 그 유일 기사를
      // 0개로 만들어 "Editor output must contain 1-5 sections; got 0."로 발행이 통째로 막힌다(PR #793).
      // 진짜 구조 실패(source gap/binding, scope demote)는 repairActionForArticleStatus가 이미
      // replace-or-demote/demote-or-replace를 주므로 위 DEMOTE 분기나 아래 else 분기로 남는다.
      policies.push({
        failure_type: 'article-gate-fail-repairable',
        action: 'repair-section',
        allow_rewrite: true,
        reason: 'article gate marked this FAIL repairable in place (repair-section); patch the flagged fields without demoting the article'
      });
    } else if (articleResult?.status === 'FAIL') {
      policies.push({
        failure_type: 'article-gate-fail',
        action: 'replace-or-demote',
        allow_rewrite: false,
        reason: `article gate status FAIL requires replacement path (${articleResult.repair_action || 'replace-or-demote'})`
      });
    }
    if (hasSourceGap || hasReporterEligibilityBlock) {
      policies.push({
        failure_type: 'source-gap',
        action: 'replace-or-demote',
        allow_rewrite: false,
        reason: 'source gap or reporter eligibility violation must be demoted or replaced'
      });
    }
    const policy = mergeRepairPolicies(policies);
    const action = policy ? policy.action : 'preserve';
    return {
      headline: sectionLabel(section),
      sources: sectionUrls(section),
      action,
      publication_blocked: Boolean(semanticRejection || hasSourceGap || hasReporterEligibilityBlock ||
        ['FAIL', 'DEMOTE'].includes(articleResult?.status) || deductions.some(item => item.blocking !== false)),
      failure_type: policy?.failure_type || '',
      allow_rewrite: policy?.allow_rewrite !== false,
      policy_reason: policy?.reason || '',
      source_gap: hasSourceGap,
      reporter_eligibility_violations: sectionEligibilityFindings.map(finding => ({
        source_title: finding.source_title,
        source_url: finding.source_url,
        candidate_title: finding.candidate_title,
        reason: finding.reason
      })),
      // reason_code를 함께 넘긴다. repair 모델은 이 plan JSON만 보고 어느 필드를 patch할지
      // 정하는데, 코드가 빠지면 v2 본문 위반이 "본문 어딘가의 문제"로만 전달되어 블록
      // 포인터를 지목할 근거가 사라진다.
      deductions: deductions.map(deduction => ({
        category: deduction.category,
        points: deduction.points,
        reason: deduction.reason,
        reason_code: deduction.reason_code || '',
        location: deduction.location || ''
      })),
      recommended_fixes: recommendedFixes,
      article_quality_feedback: semanticRejection
    };
  }).filter(item => item.action !== 'preserve');
  const priority = { 'replace-or-demote': 0, 'replace-section': 1, 'repair-section': 2 };
  return sectionPlans
    .sort((a, b) => (priority[a.action] ?? 9) - (priority[b.action] ?? 9) ||
      Number(b.publication_blocked) - Number(a.publication_blocked))
    .slice(0, maxSectionRepairs);
}

function buildFullSectionRepairPlan(editor, qualityReport, factCheck, eligibilityFindings = []) {
  return buildSectionRepairPlan(editor, qualityReport, factCheck, eligibilityFindings, {
    maxSectionRepairs: Infinity
  });
}

function hasPendingSourceLocatorReview(factCheck) {
  return ensureArray(factCheck?.article_quality).some(verdict =>
    verdict?.publishable === false && verdict.source_review?.locator_only === true);
}

function sourceReviewNeededAfterRepair(priorLocatorReview, priorDraftJson, factCheck, editor) {
  return !priorLocatorReview || factCheck !== priorLocatorReview || JSON.stringify(editor) !== priorDraftJson;
}

function sectionMatchesRepairItem(section, item) {
  if (!section || !item) return false;
  if (sectionLabel(section) === item.headline) return true;
  const urls = new Set(sectionUrls(section));
  return ensureArray(item.sources).some(url => urls.has(url));
}

function sectionsMatchingRepairPlan(sections, repairPlan) {
  return ensureArray(sections).filter(section =>
    ensureArray(repairPlan).some(item => sectionMatchesRepairItem(section, item))
  );
}

function sectionsOutsideRepairPlan(sections, repairPlan) {
  return ensureArray(sections).filter(section =>
    !ensureArray(repairPlan).some(item => sectionMatchesRepairItem(section, item))
  );
}

function hasTooFewMainArticlesDeduction(qualityReport) {
  return ensureArray(qualityReport?.deductions).some(deduction =>
    deduction?.category === 'composition' &&
    /main articles/i.test(String(deduction.reason || '')) &&
    Number(qualityReport?.metrics?.article_count || 0) < articlePolicy.mainArticleCount.min
  );
}

// #632: 결정론 demote로 줄어든 main article 슬롯을 completion이 reserve로 되채울 목표 수.
// demote 이전 수로 되돌리되 정책 [min, max] 범위로 클램프한다(얇은 날 reserve가 부족하면
// completion 내부 가드가 생성을 막아 미달 상태로 발행되며, 그건 발행 차단보다 낫다).
function completionRefillTargetCount(beforeRepairCount) {
  const count = Number.isFinite(Number(beforeRepairCount)) ? Number(beforeRepairCount) : 0;
  return Math.max(articlePolicy.mainArticleCount.min, Math.min(articlePolicy.mainArticleCount.max, count));
}

module.exports = {
  finalArticleSlotDistribution,
  deductionRepairPolicy,
  mergeRepairPolicies,
  recommendedFixMentionsSection,
  articleResultMatchesSection,
  articleResultForSection,
  buildSectionRepairPlan,
  buildFullSectionRepairPlan,
  hasPendingSourceLocatorReview,
  sourceReviewNeededAfterRepair,
  sectionMatchesRepairItem,
  sectionsMatchingRepairPlan,
  sectionsOutsideRepairPlan,
  hasTooFewMainArticlesDeduction,
  completionRefillTargetCount
};
