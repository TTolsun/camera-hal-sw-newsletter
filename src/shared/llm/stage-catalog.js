'use strict';

// LLM stage catalog (#981).
//
// stage 정체성을 사람이 읽는 자유 문자열 대신 정적 정의(definition)로 소유한다. 예전에는
// "editor completion attempt 1/3" 같은 label을 model-policy, provider의 temperature/thinking,
// status tracker, judge artifact scope가 각자 정규식으로 다시 해석했고, 분기 순서가 달라
// 같은 호출이 축마다 다른 답을 받았다(#980이 그 현행 결과를 표로 고정해 두었다).
//
// 두 개념을 분리한다.
//
// - definition: 정적 정의. id, model group, sampling profile, status role.
// - run: 실행 인스턴스. quality attempt, 부모 run, 사람이 읽는 label.
//
// run은 논리적 LLM 호출 하나당 한 번 만들고, 진단·아티팩트 조회까지 같은 객체를 재사용한다.
//
// sampling은 provider별 config field 이름(geminiTemperatureJudge 같은)이 아니라 의미 기반
// profile을 쓴다. shared catalog가 특정 provider의 config 모양에 묶이면 안 되고, provider가
// profile을 자기 field로 변환해야 stage 예외 분기가 provider에 남지 않는다.
//
// 이 파일은 #980이 고정한 routing에서 출발했고, #979에서 항목별로 의도를 정했다. 축이 서로
// 다른 조합(예: editorial-plan은 전용 model group에 judge sampling, status role은 editor)은
// 결정된 의도이며 각 definition 주석에 이유를 적는다.

const { LLM_STAGE_GROUPS, assertLlmStageGroup } = require('./model-policy');

// temperature profile 어휘. provider가 자기 config field로 변환한다.
const TEMPERATURE_PROFILES = Object.freeze({
  DEFAULT: 'default',
  SOURCE_DISCOVERY: 'sourceDiscovery',
  REPORTER: 'reporter',
  EDITOR: 'editor',
  FACTCHECK: 'factcheck',
  REPAIR: 'repair',
  JUDGE: 'judge'
});

// thinking profile 어휘. DISABLED는 "이 stage는 thinking을 쓰지 않는다"는 명시적 선언이다.
// 누락이나 null과 구분하기 위해 값으로 둔다.
const THINKING_PROFILES = Object.freeze({
  DISABLED: 'disabled',
  REPORTER: 'reporter',
  EDITOR: 'editor',
  FACTCHECK: 'factcheck',
  REPAIR: 'repair',
  JUDGE: 'judge'
});

const TEMPERATURE_PROFILE_VALUES = Object.freeze(Object.values(TEMPERATURE_PROFILES));
const THINKING_PROFILE_VALUES = Object.freeze(Object.values(THINKING_PROFILES));

// label 종류. 현행 label을 byte 단위로 재현하기 위한 최소 구분이다.
// - ATTEMPT: `<prefix> attempt <qualityAttempt>/<totalAttempts>`
// - STATIC:  고정 문자열. quality attempt 루프 밖에서 실행되는 stage.
// - DERIVED: `<부모 label> <suffix>`
const LABEL_KINDS = Object.freeze({
  ATTEMPT: 'attempt',
  STATIC: 'static',
  DERIVED: 'derived'
});

function assertTemperatureProfile(profile) {
  if (!TEMPERATURE_PROFILE_VALUES.includes(profile)) {
    throw new Error(`unknown_temperature_profile: ${String(profile)}`);
  }
  return profile;
}

function assertThinkingProfile(profile) {
  if (!THINKING_PROFILE_VALUES.includes(profile)) {
    throw new Error(`unknown_thinking_profile: ${String(profile)}`);
  }
  return profile;
}

function defineStage(spec) {
  assertLlmStageGroup(spec.modelGroup);
  assertTemperatureProfile(spec.sampling.temperatureProfile);
  assertThinkingProfile(spec.sampling.thinkingProfile);
  if (!spec.id) throw new Error('stage definition requires an id');
  if (!spec.statusRole) throw new Error(`stage definition requires a statusRole: ${spec.id}`);
  if (spec.label.kind === LABEL_KINDS.DERIVED && !spec.label.parentId) {
    throw new Error(`derived stage definition requires a parentId: ${spec.id}`);
  }
  return Object.freeze({
    id: spec.id,
    modelGroup: spec.modelGroup,
    sampling: Object.freeze({ ...spec.sampling }),
    statusRole: spec.statusRole,
    label: Object.freeze({ ...spec.label })
  });
}

