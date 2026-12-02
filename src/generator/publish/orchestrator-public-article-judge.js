// 발행 orchestrator의 editor public-article judge / semantic repair 비동기 흐름.
// editor draft를 public-article judge(LLM)로 검사하고, 차단 이슈가 있으면 semantic repair(LLM)
// 후 다시 judge한다. attempt/repair/completion 경로의 editor 검증 어댑터와 main()이 호출한다.
// LLM 계측 래퍼 callLlmJson, generationRunState 기록기 recordEditorSemanticStatus, editor 검증기
// validateEditor는 orchestrator god-file에 정의된 run-state 결합 함수라 deps로 주입받는다.
// 나머지 협력자(prompt/schema/judge helper/editor contract/capsule)는 직접 import한다.
const path = require('path');
const { ensureArray } = require('../../shared/common/value-coercion');
const { editorSchema, publicArticleJudgeSchema } = require('../render/newsletter-schema');
const {
  assertSectionsAndSourcesPreserved,
  EditorSemanticValidationError,
  serializeEditorValidationError
} = require('../editor/editor-output-contract');
const { claimRepairEvidencePrompt, publicArticleJudgePrompt, specificityChecksWritingPrompt } = require('../reporter/newsletter-prompts');
const { BODY_MARKDOWN_ACTIVE_CHARACTER_RULE } = require('../reporter/public-body-markdown');
const { snapshotIdentifierReferences } = require('../editor/identifier-notation-validation');
const { writeJson } = require('../../shared/common/common');
const { cloneJson } = require('./orchestrator-shared-helpers');
const {
  publicArticleJudgeInput,
  normalizePublicArticleJudgeReport,
  publicArticleJudgeBlockingIssues,
  deskAdvisoryIssues,
  publicArticleJudgeError,
  judgeRepairError,
  publicArticleJudgeArtifactScope
} = require('./orchestrator-judge-helpers');
const { reviewReporterCapsules } = require('./orchestrator-reporter-normalize');
const { EDITOR_PRIMARY_SOURCE_BOUNDARY_PROMPT } = require('../reporter/primary-reading-provenance');
const { withEditorGerritEvidence, GERRIT_EVIDENCE_WRITING_PROMPT } = require('../reporter/gerrit-patch-evidence');
const { technicalEvidencePrecisionPrompt } = require('../reporter/technical-briefing-contract');
const { sourceReviewInput } = require('../quality/article-source-review');
const { DERIVED_STAGE_KINDS, derivedStageRun } = require('../../shared/llm/stage-catalog');

