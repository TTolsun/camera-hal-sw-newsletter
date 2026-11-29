const assert = require('node:assert/strict');
const test = require('node:test');

const { LLM_STAGES, stageRun } = require('../../../shared/llm/stage-catalog');

const {
  repairEditorSemanticWithLlm,
  validatePublicArticleJudgeOrRepair
} = require('../../publish/orchestrator-public-article-judge');
const { BODY_MARKDOWN_ACTIVE_CHARACTERS } = require('../../reporter/public-body-markdown');
const { storyV2Editor } = require('../../../shared/test/helpers/editor-builders');
const { validateEditor } = require('../../publish/orchestrator-editor-validation');

// 추출 전 main()의 editor public-article judge / semantic repair 흐름을 입력→출력으로 고정한다.
// 모듈의 책임은 orchestration(judge → 차단 시 repair → 재judge → status 기록)이며,
// callLlmJson/recordEditorSemanticStatus/validateEditor는 deps로 주입한다. judge 보고서
// 정규화/차단 판정 로직 자체는 orchestrator-judge-helpers 테스트가 따로 검증한다.

function editorWithOneSection() {
  return { date: '2026-05-08', sections: [{ headline: 'h1' }] };
}

function cleanJudgeReport() {
  return {
    overall_pass: true,
    sections: [{
      section_index: 1,
      public_article_pass: true,
      reader_checkpoints_pass: true,
      source_boundary_pass: true,
      public_prose_pass: true,
      issues: []
    }]
  };
}

function blockingJudgeReport() {
  return {
    overall_pass: false,
    sections: [{
      section_index: 1,
      public_article_pass: false,
      reader_checkpoints_pass: true,
      source_boundary_pass: true,
      public_prose_pass: true,
      issues: []
    }]
  };
}

const baseArgs = {
  date: '2026-05-08',
  reporter: { candidates: [] },
  attempt: 1,
  editorStage: stageRun(LLM_STAGES.EDITOR, { qualityAttempt: 1, totalAttempts: 3 }),
  commonContext: '',
  lockedContext: '',
  newsroomDir: null
};

test('judge가 통과하면 editor를 그대로 반환하고 judge 결과를 기록한다', async () => {
  const editor = editorWithOneSection();
  const calls = [];
  const recorded = [];
  const deps = {
    callLlmJson: async (stage) => { calls.push(stage); return cleanJudgeReport(); },
    recordEditorSemanticStatus: (status) => recorded.push(status),
    validateEditor: (value) => value
  };

  const result = await validatePublicArticleJudgeOrRepair({ ...baseArgs, editor }, deps);

  assert.equal(result, editor);
  assert.equal(calls.length, 1);
  assert.match(calls[0].label, /public article judge$/);
  assert.equal(recorded.length, 1);
  assert.ok(recorded[0].editor_public_article_judge);
});

test('judge가 차단되면 repair를 시도하고, repair 검증 실패 시 repairSucceeded=false로 기록 후 throw한다', async () => {
  const editor = editorWithOneSection();
  const calls = [];
  const recorded = [];
  const deps = {
    callLlmJson: async (stage) => { calls.push(stage); return blockingJudgeReport(); },
    recordEditorSemanticStatus: (status) => recorded.push(status),
    validateEditor: () => { throw new Error('repaired editor invalid'); }
  };

  await assert.rejects(
    () => validatePublicArticleJudgeOrRepair({ ...baseArgs, editor }, deps),
    /repair failed|repaired editor invalid/i
  );

  // 초기 judge + repair LLM 호출 두 번
  assert.equal(calls.length, 2);
  assert.match(calls[0].label, /public article judge$/);
  assert.match(calls[1].label, /semantic repair$/);
  // 마지막 기록은 repair 시도/실패 상태
  const last = recorded[recorded.length - 1];
  assert.equal(last.repairAttempted, true);
  assert.equal(last.repairSucceeded, false);
});

// --- #725 desk-review advisory 흐름 ---

function deskAdvisoryReport() {
  return {
    overall_pass: true,
    sections: [{
      section_index: 1,
      public_article_pass: true,
      reader_checkpoints_pass: true,
      source_boundary_pass: true,
      public_prose_pass: true,
      issues: [{
        section_index: 1,
        field: 'desk_target_explanation',
        severity: 'P3',
        reason: 'target technology not explained'
      }]
    }]
  };
}

// stage로 분기하는 스텁: semantic repair는 repairOutput을, 그 외(judge/re-judge)는 judgeReports를
// 순서대로 반환한다(re-judge stage는 ".. public article judge repair"라 semantic repair와 구분된다).
function stagedDeps({ judgeReports, repairOutput, recorded, calls }) {
  let judgeCall = 0;
  return {
    callLlmJson: async (stage) => {
      calls.push(stage);
      if (/semantic repair$/.test(stage.label)) return repairOutput;
      const report = judgeReports[Math.min(judgeCall, judgeReports.length - 1)];
      judgeCall += 1;
      return report;
    },
    recordEditorSemanticStatus: (status) => recorded.push(status),
    validateEditor: (value) => value
  };
}

