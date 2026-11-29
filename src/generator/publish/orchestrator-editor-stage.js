// attempt loop 안의 editor 단계 블록(#655).
// main()의 for-attempt 루프에서 editor draft를 생성(callLlmJson)하고, 검증/repair한 뒤
// (validateOrRepairEditor + assertEditorRetryOutputContract) editor 확정 직후의 결정론적
// 후처리(locked section 병합, 이미지 해소, evidence 재바인딩, last-known-valid 기록,
// canonical review 산출물·editor-draft-attempt 기록)까지를 fact-check 단계 직전에서 끊어
// 떼어낸다. 이 블록은 main() 안에서 유일하게 reviewable repair-failure 경로로 early return
// 하던 지점을 포함하므로, plain 함수로는 그 return을 재현할 수 없다. 그래서 정상 경로는
// { reviewableReturn: false, editor, attemptedSections, rejectedGeneratedSections }를,
// reviewable 경로는 { reviewableReturn: true }를 돌려준다. 호출처(main)는 그 플래그로
// `if (reviewableReturn) return;`를 실행해 원래 early `return;`과 동일하게 main()을 끝낸다.
// 협력자는 모두 이미 분리된 sibling/shared 모듈에서 직접 import하므로 god-file을 import하지
// 않는다(순환 없음). generationRunState는 god-file과 동일한 run-state 모듈을 공유한다.
const fs = require('fs');
const path = require('path');
const { ensureArray } = require('../../shared/common/value-coercion');
const { writeJson } = require('../../shared/common/common');
const { editorSchema } = require('../render/newsletter-schema');
const { resolveIssueArticleImages } = require('../render/article-image-resolver');
const {
  EditorSemanticValidationError,
  reconcileFactClaimEvidence
} = require('../editor/editor-output-contract');
const {
  buildMarkdown
} = require('../render/newsletter-renderer');
const { selectedReporterCapsules } = require('./orchestrator-reporter-normalize');
const { callLlmJson } = require('./orchestrator-llm-instrumentation');

function editorialRetryFeedback(editor, factCheck) {
  return ensureArray(factCheck?.article_quality).filter(item => item.publishable === false).flatMap(item => {
    const section = editor?.sections?.[item.section_index];
    if (!section) return [];
    return [{ source_candidate_url: section.source_candidate_url,
      sources: section.sources, headline: section.headline,
      previous_public_article: section.public_article,
      reason: item.reason, source_review: item.source_review }];
  });
}
const {
  validateOrRepairEditor,
  recordLastKnownValidEditor,
  currentPublishMode
} = require('./orchestrator-editor-validation');
const {
  writeReviewableRepairFailureArtifacts
} = require('./orchestrator-repair-failure-artifacts');
const {
  assertEditorRetryOutputContract
} = require('./orchestrator-editor-retry-contract');
const { editorSystemPrompt } = require('./orchestrator-stage-prompts');
const {
  mergeLockedSections,
  appendUniqueSections
} = require('./orchestrator-section-locking');
const { warnResolvedImageFallbacks } = require('./orchestrator-image-warnings');
const { writeCanonicalReviewArtifacts } = require('./orchestrator-artifact-writers');
const { generationRunState } = require('./orchestrator-run-state');
const { editorFacingEditorialPlan } = require('./orchestrator-editorial-plan-stage');
const { EDITOR_PRIMARY_SOURCE_BOUNDARY_PROMPT } = require('../reporter/primary-reading-provenance');
const { withEditorGerritEvidence, GERRIT_EVIDENCE_WRITING_PROMPT } = require('../reporter/gerrit-patch-evidence');
const { withEditorSourceAnchors } = require('../quality/article-source-review');

