// 타깃 리페어 / 컴플리션 검증 클러스터 — repair patch와 completion 결과가 기사 identity·개수·
// 보호 필드를 바꾸지 않았는지 결정론적으로 가드한다(#655 god-file 분할).
//
// validateEditor는 orchestrator의 publish-mode(generationRunState)에 결합돼 있어 인자로 주입받는다.
// 나머지 의존(section-identity, repair-patch-contract 등)은 leaf 모듈에서 직접 가져온다. 본문은
// 추출 전과 동일하며, generationRunState.date 기본값만 호출자가 넘기는 명시 date로 바뀐다.

const { ensureArray } = require('../../shared/common/value-coercion');
const { cloneJson, fail } = require('./orchestrator-shared-helpers');
const { normalizeEditorSection } = require('./orchestrator-reporter-normalize');
const {
  EditorSemanticValidationError,
  revertUncoveredPatchedVerifiedFacts
} = require('../editor/editor-output-contract');
const { articlePolicy } = require('../../shared/common/newsletter-policy');
const { applyRepairPatches, REPAIR_PATCH_CONTRACT_VIOLATION } = require('../repair/repair-patch-contract');
const {
  bodyMarkdownLintRegressionViolations,
  resolveBodyMarkdownBlockPatches
} = require('../repair/body-markdown-block-patch');
const {
  stableSectionKey,
  sameSectionLabel,
  signaturesMatch,
  sectionRepairSignature,
  stableSectionKeySet,
  sameStringSet,
  protectedRepairFieldsMatch,
  protectedRepairSignature
} = require('../../shared/common/section-identity');

function targetedRepairError(message, details = {}) {
  return new EditorSemanticValidationError(message, {
    field: 'sections',
    ...details
  });
}

