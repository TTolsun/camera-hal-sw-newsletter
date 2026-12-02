const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const test = require('node:test');

const { DERIVED_STAGE_KINDS, LLM_STAGES, derivedStageRun, stageRun } = require('../../../llm/stage-catalog');

// 예전에는 자유 문자열 label을 넘겼다. 이제 stage run만 받는다(#981).
function run(name) {
  return stageRun(LLM_STAGES[name], { qualityAttempt: 1, totalAttempts: 1 });
}
function judgeRun() {
  return derivedStageRun(run('EDITOR'), DERIVED_STAGE_KINDS.PUBLIC_ARTICLE_JUDGE);
}

const clientPath = path.resolve(__dirname, '..', '..', '..', '..', '..', 'src', 'discovery', 'gemini-client.js');
const rawDir = path.resolve(__dirname, '..', '..', '..', '..', '..', '.tmp', 'gemini-raw');

function loadClient(env = {}) {
  delete require.cache[clientPath];
  for (const key of [
    'GEMINI_API_KEY',
    'LLM_PROVIDER',
    'LLM_MODEL',
    'LLM_FALLBACK_MODELS',
    'LLM_RAW_OUTPUT_DIR',
    'INTERNAL_LLM_API_KEY',
    'INTERNAL_LLM_ENDPOINT',
    'INTERNAL_LLM_API_VERSION',
    'GEMINI_MODEL',
    'GEMINI_FALLBACK_MODELS',
    'GEMINI_MAX_RETRIES',
    'GEMINI_RETRY_DELAYS_MS',
    'GEMINI_RETRY_MAX_DELAY_MS',
    'GEMINI_CALL_TIMEOUT_MS',
    'GEMINI_RAW_OUTPUT_DIR',
    'NEWSROOM_WARN_COST_USD',
    'NEWSROOM_MAX_COST_USD',
    'NEWSROOM_ALLOW_PRO_ON_SCHEDULE',
    'NEWSROOM_ALLOW_PRO_ON_MANUAL',
    'NEWSROOM_PRO_ESCALATION',
    'GEMINI_THINKING_BUDGET_REPORTER',
    'GEMINI_THINKING_BUDGET_EDITOR',
    'GEMINI_THINKING_BUDGET_REPAIR',
    'GEMINI_THINKING_BUDGET_FACTCHECK',
    'GEMINI_THINKING_BUDGET_JUDGE',
    'GEMINI_THINKING_BUDGET_SCORING',
    'NEWSROOM_REPORTER_MODEL',
    'NEWSROOM_EDITOR_MODEL',
    'NEWSROOM_FACTCHECK_MODEL',
    'NEWSROOM_REPAIR_MODEL',
    'NEWSROOM_JUDGE_MODEL',
    'NEWSROOM_EDITORIALPLAN_MODEL',
    'NEWSROOM_SOURCEDISCOVERY_MODEL',
    'NEWSROOM_TRANSLATE_MODEL',
    'GITHUB_EVENT_NAME'
  ]) {
    delete process.env[key];
  }
  const {
    __omitDefaultGeminiModel = false,
    __omitDefaultGeminiFallback = false,
    ...envOverrides
  } = env;
  const defaults = {
    GEMINI_API_KEY: 'test-key',
    GEMINI_MODEL: 'primary-model',
    GEMINI_FALLBACK_MODELS: '',
    GEMINI_MAX_RETRIES: '0',
    GEMINI_RETRY_DELAYS_MS: '0',
    GEMINI_RETRY_MAX_DELAY_MS: '1000',
    GEMINI_RAW_OUTPUT_DIR: rawDir
  };
  if (__omitDefaultGeminiModel) delete defaults.GEMINI_MODEL;
  if (__omitDefaultGeminiFallback) delete defaults.GEMINI_FALLBACK_MODELS;
  Object.assign(process.env, defaults, envOverrides);
  return require(clientPath);
}

function fakeGemini(sequence) {
  class FakeGoogleGenAI {
    constructor() {
      this.models = {
        generateContent: async request => {
          FakeGoogleGenAI.requests.push(request);
          const next = sequence.shift();
          if (next instanceof Error) throw next;
          if (next && typeof next === 'object') return next;
          return { text: () => next };
        }
      };
    }
  }
  FakeGoogleGenAI.requests = [];
  return FakeGoogleGenAI;
}

test.beforeEach(() => {
  fs.rmSync(rawDir, { recursive: true, force: true });
});

test.afterEach(() => {
  fs.rmSync(rawDir, { recursive: true, force: true });
});

