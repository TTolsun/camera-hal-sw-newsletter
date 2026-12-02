const assert = require('node:assert/strict');
const test = require('node:test');

const { LLM_STAGES, stageRun } = require('../../../shared/llm/stage-catalog');
const fs = require('node:fs');
const path = require('node:path');

const { tempRoot } = require('../../../shared/test/helpers/fs');

// 추출 전 main()의 attempt-loop 안 editor 단계 블록(생성→검증/repair→결정론적 후처리)을
// 입력→동작으로 고정한다. 이 모듈의 책임은 orchestration(editor draft를 만들고 검증/repair한 뒤
// locked section 병합·이미지 해소·evidence 재바인딩·last-known-valid 기록·editor-draft 산출물
// 기록까지를 묶고, reviewable repair-failure면 early return을 신호로 돌려줌)이다. 무거운 협력자
// (LLM 호출 callLlmJson, editor 검증 validateOrRepairEditor, 이미지 해소, evidence 재바인딩 등)는
// require.cache 스텁으로 교체해, threading 계약과 sentinel(early return) 매핑만 결정론적으로 고정한다.
// 엄격한 editor 계약 검증·품질 점수 계산 자체는 각 도메인 테스트가 따로 검증한다.

// instanceof가 동작하도록 실제 EditorSemanticValidationError 클래스를 가져온다.
const {
  EditorSemanticValidationError
} = require('../../editor/editor-contract-helpers');

const STAGE_MODULE = '../../publish/orchestrator-editor-stage';
const STUBBED_MODULES = {
  '../../publish/orchestrator-llm-instrumentation': (state) => ({
    // editorDraft를 그대로 돌려주는 LLM 스텁. 인자(prompt 빌더)는 평가되지만 응답만 고정한다.
    callLlmJson: async (_stage, _system, prompt) => {
      state.editorPrompt = prompt;
      return { kind: 'editor-draft' };
    }
  }),
  '../../publish/orchestrator-editor-validation': (state) => ({
    validateOrRepairEditor: state.validateOrRepairEditor,
    recordLastKnownValidEditor: (editor) => editor,
    currentPublishMode: () => 'normal'
  }),
  '../../editor/editor-output-contract': () => ({
    EditorSemanticValidationError,
    reconcileFactClaimEvidence: (editor) => editor
  }),
  '../../render/article-image-resolver': () => ({
    resolveIssueArticleImages: async () => {}
  }),
  '../../publish/orchestrator-image-warnings': () => ({
    warnResolvedImageFallbacks: () => {}
  }),
  '../../publish/orchestrator-artifact-writers': (state) => ({
    writeCanonicalReviewArtifacts: (args) => { state.canonicalCalls.push(args); }
  }),
  '../../publish/orchestrator-reporter-normalize': () => ({
    selectedReporterCapsules: (_date, reporter) => ({
      candidates: reporter.candidates.filter(candidate => candidate.final_selected !== false)
    })
  }),
  '../../publish/orchestrator-stage-prompts': () => ({
    editorSystemPrompt: () => 'editor-system-prompt'
  }),
  '../../publish/orchestrator-editor-retry-contract': () => ({
    assertEditorRetryOutputContract: () => {}
  }),
  '../../publish/orchestrator-repair-failure-artifacts': (state) => ({
    writeReviewableRepairFailureArtifacts: (args) => { state.repairFailureCalls.push(args); }
  })
};

function withStubbedStage(validateOrRepairEditor, run) {
  const state = {
    validateOrRepairEditor,
    canonicalCalls: [],
    repairFailureCalls: []
  };
  const stageKey = require.resolve(STAGE_MODULE);
  const saved = new Map();
  // 협력자 모듈을 require.cache 스텁으로 교체한다.
  for (const [relPath, factory] of Object.entries(STUBBED_MODULES)) {
    const key = require.resolve(relPath);
    saved.set(key, require.cache[key]);
    require.cache[key] = {
      id: key,
      filename: key,
      loaded: true,
      exports: factory(state)
    };
  }
  delete require.cache[stageKey];
  try {
    const { runEditorStage } = require(STAGE_MODULE);
    return run(runEditorStage, state);
  } finally {
    delete require.cache[stageKey];
    for (const [key, original] of saved.entries()) {
      if (original) {
        require.cache[key] = original;
      } else {
        delete require.cache[key];
      }
    }
    // 스테이지 모듈을 실제 협력자로 다시 로드해 다른 테스트로 스텁이 새지 않게 한다.
    delete require.cache[stageKey];
  }
}

function baseEditor() {
  return {
    sections: [
      {
        category: 'Android Camera',
        headline: 'CameraX release A',
        public_article: { headline: 'CameraX release A' },
        sources: [{ title: 'Source', url: 'https://example.com/a' }]
      }
    ]
  };
}