// 판정 계열 stage는 부모별로 정의가 따로 있다. 키가 겹치는 문제만이 아니라, 부모에 따라
// artifact scope가 실제로 달라 정책 단위 자체가 다르기 때문이다. status role은 부모와
// 무관하게 같다(#979 4·8번). 부모가 셋인
// 이유는 orchestrator-repair-completion.js가 editorStage 자리에 repair stage(:313)와
// completion stage(:480)를 넣어 판정을 돌리기 때문이다.
const JUDGE_FAMILY = [
  {
    parent: { id: 'editor', key: 'EDITOR' },
    semanticRepairStatusRole: 'repair',
    judgeStatusRole: 'judge',
    judgeRepairStatusRole: 'repair'
  },
  {
    parent: { id: 'editor.repair', key: 'EDITOR_REPAIR' },
    semanticRepairStatusRole: 'repair',
    // 판정은 부모와 무관하게 judge다. 예전에는 부모 label의 repair를 tracker가 먼저 잡아
    // repair로 기록됐다(#979 4·8번).
    judgeStatusRole: 'judge',
    judgeRepairStatusRole: 'repair'
  },
  {
    parent: { id: 'editor.completion', key: 'EDITOR_COMPLETION' },
    semanticRepairStatusRole: 'repair',
    judgeStatusRole: 'judge',
    judgeRepairStatusRole: 'repair'
  }
];