test('judge repair cannot replace fact and prose spellings together to erase notation evidence', async () => {
  const editor = storyV2Editor();
  editor.sections[0].confirmed_facts = ['Mali-C55 ISP를 지원합니다.'];
  editor.sections[0].public_article.lead = 'Mali-C55 ISP를 검증합니다.';
  const repaired = JSON.parse(JSON.stringify(editor));
  repaired.sections[0].confirmed_facts = ['Mali C55 ISP를 지원합니다.'];
  repaired.sections[0].public_article.lead = 'Mali C55 ISP를 검증합니다.';
  const report = blockingJudgeReport();
  report.sections = editor.sections.map((_, index) => ({ ...report.sections[0], section_index: index + 1 }));
  const calls = [];
  const recorded = [];
  const deps = { ...stagedDeps({ judgeReports: [report], repairOutput: repaired, recorded, calls }), validateEditor };
  await assert.rejects(validatePublicArticleJudgeOrRepair({ ...baseArgs, editor }, deps),
    error => error.field === 'sections.identifier_notation');
  assert.equal(calls.length, 2);
  assert.equal(recorded.at(-1).repairSucceeded, false);
});

test('desk-only advisory가 repair를 트리거하고, repair가 해소하면 repaired editor를 반환한다', async () => {
  const editor = editorWithOneSection();
  const calls = [];
  const recorded = [];
  const deps = stagedDeps({
    judgeReports: [deskAdvisoryReport(), cleanJudgeReport()],
    repairOutput: editorWithOneSection(),
    recorded,
    calls
  });

  const result = await validatePublicArticleJudgeOrRepair({ ...baseArgs, editor }, deps);

  assert.deepEqual(result, editorWithOneSection());
  assert.equal(calls.length, 3);
  assert.match(calls[0].label, /public article judge$/);
  assert.match(calls[1].label, /semantic repair$/);
  assert.match(calls[2].label, /public article judge repair$/);
  const last = recorded[recorded.length - 1];
  assert.equal(last.repairAttempted, true);
  assert.equal(last.repairSucceeded, true);
});

test('repair 후에도 desk advisory가 남으면 throw하지 않고 editor를 반환하며 advisory를 기록한다', async () => {
  const editor = editorWithOneSection();
  const calls = [];
  const recorded = [];
  const deps = stagedDeps({
    judgeReports: [deskAdvisoryReport(), deskAdvisoryReport()],
    repairOutput: editorWithOneSection(),
    recorded,
    calls
  });

  const result = await validatePublicArticleJudgeOrRepair({ ...baseArgs, editor }, deps);

  assert.ok(result); // 발행 진행(차단 없음)
  const last = recorded[recorded.length - 1];
  assert.ok(last.editor_desk_advisory);
  assert.equal(last.editor_desk_advisory.length, 1);
  assert.equal(last.editor_desk_advisory[0].field, 'desk_target_explanation');
});

test('desk-only 트리거에서 repair가 실패해도 발행을 막지 않고 원본 editor를 반환한다', async () => {
  const editor = editorWithOneSection();
  const calls = [];
  const recorded = [];
  const deps = {
    callLlmJson: async (stage) => {
      calls.push(stage);
      if (/semantic repair$/.test(stage.label)) return editorWithOneSection();
      return deskAdvisoryReport();
    },
    recordEditorSemanticStatus: (status) => recorded.push(status),
    validateEditor: () => { throw new Error('repaired editor invalid'); }
  };

  const result = await validatePublicArticleJudgeOrRepair({ ...baseArgs, editor }, deps);

  assert.equal(result, editor); // 원본 발행
  const last = recorded[recorded.length - 1];
  assert.equal(last.repairAttempted, true);
  assert.equal(last.repairSucceeded, false);
  assert.ok(last.editor_desk_advisory);
});

test('repair 프롬프트에 desk 교정 지침이 포함된다', async () => {
  const editor = editorWithOneSection();
  const prompts = [];
  let judgeCall = 0;
  const deps = {
    callLlmJson: async (stage, prompt) => {
      prompts.push({ stage, prompt });
      if (/semantic repair$/.test(stage.label)) return editorWithOneSection();
      judgeCall += 1;
      return judgeCall === 1 ? deskAdvisoryReport() : cleanJudgeReport();
    },
    recordEditorSemanticStatus: () => {},
    validateEditor: (value) => value
  };

  await validatePublicArticleJudgeOrRepair({ ...baseArgs, editor }, deps);

  const repairPrompt = prompts.find(entry => /semantic repair$/.test(entry.stage.label));
  assert.ok(repairPrompt, 'semantic repair가 호출되어야 한다');
  assert.match(repairPrompt.prompt, /desk_target_explanation/);
});