test('locked claims are restored by exact sources before validation without overwriting other articles', () => {
  const { restoreLockedSection } = require('../../publish/orchestrator-section-locking');
  const locked = { ...baseEditor().sections[0], claims: [{ text: 'Verified fact', evidence_ids: ['source-body:one'] }] };
  const corrupted = { ...locked, claims: [], confirmed_facts: ['An unrelated retry rewrite'] };
  const restored = restoreLockedSection(corrupted, [locked]);
  assert.deepEqual(restored, locked);
  assert.notEqual(restored, locked);
  restored.claims[0].text = 'Mutated';
  assert.equal(locked.claims[0].text, 'Verified fact');
  const other = { ...corrupted, sources: [{ url: 'https://example.com/other' }] };
  assert.equal(restoreLockedSection(other, [locked]), other);
  assert.equal(restoreLockedSection({ headline: locked.headline }, [locked]).claims, undefined);
});

function baseArgs(overrides = {}) {
  return {
    date: '2026-05-08',
    reporter: { candidates: [] },
    attempt: 1,
    editorStage: stageRun(LLM_STAGES.EDITOR, { qualityAttempt: 1, totalAttempts: 1 }),
    editorRetryContract: null,
    publishMode: 'normal',
    commonContext: 'common',
    lockedContext: 'locked',
    lockedSections: [],
    excludedSections: [],
    newsroomDir: overrides.newsroomDir,
    articleCapsuleReport: { capsules: [] },
    backgroundContextReport: { items: [] },
    shortlistReport: { selected_articles: [] },
    seedEvidencePack: null,
    editor: null,
    attemptedSections: [],
    factCheck: null,
    qualityReport: null,
    retryHistory: [],
    root: overrides.root,
    ...overrides
  };
}

test('editor prompt attaches scoped primary metadata to the matching selected capsule', async () => {
  await withStubbedStage(async () => baseEditor(), async (runEditorStage, state) => {
    const newsroomDir = tempRoot('editor-stage-boundary-');
    const url = 'https://android-review.googlesource.com/c/platform/test/+/123';
    const revision = 'a'.repeat(40);
    const metadata = { change_number: 123, project: 'platform/test', revision, status: 'MERGED' };
    const candidate = {
      url, linked_evidence_summary: { has_unresolved_evidence: true },
      article_source_reading: { status: 'read', documents: [{
        url, revision, part: 1, parts: 1, truncated: false, evidence_id: 'source-body:primary',
        text: 'Official Gerrit metadata (UTC timestamps):\n' + JSON.stringify(metadata, null, 2) +
          '\n\nComplete revision patch (commit message and diff):\nSynthetic patch'
      }] }
    };
    await runEditorStage(baseArgs({
      newsroomDir, root: newsroomDir, reporter: { candidates: [candidate, { url: 'https://example.com/other' }] }
    }));
    const capsuleJson = state.editorPrompt.split('Primary selected article capsule JSON:\n')[1].split('\n\n')[0];
    const [primary, other] = JSON.parse(capsuleJson).candidates;
    assert.deepEqual(primary.primary_source_boundary.evidence_ids, ['source-body:primary']);
    assert.equal(primary.primary_source_boundary.linked_evidence_unresolved, true);
    assert.equal(other.primary_source_boundary, undefined);
  });
});

test('initial and retry writing receive only verified criteria for writable article sources', async () => {
  await withStubbedStage(async () => baseEditor(), async (runEditorStage, state) => {
    const newsroomDir = tempRoot('editor-stage-source-criteria-');
    const quote = 'The first returned counter distinguishes a refreshed result.';
    const candidate = url => ({ url, source_extraction: {
      source_type: 'release_note', source: { url }, release: {
        version: '2.0', sections: [{ heading: 'Update', items: [{ source_text: quote }] }]
      }
    } });
    const current = candidate('https://example.com/current');
    const previous = candidate('https://example.com/previous');
    const bad = candidate('https://example.com/invalid-quote');
    const sourceReviewAnchorCache = new Map();
    const calls = [];
    const requestSourceAnchors = async (_system, prompt) => {
      const rows = JSON.parse(prompt);
      calls.push(rows.map(row => row.source_documents[0].source_url));
      return { articles: rows.map(({ source_documents: [doc], source_digest }) => ({
        source_digest, criteria: [{ evidence_id: doc.evidence_id, source_url: doc.source_url, part: doc.part,
          kind: 'observable', description: 'Check the first returned counter.',
          quote: doc.source_url === bad.url ? 'This is an unfounded quote.' : quote }]
      })) };
    };
    const args = { newsroomDir, root: newsroomDir, sourceReviewAnchorCache, requestSourceAnchors };
    await runEditorStage(baseArgs({ ...args, reporter: { candidates: [current, previous, bad] } }));
    assert.match(state.editorPrompt, /source_only_writing_criteria/);
    const input = () => JSON.parse(state.editorPrompt.split('Primary selected article capsule JSON:\n')[1].split('\n\n')[0]).candidates;
    assert.equal(input()[0].source_only_writing_criteria.criteria[0].quote, quote);
    assert.equal(input()[2].source_only_writing_criteria, undefined);

    await runEditorStage(baseArgs({ ...args, attempt: 2, reporter: { candidates: [current, { ...previous, final_selected: false },
      { url: 'https://example.com/without-source' }] } }));
    assert.deepEqual(input().map(capsule => capsule.url), [current.url, 'https://example.com/without-source']);
    assert.equal(input()[1].source_only_writing_criteria, undefined);
    assert.deepEqual(calls, [[current.url, previous.url, bad.url]]);
  });
});