test('unconfigured generation routes each stage and falls back from an Editor 503 in order', async () => {
  const client = loadClient({ __omitDefaultGeminiModel: true, __omitDefaultGeminiFallback: true });
  const routing = { REPORTER: 'gemini-3.8-flash', BACKGROUND_CONTEXT: 'gemini-3.8-flash',
    WEEKLY_MERGE: 'gemini-3.8-flash', INTRO_LETTER: 'gemini-3.8-flash',
    EDITORIAL_PLAN: 'gemini-3.5-flash-lite', CANDIDATE_TRIAGE: 'gemini-3.5-flash-lite',
    TRANSLATE: 'gemini-3.8-flash', EDITOR_COMPLETION: 'gemini-3.8-flash', FACT_CHECKER: 'gemini-3.8-flash',
    ARTICLE_SOURCE_REVIEW: 'gemini-3.8-flash', EDITOR_REPAIR: 'gemini-3.8-flash',
    FACT_CHECKER_REPAIR: 'gemini-3.8-flash', FACT_CHECKER_COMPLETION: 'gemini-3.8-flash',
    SOURCE_DISCOVERY: 'gemini-2.5-flash-lite' };
  const unavailable = () => Object.assign(new Error('503 Service Unavailable'), { status: 503 });
  const FakeGoogleGenAI = fakeGemini([
    ...Object.keys(routing).map(() => '{"ok":true}'), '{"ok":true}',
    unavailable(), '{"ok":true}', unavailable(), '{"ok":true}'
  ]);
  const invoke = (stage) => client.callGeminiJson(stage, 'system', 'prompt', {}, { GoogleGenAI: FakeGoogleGenAI });
  for (const stage of Object.keys(routing)) await invoke(run(stage));
  await invoke(judgeRun());
  await invoke(run('EDITOR'));
  await invoke(run('EDITORIAL_PLAN'));
  const requests = FakeGoogleGenAI.requests;
  assert.deepEqual(requests.map(request => request.model), [
    ...Object.values(routing), 'gemini-2.5-flash-lite',
    'gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.5-flash-lite', 'gemini-2.5-flash-lite'
  ]);
  for (const request of requests.filter(({ model }) => ['gemini-3.5-flash-lite', 'gemini-3.8-flash'].includes(model))) {
    assert.ok(request.config.thinkingConfig.thinkingLevel);
    assert.equal(request.config.thinkingConfig.thinkingBudget, undefined);
  }
  assert.equal(client.getGeminiModelUsage(run('EDITOR')), 'gemini-3.5-flash-lite');
});

test('invalid JSON throws a normal parse error without calling process.exit', () => {
  const client = loadClient();
  const originalExit = process.exit;
  process.exit = () => {
    throw new Error('process.exit should not be called');
  };
  try {
    assert.throws(
      () => client.extractJson('not json', 'unit stage'),
      client.GeminiJsonParseError
    );
  } finally {
    process.exit = originalExit;
  }
});

test('invalid JSON retries and writes raw model output', async () => {
  const client = loadClient({ GEMINI_MAX_RETRIES: '1' });
  const FakeGoogleGenAI = fakeGemini(['not json', '{"ok":true}']);

  const result = await client.callGeminiJson(run('EDITOR'), 'system', 'prompt', {}, {
    GoogleGenAI: FakeGoogleGenAI
  });

  assert.deepEqual(result, { ok: true });
  assert.equal(FakeGoogleGenAI.requests.length, 2);
  const rawFiles = fs.readdirSync(rawDir);
  assert.equal(rawFiles.length, 1);
  assert.match(rawFiles[0], /^editor-attempt-1-1-attempt-1-primary-model\.txt$/);
  assert.equal(fs.readFileSync(path.join(rawDir, rawFiles[0]), 'utf8'), 'not json');
  assert.equal(client.getGeminiDiagnostics().invalid_json_count, 1);
  assert.equal(client.getGeminiCostCalls().length, 2);
});

test('invalid JSON falls back to the next model after retry budget is exhausted', async () => {
  const client = loadClient({
    GEMINI_MODEL: 'primary-model',
    GEMINI_FALLBACK_MODELS: 'fallback-model',
    GEMINI_MAX_RETRIES: '0'
  });
  const FakeGoogleGenAI = fakeGemini(['not json', '{"ok":true}']);

  const result = await client.callGeminiJson(run('REPORTER'), 'system', 'prompt', {}, {
    GoogleGenAI: FakeGoogleGenAI
  });

  assert.deepEqual(result, { ok: true });
  assert.deepEqual(FakeGoogleGenAI.requests.map(request => request.model), ['primary-model', 'fallback-model']);
  assert.equal(client.getGeminiModelUsage(run('REPORTER')), 'fallback-model');
  assert.deepEqual(client.getGeminiDiagnostics().model_routing['reporter#1'], {
    stage_key: 'reporter#1',
    stage_id: 'reporter',
    quality_attempt: 1,
    label: 'reporter attempt 1/1',
    parent_run_key: null,
    stage_group: 'reporter',
    stage_group_known: true,
    routing_warning: '',
    primary_model: 'primary-model',
    fallback_models: ['fallback-model'],
    primary_resolved_by: 'GEMINI_MODEL',
    resolved_by: 'GEMINI_MODEL',
    global_override_applied: true
  });
  const [primaryCall, fallbackCall] = client.getGeminiCostCalls();
  assert.equal(primaryCall.resolved_by, 'GEMINI_MODEL');
  assert.equal(primaryCall.primary_resolved_by, 'GEMINI_MODEL');
  assert.equal(primaryCall.attempt_resolved_by, 'GEMINI_MODEL');
  assert.equal(primaryCall.fallback_index, null);
  assert.equal(fallbackCall.model, 'fallback-model');
  assert.equal(fallbackCall.attempt_model, 'fallback-model');
  assert.equal(fallbackCall.primary_model, 'primary-model');
  assert.equal(fallbackCall.resolved_by, 'fallback');
  assert.equal(fallbackCall.primary_resolved_by, 'GEMINI_MODEL');
  assert.equal(fallbackCall.attempt_resolved_by, 'fallback');
  assert.equal(fallbackCall.fallback_index, 0);
});

