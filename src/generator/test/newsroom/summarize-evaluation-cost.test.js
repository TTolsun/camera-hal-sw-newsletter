const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const test = require('node:test');
const { summarizeEvaluationCost } = require('../../publish/summarize-evaluation-cost');
const run = { runId: 'evaluation-1', mode: 'fresh' };

test('evaluation costs preserve observed zero, missing usage and unpriced responses', () => {
  const call = { stage_id: 'editor', attempt: 1, attempt_model: 'requested-alias', fallback_index: null };
  const zeroTokens = { prompt_tokens: 0, output_tokens: 0, thinking_tokens: 0, cached_tokens: 0, total_tokens: 0 };
  const report = summarizeEvaluationCost({
    calls: [
      { ...call, ...zeroTokens, usage_metadata_present: true, estimated_cost_usd: 0 },
      { ...call, usage_metadata_present: false, prompt_tokens: 0, estimated_cost_usd: 0, attempt: 2 },
      { ...call, usage_metadata_present: true, prompt_tokens: 10, estimated_cost_usd: null, fallback_index: 0 },
      { ...call, stage_id: 'fact_checker', usage_metadata_present: true, estimated_cost_usd: 0 }
    ]
  }, run);

  assert.equal(report.totals.recorded_responses, 4);
  assert.equal(report.totals.api_retry_responses, 1);
  assert.equal(report.totals.fallback_responses, 1);
  assert.equal(report.totals.unpriced_responses, 3);
  assert.equal(report.totals.responses_without_usage, 1);
  assert.equal(report.totals.responses_with_partial_usage, 2);
  assert.equal(report.totals.known_estimated_cost_usd, 0);
  assert.equal(report.totals.prompt_tokens, 10);
  assert.equal(report.by_stage[1].known_estimated_cost_usd, null);
  assert.equal(report.calls[0].requested_model, 'requested-alias');
  assert.equal(report.calls[0].reported_model_version, null);
  assert.equal(report.calls[0].latency_ms, null);
  assert.equal(report.calls[1].prompt_tokens, null);
});

test('evaluation costs treat an empty calls array as no measured cost and reject another report shape', () => {
  assert.equal(summarizeEvaluationCost({ calls: [] }, run).totals.known_estimated_cost_usd, null);
  assert.throws(() => summarizeEvaluationCost({ totals: {} }, run), /calls array/);
});

test('evaluation costs honor an explicit billing usage gap while preserving legacy report costs', () => {
  const call = { stage_id: 'editor', usage_metadata_present: true, prompt_tokens: 150, estimated_cost_usd: 0.02 };
  const report = summarizeEvaluationCost({
    calls: [call, { ...call, billing_usage_present: false }, { ...call, estimated_cost_usd: null }]
  }, run);

  assert.equal(report.totals.known_estimated_cost_usd, 0.02);
  assert.equal(report.totals.unpriced_responses, 2);
  assert.equal(report.totals.responses_without_billing_usage, 1);
  assert.equal(report.calls[1].prompt_tokens, 150);
  assert.equal(report.calls[1].estimated_cost_usd, null);
});

test('evaluation labels one run and counts its generation, revisions and translation once', () => {
  const date = '2026-11-23';
  const call = (stage_id, estimated_cost_usd) => ({ stage_id, estimated_cost_usd, usage_metadata_present: true });
  const generation = { date, calls: [call('editor', 0.1), call('editor.repair', 0.2)] };
  const issue = { date, weekly_key: '2026-W48', title: 'Baseline' };
  const issueBytes = Buffer.from(JSON.stringify(issue));
  const sourceHash = 'sha256:' + createHash('sha256').update(issueBytes).digest('hex');
  const translation = {
    date, weekly_key: issue.weekly_key, source_hash: sourceHash,
    calls: [{ ...call('translate', 0.03), quality_attempt: 2, attempt: 1 }]
  };
  const report = summarizeEvaluationCost(generation, { ...run, mode: 'cached_replay', translation, issueBytes });

  assert.equal(report.run_id, run.runId);
  assert.equal(report.mode, 'cached_replay');
  assert.equal(report.totals.known_estimated_cost_usd, 0.33);
  assert.equal(report.generation.by_phase.first_pass.known_estimated_cost_usd, 0.1);
  assert.equal(report.generation.by_phase.revision.known_estimated_cost_usd, 0.2);
  assert.equal(report.translation.totals.known_estimated_cost_usd, 0.03);
  assert.equal(report.translation.totals.quality_retry_responses, 1);
  assert.equal(report.translation.totals.api_retry_responses, 0);
  assert.equal(summarizeEvaluationCost(generation, run).translation, null);
  assert.equal(summarizeEvaluationCost(generation, run).translation_report_present, false);
  assert.throws(() => summarizeEvaluationCost(generation, { ...run, translation: generation }), /separate translation report/);
  assert.throws(() => summarizeEvaluationCost(generation, { ...run, translation: { ...translation, date: 'wrong' } }), /matching date/);
  const sameDateOtherRun = Buffer.from(JSON.stringify({ ...issue, title: 'Other output' }));
  assert.throws(() => summarizeEvaluationCost(generation, { ...run, translation, issueBytes: sameDateOtherRun }), /does not match the Korean issue/);
});