const BASE_STAGES = {
  TRANSLATE: defineStage({
    id: 'translate',
    modelGroup: LLM_STAGE_GROUPS.TRANSLATE,
    sampling: {
      temperatureProfile: TEMPERATURE_PROFILES.FACTCHECK,
      thinkingProfile: THINKING_PROFILES.DISABLED
    },
    statusRole: 'translate',
    label: { kind: LABEL_KINDS.ATTEMPT, prefix: 'translate' }
  }),
  REPORTER: defineStage({
    id: 'reporter',
    modelGroup: LLM_STAGE_GROUPS.REPORTER,
    sampling: {
      temperatureProfile: TEMPERATURE_PROFILES.REPORTER,
      thinkingProfile: THINKING_PROFILES.REPORTER
    },
    statusRole: 'reporter',
    label: { kind: LABEL_KINDS.ATTEMPT, prefix: 'reporter' }
  }),
  EDITOR: defineStage({
    id: 'editor',
    modelGroup: LLM_STAGE_GROUPS.EDITOR,
    sampling: {
      temperatureProfile: TEMPERATURE_PROFILES.EDITOR,
      thinkingProfile: THINKING_PROFILES.EDITOR
    },
    statusRole: 'editor',
    label: { kind: LABEL_KINDS.ATTEMPT, prefix: 'editor' }
  }),
  FACT_CHECKER: defineStage({
    id: 'fact_checker',
    modelGroup: LLM_STAGE_GROUPS.FACTCHECK,
    sampling: {
      temperatureProfile: TEMPERATURE_PROFILES.FACTCHECK,
      thinkingProfile: THINKING_PROFILES.FACTCHECK
    },
    statusRole: 'factcheck',
    label: { kind: LABEL_KINDS.ATTEMPT, prefix: 'fact-checker' }
  }),
  ARTICLE_SOURCE_REVIEW: defineStage({
    id: 'article_source_review',
    // Keep source review on the same configurable model as other fact checks.
    modelGroup: LLM_STAGE_GROUPS.FACTCHECK,
    sampling: {
      temperatureProfile: TEMPERATURE_PROFILES.FACTCHECK,
      thinkingProfile: THINKING_PROFILES.FACTCHECK
    },
    statusRole: 'factcheck',
    label: { kind: LABEL_KINDS.ATTEMPT, prefix: 'article-source-review' }
  }),
  ARTICLE_SOURCE_READBACK: defineStage({
    id: 'article_source_readback',
    modelGroup: LLM_STAGE_GROUPS.FACTCHECK,
    sampling: {
      temperatureProfile: TEMPERATURE_PROFILES.FACTCHECK,
      thinkingProfile: THINKING_PROFILES.FACTCHECK
    },
    statusRole: 'factcheck',
    label: { kind: LABEL_KINDS.ATTEMPT, prefix: 'article-source-readback' }
  }),
  ARTICLE_SOURCE_ANCHORS: defineStage({
    id: 'article_source_anchors',
    modelGroup: LLM_STAGE_GROUPS.FACTCHECK,
    sampling: {
      temperatureProfile: TEMPERATURE_PROFILES.FACTCHECK,
      thinkingProfile: THINKING_PROFILES.FACTCHECK
    },
    statusRole: 'factcheck',
    label: { kind: LABEL_KINDS.ATTEMPT, prefix: 'article-source-anchors' }
  }),
  BACKGROUND_CONTEXT: defineStage({
    // 기사마다 짧은 배경 문단을 붙이는 보조 stage라 reporter model에 default temperature,
    // thinking 없음으로 비용을 아낀다. 의도된 설정이다(#979 2번).
    id: 'background_context',
    modelGroup: LLM_STAGE_GROUPS.REPORTER,
    sampling: {
      temperatureProfile: TEMPERATURE_PROFILES.DEFAULT,
      thinkingProfile: THINKING_PROFILES.DISABLED
    },
    statusRole: 'background-context',
    label: { kind: LABEL_KINDS.ATTEMPT, prefix: 'background-context' }
  }),
  EDITORIAL_PLAN: defineStage({
    // 분류·판단 stage라 전용 model group에 judge sampling을 쓴다. status role은 editor로 두어
    // 실행 요약 다이어그램에서 편집 단계로 묶는다. 의도된 설정이다(#979 3번).
    id: 'editorial_plan',
    modelGroup: LLM_STAGE_GROUPS.EDITORIAL_PLAN,
    sampling: {
      temperatureProfile: TEMPERATURE_PROFILES.JUDGE,
      thinkingProfile: THINKING_PROFILES.JUDGE
    },
    statusRole: 'editor',
    label: { kind: LABEL_KINDS.ATTEMPT, prefix: 'editorial-plan' }
  }),
  EDITOR_REPAIR: defineStage({
    id: 'editor.repair',
    modelGroup: LLM_STAGE_GROUPS.REPAIR,
    sampling: {
      temperatureProfile: TEMPERATURE_PROFILES.REPAIR,
      thinkingProfile: THINKING_PROFILES.REPAIR
    },
    statusRole: 'repair',
    label: { kind: LABEL_KINDS.ATTEMPT, prefix: 'editor repair' }
  }),
  FACT_CHECKER_REPAIR: defineStage({
    // model group은 factcheck인데 status role은 repair로 갈린다.
    id: 'fact_checker.repair',
    modelGroup: LLM_STAGE_GROUPS.FACTCHECK,
    sampling: {
      temperatureProfile: TEMPERATURE_PROFILES.FACTCHECK,
      thinkingProfile: THINKING_PROFILES.FACTCHECK
    },
    statusRole: 'repair',
    label: { kind: LABEL_KINDS.ATTEMPT, prefix: 'fact-checker repair' }
  }),
  EDITOR_COMPLETION: defineStage({
    // 빠진 기사를 새로 쓰는 단계라 model group과 sampling 모두 editor를 쓴다. 예전에는 model
    // group만 repair였다(#979 1번).
    id: 'editor.completion',
    modelGroup: LLM_STAGE_GROUPS.EDITOR,
    sampling: {
      temperatureProfile: TEMPERATURE_PROFILES.EDITOR,
      thinkingProfile: THINKING_PROFILES.EDITOR
    },
    statusRole: 'editor',
    label: { kind: LABEL_KINDS.ATTEMPT, prefix: 'editor completion' }
  }),
  FACT_CHECKER_COMPLETION: defineStage({
    id: 'fact_checker.completion',
    modelGroup: LLM_STAGE_GROUPS.FACTCHECK,
    sampling: {
      temperatureProfile: TEMPERATURE_PROFILES.FACTCHECK,
      thinkingProfile: THINKING_PROFILES.FACTCHECK
    },
    statusRole: 'factcheck',
    label: { kind: LABEL_KINDS.ATTEMPT, prefix: 'fact-checker completion' }
  }),
  WEEKLY_MERGE: defineStage({
    // 같은 주 중복 기사를 append/merge/reject로 판정하는 소형 stage다. 모델은 reporter group을
    // 쓰고, 판정이 흔들리지 않게 temperature는 judge profile로 낮춘다(#979 5번). 호출부가 넘기던
    // temperature 0은 provider가 읽지 않아 실제로는 default로 돌았다.
    id: 'weekly_merge',
    modelGroup: LLM_STAGE_GROUPS.REPORTER,
    sampling: {
      temperatureProfile: TEMPERATURE_PROFILES.JUDGE,
      thinkingProfile: THINKING_PROFILES.DISABLED
    },
    // stage 전용 role이다. 다이어그램 노드가 아니라 기록에만 남는다(#979 7번).
    statusRole: 'weekly-merge',
    label: { kind: LABEL_KINDS.STATIC, text: 'weekly-merge' }
  }),
  INTRO_LETTER: defineStage({
    // 주간 에디터 레터 생성(T10, #853). finalize 부속의 소형 stage라 reporter model group +
    // default temperature + thinking 없음으로 둔다.
    id: 'intro_letter',
    modelGroup: LLM_STAGE_GROUPS.REPORTER,
    sampling: {
      temperatureProfile: TEMPERATURE_PROFILES.DEFAULT,
      thinkingProfile: THINKING_PROFILES.DISABLED
    },
    statusRole: 'intro-letter',
    label: { kind: LABEL_KINDS.STATIC, text: 'intro-letter' }
  }),
  INTRO_LETTER_REVIEW: defineStage({
    // 생성된 에디터 레터의 문장마다 공개 기사 근거를 판정하는 사실 확인 stage(#1276 후속).
    // 판정 stage라 fact-checker와 같은 model group·sampling을 쓴다. 기록은 intro-letter와 같은 role이다.
    id: 'intro_letter_review',
    modelGroup: LLM_STAGE_GROUPS.FACTCHECK,
    sampling: {
      temperatureProfile: TEMPERATURE_PROFILES.FACTCHECK,
      thinkingProfile: THINKING_PROFILES.FACTCHECK
    },
    statusRole: 'intro-letter',
    label: { kind: LABEL_KINDS.STATIC, text: 'intro-letter-review' }
  }),
  POST_GENERATION_QUALITY_JUDGE: defineStage({
    id: 'post_generation_quality_judge',
    modelGroup: LLM_STAGE_GROUPS.JUDGE,
    sampling: {
      temperatureProfile: TEMPERATURE_PROFILES.JUDGE,
      thinkingProfile: THINKING_PROFILES.JUDGE
    },
    statusRole: 'judge',
    label: { kind: LABEL_KINDS.STATIC, text: 'post-generation public quality judge' }
  }),
  CANDIDATE_TRIAGE: defineStage({
    // 수집 후보 1차 선별(#1258). 키워드 점수 전역 상한 대신 후보 목록 전체를 한 번에 판단한다.
    // 분류·판단 stage라 editorial-plan과 같은 model group(gemini-2.5-flash)을 쓰고, 목록이 길어
    // thinking은 끈다.
    id: 'candidate_triage',
    modelGroup: LLM_STAGE_GROUPS.EDITORIAL_PLAN,
    sampling: {
      temperatureProfile: TEMPERATURE_PROFILES.JUDGE,
      thinkingProfile: THINKING_PROFILES.DISABLED
    },
    statusRole: 'candidate-triage',
    label: { kind: LABEL_KINDS.STATIC, text: 'candidate-triage' }
  }),
  SOURCE_DISCOVERY: defineStage({
    // status role은 다른 stage 전용 role(background-context, candidate-triage)과 같은 kebab-case
    // 어휘를 쓴다. 예전 값 'sourcediscovery'는 label을 소문자로 바꾼 fallthrough였다(#979 6번).
    id: 'source_discovery',
    modelGroup: LLM_STAGE_GROUPS.SOURCE_DISCOVERY,
    sampling: {
      temperatureProfile: TEMPERATURE_PROFILES.SOURCE_DISCOVERY,
      thinkingProfile: THINKING_PROFILES.DISABLED
    },
    statusRole: 'source-discovery',
    label: { kind: LABEL_KINDS.STATIC, text: 'sourceDiscovery' }
  })
};