test('retry delay parsing handles Gemini human and JSON retry hints', () => {
  const client = loadClient();

  assert.equal(
    client.parseRetryDelayMs({ message: 'Please retry in 36.837637419s.' }),
    36838
  );
  assert.equal(
    client.parseRetryDelayMs({ message: '{"retryDelay":"36s"}' }),
    36000
  );
});

test('free-tier daily quota exhaustion skips remaining retries for that model', async () => {
  const quotaError = new Error('RESOURCE_EXHAUSTED: Free tier daily quota exceeded. Please retry in 36s.');
  quotaError.status = 429;
  const client = loadClient({
    GEMINI_MODEL: 'primary-model',
    GEMINI_FALLBACK_MODELS: 'fallback-model',
    GEMINI_MAX_RETRIES: '3'
  });
  const FakeGoogleGenAI = fakeGemini([quotaError, '{"ok":true}']);

  const result = await client.callGeminiJson(run('REPORTER'), 'system', 'prompt', {}, {
    GoogleGenAI: FakeGoogleGenAI
  });

  assert.deepEqual(result, { ok: true });
  assert.deepEqual(FakeGoogleGenAI.requests.map(request => request.model), ['primary-model', 'fallback-model']);
  const diagnostics = client.getGeminiDiagnostics();
  assert.equal(diagnostics.quota_error_count, 1);
  assert.equal(diagnostics.model_usage['reporter#1'].models['primary-model'].requests, 1);
});

test('successful Gemini calls record usage metadata and estimated cost', async () => {
  const client = loadClient({ GEMINI_MODEL: 'gemini-2.5-flash' });
  const FakeGoogleGenAI = fakeGemini([{
    text: () => '{"ok":true}',
    modelVersion: 'gemini-2.5-flash-001',
    usageMetadata: {
      promptTokenCount: 1000,
      candidatesTokenCount: 200,
      thoughtsTokenCount: 50,
      cachedContentTokenCount: 100,
      totalTokenCount: 1250
    }
  }]);

  const result = await client.callGeminiJson(run('REPORTER'), 'system', 'prompt', {}, {
    GoogleGenAI: FakeGoogleGenAI
  });

  assert.deepEqual(result, { ok: true });
  const [call] = client.getGeminiCostCalls();
  assert.equal(call.stage_key, 'reporter#1');
  assert.equal(call.stage_id, 'reporter');
  assert.equal(call.quality_attempt, 1);
  assert.equal(call.label, 'reporter attempt 1/1');
  assert.equal(call.parent_run_key, null);
  assert.equal(call.stage_group, 'reporter');
  assert.equal(call.stage_group_known, true);
  assert.equal(call.routing_warning, '');
  assert.equal(call.model, 'gemini-2.5-flash');
  assert.equal(call.primary_model, 'gemini-2.5-flash');
  assert.equal(call.attempt_model, 'gemini-2.5-flash');
  assert.equal(call.reported_model_version, 'gemini-2.5-flash-001');
  assert.deepEqual(call.fallback_models, []);
  assert.equal(call.primary_resolved_by, 'GEMINI_MODEL');
  assert.equal(call.attempt_resolved_by, 'GEMINI_MODEL');
  assert.equal(call.resolved_by, 'GEMINI_MODEL');
  assert.equal(call.fallback_index, null);
  assert.equal(call.global_override_applied, true);
  assert.equal(call.attempt, 1);
  assert.equal(call.prompt_tokens, 1000);
  assert.equal(call.output_tokens, 200);
  assert.equal(call.thinking_tokens, 50);
  assert.equal(call.thinking_budget_requested, 512);
  assert.equal(call.thinking_budget_applied, 512);
  assert.equal(call.thinking_level, null);
  assert.equal(call.cached_tokens, 100);
  assert.equal(call.total_tokens, 1250);
  assert.equal(call.billable_input_tokens, 900);
  assert.equal(call.billable_output_tokens, 250);
  assert.equal(call.estimated_cost_usd, 0.000898);
});