async function repairEditorSemanticWithLlm({
  date,
  editorStage,
  commonContext,
  lockedContext,
  reporter,
  articleCapsuleReport,
  seedEvidencePack = null,
  invalidEditor,
  validationError
}, { callLlmJson }) {
  const beforeSectionCount = ensureArray(invalidEditor?.sections).length;
  const sourceInput = withEditorGerritEvidence(
    reviewReporterCapsules(date, reporter || { candidates: [] }, articleCapsuleReport, invalidEditor, { seedEvidencePack }),
    reporter?.candidates);
  return callLlmJson(
    derivedStageRun(editorStage, DERIVED_STAGE_KINDS.SEMANTIC_REPAIR),
    [
      'AOSP Camera / Driver / SoC Platform Newsletter editor JSON draft를 repair하세요.',
      '같은 schema와 일치하는 complete editor JSON object 하나를 반환하세요.',
      'Editor semantic validation error JSON에 표시된 validation error만 수정하세요.',
      'Validation repair에 필요한 local edit가 아니면 한국어 reader-facing prose를 보존하세요. 새로 쓰는 reader-facing text는 반드시 한국어여야 합니다.',
      `현재 editor draft는 정확히 ${beforeSectionCount}개의 main sections를 가집니다. Repaired output도 동일한 sections 수를 같은 순서로 유지하세요.`,
      'Section을 추가, 제거, 합치기, 분할, 재정렬, 교체하지 마세요. Validation error가 명시한 field만 in-place로 수정하세요.',
      'public_article.body_markdown을 고칠 때도 허용 문법을 지키세요: 빈 줄로 구분한 평문 문단과 "### "로 시작하는 소제목 줄만 쓸 수 있습니다. 리스트, 인용, 링크, 이미지, 코드/백틱, HTML 태그, 볼드 표기를 넣으면 결정론 lint가 다시 실패합니다. ' + BODY_MARKDOWN_ACTIVE_CHARACTER_RULE,
      'Validation error가 명시적으로 해당 field를 가리키지 않으면 article headline, category, source URL, image field, action_items, references를 변경하지 마세요.',
      'validation error가 sections.public_article 전체의 사실성·충실도를 가리키면 public_article의 headline·lead·takeaway·body가 수정 범위입니다. 그 범위에서 제안의 확정 상태를 암시하는 공개 제목도 원문 상태에 맞게 고치세요. section 최상위 headline·category·sources는 article identity이므로 그대로 유지하세요.',
      claimRepairEvidencePrompt(),
      'sections.group_coverage failure는 missing selected representative group을 selected capsule만 사용해 article로 복구하세요. 해당 group을 render할 수 없으면 article_group_key, reason_code, reason text를 포함해 explicitly_demoted_groups[] 또는 hard_blocked_groups[]에 기록하세요.',
      'sections.blocked_context failure는 article sources와 headline에서 blocked context URL/title을 제거하세요. Blocked context는 diagnostic context로만 남길 수 있습니다.',
      'sections.hal_signal_capsule failure는 validation error가 가리킨 각 section에 why_now, reader_owners, check_within_2_weeks, impact_axes, do_not_overstate key를 모두 가진 hal_signal_capsule을 채우세요. 제공된 capsule metadata와 해당 article evidence 범위 안에서 다섯 key를 전부 빈 값 없이 작성하고, 다른 field는 바꾸지 마세요.',
      'sections.claims failure는 source-backed article_sections.verified_facts[]의 각 항목마다 matching claim_type=fact claim이 있도록 claims를 추가하거나 조정하세요. (confirmed_facts / evidence_summary는 claim 바인딩 대상이 아닙니다.)',
      'validation error JSON의 details.issues[].uncovered_facts[](article_index/field/text)와 deterministic_repair_failure_reason_codes를 먼저 읽고, 그 verified_fact에만 정확히 대응하는 claim_type=fact claim을 추가하세요. 목록에 없는 fact나 section은 건드리지 말고, 새 fact·evidence_id·source URL은 만들지 마세요.',
      'sections.claims의 direct_hal_claim_without_direct_evidence 오류가 claim_id와 field=impact_level을 가리키면, 원문이 문장 자체를 뒷받침하는 경우 그 claim의 impact_level만 실제 계층으로 교정하세요. 프레임워크 우회나 기기 증상을 설명한 문장, 근거 ID, 출처와 다른 claim은 그대로 두세요. 근거 없는 계약 변경 주장을 분류만 바꾸어 남기지 마세요.',
      'Claim repair에는 허용된 claim_type과 impact_level 값만 사용하세요. 직접 HAL contract를 뒷받침하는 근거가 없으면 CameraX/adaptive UI impact는 app_api_or_framework_adjacent로 매핑하세요.',
      'briefing failure는 briefing을 정확히 3개 item으로 고치고 draft의 나머지는 보존하세요.',
      'sections.identifier_notation failure는 details.issues[].field가 가리킨 산문에서 observed 표기를 expected 원문 표기로 복원하세요. 사실 필드와 source 제목을 수정해 검사를 피하지 말고, 기사 수·순서·출처와 나머지 문장은 보존하세요.',
      'sections.public_article.source_links failure는 details.article_index의 source_links만 수정하세요. details.issues의 거부 사유와 details.allowed_source_url_roles의 허용 URL·역할을 따르세요. 새 URL을 추측하거나 sources/허용 목록을 늘리지 말고, 근거와 일치하는 링크만 남기세요. 나머지 본문·기사 identity·순서·이미지는 보존하세요.',
      'desk_target_explanation / desk_layer_distinction / desk_source_limitations / desk_subject_attribution issue가 있으면, 해당 section의 한국어 prose를 source와 reporter_evidence 범위 안에서 수정하세요: 대상 기술을 설명하고, 레이어(HAL/framework/kernel/V4L2/sensor/ISP/toolchain/trend)를 구분하고, source 한계를 보존하고, 주체(제조사/작성자/vendor/board/device) 혼동을 바로잡으세요. section 수·순서·headline·source·claims는 바꾸지 마세요.',
      '서사 품질로 public_prose_pass가 실패하면 해당 public_article.lead와 body_markdown의 전개를 근거 범위 안에서 고치세요. 반복 요약·추상적 효용 나열을 줄이고 이 기사 고유의 문제와 확인된 변화가 연결되게 하세요. 문단 수만 바꾸거나 허구 장면을 넣어 통과시키지 마세요.',
      'Source fact 또는 source material을 만들지 마세요. 근거에 없는 대상 설명이나 한계를 지어내지 말고, 그런 경우 prose를 과장 없이 두세요.',
      'Schema-compliant JSON만 반환하세요.'
    ].join('\n'),
    [
      commonContext,
      lockedContext,
      `Current draft source capsule JSON (includes preserved articles; writing-selection flags are not source-access verdicts):\n${JSON.stringify(sourceInput, null, 2)}`,
      '아래 기준은 validation error가 지목한 필드를 수정할 때만 적용하세요. ' + EDITOR_PRIMARY_SOURCE_BOUNDARY_PROMPT,
      sourceInput.candidates.some(candidate => candidate.gerrit_patch_evidence) ? GERRIT_EVIDENCE_WRITING_PROMPT : '',
      technicalEvidencePrecisionPrompt(),
      specificityChecksWritingPrompt(),
      `Editor semantic validation error JSON:\n${JSON.stringify(validationError, null, 2)}`,
      `Invalid editor draft JSON:\n${JSON.stringify(invalidEditor, null, 2)}`,
      `Section-bound source documents for repair (review suggestions are not evidence) JSON:\n${JSON.stringify(sourceReviewInput(invalidEditor, articleCapsuleReport).map(({ section_index, source_documents }) => ({ section_index, source_documents })), null, 2)}`
    ].filter(Boolean).join('\n\n'),
    editorSchema
  );
}