const JUDGE_STAGES = {};
JUDGE_FAMILY.forEach((family) => {
  JUDGE_STAGES[`${family.parent.key}_SEMANTIC_REPAIR`] = defineStage({
    id: `${family.parent.id}.semantic_repair`,
    modelGroup: LLM_STAGE_GROUPS.REPAIR,
    sampling: {
      temperatureProfile: TEMPERATURE_PROFILES.REPAIR,
      thinkingProfile: THINKING_PROFILES.REPAIR
    },
    statusRole: family.semanticRepairStatusRole,
    label: { kind: LABEL_KINDS.DERIVED, parentId: family.parent.id, suffix: 'semantic repair' }
  });
  JUDGE_STAGES[`${family.parent.key}_PUBLIC_ARTICLE_JUDGE`] = defineStage({
    id: `${family.parent.id}.public_article_judge`,
    modelGroup: LLM_STAGE_GROUPS.JUDGE,
    sampling: {
      temperatureProfile: TEMPERATURE_PROFILES.JUDGE,
      thinkingProfile: THINKING_PROFILES.JUDGE
    },
    statusRole: family.judgeStatusRole,
    label: { kind: LABEL_KINDS.DERIVED, parentId: family.parent.id, suffix: 'public article judge' }
  });
  JUDGE_STAGES[`${family.parent.key}_PUBLIC_ARTICLE_JUDGE_REPAIR`] = defineStage({
    id: `${family.parent.id}.public_article_judge_repair`,
    modelGroup: LLM_STAGE_GROUPS.JUDGE,
    sampling: {
      temperatureProfile: TEMPERATURE_PROFILES.JUDGE,
      thinkingProfile: THINKING_PROFILES.JUDGE
    },
    statusRole: family.judgeRepairStatusRole,
    label: { kind: LABEL_KINDS.DERIVED, parentId: family.parent.id, suffix: 'public article judge repair' }
  });
});