test('the recorded call measures provider execution and preserves a missing model version', async () => {
  const client = loadClient({ GEMINI_MODEL: 'gemini-2.5-flash' });
  const provider = require('../../../llm/providers/gemini-provider');
  const { setTimeout } = require('node:timers/promises');
  await client.callGeminiJson(run('REPORTER'), 'system', 'prompt', {}, {
    GoogleGenAI: fakeGemini([]),
    provider: {
      ...provider,
      async execute() {
        await setTimeout(20);
        return { text: '{}', usageMetadata: {} };
      }
    }
  });

  const [call] = client.getGeminiCostCalls();
  assert.equal(call.reported_model_version, null);
  assert.equal(call.usage_metadata_present, false);
  assert.ok(Number.isFinite(call.latency_ms) && call.latency_ms >= 10);
});

test('total-only usage does not become zero cost and a confirmed omitted zero output is priced', async () => {
  const client = loadClient({ GEMINI_MODEL: 'gemini-2.5-flash' });
  const GoogleGenAI = fakeGemini([
    { text: '{}', usageMetadata: { totalTokenCount: 125 } },
    { text: '{}', usageMetadata: { promptTokenCount: 125, totalTokenCount: 125 } },
    { text: '{}', usageMetadata: { promptTokenCount: 0, candidatesTokenCount: 0 } }
  ]);
  for (let index = 0; index < 3; index += 1) {
    await client.callGeminiJson(run('REPORTER'), 'system', 'prompt', {}, { GoogleGenAI });
  }

  const [totalOnly, omittedZero, explicitZero] = client.getGeminiCostCalls();
  assert.equal(totalOnly.total_tokens, 125);
  assert.equal(totalOnly.usage_metadata_present, true);
  assert.equal(totalOnly.billing_usage_present, false);
  assert.equal(totalOnly.billable_input_tokens, null);
  assert.equal(totalOnly.billable_output_tokens, null);
  assert.equal(totalOnly.estimated_cost_usd, null);
  assert.equal(omittedZero.billing_usage_present, true);
  assert.equal(omittedZero.billable_output_tokens, 0);
  assert.equal(omittedZero.estimated_cost_usd, 0.0000375);
  assert.equal(explicitZero.billing_usage_present, true);
  assert.equal(explicitZero.estimated_cost_usd, 0);
});

// 비용 리포트 Calls 표에서 한 행을 골라 헤더 이름으로 칸을 읽는다.
function costReportRow(markdown, stageLabel) {
  const lines = markdown.split('\n');
  const splitCells = line => line.split('|').slice(1, -1).map(cell => cell.trim());
  const header = splitCells(lines.find(line => line.startsWith('| Provider | Stage |')));
  const row = lines.find(line => splitCells(line)[1] === stageLabel);
  assert.ok(row, `cost report row for ${stageLabel} must exist`);
  return Object.fromEntries(splitCells(row).map((cell, index) => [header[index], cell]));
}

test('the Markdown cost report distinguishes unavailable estimates from measured zero', () => {
  const client = loadClient();
  const report = client.buildCostReport({
    calls: [
      { label: 'incomplete usage', estimated_cost_usd: null },
      { label: 'missing estimate' },
      { label: 'measured zero', estimated_cost_usd: 0 },
      { label: 'measured cost', estimated_cost_usd: 0.001 }
    ]
  });
  const markdown = client.buildCostReportMarkdown(report);

  assert.equal(report.totals.estimated_cost_usd, 0.001);
  assert.match(markdown, /Subtotal excludes 2 of 4 call\(s\)/);
  assert.equal(costReportRow(markdown, 'incomplete usage')['Estimated USD'], 'n/a');
  assert.equal(costReportRow(markdown, 'missing estimate')['Estimated USD'], 'n/a');
  assert.equal(costReportRow(markdown, 'measured zero')['Estimated USD'], '0.000000');
});

async function recordedCall(env, stage) {
  const client = loadClient(env);
  const FakeGoogleGenAI = fakeGemini(['{"ok":true}']);
  await client.callGeminiJson(run(stage), 'system', 'prompt', {}, { GoogleGenAI: FakeGoogleGenAI });
  const [call] = client.getGeminiCostCalls();
  return { client, call, request: FakeGoogleGenAI.requests[0] };
}

// #1204: 3.x 요청에는 thinkingLevel만 들어가고 budget 숫자는 들어가지 않는다.
// 리포트가 requested budget을 Applied Budget으로 다시 찍으면 "상한을 걸었는데 넘었다"로 읽힌다.
test('cost report shows the applied thinkingLevel for Gemini 3.x instead of an unsent budget', async () => {
  const { client, call, request } = await recordedCall({
    GEMINI_MODEL: 'gemini-3.5-flash',
    GEMINI_THINKING_BUDGET_EDITOR: '1024'
  }, 'EDITOR');

  assert.deepEqual(request.config.thinkingConfig, { thinkingLevel: 'MEDIUM' });
  assert.equal(call.thinking_budget_requested, 1024);
  assert.equal(call.thinking_budget_applied, null);
  assert.equal(call.thinking_level, 'MEDIUM');

  const row = costReportRow(client.buildCostReportMarkdown(client.buildCostReport({ calls: [call] })), call.label);
  assert.equal(row['Requested Budget'], '1024');
  assert.equal(row['Applied Budget'], 'MEDIUM');
});