function validateTargetedRepairResult({
  beforeSections = [],
  repairSections = [],
  afterSections = [],
  lockedSections = [],
  mode = 'targeted-repair',
  allowCountChange = false,
  date,
  reporter = { candidates: [] },
  baseIssue = null,
  validateEditor
} = {}) {
  const before = ensureArray(beforeSections);
  const repair = ensureArray(repairSections);
  const after = ensureArray(afterSections);
  const locked = ensureArray(lockedSections);

  if (mode === 'targeted-repair' && !allowCountChange && after.length !== before.length) {
    throw targetedRepairError('Targeted repair changed main article count outside completion/replacement mode.', {
      reason: 'section_count_drift',
      mode,
      expectedCount: before.length,
      actualCount: after.length,
      expectedMinCount: articlePolicy.mainArticleCount.min,
      expectedMaxCount: articlePolicy.mainArticleCount.max,
      actualType: 'array',
      sectionCount: after.length
    });
  }

  for (const generated of repair) {
    const generatedKey = stableSectionKey(generated);
    const matchingLocked = locked.find(section =>
      (generatedKey && stableSectionKey(section) === generatedKey) ||
      sameSectionLabel(section, generated)
    );
    if (matchingLocked && !signaturesMatch(matchingLocked, generated)) {
      throw targetedRepairError('Targeted repair attempted to mutate a locked section source binding.', {
        reason: 'locked_section_source_drift',
        mode,
        expected: sectionRepairSignature(matchingLocked),
        actual: sectionRepairSignature(generated),
        sectionCount: after.length
      });
    }
  }

  const usedBeforeIndexes = new Set();
  for (const lockedSection of locked) {
    const key = stableSectionKey(lockedSection);
    let originalIndex = before.findIndex((section, index) =>
      !usedBeforeIndexes.has(index) &&
      key &&
      stableSectionKey(section) === key &&
      signaturesMatch(section, lockedSection)
    );
    if (originalIndex < 0) {
      originalIndex = before.findIndex((section, index) =>
        !usedBeforeIndexes.has(index) &&
        key &&
        stableSectionKey(section) === key
      );
    }
    if (originalIndex < 0) {
      originalIndex = before.findIndex((section, index) =>
        !usedBeforeIndexes.has(index) &&
        sameSectionLabel(section, lockedSection)
      );
    }
    if (originalIndex < 0) {
      throw targetedRepairError('Targeted repair could not find a locked section in the original draft.', {
        reason: 'locked_section_missing_from_before',
        mode,
        expected: sectionRepairSignature(lockedSection),
        sectionCount: after.length
      });
    }
    usedBeforeIndexes.add(originalIndex);
    const actual = after[originalIndex];
    if (!actual || !signaturesMatch(lockedSection, actual)) {
      throw targetedRepairError('Targeted repair changed locked section order or source binding.', {
        reason: 'locked_section_order_or_source_drift',
        mode,
        index: originalIndex + 1,
        expected: sectionRepairSignature(lockedSection),
        actual: actual ? sectionRepairSignature(actual) : null,
        sectionCount: after.length
      });
    }
  }

  if (!allowCountChange && after.length !== before.length) {
    throw targetedRepairError('Targeted repair changed main article count outside completion/replacement mode.', {
      reason: 'section_count_drift',
      mode,
      expectedCount: before.length,
      actualCount: after.length,
      expectedMinCount: articlePolicy.mainArticleCount.min,
      expectedMaxCount: articlePolicy.mainArticleCount.max,
      actualType: 'array',
      sectionCount: after.length
    });
  }

  if (mode === 'targeted-repair') {
    const beforeKeys = stableSectionKeySet(before);
    const afterKeys = stableSectionKeySet(after);
    if (!sameStringSet(beforeKeys, afterKeys)) {
      throw targetedRepairError('Targeted repair changed article stable identity set.', {
        reason: 'section_identity_drift',
        mode,
        expected_keys: [...beforeKeys],
        actual_keys: [...afterKeys],
        sectionCount: after.length
      });
    }
    for (const beforeSection of before) {
      const key = stableSectionKey(beforeSection);
      const afterSection = after.find(section => stableSectionKey(section) === key);
      if (afterSection && !protectedRepairFieldsMatch(beforeSection, afterSection)) {
        throw targetedRepairError('Targeted repair changed protected article identity fields.', {
          reason: 'section_protected_field_drift',
          mode,
          key,
          expected: protectedRepairSignature(beforeSection),
          actual: protectedRepairSignature(afterSection),
          sectionCount: after.length
        });
      }
    }
  }

  // 합성 wrapper는 base editor의 issue 레벨 story marker를 그대로 물려받아야 한다.
  // marker 없이 검증하면 story-v1 section(public_article.story_contract_version 보유)이
  // story_contract_version_mismatch로 항상 실패한다(2026-07-20 발행 차단 원인).
  // key 목록의 정본은 public-article-contract.js의 storyContractMarkers가 issue에서 읽는
  // 두 key다 — 계약에 issue 레벨 marker가 추가되면 이 pass-through도 같이 갱신해야 한다.
  const storyMarkers = {};
  if (baseIssue && baseIssue.public_contract_version !== undefined) {
    storyMarkers.public_contract_version = baseIssue.public_contract_version;
  }
  if (baseIssue && baseIssue.generation_contract_version !== undefined) {
    storyMarkers.generation_contract_version = baseIssue.generation_contract_version;
  }
  // Retain already-validated selection declarations in this synthetic wrapper.
  // Dropping a held group here falsely turns a prose-only patch into missing coverage.
  const groupDeclarations = {};
  for (const key of ['explicitly_demoted_groups', 'hard_blocked_groups']) {
    if (Array.isArray(baseIssue?.[key])) groupDeclarations[key] = cloneJson(baseIssue[key]);
  }
  validateEditor({
    date,
    title: `Camera HAL / SW Newsletter - ${date}`,
    summary: 'targeted repair validation',
    briefing: ['validation', 'validation', 'validation'],
    sections: after,
    action_items: [],
    references: [],
    ...storyMarkers,
    ...groupDeclarations
  }, date, reporter, { strictClaims: false });
  return true;
}