test('성공 경로: reviewableReturn=false로 editor/attemptedSections/rejectedGeneratedSections를 반환하고 editor-draft 산출물을 기록한다', async () => {
  await withStubbedStage(async () => baseEditor(), async (runEditorStage, state) => {
    const newsroomDir = tempRoot('editor-stage-');
    const result = await runEditorStage(baseArgs({ newsroomDir, root: newsroomDir }));

    // sentinel은 정상 경로를 가리킨다(early return 아님).
    assert.equal(result.reviewableReturn, false);
    // 이후 main()에서 재바인딩되는 세 local이 모두 반환된다.
    assert.ok(result.editor && Array.isArray(result.editor.sections));
    assert.equal(result.editor.sections.length, 1);
    assert.ok(Array.isArray(result.attemptedSections));
    assert.equal(result.attemptedSections.length, 1);
    assert.ok(Array.isArray(result.rejectedGeneratedSections));

    // canonical review 산출물 writer가 호출된다.
    assert.equal(state.canonicalCalls.length, 1);
    // reviewable repair-failure writer는 정상 경로에서 호출되지 않는다.
    assert.equal(state.repairFailureCalls.length, 0);

    // editor-draft-attempt-{n}.json / .md 산출물이 newsroomDir에 기록된다.
    const draftJson = path.join(newsroomDir, 'editor-draft-attempt-1.json');
    const draftMd = path.join(newsroomDir, 'editor-draft-attempt-1.md');
    assert.ok(fs.existsSync(draftJson));
    assert.ok(fs.existsSync(draftMd));
    assert.equal(JSON.parse(fs.readFileSync(draftJson, 'utf8')).sections.length, 1);
  });
});

test('reviewable 경로: validateOrRepairEditor가 EditorSemanticValidationError를 던지고 last-known-valid가 있으면 reviewableReturn=true를 반환하고 repair-failure 산출물을 쓴다', async () => {
  const { generationRunState } = require('../../publish/orchestrator-run-state');
  const savedLastKnown = generationRunState.lastKnownValidEditor;
  generationRunState.lastKnownValidEditor = baseEditor();
  try {
    const thrower = async () => {
      throw new EditorSemanticValidationError('editor semantic failure', { field: 'sections' });
    };
    await withStubbedStage(thrower, async (runEditorStage, state) => {
      const newsroomDir = tempRoot('editor-stage-');
      const result = await runEditorStage(baseArgs({ newsroomDir, root: newsroomDir }));

      // sentinel은 early return을 가리킨다(main()에서 `if (reviewableReturn) return;`로 매핑).
      assert.equal(result.reviewableReturn, true);
      // 정상 경로 local은 반환되지 않는다.
      assert.equal(result.editor, undefined);
      assert.equal(result.attemptedSections, undefined);
      assert.equal(result.rejectedGeneratedSections, undefined);

      // reviewable repair-failure writer가 정확히 한 번, editor 단계명으로 호출된다.
      assert.equal(state.repairFailureCalls.length, 1);
      assert.equal(state.repairFailureCalls[0].stage, 'editor attempt 1/1');
      // canonical review 산출물 writer는 reviewable 경로에서 호출되지 않는다.
      assert.equal(state.canonicalCalls.length, 0);
    });
  } finally {
    generationRunState.lastKnownValidEditor = savedLastKnown;
  }
});

test('last-known-valid가 없으면 EditorSemanticValidationError를 그대로 다시 던진다', async () => {
  const { generationRunState } = require('../../publish/orchestrator-run-state');
  const savedLastKnown = generationRunState.lastKnownValidEditor;
  generationRunState.lastKnownValidEditor = null;
  try {
    const thrower = async () => {
      throw new EditorSemanticValidationError('editor semantic failure', { field: 'sections' });
    };
    await withStubbedStage(thrower, async (runEditorStage) => {
      const newsroomDir = tempRoot('editor-stage-');
      await assert.rejects(
        () => runEditorStage(baseArgs({ newsroomDir, root: newsroomDir })),
        EditorSemanticValidationError
      );
    });
  } finally {
    generationRunState.lastKnownValidEditor = savedLastKnown;
  }
});