// stage는 판정 stage run이다(생략 불가). 파일명 scope가 여기서 정해지므로, 값이 없으면
// 조용히 기본 scope로 쓰지 않고 그 자리에서 드러나야 한다.
function writePublicArticleJudgeArtifact(newsroomDir, attempt, phase, report, error, stage) {
  if (!newsroomDir) return;
  // 파일명 scope는 label 철자가 아니라 stage id로 정한다(#981).
  const scope = publicArticleJudgeArtifactScope(stage.definition.id);
  const baseSuffix = phase === 'repair' ? `repair-attempt-${attempt}` : `attempt-${attempt}`;
  const suffix = scope === 'editor' ? baseSuffix : `${scope}-${baseSuffix}`;
  writeJson(path.join(newsroomDir, `editor-public-article-judge-${suffix}.json`), report);
  if (error) {
    writeJson(path.join(newsroomDir, `editor-public-article-judge-error-${suffix}.json`), serializeEditorValidationError(error, {
      stage: error.stage || '',
      attempt
    }));
  }
}

async function runPublicArticleJudge({ date, editor, reporter, stage, attempt, newsroomDir, phase = 'attempt' }, { callLlmJson, recordEditorSemanticStatus }) {
  const rawReport = await callLlmJson(
    stage,
    publicArticleJudgePrompt(),
    `Public article judge input JSON:\n${JSON.stringify(publicArticleJudgeInput(date, editor, reporter), null, 2)}`,
    publicArticleJudgeSchema
  );
  const report = normalizePublicArticleJudgeReport(rawReport, editor, date);
  const blockingIssues = publicArticleJudgeBlockingIssues(report);
  const deskAdvisory = deskAdvisoryIssues(report);
  if (blockingIssues.length === 0) {
    writePublicArticleJudgeArtifact(newsroomDir, attempt, phase, report, null, stage);
    recordEditorSemanticStatus({ editor_public_article_judge: report });
    return { ok: true, report, deskAdvisory };
  }
  const error = publicArticleJudgeError(report, stage.label, attempt, phase);
  writePublicArticleJudgeArtifact(newsroomDir, attempt, phase, report, error, stage);
  return { ok: false, report, error, deskAdvisory };
}