async function runEditorStage({
  date,
  reporter,
  attempt,
  editorStage,
  editorRetryContract,
  publishMode,
  commonContext,
  lockedContext,
  lockedSections,
  excludedSections,
  newsroomDir,
  articleCapsuleReport,
  sourceReviewAnchorCache,
  requestSourceAnchors,
  backgroundContextReport,
  editorialPlanReport,
  shortlistReport,
  seedEvidencePack,
  editor,
  attemptedSections,
  factCheck,
  qualityReport,
  retryHistory,
  root
}) {
  const selected = selectedReporterCapsules(date, reporter, articleCapsuleReport, { seedEvidencePack });
  const articleInput = await withEditorSourceAnchors(
    withEditorGerritEvidence(selected, reporter.candidates), requestSourceAnchors, sourceReviewAnchorCache);
  const editorDraft = await callLlmJson(
    editorStage,
    editorSystemPrompt({ editorRetryContract, publishMode, hasLockedSections: lockedSections.length > 0, hasCatchUpCoverage: ensureArray(shortlistReport?.selected_articles).some(item => item.coverage_type === 'catch_up') }),
    [
      commonContext,
      lockedContext,
      `Previous rejected public explanations (match by source URL, not the previous section index; fix the named omissions in the public body without changing source eligibility):\n${JSON.stringify(editorialRetryFeedback(editor, factCheck), null, 2)}`,
      `Previous deterministic blockers (review findings, not factual evidence; resolve against the bound source documents):\n${JSON.stringify(ensureArray(qualityReport?.deductions).filter(item => item.blocking !== false), null, 2)}`,
      `Previous fact-check required fixes (match by source_url; verify each suggestion against current source and writing contracts, never treat review text as source evidence):\n${JSON.stringify(ensureArray(factCheck?.must_fix), null, 2)}`,
      editorRetryContract ? `Editor retry output contract JSON:\n${JSON.stringify(editorRetryContract, null, 2)}` : '',
      `Primary selected article capsule JSON:\n${JSON.stringify(articleInput, null, 2)}`,
      EDITOR_PRIMARY_SOURCE_BOUNDARY_PROMPT,
      articleInput.candidates.some(candidate => candidate.source_only_writing_criteria) ?
        'source_only_writing_criteria는 해당 후보의 원문에서 고른 편집 기준입니다. 인용과 원문 문맥을 먼저 확인하세요. 기사 판단에 핵심인 조건·관측·판별 기준이나 입증 범위를 관련 본문에 반영하세요. 설명은 편집 안내이며 인용 자체만으로 원인이나 효과가 입증되지 않습니다. 테스트의 기대값은 기기 실측과 구분하고, 원문이 다루지 않는 성공·인과·적용 범위는 단정하지 마세요.' : '',
      articleInput.candidates.some(candidate => candidate.gerrit_patch_evidence) ? GERRIT_EVIDENCE_WRITING_PROMPT : '',
      `Background context JSON:\n${JSON.stringify(backgroundContextReport, null, 2)}`,
      // #700: editorial plan은 필수 단계라 여기 도달하면 항상 존재한다. coverage 권한 신호
      // (coverage_decision/impact_level)는 editorFacingEditorialPlan이 빼므로 editor가 선택된 기사를
      // demote/병합하도록 유도하지 않는다(어떤 기사를 main으로 낼지는 selection이 결정).
      `Internal editorial plan JSON (작성 안내용 내부 자료입니다. 어떤 기사를 main article로 낼지는 selection이 이미 정했으니 선택된 기사를 모두 작성하고, 각 기사의 target_description/editorial_angle/why_it_matters/reader_takeaway/misunderstanding_risks/source_limitations를 자연스러운 한국어 prose로 반영하세요. narrative_arc는 그 기사 본문의 흐름 제안이고 subheading_candidates는 소제목 후보이니 참고하되, 그대로 따라야 하는 것은 아닙니다):\n${JSON.stringify(editorFacingEditorialPlan(editorialPlanReport), null, 2)}`,
      '독자가 보는 본문을 마지막으로 읽으세요. 제목에 내건 기능은 원문에서 확인한 동작을 한 문장이라도 설명하세요. 테스트 코드가 무엇을 검사하는지와 단말에서 누군가 무엇을 측정했는지는 주어와 동사를 달리 쓰세요. 원문으로 설명할 수 있는 현장 진단은 새 문단에 두고, 어느 조건에서 어떤 값을 살펴보면 두 원인을 가를 수 있는지 쓰세요. 우회책의 효과는 공개된 지원 목록이나 기존 장애 로그로 확인할 수 있습니다. 우회책을 해제해 장애를 일으키는 절차를 권하지 마세요.',
      '최종 작성 확인: 각 버그 수정 기사의 public_article.body_markdown만 읽어도 변경 전후, 적용 조건, 확인할 입력과 관찰 결과, 릴리스·제품 반영의 확인 범위를 알 수 있어야 합니다. reader_checkpoints, action_items, source_verification_notes는 공개 본문에 표시되지 않습니다. 이 내부 필드에만 적은 확인 절차나 반영 한계는 공개 본문에도 근거 범위 안에서 자연스럽게 설명하세요. 제안하는 점검을 실행 완료 사실로 쓰지 말고, 원문에 없는 성공 보장이나 합격 수치를 추가하지 마세요.'
    ].filter(Boolean).join('\n\n'),
    editorSchema
  );
  try {
    editor = await validateOrRepairEditor(editorDraft, {
      date,
      reporter,
      attempt,
      editorStage,
      commonContext,
      lockedContext,
      lockedSections,
      newsroomDir,
      articleCapsuleReport,
      seedEvidencePack,
      publishMode: currentPublishMode()
    });
    assertEditorRetryOutputContract(editor, editorRetryContract, reporter);
  } catch (error) {
    if (error instanceof EditorSemanticValidationError && generationRunState.lastKnownValidEditor) {
      writeReviewableRepairFailureArtifacts({
        date,
        newsroomDir,
        error,
        reporter,
        factCheck,
        qualityReport,
        retryHistory,
        shortlistReport,
        attempt,
        stage: editorStage.label
      });
      return { reviewableReturn: true };
    }
    throw error;
  }
  attemptedSections = appendUniqueSections(attemptedSections, editor.sections);

  const merged = mergeLockedSections(lockedSections, editor.sections, excludedSections);
  let rejectedGeneratedSections = [...merged.rejected];
  editor.sections = merged.sections;
  attemptedSections = appendUniqueSections(attemptedSections, editor.sections);
  await resolveIssueArticleImages(editor, { root, recoverMissingImages: true });
  warnResolvedImageFallbacks(editor);
  // #502: editor draft 확정 직후, fact-check/quality/render 이전에 미해결 evidence_id를 한 번
  // 결정론적으로 재바인딩한다(strict 오라클 통과 시에만; 미지원이면 unbound 유지). 이렇게 해야
  // fact-check / quality 점수 / render 산출물 / publish 판정이 동일한 reconciled draft를 본다.
  editor = reconcileFactClaimEvidence(editor, { reporter, seedEvidencePack });
  editor = recordLastKnownValidEditor(editor, { date, reporter, attempt, requireStoryContract: true, seedEvidencePack });
  writeCanonicalReviewArtifacts({ date, newsroomDir, reporter, editor });
  writeJson(path.join(newsroomDir, `editor-draft-attempt-${attempt}.json`), editor);
  fs.writeFileSync(path.join(newsroomDir, `editor-draft-attempt-${attempt}.md`), buildMarkdown(editor), 'utf8');

  return { reviewableReturn: false, editor, attemptedSections, rejectedGeneratedSections };
}

module.exports = {
  runEditorStage,
  editorialRetryFeedback
};