test('cost report keeps numeric budgets for Gemini 2.5 calls, including the flash-lite clamp', async () => {
  const flash = await recordedCall({
    GEMINI_MODEL: 'gemini-2.5-flash',
    GEMINI_THINKING_BUDGET_REPORTER: '512'
  }, 'REPORTER');
  assert.deepEqual(flash.request.config.thinkingConfig, { thinkingBudget: 512 });
  assert.equal(flash.call.thinking_level, null);
  const flashRow = costReportRow(
    flash.client.buildCostReportMarkdown(flash.client.buildCostReport({ calls: [flash.call] })),
    flash.call.label
  );
  assert.equal(flashRow['Requested Budget'], '512');
  assert.equal(flashRow['Applied Budget'], '512');

  const lite = await recordedCall({
    GEMINI_MODEL: 'gemini-2.5-flash-lite',
    GEMINI_THINKING_BUDGET_REPORTER: '300'
  }, 'REPORTER');
  assert.deepEqual(lite.request.config.thinkingConfig, { thinkingBudget: 512 });
  assert.equal(lite.call.thinking_level, null);
  const liteRow = costReportRow(
    lite.client.buildCostReportMarkdown(lite.client.buildCostReport({ calls: [lite.call] })),
    lite.call.label
  );
  assert.equal(liteRow['Requested Budget'], '300');
  assert.equal(liteRow['Applied Budget'], '512');
});

// #981: catalog 밖의 stage는 존재할 수 없다. 예전에는 모르는 label이 조용히 reporter로
// 라우팅되고 경고만 남았는데, 그건 "새 stage를 추가하고 정책 등록을 잊는" 사고를
// 비용 리포트에만 남기고 통과시켰다. 이제 production boundary에서 바로 막는다.
test('catalog 밖의 stage 값은 production boundary에서 거부된다', async () => {
  const client = loadClient({ GEMINI_MODEL: 'gemini-2.5-flash' });
  const FakeGoogleGenAI = fakeGemini(['{"ok":true}']);

  await assert.rejects(
    () => client.callGeminiJson('weird-stage', 'system', 'prompt', {}, { GoogleGenAI: FakeGoogleGenAI }),
    /expected a stage run/
  );
  assert.deepEqual(client.getGeminiDiagnostics().model_routing, {});
  assert.deepEqual(client.getGeminiCostCalls(), []);
});

test('stage-specific thinking budgets are applied to Gemini request config', async () => {
  const client = loadClient({
    GEMINI_THINKING_BUDGET_EDITOR: '1024'
  });
  const FakeGoogleGenAI = fakeGemini([
    '{"ok":"reporter"}',
    '{"ok":"editor"}',
    '{"ok":"repair"}',
    '{"ok":"factcheck"}',
    '{"ok":"judge"}',
    '{"ok":"scoring"}'
  ]);

  await client.callGeminiJson(run('REPORTER'), 'system', 'prompt', {}, { GoogleGenAI: FakeGoogleGenAI });
  await client.callGeminiJson(run('EDITOR'), 'system', 'prompt', {}, { GoogleGenAI: FakeGoogleGenAI });
  await client.callGeminiJson(run('EDITOR_REPAIR'), 'system', 'prompt', {}, { GoogleGenAI: FakeGoogleGenAI });
  await client.callGeminiJson(run('FACT_CHECKER'), 'system', 'prompt', {}, { GoogleGenAI: FakeGoogleGenAI });
  await client.callGeminiJson(judgeRun(), 'system', 'prompt', {}, { GoogleGenAI: FakeGoogleGenAI });
  // 예전 'deterministic scoring' 자리. scoring profile을 쓰는 production stage가 없어
  // thinking을 명시적으로 끈 background-context로 0을 검증한다.
  await client.callGeminiJson(run('BACKGROUND_CONTEXT'), 'system', 'prompt', {}, { GoogleGenAI: FakeGoogleGenAI });

  assert.deepEqual(
    FakeGoogleGenAI.requests.map(request => request.config.thinkingConfig),
    [
      { thinkingBudget: 512 },
      { thinkingBudget: 1024 },
      { thinkingBudget: 1024 },
      { thinkingBudget: 2048 },
      { thinkingBudget: 1024 },
      { thinkingBudget: 0 }
    ]
  );
});