// #482: repair-plan item에는 안정적인 section index가 없고, patch 모델은
// section_key(stableSectionKey)를 echo한다. 각 patch를 현재 editor의 실제
// index로 다시 매핑해 applyRepairPatches가 의도한 section만 수정하게 하고,
// 사라졌거나 범위를 벗어난 section을 가리키는 patch는 거부한다.
function remapRepairPatchSections(sections, patches, allowedIndices) {
  const normalized = [];
  const violations = [];
  for (const patch of ensureArray(patches)) {
    if (allowedIndices && (!patch || typeof patch !== 'object' || Array.isArray(patch) ||
      patch.op !== 'replace' || typeof patch.path !== 'string' || typeof patch.value !== 'string' ||
      (patch.section_index !== undefined && !Number.isInteger(patch.section_index)) ||
      (patch.section_key !== undefined && (typeof patch.section_key !== 'string' || !patch.section_key.trim())))) {
      violations.push({ reason: REPAIR_PATCH_CONTRACT_VIOLATION, detail: 'malformed_scoped_patch', patch });
      continue;
    }
    const key = patch && patch.section_key ? String(patch.section_key).trim() : '';
    let index = Number.isInteger(patch && patch.section_index) ? patch.section_index : -1;
    if (key) {
      index = sections.findIndex(section => stableSectionKey(section) === key);
      if (index < 0) {
        violations.push({ reason: REPAIR_PATCH_CONTRACT_VIOLATION, detail: 'section_key_not_found', section_key: key, patch });
        continue;
      }
    }
    if (index < 0 || index >= sections.length) {
      violations.push({ reason: REPAIR_PATCH_CONTRACT_VIOLATION, detail: 'section_index_out_of_range', section_index: patch ? patch.section_index : undefined, patch });
      continue;
    }
    if (allowedIndices && key && patch.section_index !== undefined && patch.section_index !== index) {
      violations.push({ reason: REPAIR_PATCH_CONTRACT_VIOLATION, detail: 'section_target_mismatch', section_index: patch.section_index, section_key: key, patch });
      continue;
    }
    if (allowedIndices && !allowedIndices.has(index)) {
      violations.push({ reason: REPAIR_PATCH_CONTRACT_VIOLATION, detail: 'section_outside_repair_scope', section_index: index, patch });
      continue;
    }
    normalized.push({ ...patch, section_index: index, section_key: stableSectionKey(sections[index]) });
  }
  return { normalized, violations };
}