test('semantic repair 프롬프트가 본문 lint가 거부하는 markdown 활성 문자를 모두 이름 붙인다', async () => {
  const editor = editorWithOneSection();
  const prompts = [];
  let judgeCall = 0;
  const deps = {
    callLlmJson: async (stage, prompt) => {
      prompts.push({ stage, prompt });
      if (/semantic repair$/.test(stage.label)) return editorWithOneSection();
      judgeCall += 1;
      return judgeCall === 1 ? deskAdvisoryReport() : cleanJudgeReport();
    },
    recordEditorSemanticStatus: () => {},
    validateEditor: (value) => value
  };

  await validatePublicArticleJudgeOrRepair({ ...baseArgs, editor }, deps);

  const repairPrompt = prompts.find(entry => /semantic repair$/.test(entry.stage.label));
  assert.ok(repairPrompt, 'semantic repair가 호출되어야 한다');
  for (const character of BODY_MARKDOWN_ACTIVE_CHARACTERS) {
    assert.ok(repairPrompt.prompt.includes(character), `markdown active character missing: ${character}`);
  }
});

test('semantic repair 프롬프트에 sections.hal_signal_capsule 수리 지침이 포함된다', async () => {
  const prompts = [];
  const deps = {
    callLlmJson: async (stage, prompt) => {
      prompts.push({ stage, prompt });
      return editorWithOneSection();
    }
  };

  await repairEditorSemanticWithLlm({
    date: '2026-05-08',
    editorStage: stageRun(LLM_STAGES.EDITOR, { qualityAttempt: 1, totalAttempts: 3 }),
    commonContext: '',
    lockedContext: '',
    reporter: { candidates: [] },
    articleCapsuleReport: null,
    invalidEditor: editorWithOneSection(),
    validationError: { field: 'sections.hal_signal_capsule' }
  }, deps);

  assert.equal(prompts.length, 1);
  // validationError JSON echo에도 sections.hal_signal_capsule이 등장하므로 지시문 고유 문구로 잡는다.
  assert.match(prompts[0].prompt, /sections\.hal_signal_capsule failure는/);
  assert.match(prompts[0].prompt, /why_now, reader_owners, check_within_2_weeks, impact_axes, do_not_overstate/);
});

test('차단도 desk advisory도 없으면 repair 없이 editor를 반환한다', async () => {
  const editor = editorWithOneSection();
  const calls = [];
  const recorded = [];
  const deps = stagedDeps({
    judgeReports: [cleanJudgeReport()],
    repairOutput: editorWithOneSection(),
    recorded,
    calls
  });

  const result = await validatePublicArticleJudgeOrRepair({ ...baseArgs, editor }, deps);

  assert.equal(result, editor);
  assert.equal(calls.length, 1); // judge만, repair 없음
});

test('judge-triggered repair receives only documents bound to its existing sections without promoting candidates', async () => {
  const editor = editorWithOneSection();
  editor.sections[0].source_candidate_url = 'https://example.com/review';
  editor.sections[0].sources = [{ url: 'https://example.com/review' }];
  const document = { evidence_id: 'body:review', url: 'https://example.com/review',
    text: 'Stage A is always enabled. Stage B downsamples luma when required.' };
  const articleCapsuleReport = { shortlisted_capsules: [
    { url: document.url, article_source_reading: { documents: [document] } },
    { url: 'https://example.com/other', article_source_reading: { documents: [
      { evidence_id: 'body:other', text: 'UNRELATED_SOURCE' }
    ] } }
  ] };
  const before = structuredClone(articleCapsuleReport);
  const seedEvidencePack = { evidence_pack_id: 'synthetic-pack', items: [] };
  let judgeCalls = 0;
  let repairInput;
  const result = await validatePublicArticleJudgeOrRepair({ ...baseArgs, editor, articleCapsuleReport, seedEvidencePack }, {
    callLlmJson: async (stage, system, input) => {
      if (/semantic repair$/.test(stage.label)) {
        repairInput = input;
        assert.match(system, /검토 의견이며 사실 근거가 아닙니다/);
        return structuredClone(editor);
      }
      judgeCalls += 1;
      return judgeCalls === 1 ? blockingJudgeReport() : cleanJudgeReport();
    },
    recordEditorSemanticStatus: () => {},
    validateEditor: (value, date, reporter, options) => {
      assert.equal(options.seedEvidencePack, seedEvidencePack);
      assert.equal(options.strictClaims, true);
      return value;
    }
  });
  const sourceInput = repairInput.split('Section-bound source documents for repair (review suggestions are not evidence) JSON:\n')[1].split('\n\n')[0];
  assert.deepEqual(JSON.parse(sourceInput), [{ section_index: 0, source_documents: [document] }]);
  const { technicalEvidencePrecisionPrompt } = require('../../reporter/technical-briefing-contract');
  assert.ok(repairInput.includes(technicalEvidencePrecisionPrompt()));
  assert.match(repairInput, /specificity_checks의 `Source Gap:`은 기사에서 주장하는 사실을 뒷받침하는 데 필수 근거가 실제로 빠진 경우에만/);
  assert.doesNotMatch(repairInput, /UNRELATED_SOURCE/);
  assert.deepEqual(articleCapsuleReport, before);
  assert.deepEqual(result.sections.map(section => section.sources), editor.sections.map(section => section.sources));
});