test('stage-specific model routing selects the configured model for each newsroom stage', async () => {
  const client = loadClient({
    __omitDefaultGeminiModel: true,
    GEMINI_FALLBACK_MODELS: 'fallback-model',
    NEWSROOM_REPORTER_MODEL: 'reporter-model',
    NEWSROOM_EDITOR_MODEL: 'editor-model',
    NEWSROOM_FACTCHECK_MODEL: 'factcheck-model',
    NEWSROOM_REPAIR_MODEL: 'repair-model',
    NEWSROOM_JUDGE_MODEL: 'judge-model'
  });
  const FakeGoogleGenAI = fakeGemini([
    '{"ok":"reporter"}',
    '{"ok":"background"}',
    '{"ok":"editor"}',
    '{"ok":"judge"}',
    '{"ok":"factcheck"}',
    '{"ok":"factcheck-repair"}',
    '{"ok":"repair"}',
    '{"ok":"completion"}'
  ]);

  await client.callGeminiJson(run('REPORTER'), 'system', 'prompt', {}, { GoogleGenAI: FakeGoogleGenAI });
  await client.callGeminiJson(run('BACKGROUND_CONTEXT'), 'system', 'prompt', {}, { GoogleGenAI: FakeGoogleGenAI });
  await client.callGeminiJson(run('EDITOR'), 'system', 'prompt', {}, { GoogleGenAI: FakeGoogleGenAI });
  await client.callGeminiJson(judgeRun(), 'system', 'prompt', {}, { GoogleGenAI: FakeGoogleGenAI });
  await client.callGeminiJson(run('FACT_CHECKER'), 'system', 'prompt', {}, { GoogleGenAI: FakeGoogleGenAI });
  await client.callGeminiJson(run('FACT_CHECKER_REPAIR'), 'system', 'prompt', {}, { GoogleGenAI: FakeGoogleGenAI });
  await client.callGeminiJson(run('EDITOR_REPAIR'), 'system', 'prompt', {}, { GoogleGenAI: FakeGoogleGenAI });
  await client.callGeminiJson(run('EDITOR_COMPLETION'), 'system', 'prompt', {}, { GoogleGenAI: FakeGoogleGenAI });

  assert.deepEqual(
    FakeGoogleGenAI.requests.map(request => request.model),
    [
      'reporter-model',
      'reporter-model',
      'editor-model',
      'judge-model',
      'factcheck-model',
      'factcheck-model',
      'repair-model',
      'editor-model'
    ]
  );

  const diagnostics = client.getGeminiDiagnostics();
  assert.deepEqual(diagnostics.model_routing['editor#1'], {
    stage_key: 'editor#1',
    stage_id: 'editor',
    quality_attempt: 1,
    label: 'editor attempt 1/1',
    parent_run_key: null,
    stage_group: 'editor',
    stage_group_known: true,
    routing_warning: '',
    primary_model: 'editor-model',
    fallback_models: ['fallback-model'],
    primary_resolved_by: 'NEWSROOM_EDITOR_MODEL',
    resolved_by: 'NEWSROOM_EDITOR_MODEL',
    global_override_applied: false
  });
  assert.deepEqual(diagnostics.model_routing['fact_checker.repair#1'], {
    stage_key: 'fact_checker.repair#1',
    stage_id: 'fact_checker.repair',
    quality_attempt: 1,
    label: 'fact-checker repair attempt 1/1',
    parent_run_key: null,
    stage_group: 'factcheck',
    stage_group_known: true,
    routing_warning: '',
    primary_model: 'factcheck-model',
    fallback_models: ['fallback-model'],
    primary_resolved_by: 'NEWSROOM_FACTCHECK_MODEL',
    resolved_by: 'NEWSROOM_FACTCHECK_MODEL',
    global_override_applied: false
  });
  assert.deepEqual(diagnostics.model_routing['editor.public_article_judge#1'], {
    stage_key: 'editor.public_article_judge#1',
    stage_id: 'editor.public_article_judge',
    quality_attempt: 1,
    label: 'editor attempt 1/1 public article judge',
    parent_run_key: 'editor#1',
    stage_group: 'judge',
    stage_group_known: true,
    routing_warning: '',
    primary_model: 'judge-model',
    fallback_models: ['fallback-model'],
    primary_resolved_by: 'NEWSROOM_JUDGE_MODEL',
    resolved_by: 'NEWSROOM_JUDGE_MODEL',
    global_override_applied: false
  });
  assert.equal(client.getGeminiCostCalls()[2].stage_group, 'editor');
  assert.equal(client.getGeminiCostCalls()[2].resolved_by, 'NEWSROOM_EDITOR_MODEL');
  assert.equal(client.getGeminiCostCalls()[3].stage_group, 'judge');
  assert.equal(client.getGeminiCostCalls()[3].resolved_by, 'NEWSROOM_JUDGE_MODEL');
});

test('configured Gemini Pro model is rejected before API calls', () => {
  assert.throws(
    () => loadClient({ GEMINI_MODEL: 'gemini-2.5-pro' }),
    /Gemini Pro models are disabled; configured Pro model\(s\): gemini-2\.5-pro/
  );
});

test('usage metadata extraction supports Gemini SDK camelCase fields', () => {
  const client = loadClient();
  const usage = client.usageMetadataFromResponse({
    usageMetadata: {
      promptTokenCount: 1200,
      candidatesTokenCount: 300,
      thoughtsTokenCount: 20,
      cachedContentTokenCount: 100,
      totalTokenCount: 1520
    }
  });

  assert.deepEqual(usage, {
    usage_metadata_present: true,
    billing_usage_present: true,
    prompt_tokens: 1200,
    output_tokens: 300,
    thinking_tokens: 20,
    cached_tokens: 100,
    total_tokens: 1520
  });
});