// #482: article-preserving repair patch를 마지막 valid editor에 결정론적으로
// 적용하고 identity 가드를 다시 확인한다. 모델은 field-level patch만 반환하므로
// 어떤 기사가 존재하는지는 구조적으로 바뀔 수 없다. 보호 필드나 사라진 section을
// 가리키는 patch면 { ok:false, violations }(호출부는 직전 editor를 유지하고
// reviewable 실패로 보고), 정상이면 가드를 통과한 patched editor를 반환한다.
function applyRepairPatchesAndValidate({
  editor,
  patches,
  allowedSectionIndices,
  reporter = { candidates: [] },
  date,
  seedEvidencePack = null,
  validateEditor
} = {}) {
  const baseEditor = cloneJson(editor);
  const beforeSections = ensureArray(baseEditor.sections);
  let allowedIndices;
  if (allowedSectionIndices !== undefined) {
    if (!Array.isArray(allowedSectionIndices) || allowedSectionIndices.some(index =>
      !Number.isInteger(index) || index < 0 || index >= beforeSections.length)) {
      return { ok: false, editor: baseEditor, violations: [{ reason: REPAIR_PATCH_CONTRACT_VIOLATION, detail: 'invalid_repair_scope' }] };
    }
    if (!Array.isArray(patches)) {
      return { ok: false, editor: baseEditor, violations: [{ reason: REPAIR_PATCH_CONTRACT_VIOLATION, detail: 'malformed_patch_list' }] };
    }
    allowedIndices = new Set(allowedSectionIndices);
  }
  const { normalized, violations: remapViolations } = remapRepairPatchSections(beforeSections, patches, allowedIndices);
  if (remapViolations.length > 0) {
    return { ok: false, editor: baseEditor, violations: remapViolations };
  }
  // v2 가상 블록 포인터(`/public_article/body_markdown/blocks/{i}`)를 전체 필드 교체
  // patch로 해석한다. 해석 실패는 patch fail이며 전체 필드 교체로 자동 폴백하지 않는다
  // (#849 — 호출부는 base editor를 유지하고 reviewable 실패 → demote 경로로 보고한다).
  const blockResolution = resolveBodyMarkdownBlockPatches(beforeSections, normalized);
  if (!blockResolution.ok) {
    return { ok: false, editor: baseEditor, violations: blockResolution.violations };
  }
  const applied = applyRepairPatches(baseEditor, blockResolution.patches);
  if (!applied.ok) {
    return { ok: false, editor: baseEditor, violations: applied.violations };
  }
  // patch는 verified_facts를 바꿀 수 있지만 claims는 patch 금지 경로라, patch가 사실 문구를
  // 어떤 fact claim도 cover하지 못하게 바꾸면 그 항목만 base 문구로 되돌린다(claims 불변,
  // 게이트 강도 유지 — 2026-08-03 missing_matching_fact_claim로 repair 전체가 죽던 회귀 방지).
  const reverted = revertUncoveredPatchedVerifiedFacts(baseEditor, applied.output, {
    reporter,
    seedEvidencePack
  });
  const patchedSections = ensureArray(reverted.sections);
  // v2 본문 patch(블록 해석 포함, 전체 필드 교체 포함)가 lint 위반을 새로 만들면 전체
  // 실패다(#849 — 적용 후 lint 재실행). 수리 전부터 있던 위반은 재발이 아니므로 통과한다.
  const lintRegressions = bodyMarkdownLintRegressionViolations(beforeSections, patchedSections);
  if (lintRegressions.length > 0) {
    return { ok: false, editor: baseEditor, violations: lintRegressions };
  }
  // 최후의 가드: patch-only 편집에서는 identity set, 개수, 보호 필드가 구조적으로
  // 불변이다. 이 검사는 방어선으로 남아, patch가 applyRepairPatches allowlist를
  // 빠져나간 경우에만 throw(-> reviewable 실패)한다.
  validateTargetedRepairResult({
    beforeSections,
    repairSections: patchedSections,
    afterSections: patchedSections,
    lockedSections: beforeSections,
    mode: 'targeted-repair',
    allowCountChange: false,
    date,
    reporter,
    baseIssue: baseEditor,
    validateEditor
  });
  return { ok: true, editor: reverted, violations: [] };
}

function fallbackFactCheckForRepairFailure(error, factCheck = null) {
  if (factCheck) return cloneJson(factCheck);
  return {
    status: 'NEEDS_FIX',
    must_fix: [],
    recommended_fixes: [],
    source_gaps: [`Repair failure prevented follow-up fact-check: ${String(error?.message || error || 'Unknown repair failure.')}`],
    source_gap_count: 1,
    final_comment: 'Repair failed after a schema and policy valid editor draft was created. Use this draft for editor review only.'
  };
}

function validateCompletionSections(value, date, reporter) {
  const sections = ensureArray(value?.sections);
  if (sections.length === 0) fail('Editor completion output must contain at least one section.');
  const normalizedSections = sections.map((section, index) => normalizeEditorSection(section, index, reporter));
  const emptySourceSections = normalizedSections
    .filter(section => section.sources.length === 0)
    .map(section => section.category);
  if (emptySourceSections.length > 0) {
    fail(`Editor completion output has sections without sources: ${emptySourceSections.join(', ')}`);
  }
  return normalizedSections;
}

module.exports = {
  targetedRepairError,
  validateTargetedRepairResult,
  remapRepairPatchSections,
  applyRepairPatchesAndValidate,
  fallbackFactCheckForRepairFailure,
  validateCompletionSections
};
