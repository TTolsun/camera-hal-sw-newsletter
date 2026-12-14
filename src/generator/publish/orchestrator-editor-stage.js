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
const { candidateGroupKey } = require('../../shared/common/article-groups');
const { primaryReadingReceipt } = require('../reporter/primary-reading-provenance');
const { writeJson } = require('../../shared/common/common');
const { editorSchema, editorCompletionSchema } = require('../render/newsletter-schema');
const { stageRun, LLM_STAGES } = require('../../shared/llm/stage-catalog');
const { completeMissingSelectedGroups } = require('./orchestrator-completion');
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

// 동일한 편성의 품질 재시도에서는 한 원고의 근거·수정 지시만 같은 Editor에 보낸다.
// 이전 발행물은 입력으로 사용하지 않는다. 초안과 잠금 기사는 현재 실행에서만 가져온다.
async function reviseReviewedSections({ editor, factCheck, capsules, lockedSections, requestSection }) {
  if (!Array.isArray(editor?.sections) || !capsules.length) return null;
  const byUrl = new Map(capsules.map(c => [c.url, c]));
  const locked = new Map(lockedSections.map(s => [s.sources?.[0]?.url, s]));
  const urls = editor.sections.map(s => s.sources?.[0]?.url);
  if (byUrl.size !== capsules.length || locked.size !== lockedSections.length ||
      urls.length !== new Set(urls).size || urls.length !== byUrl.size + locked.size ||
      !urls.every(url => url && (byUrl.has(url) !== locked.has(url)))) return null;
  const verdicts = new Map(ensureArray(factCheck?.article_quality).map(v => [v.section_index, v]));
  if (!urls.every((url, i) => locked.has(url) || verdicts.get(i)?.source_review?.reviewed_evidence_ids?.length)) return null;
  // 이슈 전체에 대한 수정 요구는 기존 전체 편집 단계에서 처리한다.
  const fixes = ensureArray(factCheck.must_fix);
  if (fixes.some(fix => {
    const match = /^sections\[(\d+)\]/.exec(fix.location || '');
    return !match || !byUrl.has(urls[Number(match[1])]);
  })) return null;
  const sections = [];
  const dispositions = { explicitly_demoted_groups: [], hard_blocked_groups: [] };
  for (const [index, url] of urls.entries()) {
    if (locked.has(url)) {
      sections.push(locked.get(url));
      continue;
    }
    const capsule = byUrl.get(url);
    const verdict = verdicts.get(index);
    const verification = verdict.source_review.briefing_checks?.public_verification;
    const needsVerification = verification?.applicable === true && verification.satisfied === false;
    const result = await requestSection({
      capsule, section: editor.sections[index], verdict, needsVerification, sectionIndex: index,
      fixes: fixes.filter(fix => fix.location.startsWith('sections[' + index + ']'))
    });
    const added = ensureArray(result?.sections);
    const held = Object.keys(dispositions).flatMap(key => ensureArray(result?.[key]));
    if (added.length + held.length !== 1 || added.some(s => s.sources?.[0]?.url !== url) ||
        held.some(item => item.article_group_key !== candidateGroupKey(capsule))) {
      throw new EditorSemanticValidationError('Scoped editor retry did not account for its selected source.', {
        field: 'sections.group_coverage', source_url: url
      });
    }
    const article = added[0]?.public_article;
    const paragraph = needsVerification && typeof result?.verification_paragraph === 'string'
      ? result.verification_paragraph.trim() : '';
    if (paragraph && typeof article?.body_markdown === 'string' && article.body_markdown.trim() &&
        !article.body_markdown.includes(paragraph)) {
      article.body_markdown = article.body_markdown.trimEnd() + '\n\n' + paragraph;
    }
    sections.push(...added);
    for (const key of Object.keys(dispositions)) dispositions[key].push(...ensureArray(result?.[key]));
  }
  return { ...editor, sections, ...dispositions };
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
  assertEditorRetryOutputContract,
  buildEditorRetryContract
} = require('./orchestrator-editor-retry-contract');
const { editorSystemPrompt, editorCompletionSystemPrompt } = require('./orchestrator-stage-prompts');
const {
  mergeLockedSections,
  appendUniqueSections
} = require('./orchestrator-section-locking');
const { warnResolvedImageFallbacks } = require('./orchestrator-image-warnings');
const { writeCanonicalReviewArtifacts } = require('./orchestrator-artifact-writers');
const { currentGenerationRun } = require('./orchestrator-run-state');
const { editorFacingEditorialPlan } = require('./orchestrator-editorial-plan-stage');