test('usage metadata distinguishes supplied zero counters from missing or unusable counters', () => {
  const { usageMetadataFromResponse } = loadClient();
  for (const usageMetadata of [{}, { promptTokenCount: null }, { promptTokenCount: '' }]) {
    assert.equal(usageMetadataFromResponse({ usageMetadata }).usage_metadata_present, false);
  }
  const usage = usageMetadataFromResponse({ usageMetadata: { promptTokenCount: 0, totalTokenCount: 0 } });
  assert.equal(usage.usage_metadata_present, true);
  assert.equal(usage.prompt_tokens, 0);
  assert.equal(usage.total_tokens, 0);
});

test('cost estimation separates cached input and output including thinking tokens', () => {
  const client = loadClient();
  const cost = client.estimateCallCost('gemini-2.5-flash-lite', {
    prompt_tokens: 1000,
    output_tokens: 200,
    thinking_tokens: 50,
    cached_tokens: 100,
    total_tokens: 1250
  });

  assert.equal(cost.billable_input_tokens, 900);
  assert.equal(cost.billable_output_tokens, 250);
  assert.equal(cost.estimated_cost_usd, 0.000191);
  assert.equal(cost.pricing_usd_per_million.input_usd_per_million, 0.1);
  assert.equal(cost.pricing_usd_per_million.cached_input_usd_per_million, 0.01);
});

test('3.8 response crossing the pricing boundary retains the request-time rate', async t => {
  const client = loadClient({ GEMINI_MODEL: 'gemini-3.8-flash' });
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-31T23:59:59Z') });
  class BoundaryGemini {
    constructor() {
      this.models = { generateContent: async () => {
        t.mock.timers.setTime(Date.parse('2027-01-01T00:00:01Z'));
        return { text: () => '{"ok":true}', usageMetadata: {
          promptTokenCount: 1000, candidatesTokenCount: 100,
          thoughtsTokenCount: 25, cachedContentTokenCount: 100
        } };
      } };
    }
  }
  await client.callGeminiJson(run('EDITOR'), 'system', 'prompt', {}, { GoogleGenAI: BoundaryGemini });
  const calls = client.getGeminiCostCalls();
  assert.equal(calls[0].requested_at, '2026-12-31T23:59:59.000Z');
  assert.equal(calls[0].estimated_cost_usd, 0.00115125);
  // A subsequent request actually starts after the boundary and pays the new rate.
  await client.callGeminiJson(run('EDITOR'), 'system', 'prompt', {}, { GoogleGenAI: BoundaryGemini });
  assert.equal(client.getGeminiCostCalls()[1].estimated_cost_usd, 0.0023025);
});

test('Gemini 3.5 Flash-Lite estimates stable Standard rates with reasoning and cached tokens', () => {
  const client = loadClient();
  const usage = { prompt_tokens: 1_000_000, cached_tokens: 250_000, output_tokens: 400_000, thinking_tokens: 100_000 };
  const cost = client.estimateCallCost('gemini-3.5-flash-lite', usage, '2026-11-30');
  assert.equal(cost.estimated_cost_usd, 1.4825);
  assert.equal(client.findPricing('gemini-3.5-flash-lite-preview'), null);
});

test('Gemini 3.5 Flash pricing uses official standard rates for stable model only', () => {
  const client = loadClient();

  assert.deepEqual(client.findPricing('gemini-3.5-flash'), {
    input_usd_per_million: 1.5,
    output_usd_per_million: 9,
    cached_input_usd_per_million: 0.15,
    large_prompt_threshold_tokens: null,
    large_prompt_applied: false
  });
  assert.equal(client.findPricing('gemini-3.5-flash-preview'), null);
  const cost = client.estimateCallCost('gemini-3.5-flash', {
    prompt_tokens: 1000,
    output_tokens: 100,
    thinking_tokens: 25,
    cached_tokens: 100,
    total_tokens: 1125
  });
  assert.equal(cost.estimated_cost_usd, 0.00249);
  assert.equal(cost.pricing_warning, '');
});