async function validatePublicArticleJudgeOrRepair({
  date,
  editor,
  reporter,
  attempt,
  editorStage,
  commonContext,
  lockedContext,
  newsroomDir,
  articleCapsuleReport = null,
  seedEvidencePack = null
}, deps) {
  const { recordEditorSemanticStatus, validateEditor } = deps;
  const identifierReferenceSections = snapshotIdentifierReferences(editor.sections);
  const judgeStage = derivedStageRun(editorStage, DERIVED_STAGE_KINDS.PUBLIC_ARTICLE_JUDGE);
  const judgeRepairStage = derivedStageRun(editorStage, DERIVED_STAGE_KINDS.PUBLIC_ARTICLE_JUDGE_REPAIR);
  const initialJudge = await runPublicArticleJudge({
    date,
    editor,
    reporter,
    stage: judgeStage,
    attempt,
    newsroomDir,
    phase: 'attempt'
  }, deps);
  const initialDeskAdvisory = ensureArray(initialJudge.deskAdvisory);

  // 차단도 desk advisory(#725)도 없으면 그대로 통과한다.
  if (initialJudge.ok && initialDeskAdvisory.length === 0) return editor;

  // 차단 없이 desk advisory만으로 repair에 들어온 경우(desk-only). 이때는 repair가 실패해도
  // 편집 품질 때문에 발행을 막지 않는다(desk 축은 advisory).
  const deskOnly = initialJudge.ok;

  // repair에는 차단 issue와 desk advisory issue를 함께 넘긴다.
  const initialDetails = serializeEditorValidationError(
    judgeRepairError(initialJudge.report, judgeStage.label, attempt),
    {
      stage: judgeStage.label,
      attempt,
      repairAttempted: false,
      repairSucceeded: false
    }
  );
  let repairedRaw;
  try {
    repairedRaw = await repairEditorSemanticWithLlm({
      date,
      editorStage,
      commonContext,
      lockedContext,
      reporter,
      articleCapsuleReport,
      seedEvidencePack,
      invalidEditor: cloneJson(editor),
      validationError: initialDetails
    }, deps);
    const repairedEditor = validateEditor(repairedRaw, date, reporter, {
      identifierReferenceSections,
      strictClaims: true,
      requireStoryContract: true,
      seedEvidencePack
    });
    assertSectionsAndSourcesPreserved(editor, repairedRaw);
    const repairedJudge = await runPublicArticleJudge({
      date,
      editor: repairedEditor,
      reporter,
      stage: judgeRepairStage,
      attempt,
      newsroomDir,
      phase: 'repair'
    }, deps);
    const residualDeskAdvisory = ensureArray(repairedJudge.deskAdvisory);
    if (repairedJudge.ok) {
      recordEditorSemanticStatus({
        editor_semantic_validation: initialDetails,
        editor_public_article_judge: repairedJudge.report,
        ...(residualDeskAdvisory.length > 0 ? { editor_desk_advisory: residualDeskAdvisory } : {}),
        repairAttempted: true,
        repairSucceeded: true
      });
      return repairedEditor;
    }
    throw repairedJudge.error;
  } catch (repairError) {
    // desk-only 트리거에서 repair가 실패하면 발행을 막지 않고 원본 editor를 반환한다(#725).
    if (deskOnly) {
      recordEditorSemanticStatus({
        editor_public_article_judge: initialJudge.report,
        editor_desk_advisory: initialDeskAdvisory,
        repairAttempted: true,
        repairSucceeded: false
      });
      return editor;
    }
    const semanticRepairError = repairError instanceof EditorSemanticValidationError
      ? repairError
      : new EditorSemanticValidationError(`Public article judge repair failed: ${repairError.message}`, {
        field: 'sections.public_article',
        cause: repairError.message,
        sectionCount: Array.isArray(repairedRaw?.sections) ? repairedRaw.sections.length : null,
        initial: initialDetails
      });
    const repairDetails = {
      ...serializeEditorValidationError(semanticRepairError),
      stage: judgeRepairStage.label,
      attempt,
      initial: initialDetails
    };
    recordEditorSemanticStatus({
      editor_semantic_validation: repairDetails,
      editor_public_article_judge: semanticRepairError.editorPublicArticleJudge || initialJudge.report,
      repairAttempted: true,
      repairSucceeded: false
    });
    semanticRepairError.editorSemanticValidation = repairDetails;
    semanticRepairError.editorPublicArticleJudge = semanticRepairError.editorPublicArticleJudge || initialJudge.report;
    semanticRepairError.repairAttempted = true;
    semanticRepairError.repairSucceeded = false;
    throw semanticRepairError;
  }
}

module.exports = {
  repairEditorSemanticWithLlm,
  validatePublicArticleJudgeOrRepair
};