const { priorCoverage, decisionContext } = require('../editor/decision-context');
const { deskSources, planStories, storyVoice, writingPlans, editDraft } = require('../editor/story-desk');

async function runEditorStage({
  date,
  reporter,
  attempt,
  editorStage,
  publishMode,
  commonContext,
  lockedContext,
  lockedSections,
  excludedSections,
  newsroomDir,
  articleCapsuleReport,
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
  const capsules = selectedReporterCapsules(date, reporter, articleCapsuleReport, { seedEvidencePack });
  const context = decisionContext(ensureArray(capsules.candidates), root ? priorCoverage(root, date) : []);
  const readings = new Map(ensureArray(reporter.candidates).map(candidate => [candidate.url, candidate]));
  for (const capsule of ensureArray(capsules.candidates)) {
    const receipt = primaryReadingReceipt(readings.get(capsule.url));
    if (receipt) capsule.primary_reading_receipt = receipt;
  }
  const selectedGroups = [...new Set(ensureArray(capsules.candidates).map(candidateGroupKey).filter(Boolean))];
  const editorRetryContract = lockedSections.length ? buildEditorRetryContract({
    lastKnownValidEditor: currentGenerationRun().lastKnownValidEditor,
    currentEditor: editor,
    lockedSections,
    selectedGroupCount: selectedGroups.length
  }) : null;
  try {
    const scopedDraft = attempt > 1 && await reviseReviewedSections({
      editor, factCheck, capsules: ensureArray(capsules.candidates), lockedSections,
      requestSection: ({ capsule, section, verdict, needsVerification, fixes, sectionIndex }) => callLlmJson(
        editorStage, editorCompletionSystemPrompt({ missingArticleCount: 1 }),
        [
          commonContext,
          '이번에는 한 기사를 교정합니다. 원문과 직전 검토에서 지적한 구절을 대조하고 실제로 틀린 부분을 고치세요. 공개 본문에 구체적인 근거·조건·관찰 대상·결과 해석·반영 한계를 써 주세요. 제안하는 점검과 측정된 결과를 구분하세요. 기사마다 기사 고유의 소제목을 사용하세요.',
          '주장의 근거는 capsule의 실제 원문과 allowed_claim_evidence입니다. 다른 기능의 evidence_id를 재사용하지 마세요. 각 confirmed_facts와 article_sections.verified_facts는 같은 문장의 fact claim과 대응해야 합니다. article_sections.action_items에는 이 기사에서 독자가 할 수 있는 구체적인 점검을 쓰세요. primary_reading_receipt의 labels는 각각 별도 메모에 넣고 별도 접근에 실패한 버그의 내용을 추측하지 마세요.',
          '원문으로 고칠 수 없는 결함은 해당 그룹과 실제 제외 사유를 기록하세요. 직전 검토는 수정 지시이며 근거가 아닙니다.',
          '공식 릴리스 노트의 버전별 발췌를 읽었다면 실제 버전별 URL을 Source URL 항목에, 인용한 문장에 해당하는 sx 근거 ID를 각각 별도 Evidence ID 항목에 적으세요. 웹페이지 전체를 확인했다고 쓰지 마세요. Gerrit의 병합 상태만 확인되면 해당 브랜치, 라이브러리 배포 여부와 단말 제품 빌드 탑재 여부의 확인 범위를 공개 본문에 명시하세요.',
          needsVerification ? 'verification_paragraph는 기사 마지막에 공개할 점검 문단입니다. 원문에서 확인한 입력 조건, 독자가 기록할 구체적인 반환값·로그·콜백과 예상과 다를 때 먼저 확인할 분기를 독자가 따라갈 수 있게 연결하세요. 패치 효과나 시험 성공을 보장하지 마세요. 위험한 장애를 유발하지 않고 원문의 신호로 구분할 수 있는 방법을 쓰세요. 이 문단은 본문에 자동으로 들어가므로 body_markdown에서 반복하지 마세요. 보류한 기사는 빈 문자열을 반환하세요.' : '',
          JSON.stringify({ section_index: sectionIndex, capsule, previous_section: section, source_review: verdict.source_review, fact_check_fixes: fixes })
        ].filter(Boolean).join('\n\n'),
        { ...editorCompletionSchema, properties: {
          ...editorCompletionSchema.properties,
          ...(needsVerification ? { verification_paragraph: { type: 'STRING' } } : {}),
          explicitly_demoted_groups: editorSchema.properties.explicitly_demoted_groups,
          hard_blocked_groups: editorSchema.properties.hard_blocked_groups
        }, required: needsVerification ? ['sections', 'verification_paragraph'] : ['sections'] }
      )
    });
    // 품질 재시도에서는 이미 고친 문장이나 잠긴 기사에 다시 손대지 않는다.
    const sources = attempt === 1 ? deskSources(ensureArray(capsules.candidates), lockedSections) : [];
    const deskCall = (phase, system, prompt, schema) =>
      callLlmJson(editorStage, '편집 단계 ' + phase + '\n' + system, prompt, schema);
    const plans = await planStories(deskCall, sources);
    const editorDraft = scopedDraft || await callLlmJson(
      editorStage,
      editorSystemPrompt({ editorRetryContract, publishMode, hasLockedSections: lockedSections.length > 0, hasCatchUpCoverage: ensureArray(shortlistReport?.selected_articles).some(item => item.coverage_type === 'catch_up') }),
      [
        commonContext,
        lockedContext,
        context,
        storyVoice(),
        plans.length ? 'URL별 plan은 동료에게 말로 풀어 본 설명이며 styleExample은 다른 상황의 문체 예시입니다. 사실은 해당 URL의 capsule에서만 가져오세요.\n' +
          JSON.stringify(writingPlans(sources, plans)) : '',
        `Previous rejected public explanations (match by source URL, not the previous section index; fix the named omissions in the public body without changing source eligibility):\n${JSON.stringify(editorialRetryFeedback(editor, factCheck), null, 2)}`,
        `Previous deterministic blockers (review findings, not factual evidence; resolve against the bound source documents):\n${JSON.stringify(ensureArray(qualityReport?.deductions).filter(item => item.blocking !== false), null, 2)}`,
        `Previous fact-check required fixes (match by source_url; verify each suggestion against current source and writing contracts, never treat review text as source evidence):\n${JSON.stringify(ensureArray(factCheck?.must_fix), null, 2)}`,
        editorRetryContract ? `Editor retry output contract JSON:\n${JSON.stringify(editorRetryContract)}` : '',
        `이번 작성 대상은 아래 ${selectedGroups.length}개 그룹입니다. 각 그룹의 기사를 하나씩 작성하세요. 잠금 기사는 별도로 보존하세요. 실제 제외·차단 근거가 있는 그룹은 해당 사유를 기록하세요. 분량이나 심층 설명 개수는 제외 사유가 될 수 없습니다.\n${JSON.stringify(selectedGroups)}`,
        `Primary selected article capsule JSON:\n${JSON.stringify(capsules)}`,
        'primary_reading_receipt가 있는 기사는 해당 labels를 source_verification_notes에 각각 그대로 복사하세요. status는 해당 URL과 revision의 상태입니다. 별도 연결 문서가 unresolved이면 내용을 근거로 쓰지 마세요. 확인된 사실에는 변경 동작과 적용 조건을 쓰고, 코드에 추가된 테스트 기대값과 실제 실행 기록을 구분하세요.',
        `Background context JSON:\n${JSON.stringify(backgroundContextReport)}`,
        'Gerrit 기사마다 변경 파일의 계층과 장애가 관측된 계층을 구분하세요. CameraX 쿼크가 벤더 HAL 장애를 우회한다면 claims[].impact_level은 변경 파일이 속한 계층에 맞추세요. HAL 계약 자체를 바꾼 원문 근거가 있을 때만 direct_hal_contract를 사용하세요. 본문에는 독자가 원문과 대조할 수 있는 관측값(반환 목록, 콜백, 로그 또는 테스트 기대값)과 그 값이 달라지는 조건을 함께 쓰세요. 병합만 확인된 패치의 릴리스 예정이나 제품 반영을 단정하지 마세요.',
        // #700: editorial plan은 필수 단계라 여기 도달하면 항상 존재한다. coverage 권한 신호
        // (coverage_decision/impact_level)는 editorFacingEditorialPlan이 빼므로 editor가 선택된 기사를
        // demote/병합하도록 유도하지 않는다(어떤 기사를 main으로 낼지는 selection이 결정).
        `Internal editorial plan JSON (작성 안내용 내부 자료입니다. 어떤 기사를 main article로 낼지는 selection이 이미 정했으니 선택된 기사를 모두 작성하고, 각 기사의 target_description/editorial_angle/why_it_matters/reader_takeaway/misunderstanding_risks/source_limitations를 자연스러운 한국어 prose로 반영하세요. narrative_arc는 그 기사 본문의 흐름 제안이고 subheading_candidates는 소제목 후보이니 참고하되, 그대로 따라야 하는 것은 아닙니다):\n${JSON.stringify(editorFacingEditorialPlan(editorialPlanReport), null, 2)}`,
        '독자가 보는 본문을 마지막으로 읽으세요. 제목에 내건 기능은 원문에서 확인한 동작을 한 문장이라도 설명하세요. 테스트 코드가 무엇을 검사하는지와 단말에서 누군가 무엇을 측정했는지는 주어와 동사를 달리 쓰세요. 원문으로 설명할 수 있는 현장 진단은 새 문단에 두고, 어느 조건에서 어떤 값을 살펴보면 두 원인을 가를 수 있는지 쓰세요. 우회책의 효과는 공개된 지원 목록이나 기존 장애 로그로 확인할 수 있습니다. 우회책을 해제해 장애를 일으키는 절차를 권하지 마세요.',
        '최종 작성 확인: 각 버그 수정 기사의 public_article.body_markdown만 읽어도 변경 전후, 적용 조건, 확인할 입력과 관찰 결과, 릴리스·제품 반영의 확인 범위를 알 수 있어야 합니다. reader_checkpoints, action_items, source_verification_notes는 공개 본문에 표시되지 않습니다. 이 내부 필드에만 적은 확인 절차나 반영 한계는 공개 본문에도 근거 범위 안에서 자연스럽게 설명하세요. 제안하는 점검을 실행 완료 사실로 쓰지 말고, 원문에 없는 성공 보장이나 합격 수치를 추가하지 마세요.'
      ].filter(Boolean).join('\n\n'),
      editorSchema
    );
    const completeDraft = await completeMissingSelectedGroups(editorDraft, reporter, publishMode,
      ensureArray(capsules.candidates), targets => callLlmJson(
        stageRun(LLM_STAGES.EDITOR_COMPLETION, editorStage),
        editorCompletionSystemPrompt({ missingArticleCount: targets.length }),
        `작성 날짜: ${date}. 각 그룹의 주 출처 URL을 sources[0].url에 그대로 사용하세요. 검증한 원문에 근거해 각 그룹의 기사를 한 건씩 작성하세요. primary_reading_receipt의 labels는 기계가 원문을 읽고 확인한 범위입니다. source_verification_notes에 각각 그대로 복사하고 같은 내용을 다시 풀어 쓰지 마세요. 버전별 릴리스 노트는 읽은 발췌의 URL과 사용한 근거 ID만 각각 별도 항목에 기록하세요.\n${JSON.stringify(targets)}`,
        editorCompletionSchema
      ));
    currentGenerationRun().proseTrace?.record(attempt, 'draft', completeDraft);
    const reviewedDraft = await editDraft(deskCall, sources, plans, completeDraft);
    if (reviewedDraft !== completeDraft) currentGenerationRun().proseTrace?.record(attempt, 'reader_review', reviewedDraft);
    editor = await validateOrRepairEditor(reviewedDraft, {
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
    if (error instanceof EditorSemanticValidationError && currentGenerationRun().lastKnownValidEditor) {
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
  reviseReviewedSections,
  editorialRetryFeedback
};