test('cost report aggregates calls and emits warning-only threshold messages', () => {
  const client = loadClient();
  const calls = [
    {
      stage: 'reporter',
      model: 'gemini-2.5-flash',
      attempt: 1,
      prompt_tokens: 1000,
      output_tokens: 100,
      thinking_tokens: 0,
      cached_tokens: 0,
      total_tokens: 1100,
      billable_input_tokens: 1000,
      billable_output_tokens: 100,
      estimated_cost_usd: 0.00055
    },
    {
      stage: 'editor',
      model: 'gemini-2.5-flash',
      attempt: 1,
      prompt_tokens: 2000,
      output_tokens: 200,
      thinking_tokens: 0,
      cached_tokens: 0,
      total_tokens: 2200,
      billable_input_tokens: 2000,
      billable_output_tokens: 200,
      estimated_cost_usd: 0.0011
    }
  ];

  const report = client.buildCostReport({
    date: '2026-05-04',
    calls,
    warnCostUsd: 0.001,
    maxCostUsd: 0.002
  });

  assert.equal(report.enforcement, 'warning-only');
  assert.equal(report.totals.request_count, 2);
  assert.equal(report.totals.prompt_tokens, 3000);
  assert.equal(report.totals.estimated_cost_usd, 0.00165);
  assert.ok(report.warnings.some(item => item.includes('NEWSROOM_WARN_COST_USD')));
  assert.equal(report.warnings.some(item => item.includes('NEWSROOM_MAX_COST_USD')), false);
  assert.match(client.buildCostReportMarkdown(report), /Estimated cost USD: 0\.001650/);
  assert.match(client.buildCostReportMarkdown(report), /\| Provider \| Stage \| Group \| Primary \| Attempt Model \| Resolved By \| Fallbacks \|/);
  assert.match(client.buildCostReportMarkdown(report), /Pro policy: disabled/);
  assert.doesNotMatch(client.buildCostReportMarkdown(report), /Pro escalation/);
  assert.doesNotMatch(client.buildCostReportMarkdown(report), /Pro model allowed/);
  assert.doesNotMatch(client.buildCostReportMarkdown(report), /manual_pro_fallback/);
});

test('default stage model synthetic usage keeps cost thresholds warning-only', () => {
  const client = loadClient();
  const calls = [
    {
      stage: 'reporter attempt 1/1',
      stage_group: 'reporter',
      model: 'gemini-2.5-flash',
      attempt: 1,
      prompt_tokens: 1000,
      output_tokens: 100,
      thinking_tokens: 0,
      cached_tokens: 0,
      total_tokens: 1100,
      billable_input_tokens: 1000,
      billable_output_tokens: 100,
      estimated_cost_usd: 0.00055
    },
    {
      stage: 'editor attempt 1/1',
      stage_group: 'editor',
      model: 'gemini-3.5-flash',
      attempt: 1,
      prompt_tokens: 2000,
      output_tokens: 200,
      thinking_tokens: 50,
      cached_tokens: 0,
      total_tokens: 2250,
      billable_input_tokens: 2000,
      billable_output_tokens: 250,
      estimated_cost_usd: 0.00525
    },
    {
      stage: 'fact-checker attempt 1/1',
      stage_group: 'factcheck',
      model: 'gemini-2.5-flash',
      attempt: 1,
      prompt_tokens: 1000,
      output_tokens: 100,
      thinking_tokens: 0,
      cached_tokens: 0,
      total_tokens: 1100,
      billable_input_tokens: 1000,
      billable_output_tokens: 100,
      estimated_cost_usd: 0.00055
    },
    {
      stage: 'editor repair attempt 1/1',
      stage_group: 'repair',
      model: 'gemini-3.5-flash',
      attempt: 1,
      prompt_tokens: 2000,
      output_tokens: 200,
      thinking_tokens: 50,
      cached_tokens: 0,
      total_tokens: 2250,
      billable_input_tokens: 2000,
      billable_output_tokens: 250,
      estimated_cost_usd: 0.00525
    }
  ];

  const report = client.buildCostReport({
    date: '2026-05-04',
    calls,
    warnCostUsd: 0.001,
    maxCostUsd: 0.002
  });

  assert.equal(report.enforcement, 'warning-only');
  assert.equal(report.totals.estimated_cost_usd, 0.0116);
  assert.ok(report.warnings.some(item => item.includes('NEWSROOM_WARN_COST_USD')));
  assert.ok(report.warnings.some(item => item.includes('NEWSROOM_MAX_COST_USD')));
  assert.ok(report.warnings.every(item => !item.includes('failed')));
});

test('cost report keeps call-level Pro audit marker while policy remains disabled', () => {
  const client = loadClient();
  const report = client.buildCostReport({
    date: '2026-05-04',
    calls: [{
      provider: 'gemini',
      stage_key: 'synthetic_audit#1',
      label: 'synthetic audit',
      stage_group: 'reporter',
      model: 'gemini-2.5-pro',
      attempt: 1,
      prompt_tokens: 1000,
      output_tokens: 100,
      thinking_tokens: 0,
      cached_tokens: 0,
      total_tokens: 1100,
      billable_input_tokens: 1000,
      billable_output_tokens: 100,
      estimated_cost_usd: 0.00055,
      pro_model: true
    }]
  });
  assert.deepEqual(report.pro_policy, { status: 'disabled' });
  assert.ok(report.warnings.some(item => item.includes('Pro policy is disabled')));
  assert.match(client.buildCostReportMarkdown(report), /\| gemini \| synthetic audit /);
  assert.match(client.buildCostReportMarkdown(report), /Pro policy: disabled/);
  assert.doesNotMatch(client.buildCostReportMarkdown(report), /Pro escalation/);
  assert.doesNotMatch(client.buildCostReportMarkdown(report), /Pro model allowed/);
});
