const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const test = require('node:test');

test('shared readability guidance survives initial writing, completion and repair without becoming review exemptions', () => {
  const { readableProsePrompt } = require('../../reporter/readable-prose-prompt');
  for (const build of [editorSystemPrompt, editorCompletionSystemPrompt, editorRepairPatchSystemPrompt]) {
    assert.ok(build().includes(readableProsePrompt()));
    assert.doesNotMatch(build(), /짧은 훅 문단과 길게 전개하는 문단을 섞고/);
  }
  for (const build of [factCheckSystemPrompt, factCheckRepairSystemPrompt, factCheckCompletionSystemPrompt]) {
    assert.ok(!build().includes(readableProsePrompt()));
  }
});

test('technical briefing guidance reaches writing stages while preserving source and HAL boundaries', () => {
  for (const build of [editorSystemPrompt, editorCompletionSystemPrompt]) {
    const prompt = build();
    assert.match(prompt, /변경 전후 동작 → 적용 조건과 업무 영향 → 필요한 확인 사항/);
    assert.match(prompt, /커밋 병합, 라이브러리 릴리스, 제품 빌드 반영/);
    assert.match(prompt, /근거 없이 configureStreams\/processCaptureRequest/);
    assert.match(prompt, /공개 body_markdown에도 재현할 입력·세션 조건과 관찰할 결과/);
    assert.match(prompt, /릴리스·제품 반영 확인의 한계를 공개 본문에 명시/);
  }
  assert.match(editorialPlanSystemPrompt(), /direct_hal_impact를 높여 승격시키지/);
  assert.match(editorialPlanSystemPrompt(), /상태 전이·동기화·재시도 수정/);
  assert.match(editorRepairPatchSystemPrompt(), /변경 전후 동작, 적용 조건과 업무 영향, 근거 있는 확인 사항을 보존/);
  assert.match(articleSectionContractPrompt(), /원문이 확인한 재현·테스트 결과와 독자에게 제안하는 확인 사항을 구분/);
});

test('writing and review share the same public technical briefing requirements', () => {
  const { technicalBriefingContractPrompt, technicalEvidencePrecisionPrompt } = require('../../reporter/technical-briefing-contract');
  for (const build of [editorSystemPrompt, editorCompletionSystemPrompt, editorRepairPatchSystemPrompt,
    factCheckSystemPrompt, factCheckRepairSystemPrompt, factCheckCompletionSystemPrompt]) {
    assert.ok(build().includes(technicalBriefingContractPrompt()));
    assert.ok(build().includes(technicalEvidencePrecisionPrompt()));
  }
});

test('writers that own specificity checks reserve the source-gap label for missing evidence', () => {
  const retry = () => editorSystemPrompt({ hasLockedSections: true, editorRetryContract: {
    target_section_count: 3, locked_section_count: 1, replacement_required_count: 2
  } });
  for (const build of [editorSystemPrompt, retry, editorCompletionSystemPrompt]) {
    const prompt = build();
    assert.match(prompt, /specificity_checks의 `Source Gap:`은 기사에서 주장하는 사실을 뒷받침하는 데 필수 근거가 실제로 빠진 경우에만/);
    assert.match(prompt, /영향 계층의 한계, 적용 기기·출하 범위, 확인되지 않은 릴리스나 제품 반영 시점은 그 경계를 설명하는 문장/);
    assert.match(prompt, /관련 테스트가 확인하는 구체적 신호와 판정 기준을 공개 본문에 보존/);
  }
  const { publicInterpretationReviewPrompt } = require('../../reporter/newsletter-prompts');
  const { technicalBriefingContractPrompt } = require('../../reporter/technical-briefing-contract');
  for (const build of [reporterSystemPrompt, editorialPlanSystemPrompt, factCheckSystemPrompt, factCheckRepairSystemPrompt,
    factCheckCompletionSystemPrompt, editorRepairPatchSystemPrompt, publicArticleJudgePrompt,
    publicInterpretationReviewPrompt, technicalBriefingContractPrompt]) {
    assert.doesNotMatch(build(), /specificity_checks의 `Source Gap:`/);
  }
  assert.match(retry(), /sections가 정확히 3개/);
});

test('editorial planning evaluates tooling on concrete developer workflow evidence without requiring HAL changes', () => {
  const prompt = editorialPlanSystemPrompt();
  assert.match(prompt, /shortlisted article capsule마다/);
  assert.match(prompt, /카메라 전용 사례, Camera HAL 통합, HAL 런타임\/API 변경이 없다는 이유만으로 exclude하지/);
  assert.match(prompt, /direct_hal_impact=false 또는 Trend Watch도 main_article과 양립/);
  assert.match(prompt, /개발 작업 근거가 없는 일반 성능 홍보나 사업 소식은 이 규칙으로 승격하지/);
});

const {
  articleClaimContractPrompt,
  articleSectionContractPrompt,
  claimRepairEvidencePrompt,
  editorRepairPatchPrompt,
  publicArticleJudgePrompt,
  publicArticleContractPrompt,
  publicationBoundaryPrompt,
  cameraHalEditorialVoicePrompt,
  cameraHalEditorialVoiceWithPlanPrompt,
  seriesContextPrompt,
  truncatedSourceFactCheckPrompt,
  truncatedSourceWritingPrompt,
  sourceExtractionPromptGuardrails
} = require('../../reporter/newsletter-prompts');
const {
  publicArticleJudgeBlockingIssues
} = require('../../publish/orchestrator-judge-helpers');
const {
  BODY_MARKDOWN_ACTIVE_CHARACTERS,
  BODY_MARKDOWN_MIN_PARAGRAPHS,
  RESERVED_SUBHEADING_TERMS
} = require('../../reporter/public-body-markdown');
const {
  editorialPlanSystemPrompt,
  reporterSystemPrompt,
  editorSystemPrompt,
  factCheckSystemPrompt,
  editorRepairPatchSystemPrompt,
  factCheckRepairSystemPrompt,
  editorCompletionSystemPrompt,
  factCheckCompletionSystemPrompt
} = require('../../publish/orchestrator-stage-prompts');
const {
  reporterSchema,
  publicArticleJudgeSchema
} = require('../../render/newsletter-schema');