const LLM_STAGES = Object.freeze({ ...BASE_STAGES, ...JUDGE_STAGES });

const DEFINITIONS_BY_ID = new Map(
  Object.values(LLM_STAGES).map(definition => [definition.id, definition])
);

function stageDefinitionById(id) {
  return DEFINITIONS_BY_ID.get(id) || null;
}

function formatStageLabel(definition, { qualityAttempt, totalAttempts, parentRun }) {
  if (definition.label.kind === LABEL_KINDS.STATIC) {
    return definition.label.text;
  }
  if (definition.label.kind === LABEL_KINDS.DERIVED) {
    return `${parentRun.label} ${definition.label.suffix}`;
  }
  return `${definition.label.prefix} attempt ${qualityAttempt}/${totalAttempts}`;
}

/**
 * 논리적 LLM 호출 하나를 나타내는 run을 만든다. 호출 직전에 그 stage를 실제로 실행하는
 * 모듈이 만들고, 이후 진단·아티팩트 조회까지 같은 객체를 재사용한다.
 *
 * qualityAttempt는 발행 파이프라인의 품질 재시도 회차다. provider가 내부에서 도는 재시도
 * (retry)와 다르기 때문에 attempt라고 부르지 않는다.
 */
function stageRun(definition, { qualityAttempt = 0, totalAttempts = 0, parentRun = null } = {}) {
  if (!definition || !DEFINITIONS_BY_ID.has(definition.id)) {
    throw new Error(`unknown_stage_definition: ${String(definition && definition.id)}`);
  }
  if (definition.label.kind === LABEL_KINDS.DERIVED) {
    if (!parentRun) {
      throw new Error(`derived stage run requires a parentRun: ${definition.id}`);
    }
    if (parentRun.definition.id !== definition.label.parentId) {
      throw new Error(
        `derived stage run parent mismatch: ${definition.id} expects ${definition.label.parentId}, got ${parentRun.definition.id}`
      );
    }
  }

  const effectiveQualityAttempt = definition.label.kind === LABEL_KINDS.DERIVED
    ? parentRun.qualityAttempt
    : Number(qualityAttempt) || 0;
  const effectiveTotalAttempts = definition.label.kind === LABEL_KINDS.DERIVED
    ? parentRun.totalAttempts
    : Number(totalAttempts) || 0;

  return Object.freeze({
    definition,
    qualityAttempt: effectiveQualityAttempt,
    totalAttempts: effectiveTotalAttempts,
    parentRunKey: parentRun ? stageRunKey(parentRun) : null,
    label: formatStageLabel(definition, {
      qualityAttempt: effectiveQualityAttempt,
      totalAttempts: effectiveTotalAttempts,
      parentRun
    })
  });
}