function promptHostSource() {
  const host = fs.readFileSync(
    path.join(__dirname, '..', '..', 'publish', 'gemini-newsroom-newsletter.js'),
    'utf8'
  );
  const prompts = fs.readFileSync(
    path.join(__dirname, '..', '..', 'reporter', 'newsletter-prompts.js'),
    'utf8'
  );
  // 단계별 시스템 프롬프트는 orchestrator-stage-prompts.js의 빌더로 분리되어 있다(#655).
  const stagePrompts = fs.readFileSync(
    path.join(__dirname, '..', '..', 'publish', 'orchestrator-stage-prompts.js'),
    'utf8'
  );
  return `${host}\n${prompts}\n${stagePrompts}`;
}

test('all claim-writing stages distinguish framework behavior from direct HAL contracts', () => {
  for (const prompt of [editorSystemPrompt(), editorRepairPatchSystemPrompt(), editorCompletionSystemPrompt()]) {
    assert.match(prompt, /supports_direct_hal_contract=false/);
    assert.match(prompt, /CameraService\/cameraserver/);
    assert.match(prompt, /camera_framework_behavior/);
  }
  const plan = editorialPlanSystemPrompt();
  assert.match(plan, /Direct Impact.*direct_aosp_camera.*direct_hal_contract/);
});

function assertStagePromptUsesFactCheckHelpers(source, stageAnchor) {
  const start = source.indexOf(stageAnchor);
  assert.notEqual(start, -1, `Missing stage anchor: ${stageAnchor}`);
  const end = source.indexOf('schema와 일치하는 JSON만 반환하세요.', start);
  assert.notEqual(end, -1, `Missing schema anchor after: ${stageAnchor}`);
  const stagePrompt = source.slice(start, end);

  assert.match(stagePrompt, /factCheckSeverityPrompt\(\),/);
  assert.match(stagePrompt, /cameraDeveloperToolingFactCheckPrompt\(\),/);
}

function schemaStats(schema, depth = 0, stats = { bytes: 0, properties: 0, required: 0, maxDepth: 0 }) {
  if (!schema || typeof schema !== 'object') return stats;
  stats.maxDepth = Math.max(stats.maxDepth, depth);
  if (schema.properties) {
    stats.properties += Object.keys(schema.properties).length;
    for (const value of Object.values(schema.properties)) {
      schemaStats(value, depth + 1, stats);
    }
  }
  if (Array.isArray(schema.required)) stats.required += schema.required.length;
  if (schema.items) schemaStats(schema.items, depth + 1, stats);
  return stats;
}

test('article section contract prompt fixes the five normalized keys and guardrails', () => {
  const prompt = articleSectionContractPrompt();

  for (const key of [
    'verified_facts',
    'background_context',
    'hal_driver_impact',
    'action_items',
    'team_share_points'
  ]) {
    assert.match(prompt, new RegExp(key));
  }
  assert.match(prompt, /article_sections를 포함해야 합니다/);
  // impact_axes 어휘는 스키마 enum·결정론 validator와 같은 상수에서 나와야 한다. 프롬프트가
  // 어휘를 말하지 않으면 모델은 camera_framework_behavior처럼 비슷한 말을 지어낸다(#1175).
  const { HAL_IMPACT_AXES } = require('../../reporter/hal-signal-quality');
  assert.match(prompt, new RegExp(`impact_axes.*${HAL_IMPACT_AXES.join(', ')}`));
  assert.match(prompt, /required keys/);
  assert.match(prompt, /known_limitations/);
  assert.match(prompt, /watch_items/);
  assert.match(prompt, /do_not_claim/);
  assert.match(prompt, /optional arrays/);
  assert.match(prompt, /guardrail array/);
  assert.match(prompt, /article_sections는 모든 main article의 canonical 구조입니다/);
  assert.match(prompt, /section 최상위에 background, why_it_matters, camera_hal_perspective, team_summary 같은 평면 prose 필드를 출력하지 마세요/);
  assert.match(prompt, /article_sections\.background_context, article_sections\.hal_driver_impact, article_sections\.team_share_points로만 제공하세요/);
  assert.match(prompt, /source-backed facts/);
  assert.match(prompt, /Jetpack Compose/);
  assert.match(prompt, /CameraX 앱 화면 guidance/);
  assert.match(prompt, /direct HAL\/API\/runtime change로 쓰지 마세요/);
  assert.match(prompt, /HAL 해석/);
  assert.match(prompt, /runtime\/API behavior/);
  assert.match(prompt, /구체적 action/);
  assert.match(prompt, /Action target scope:/);
  assert.match(prompt, /direct_camera_hal\/direct_aosp_camera\/camera_driver_image_pipeline: source가 직접 뒷받침할 때만 request\/result, metadata, stream, buffer, vendor tag, HAL contract/);
  assert.match(prompt, /android_camera_api\/android: CameraX\/Camera2, preview\/capture, permission, app compatibility, Surface 연결/);
  assert.match(prompt, /android_multimedia_camera_output: Camera HAL 직접 변경으로 쓰지 말고 camera output path, preview, recording, camera-generated playback/);
  assert.match(prompt, /MediaCodec\/Media3\/MediaRecorder\/Photo Picker\/WebRTC\/A\/V sync/);
  assert.match(prompt, /what changed, affected camera output path, why Camera HAL\/Android camera engineers should care, direct\/indirect\/downstream impact/);
  assert.match(prompt, /public article에서는 direct\/indirect\/downstream impact를 enum이 아니라 자연스러운 한국어 설명 문장/);
  assert.match(prompt, /generic player, streaming-only, music, DRM\/player-only, OTT-only, audio-only/);
  assert.match(prompt, /cpp_ai_tooling_fallback: build\/test\/debug workflow, sample\/prototype app, Camera API usage/);
  assert.match(prompt, /HAL runtime, stream, buffer, metadata 변경을 기본 action target으로 만들지 마세요/);
  assert.match(prompt, /reference_only\/watchlist: 직접 조치 문장이 아니라 관찰\/제한 문장/);
  assert.match(prompt, /bucket scope에 맞는 구체 follow-up/);
  assert.match(prompt, /direct HAL\/driver evidence가 있는 경우에만 stream, buffer, metadata, request\/result, vendor tag/);
  assert.match(prompt, /app\/API\/tooling article에서는 permission, CameraX\/Camera2 usage, preview\/capture behavior, build\/test\/debug workflow/);
  assert.doesNotMatch(prompt, /owner\/test\/log\/metric\/API\/stream\/buffer\/metadata follow-up/);
  assert.match(prompt, /verified_facts에 복사하면 안 됩니다/);
  assert.match(prompt, /do_not_claim은 source-backed fact나 public article content로 render하지 말고/);
});

test('public article contract prompt keeps public output separate from diagnostics', () => {
  const prompt = publicArticleContractPrompt();

  for (const marker of [
    'public_article',
    'source_fact_bundle',
    'public_contract_version="story-v2"',
    'generation_contract_version=2',
    'story_contract_version=2',
    'headline',
    'source_subtitle',
    'lead',
    'body_markdown',
    'camera_hal_takeaway',
    'reader_checkpoints',
    'editorial_story',
    'not_to_overclaim',
    'editor_take',
    'source_links',
    'source-bound engineering inference',
    'selected article capsule',
    'source facts',
    'public-facing impact wording',
    'claim-level classification',
    'article_sections.hal_driver_impact',
    'public_article.camera_hal_takeaway',
    'claims[].impact_level'
  ]) {
    assert.match(prompt, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.match(prompt, /독자가 읽는 기술 뉴스레터 문장/);
  // v1의 reader_scenario 슬롯 지시는 사라졌지만 "가정형" 요구는 lead로 이식됐다.
  assert.match(prompt, /장면이나 질문으로 열 수도 있지만 가정형으로 쓰고/);
  assert.match(prompt, /source-confirmed fact/);
  assert.match(prompt, /모든 기사에 같은 작성 기준/);
  assert.match(prompt, /fallback_public 또는 relevance_bucket 때문에 본문을 짧은 generic 문장/);
  // v2는 고정 문단 수 대신 한 문단에 한 가지 핵심을 설명하도록 요구한다.
  assert.doesNotMatch(prompt, /3-5개 자연스러운 문단/);
  assert.match(prompt, /한 문단에는 한 가지 핵심만 담고 짧게 나누세요/);
  assert.match(prompt, /발표, 변경, 배경, 지원 범위, 적용 예시, 제약, 향후 계획/);
  // 허용 문법(allow-list)·소제목 규약·최소 문단 수는 lint와 같은 상수에서 나와야 한다.
  assert.match(prompt, /허용 문법은 두 가지뿐입니다/);
  assert.match(prompt, /소제목은 0~4개이며 선택입니다/);
  assert.match(prompt, /강조는 볼드나 따옴표가 아니라 문장 구조로 하세요/);
  // lint가 lead·camera_hal_takeaway와의 교차 중복을 hard fail로 막는다. 프롬프트가 그걸
  // 말하지 않으면 훅 lead를 본문 첫 문단으로 그대로 옮겨 쓴 draft가 발행 직전에 막힌다
  // (v1은 렌더가 조용히 버렸으므로 모델이 알 방법이 없다).
  assert.match(prompt, /lead와 camera_hal_takeaway에 쓴 문장을 body_markdown 문단으로 그대로 다시 쓰지 마세요/);
  for (const term of RESERVED_SUBHEADING_TERMS) {
    assert.ok(prompt.includes(term), `subheading deny-list term missing from prompt: ${term}`);
  }
  assert.ok(prompt.includes(`최소 ${BODY_MARKDOWN_MIN_PARAGRAPHS}개`));
  // lint의 allow-list 마감(markdown_active_character)은 이름 붙은 구문이 아니라 문자 단위로
  // 거부한다. 프롬프트가 그 문자 집합을 그대로 말하지 않으면 "~30%"나 "<1ms"처럼 프롬프트를
  // 지킨 산문이 lint에서 거짓 차단되고, repair 프롬프트도 같은 표기로 다시 써서 강등된다.
  for (const character of BODY_MARKDOWN_ACTIVE_CHARACTERS) {
    assert.ok(prompt.includes(character), `markdown active character missing from prompt: ${character}`);
  }
  assert.match(prompt, /약 30%/);
  assert.match(prompt, /Public-facing impact wording과 claim-level classification은 public_article\.camera_hal_takeaway, article_sections\.hal_driver_impact, claims\[\]\.impact_level/);
  assert.match(prompt, /source가 뒷받침하는 범위 안에서만 HAL\/driver\/runtime 영향을 서술하고, source가 말하지 않는 영향을 지어내거나 확대하지 마세요/);
  assert.match(prompt, /Camera HAL\/Driver 관점에서의 의미/);
  // takeaway는 유형에 맞는 의미를 먼저 전달한다. 직접 HAL 근거가 있을 때만 HAL 점검을 제안한다.
  assert.match(prompt, /"직접적인 HAL 변경은 없으나" 같은 디스클레이머로 문장을 시작하지 말고/);
  assert.match(prompt, /관련 metadata key, request\/result 필드, CTS\/VTS\/ITS 항목, V4L2\/uAPI 구조체, 버퍼\/포맷, 라이브러리 버전·재빌드 영향/);
  // 단, overclaim 안전장치(source 미근거 영향 지어내기 금지)는 유지되어야 한다.
  assert.match(prompt, /source_extraction\/behavior_change가 뒷받침하지 않는 HAL\/driver\/runtime 영향은 지어내지 말고/);
  assert.match(prompt, /android_multimedia_camera_output article의 camera_hal_takeaway는 Camera HAL 직접 변경이 아니라 camera-generated output/);
  assert.match(prompt, /validation report, checklist, enum, schema\/debug field name/);
  assert.match(prompt, /claim\/schema contract와 public prose contract를 섞지 마세요/);
  assert.match(prompt, /primary 또는 seed evidence URL/);
  assert.match(prompt, /reader_checkpoints는 최소 2개/);
  assert.match(prompt, /내부 QA\/checklist용 필드/);
  assert.match(prompt, /Markdown\/HTML에 직접 렌더링되지 않으므로/);
  assert.match(prompt, /public body나 "Camera HAL\/Driver 관점에서의 의미" 섹션을 대체하지 마세요/);
  assert.match(prompt, /body_markdown과 camera_hal_takeaway를 반복하는 bullet list로 만들지 마세요/);
  assert.match(prompt, /독자가 실제로 확인할 행동/);
  assert.match(prompt, /source 범위 제한/);
  assert.match(prompt, /API\/component\/date/);
  assert.match(prompt, /stream\/metadata/);
  assert.match(prompt, /compatibility test scenario/);
  assert.match(prompt, /vendor pipeline, stream, metadata, buffer/);
  assert.doesNotMatch(prompt, /즉시 조치할 항목은 없습니다\. 참고 동향으로만 공유합니다\./);
});

test('camera HAL editorial voice prompt carries the #693 narrative arc and overclaim guards', () => {
  const prompt = cameraHalEditorialVoicePrompt();

  assert.match(prompt, /에디토리얼 보이스/);
  assert.match(prompt, /일반 IT 뉴스처럼 요약하지 말고/);
  assert.match(prompt, /lower camera stack/);
  // v2는 순서를 고정하지 않는다. 다뤄야 할 내용은 그대로 요구한다.
  assert.doesNotMatch(prompt, /원문에서 실제로 일어난 일을 먼저 설명/);
  assert.match(prompt, /기술 브리핑의 기본 전개를 따르되/);
  assert.match(prompt, /원문에서 실제로 일어난 일/);
  assert.match(prompt, /Camera HAL과의 거리감/);
  assert.match(prompt, /직접 변경 \/ 참고할 흐름 \/ 추적할 리스크/);
  assert.match(prompt, /Impact, Layer, Scope, HAL Relevance 같은 라벨 제목은 본문에 노출하지 말고/);
  assert.match(prompt, /이미지 센서 제조사, SoC\/platform vendor, ISP IP 제공자, 패치 작성자, 테스트에 쓰인 보드, 실제 적용 디바이스를 혼동하지 마세요/);
  assert.match(prompt, /Samsung, S\.LSI, Exynos, 특정 상용 제품, 양산 적용, 직접적인 성능 개선, 카메라 화질 개선으로 확대 해석하지 마세요/);
  assert.match(prompt, /sensor bring-up, mode table, exposure\/gain\/frame timing, MIPI CSI topology, media graph/);
  assert.match(prompt, /review NACK, RAW-only\/limited mode/);
});

test('editorial voice prompt is writer-only: editor and completion compose it, fact-check and reporter do not', () => {
  // 호출부(인자 유무 무관)만 세려고 stage-prompts 파일만 본다. 정의는 newsletter-prompts.js에 있어
  // 여기엔 import(괄호 없음)와 두 호출(editor: 인자 있음, completion: 인자 없음)만 있다.
  const stagePrompts = fs.readFileSync(
    path.join(__dirname, '..', '..', 'publish', 'orchestrator-stage-prompts.js'),
    'utf8'
  );
  // editor는 plan 전제 slim(WithPlan), completion은 full을 쓴다 → 두 voice 함수 합쳐 정확히 2회.
  const usageCount = (stagePrompts.match(/cameraHalEditorialVoice(WithPlan)?Prompt\(/g) || []).length;
  assert.equal(usageCount, 2, `editorial voice should be composed exactly in editor + completion, got ${usageCount}`);

  const editorStart = stagePrompts.indexOf('당신은 AOSP Camera / Driver / SoC Platform Newsletter의 AI editor입니다.');
  const editorEnd = stagePrompts.indexOf('schema와 일치하는 JSON만 반환하세요.', editorStart);
  // editor는 plan을 항상 받으므로 plan 전제 voice(WithPlan)를 쓴다.
  assert.match(stagePrompts.slice(editorStart, editorEnd), /cameraHalEditorialVoiceWithPlanPrompt\(/);

  const completionStart = stagePrompts.indexOf('당신은 AOSP Camera / Driver / SoC Platform Newsletter의 AI completion editor입니다.');
  const completionEnd = stagePrompts.indexOf('schema와 일치하는 JSON만 반환하세요.', completionStart);
  // completion은 plan을 받지 않으므로 full voice를 쓴다.
  assert.match(stagePrompts.slice(completionStart, completionEnd), /cameraHalEditorialVoicePrompt\(/);

  // 검증 LLM(fact-checker)·patch-only repair에는 톤 조각을 넣지 않는다 — must_fix 요구는 불변.
  const factCheckStart = stagePrompts.indexOf('당신은 AOSP Camera / Driver / SoC Platform Newsletter의 AI fact checker입니다.');
  const factCheckEnd = stagePrompts.indexOf('schema와 일치하는 JSON만 반환하세요.', factCheckStart);
  assert.doesNotMatch(stagePrompts.slice(factCheckStart, factCheckEnd), /cameraHalEditorialVoice(WithPlan)?Prompt\(/);

  const repairStart = stagePrompts.indexOf('당신은 AOSP Camera / Driver / SoC Platform Newsletter의 AI repair editor입니다.');
  const repairEnd = stagePrompts.indexOf('schema와 일치하는 {patches:[...]} JSON만 반환하세요.', repairStart);
  assert.doesNotMatch(stagePrompts.slice(repairStart, repairEnd), /cameraHalEditorialVoice(WithPlan)?Prompt\(/);
});

test('editorial voice prompt slims generic guardrails when an editorial plan is present (#700)', () => {
  const full = cameraHalEditorialVoicePrompt();
  const slim = cameraHalEditorialVoiceWithPlanPrompt();

  // 서사 요구(순서는 자유, 내용은 필수)와 내부 라벨 비노출은 두 버전 모두 항상 유지된다.
  for (const prompt of [full, slim]) {
    assert.match(prompt, /기술 브리핑의 기본 전개를 따르되/);
    assert.match(prompt, /원문에서 실제로 일어난 일/);
    assert.match(prompt, /Impact, Layer, Scope, HAL Relevance 같은 라벨 제목은 본문에 노출하지 말고/);
  }
  // plan이 있으면 generic 가드레일 verbose 줄을 빼고 "plan을 따르라"로 대체한다(중복 축소).
  assert.match(full, /Samsung, S\.LSI, Exynos, 특정 상용 제품, 양산 적용, 직접적인 성능 개선, 카메라 화질 개선으로 확대 해석하지 마세요/);
  assert.doesNotMatch(slim, /Samsung, S\.LSI, Exynos, 특정 상용 제품, 양산 적용, 직접적인 성능 개선, 카메라 화질 개선으로 확대 해석하지 마세요/);
  assert.match(slim, /제공된 internal editorial plan이 각 기사의/);
  assert.match(slim, /어떤 기사를 main article로 낼지·기사 개수·기사 식별은 바꾸지 마세요/);
  // plan이 대체해도 안전 개념(혼동·제한)은 slim에도 짧게 남아 안전망을 유지한다.
  assert.match(slim, /misunderstanding_risks/);
  assert.match(slim, /source_limitations/);
});

test('publication boundary prompt isolates deterministic publication judgment', () => {
  const prompt = publicationBoundaryPrompt();

  assert.match(prompt, /deterministic publication judgment/);
  assert.match(prompt, /source eligibility/);
  assert.match(prompt, /source_gap_risk/);
  assert.match(prompt, /main\/supporting 승격/);
  assert.match(prompt, /source link/);
  assert.match(prompt, /do_not_claim/);
  assert.match(prompt, /Gemini는 decision_metadata를 생성하지 마세요/);
});

test('editor repair patch prompt names every markdown active character the lint rejects', () => {
  const prompt = editorRepairPatchPrompt();
  for (const character of BODY_MARKDOWN_ACTIVE_CHARACTERS) {
    assert.ok(prompt.includes(character), `markdown active character missing from repair prompt: ${character}`);
  }
});

test('claim repair evidence prompt carries repair-only guidance', () => {
  const prompt = claimRepairEvidencePrompt();

  assert.match(prompt, /allowed_claim_evidence/);
  assert.match(prompt, /이전 invalid output/);
  assert.match(prompt, /새 fact claim/);
});

test('initial editor prompt excludes repair-only claim guidance', () => {
  assert.doesNotMatch(articleClaimContractPrompt(), /Repair|이전 invalid output|재사용/);

  const source = promptHostSource();
  const editorAnchor = '당신은 AOSP Camera / Driver / SoC Platform Newsletter의 AI editor입니다.';
  const start = source.indexOf(editorAnchor);
  assert.notEqual(start, -1, `Missing editor stage anchor`);
  const end = source.indexOf('schema와 일치하는 JSON만 반환하세요.', start);
  assert.notEqual(end, -1, `Missing schema anchor after editor stage`);
  const editorStageSource = source.slice(start, end);

  assert.doesNotMatch(editorStageSource, /claimRepairEvidencePrompt\(\),/);
  assert.match(source, /claimRepairEvidencePrompt\(\),/);
});

test('public article judge prompt is semantic and does not require keyword vocabulary', () => {
  const prompt = publicArticleJudgePrompt();

  assert.match(prompt, /semantic judge/);
  assert.match(prompt, /article을 다시 쓰는 것이 아니라/);
  assert.match(prompt, /단어 매칭이나 특정 keyword 출현 여부로 판정하지 마세요/);
  assert.match(prompt, /한국어 표현, 동의어, 자연스러운 기술 문장/);
  assert.match(prompt, /reader_checkpoints_pass/);
  assert.match(prompt, /source_boundary_pass/);
  assert.match(prompt, /raw source 재검증이 아니라/);
  assert.match(prompt, /provided evidence boundary|제공된 evidence boundary/);
  assert.match(prompt, /public_prose_pass/);
  // #725 desk-review 4축: 위반은 P3 advisory issue로만 표현(절대 hard-block 아님).
  assert.match(prompt, /desk_target_explanation/);
  assert.match(prompt, /desk_layer_distinction/);
  assert.match(prompt, /desk_source_limitations/);
  assert.match(prompt, /desk_subject_attribution/);
  assert.match(prompt, /P3/);
  assert.match(prompt, /JSON만 반환하세요/);
  assert.doesNotMatch(prompt, /ACTION_VERB_PATTERN|NON_GENERIC_ACTION_TARGET_PATTERN|regex/i);
});

test('public article judge verdicts must cover each section index exactly once', () => {
  const passingVerdict = {
    headline: 'Camera article',
    public_article_pass: true,
    reader_checkpoints_pass: true,
    source_boundary_pass: true,
    public_prose_pass: true,
    issues: []
  };
  const issues = publicArticleJudgeBlockingIssues({
    overall_pass: true,
    section_count_expected: 2,
    section_count_actual: 2,
    sections: [
      { ...passingVerdict, section_index: 1 },
      { ...passingVerdict, section_index: 1 }
    ]
  });

  assert.equal(issues.some(issue => issue.field === 'sections.section_index'), true);
  assert.match(issues.map(issue => issue.reason).join('\n'), /duplicate section_index: 1/);
  assert.match(issues.map(issue => issue.reason).join('\n'), /missing section_index: 2/);
});

test('public article judge schema stays compact for Flash Lite verdicts', () => {
  const stats = schemaStats(publicArticleJudgeSchema);
  stats.bytes = Buffer.byteLength(JSON.stringify(publicArticleJudgeSchema));

  assert.ok(stats.bytes < 1400, `publicArticleJudgeSchema bytes=${stats.bytes}`);
  assert.ok(stats.properties <= 20, `publicArticleJudgeSchema properties=${stats.properties}`);
  assert.ok(stats.required <= 18, `publicArticleJudgeSchema required=${stats.required}`);
  assert.ok(stats.maxDepth <= 5, `publicArticleJudgeSchema maxDepth=${stats.maxDepth}`);
  assert.ok(publicArticleJudgeSchema.properties.sections.items.required.includes('reader_checkpoints_pass'));
});


test('source extraction prompt guardrails keep source facts separate from editorial hints', () => {
  const prompt = sourceExtractionPromptGuardrails();

  assert.match(prompt, /source_extraction/);
  assert.match(prompt, /derived_editorial_hints/);
  assert.match(prompt, /source가 확인한 structured fact/);
  assert.match(prompt, /editorial guidance/);
  assert.match(prompt, /source_extraction\.release\.sections\[\]\.items\[\]\.text/);
  assert.match(prompt, /artifact table/);
  assert.match(prompt, /source URL 또는 전체 source page를 독립 분석하지 마세요/);
  assert.match(prompt, /release version/);
  assert.match(prompt, /validation checklist/);
  assert.match(prompt, /모델명·버전·식별자의 하이픈, 슬래시, 괄호/);
  assert.match(prompt, /원문 표기를 그대로 보존/);
});

test('writers carry the full section contract while fact checkers verify its evidence without layout instructions', () => {
  for (const prompt of [editorSystemPrompt(), editorRepairPatchSystemPrompt(), editorCompletionSystemPrompt()]) {
    assert.ok(prompt.includes(articleSectionContractPrompt()));
  }
  for (const prompt of [factCheckSystemPrompt(), factCheckRepairSystemPrompt(), factCheckCompletionSystemPrompt()]) {
    assert.match(prompt, /article_sections\.verified_facts와 claims의 사실/);
    assert.match(prompt, /verified_facts에는 해당 기사 근거에 바인딩된 fact claim/);
    assert.match(prompt, /required field·schema enum·Markdown 문법·source\/claim binding·dated evidence/);
    assert.ok(!prompt.includes(articleSectionContractPrompt()));
  }
});

test('writers carry the full public contract while fact checkers retain public source and semantic checks', () => {
  for (const prompt of [editorSystemPrompt(), editorRepairPatchSystemPrompt(), editorCompletionSystemPrompt()]) {
    assert.ok(prompt.includes(publicArticleContractPrompt()));
  }
  for (const prompt of [factCheckSystemPrompt(), factCheckRepairSystemPrompt(), factCheckCompletionSystemPrompt()]) {
    assert.match(prompt, /공개 headline·lead·body_markdown·camera_hal_takeaway의 상태·주체·수치·적용 범위/);
    assert.match(prompt, /허용된 URL과 역할만/);
    assert.match(prompt, /새 URL·evidence_id·역할로 출처 누락을 메우지/);
    assert.ok(!prompt.includes(publicArticleContractPrompt()));
  }
});

test('LLM reporter, editor, repair, completion, and fact-check prompts include source extraction guardrails', () => {
  const source = promptHostSource();
  const usageCount = (source.match(/sourceExtractionPromptGuardrails\(\),/g) || []).length;

  assert.ok(usageCount >= 7);
});

test('LLM reporter prompt stays evidence-only and avoids editor/public bloat', () => {
  // reporter 시스템 프롬프트는 orchestrator-stage-prompts.js의 빌더에 있고,
  // 호출부(user context arg)는 god-file에 남는다(#655).
  const stagePrompts = fs.readFileSync(
    path.join(__dirname, '..', '..', 'publish', 'orchestrator-stage-prompts.js'),
    'utf8'
  );
  const start = stagePrompts.indexOf('당신은 AOSP Camera / Driver / SoC Platform Newsletter의 AI reporter입니다.');
  assert.notEqual(start, -1);
  const end = stagePrompts.indexOf('schema와 일치하는 JSON만 반환하세요.', start);
  assert.notEqual(end, -1);
  const reporterPrompt = stagePrompts.slice(start, end);

  assert.match(reporterPrompt, /sourceExtractionPromptGuardrails\(\),/);
  assert.match(reporterPrompt, /evidence-backed candidate facts/);
  assert.match(reporterPrompt, /candidate_id, title, source, url은 matching을 위한 echo-only field/);
  assert.match(reporterPrompt, /score, selection flag, imageCandidates, source_quality는 출력하지 마세요/);
  assert.doesNotMatch(reporterPrompt, /public-facing impact wording/);
  assert.doesNotMatch(reporterPrompt, /numeric score/);
  assert.doesNotMatch(reporterPrompt, /camera_hal_relevance_score: 0-5/);
  assert.doesNotMatch(reporterPrompt, /image URL을 만들거나/);
  assert.doesNotMatch(reporterPrompt, /selected는 reporter-stage judgment/);

  const host = fs.readFileSync(
    path.join(__dirname, '..', '..', 'publish', 'gemini-newsroom-newsletter.js'),
    'utf8'
  );
  const callStart = host.indexOf('reporterSystemPrompt(');
  assert.notEqual(callStart, -1);
  const reporterCall = host.slice(callStart, host.indexOf('reporterSchema', callStart));
  assert.match(reporterCall, /\$\{reporterContext\}/);
  assert.doesNotMatch(reporterCall, /\$\{commonContext\}/);
});

test('reporter schema remains slim for Gemini structured output', () => {
  const candidateSchema = reporterSchema.properties.candidates.items;
  const stats = schemaStats(reporterSchema);
  stats.bytes = Buffer.byteLength(JSON.stringify(reporterSchema));

  assert.ok(stats.bytes < 1700, `reporterSchema bytes=${stats.bytes}`);
  assert.ok(stats.properties <= 18, `reporterSchema properties=${stats.properties}`);
  assert.ok(stats.required <= 14, `reporterSchema required=${stats.required}`);
  assert.ok(stats.maxDepth <= 4, `reporterSchema maxDepth=${stats.maxDepth}`);
  assert.ok(candidateSchema.required.includes('candidate_id'));
  for (const removed of [
    'summary',
    'source_quality',
    'source_quality_status',
    'camera_hal_relevance_score',
    'imageCandidates',
    'selected',
    'final_selected'
  ]) {
    assert.equal(Object.hasOwn(candidateSchema.properties, removed), false, removed);
  }
});

test('LLM fact-check prompts map findings to schema fields and allow camera developer tooling coverage', () => {
  const source = promptHostSource();

  assert.doesNotMatch(source, /flag하세요/);
  assertStagePromptUsesFactCheckHelpers(source, '당신은 AOSP Camera / Driver / SoC Platform Newsletter의 AI fact checker입니다.');
  assertStagePromptUsesFactCheckHelpers(source, '당신은 repaired AOSP Camera / Driver / SoC Platform Newsletter draft의 AI fact checker입니다.');
  assertStagePromptUsesFactCheckHelpers(source, '당신은 completed AOSP Camera / Driver / SoC Platform Newsletter draft의 AI fact checker입니다.');
  assert.match(source, /must_fix\[\]/);
  assert.match(source, /source_gaps\[\]/);
  assert.match(source, /recommended_fixes\[\]/);
  assert.match(source, /selected capsule metadata/);
  assert.match(source, /source_extraction/);
  assert.match(source, /derived editorial hints는 framing 보조로만 사용/);
  assert.match(source, /단독 publishability 근거로 사용하지 마세요/);
  assert.match(source, /article text 또는 derived editorial hints에만 있고/);
  assert.match(source, /source\/capsule metadata\/source_extraction이 뒷받침하지 않으면/);
  assert.match(source, /Android Studio/);
  assert.match(source, /VS\(Visual Studio\) Code/);
  assert.match(source, /Claude/);
  assert.match(source, /Codex/);
  assert.match(source, /Roo Code/);
  assert.match(source, /OpenCode/);
  assert.doesNotMatch(source, /Rood Code/);
});

test('every fact-check stage carries the fake-must-fix scope guardrail', () => {
  const source = promptHostSource();
  const factCheckStageAnchors = [
    '당신은 AOSP Camera / Driver / SoC Platform Newsletter의 AI fact checker입니다.',
    '당신은 repaired AOSP Camera / Driver / SoC Platform Newsletter draft의 AI fact checker입니다.',
    '당신은 completed AOSP Camera / Driver / SoC Platform Newsletter draft의 AI fact checker입니다.'
  ];
  for (const anchor of factCheckStageAnchors) {
    const start = source.indexOf(anchor);
    assert.notEqual(start, -1, `Missing fact-check stage anchor: ${anchor}`);
    const end = source.indexOf('schema와 일치하는 JSON만 반환하세요.', start);
    assert.notEqual(end, -1, `Missing schema anchor after: ${anchor}`);
    const stagePrompt = source.slice(start, end);
    assert.match(
      stagePrompt,
      /editor schema에 정의된 유효한 필드의 존재 자체를 deprecated\/legacy로 판정하거나 must_fix로 올리지 마세요\./,
      `fake-must-fix guardrail missing in fact-check stage: ${anchor}`
    );
    assert.match(
      stagePrompt,
      /must_fix\[\]는 source가 직접 반증하는 factual 오류, 누락\/위조된 출처, 명시된 editorial-policy 위반 전용입니다\./,
      `must_fix scope clause missing in fact-check stage: ${anchor}`
    );
  }
});

test('public article prompt does not force internal triage fallback prose', () => {
  const source = promptHostSource();

  assert.doesNotMatch(source, /즉시 조치할 항목은 없습니다\. 참고 동향으로만 공유합니다\./);
  assert.match(source, /validation report, checklist, enum, schema\/debug field name을 노출하지 마세요/);
  assert.match(source, /claim\/schema contract와 public prose contract를 섞지 마세요/);
  assert.match(source, /reader_checkpoints는 최소 2개/);
  assert.match(source, /reader_checkpoints는 최소 2개이며 내부 QA\/checklist용 필드입니다/);
  assert.match(source, /Markdown\/HTML에 직접 렌더링되지 않으므로/);
  assert.match(source, /body_markdown과 camera_hal_takeaway를 반복하는 bullet list로 만들지 마세요/);
  assert.match(source, /validator token을 조합한 문장을 쓰지 마세요/);
});

test('series context rule reaches every stage that writes article text (#1109)', () => {
  // capsule에 series_context를 실어도 그것을 쓰라는 지시가 없으면 60여 필드 중 하나로 조용히
  // 얹힐 뿐이다. 조각 제목을 시리즈 전체로 오인해 쓴 본문이 실제 발행됐으므로(2026-09-07호
  // 4번 기사), 규칙이 작성 단계 프롬프트에 실제로 들어가는지 잠근다.
  //
  // 소스 텍스트가 아니라 조립된 문자열을 검사한다. 파일에서 호출 횟수만 세면 조립을 조건부로
  // 바꿨을 때(예: 플래그가 꺼진 기본 호출) 통과하면서 실제 프롬프트에는 규칙이 빠진다.
  const rule = seriesContextPrompt();
  assert.match(rule, /series_context\.name/);
  assert.match(rule, /series_context\.revision/);

  // 옵션 분기마다 확인한다. 한 조합만 보면 publishMode나 locked 여부로 조립을 갈랐을 때
  // 검사한 조합만 통과하고 나머지 실행에서는 규칙이 빠진다.
  const writingStages = [
    ['editorial plan', editorialPlanSystemPrompt()],
    ['reporter', reporterSystemPrompt()],
    ['reporter (locked)', reporterSystemPrompt({ hasLockedSections: true })],
    ['completion', editorCompletionSystemPrompt({ missingArticleCount: 1 })],
    ['completion (many)', editorCompletionSystemPrompt({ missingArticleCount: 3 })]
  ];
  for (const publishMode of ['NORMAL', 'DEEP', 'CONTEXT', 'QUIET']) {
    for (const hasLockedSections of [false, true]) {
      for (const hasCatchUpCoverage of [false, true]) {
        writingStages.push([
          `editor (${publishMode}, locked=${hasLockedSections}, catchUp=${hasCatchUpCoverage})`,
          editorSystemPrompt({ publishMode, hasLockedSections, hasCatchUpCoverage })
        ]);
      }
    }
  }
  for (const [stage, prompt] of writingStages) {
    assert.ok(prompt.includes(rule), `${stage} prompt should carry the series context rule`);
  }

  // 검증 단계에는 넣지 않는다. fact-checker에 작성 지시를 넣으면 must_fix 판정이 흔들리고,
  // repair는 patch-only 계약이라 기사 범위를 판단하지 않는다.
  const verifyingStages = [
    ['fact check', factCheckSystemPrompt()],
    ['editor repair', editorRepairPatchSystemPrompt()],
    ['fact check repair', factCheckRepairSystemPrompt()],
    ['fact check completion', factCheckCompletionSystemPrompt()]
  ];
  for (const [stage, prompt] of verifyingStages) {
    assert.ok(!prompt.includes(rule), `${stage} prompt should not carry the series context rule`);
  }
});

test('series context rule keeps the series title a hint, not a confirmed fact (#1109)', () => {
  // capsule이 시리즈에 대해 싣는 것은 name과 revision 두 값뿐이다. "기사 범위는 시리즈 전체"라고
  // 지시하면 제목 한 줄만 근거로 시리즈 전체를 서술하게 되므로, 확인된 범위는 조각으로 둔다.
  const rule = seriesContextPrompt();
  assert.match(rule, /source-backed fact로 제시하지 마세요/);
  assert.match(rule, /확인된 범위는/);
  assert.doesNotMatch(rule, /기사가 다루는 범위는[^\n]*series 전체입니다/);
});

// 옵션 분기마다 조립 결과를 만든다. 한 조합만 보면 publishMode나 locked 여부로 조립을 갈랐을 때 검사한
// 조합만 통과하고 나머지 실행에서는 규칙이 빠진다(위 series context 테스트와 같은 이유).
function everyEditorPrompt() {
  const prompts = [];
  for (const publishMode of ['NORMAL', 'DEEP', 'CONTEXT', 'QUIET']) {
    for (const hasLockedSections of [false, true]) {
      for (const hasCatchUpCoverage of [false, true]) {
        prompts.push([
          `editor (${publishMode}, locked=${hasLockedSections}, catchUp=${hasCatchUpCoverage})`,
          editorSystemPrompt({ publishMode, hasLockedSections, hasCatchUpCoverage })
        ]);
      }
    }
  }
  return prompts;
}

test('truncated source rule reaches every stage that writes article text (#1226)', () => {
  // capsule에 summary_truncated를 실어도 그것을 읽는 방법이 없으면 60여 필드 중 하나로 조용히 얹힐
  // 뿐이다. 잘린 요약의 뒤쪽 결론("철저한 조사 완료", "정렬 테스트 통과")을 추론해 쓴 본문이 첫
  // 발행과 재발행 모두에 나갔으므로(2026-09-28호), 조립된 프롬프트 문자열에 규칙이 있는지 잠근다.
  const rule = truncatedSourceWritingPrompt();
  const writingStages = [
    ['editorial plan', editorialPlanSystemPrompt()],
    ['reporter', reporterSystemPrompt()],
    ['reporter (locked)', reporterSystemPrompt({ hasLockedSections: true })],
    ['editor repair', editorRepairPatchSystemPrompt()],
    ['completion', editorCompletionSystemPrompt({ missingArticleCount: 1 })],
    ['completion (many)', editorCompletionSystemPrompt({ missingArticleCount: 3 })],
    ...everyEditorPrompt()
  ];
  for (const [stage, prompt] of writingStages) {
    assert.ok(prompt.includes(rule), `${stage} prompt should carry the truncated source writing rule`);
  }
});

test('truncated source rule reaches every fact-check stage so verification does not share the blind spot (#1226)', () => {
  // 사실 검증이 작성 단계와 같은 잘린 근거와 비교해 모순을 못 찾고 PASS했다. fact-check 호출은 세
  // 곳(최초, repair 뒤, completion 뒤)이고 마지막 것이 발행 판정에 쓰이므로 셋 모두에 넣는다.
  const rule = truncatedSourceFactCheckPrompt();
  const verifyingStages = [
    ['fact check', factCheckSystemPrompt()],
    ['fact check repair', factCheckRepairSystemPrompt()],
    ['fact check completion', factCheckCompletionSystemPrompt()]
  ];
  for (const [stage, prompt] of verifyingStages) {
    assert.ok(prompt.includes(rule), `${stage} prompt should carry the truncated source fact-check rule`);
  }
});

test('truncated source writing and fact-check rules stay on their own side (#1226)', () => {
  // fact-checker에 작성 지시("이렇게 쓰세요")를 넣으면 must_fix 판정이 흔들리고, 작성 단계에 검증 지시
  // ("must_fix[]에 넣으세요")를 넣으면 존재하지 않는 출력 필드를 지시하게 된다.
  const writing = truncatedSourceWritingPrompt();
  const verifying = truncatedSourceFactCheckPrompt();
  assert.notEqual(writing, verifying);
  for (const [stage, prompt] of [
    ['editorial plan', editorialPlanSystemPrompt()],
    ['reporter', reporterSystemPrompt()],
    ['editor repair', editorRepairPatchSystemPrompt()],
    ['completion', editorCompletionSystemPrompt({ missingArticleCount: 1 })],
    ...everyEditorPrompt()
  ]) {
    assert.ok(!prompt.includes(verifying), `${stage} prompt should not carry the fact-check rule`);
  }
  for (const [stage, prompt] of [
    ['fact check', factCheckSystemPrompt()],
    ['fact check repair', factCheckRepairSystemPrompt()],
    ['fact check completion', factCheckCompletionSystemPrompt()]
  ]) {
    assert.ok(!prompt.includes(writing), `${stage} prompt should not carry the writing rule`);
  }
});

test('truncated source rules tell the flag and the ellipsis suffix apart and stay honest (#1226)', () => {
  for (const rule of [truncatedSourceWritingPrompt(), truncatedSourceFactCheckPrompt()]) {
    // 표시 필드 두 곳(capsule, 근거 항목)과 `...` 끝 표시를 모두 설명한다.
    assert.match(rule, /summary_truncated=true/);
    assert.match(rule, /allowed_claim_evidence\[\] 항목/);
    assert.match(rule, /`\.\.\.`로 끝나면/);
    // `...`는 원문이 실제로 그렇게 끝난 경우도 부정할 수 없으므로 어느 쪽인지 단정하지 않는다.
    assert.match(rule, /원문이 실제로 `\.\.\.`로 끝난 것일 수도/);
    assert.doesNotMatch(rule, /원문에 `\.\.\.`가 있었다는 뜻이 아닙니다/);
    // 잘림 표시에는 끝 표시가 없다는 점(그래서 표시 필드가 필요하다)과 뒤쪽을 알 수 없다는 점.
    assert.match(rule, /끝 표시가 붙지 않으므로/);
    assert.match(rule, /잘린 뒤쪽 내용을 알 수 없다/);
    // 결론어 예시가 있어야 모델이 "완료·확인·입증·통과"를 잘린 뒤쪽의 결론으로 알아본다.
    assert.match(rule, /완료/);
    assert.match(rule, /입증/);
    assert.match(rule, /통과/);
  }
  // 작성 단계: 확인 가능한 것(잘리기 전 내용, 다른 근거)과 불가능한 것(잘린 뒤쪽)을 구분하고,
  // 수집 내부 사정을 독자 본문에 쓰지 않게 한다.
  const writing = truncatedSourceWritingPrompt();
  assert.match(writing, /잘리기 전까지 실제로 적힌 내용만 확인된 사실로 쓰세요/);
  assert.match(writing, /추론하지 마세요/);
  assert.match(writing, /다른 근거\(source_extraction, seed_evidence/);
  assert.match(writing, /독자용 본문에 쓰지 마세요/);
  // 검증 단계: 뒷받침한다고 판정하지 않되, 잘림만으로 문제 삼거나 뒷부분이 반대라고 추측하지도 않는다.
  const verifying = truncatedSourceFactCheckPrompt();
  assert.match(verifying, /원문이 뒷받침한다고 판정하지 마세요/);
  assert.match(verifying, /must_fix\[\]에 넣으세요/);
  // repair·completion fact-check는 바로 앞 문장이 must_fix[]를 "직접 반증하는 오류, 누락·위조된 출처,
  // 명시된 정책 위반 전용"으로 한정한다. 새 항목이 그 한정과 부딪히지 않고 더해지는 것임을 밝힌다.
  assert.match(verifying, /앞서 정한 must_fix\[\] 기준에 더하는 항목/);
  assert.match(verifying, /잘렸다는 사실만으로 기사를 문제 삼지 마세요/);
  assert.match(verifying, /확인할 수 없다는 것과 모순된다는 것은 다릅니다/);
});


test('reader-facing explanations persist through writing, repair, completion and review stages', () => {
  for (const prompt of [editorSystemPrompt(), editorRepairPatchSystemPrompt(), editorCompletionSystemPrompt()]) {
    assert.match(prompt, /첫 화면 설명 기준/);
    assert.match(prompt, /홈페이지가 이 필드를 직접 사용/);
    assert.match(prompt, /지원 조건·예외·제안 상태를 없애지/);
  }
  for (const prompt of [publicArticleJudgePrompt(), factCheckSystemPrompt(), factCheckRepairSystemPrompt(), factCheckCompletionSystemPrompt()]) {
    assert.match(prompt, /첫 화면 가독성 검토/);
    assert.match(prompt, /문체만으로 사실 오류를 만들지/);
  }
});