/**
 * 진단·비용 집계의 canonical key. 이 함수 하나만 key 형식을 안다.
 *
 * totalAttempts는 키에 넣지 않는다. 총 재시도 수가 바뀌면 같은 회차의 키가 달라지기
 * 때문이며, 예전 label(`editor attempt 1/2`)이 정확히 그 결함을 갖고 있었다.
 * 총 재시도 수는 label과 관측 metadata에만 남는다.
 */
function stageRunKey(run) {
  if (!run || !run.definition) throw new Error('stageRunKey requires a stage run');
  return `${run.definition.id}#${run.qualityAttempt}`;
}

// 판정 계열 파생 종류. 부모 run에서 파생 run을 얻을 때 쓴다.
const DERIVED_STAGE_KINDS = Object.freeze({
  SEMANTIC_REPAIR: 'semantic_repair',
  PUBLIC_ARTICLE_JUDGE: 'public_article_judge',
  PUBLIC_ARTICLE_JUDGE_REPAIR: 'public_article_judge_repair'
});

/**
 * 부모 run에서 파생 run을 만든다. 부모가 editor인지 editor repair인지 editor completion인지에
 * 따라 서로 다른 definition이 나온다 -- 부모마다 artifact scope가 다르기 때문이다.
 */
function derivedStageRun(parentRun, kind) {
  assertStageRun(parentRun);
  const definition = stageDefinitionById(`${parentRun.definition.id}.${kind}`);
  if (!definition) {
    throw new Error(`no_derived_stage: ${parentRun.definition.id}.${String(kind)}`);
  }
  return stageRun(definition, { parentRun });
}

function isStageRun(value) {
  return Boolean(value && value.definition && DEFINITIONS_BY_ID.has(value.definition.id));
}

/**
 * production boundary 방어. descriptor가 아닌 값(예전 자유 문자열 label)이 들어오면 던진다.
 * 호환 경로를 두지 않는 것이 이 리팩터링의 전제다.
 */
function assertStageRun(value) {
  if (!isStageRun(value)) {
    throw new Error(`expected a stage run from the catalog, got: ${String(value && value.label ? value.label : value)}`);
  }
  return value;
}

// 진단·비용 아티팩트가 쓰는 canonical key 형식의 표식(#982). 호환 목적이 아니라, 사람이
// 읽는 label을 키로 쓰던 과거 아티팩트와 새 아티팩트를 사람이 즉시 구분하기 위한 것이다.
const STAGE_KEY_FORMAT = 'canonical-v1';

/**
 * 진단 아티팩트 항목에 싣는 stage 정체성 블록.
 *
 * canonical key만으로는 label을 복원할 수 없다 -- label은 총 재시도 수를 담는데 key는 담지
 * 않기 때문이다. 그래서 label을 지우지 않고 별도 필드로 함께 남긴다. 키는 기계가 조회에
 * 쓰고, label은 사람이 읽는다.
 */
function stageRunIdentity(run) {
  assertStageRun(run);
  return {
    stage_key: stageRunKey(run),
    stage_id: run.definition.id,
    quality_attempt: run.qualityAttempt,
    label: run.label,
    parent_run_key: run.parentRunKey
  };
}

/**
 * boundary 방어의 definition 판. run이 아니라 정의 자체를 받는 조회 -- "이 stage가 이번
 * run에서 마지막으로 쓴 model이 무엇인가" -- 가 쓴다. 그 질문은 quality attempt를 특정하지
 * 않으므로 run key로는 답할 수 없다.
 */
function assertStageDefinition(definition) {
  if (!definition || stageDefinitionById(definition.id) !== definition) {
    throw new Error(`expected a stage definition from the catalog, got: ${String(definition && definition.id)}`);
  }
  return definition;
}

module.exports = {
  DERIVED_STAGE_KINDS,
  LABEL_KINDS,
  LLM_STAGES,
  STAGE_KEY_FORMAT,
  TEMPERATURE_PROFILES,
  THINKING_PROFILES,
  assertStageDefinition,
  assertStageRun,
  derivedStageRun,
  isStageRun,
  stageDefinitionById,
  stageRun,
  stageRunIdentity,
  stageRunKey
};
