const assert = require('node:assert/strict');
const test = require('node:test');
const { buildCostReport, buildCostReportMarkdown } = require('../../../llm/llm-cost');
const { estimateCallCost } = require('../../../llm/providers/gemini-provider');

test('no requests, no measured requests and a measured zero have distinct summaries', () => {
  const empty = buildCostReport();
  assert.equal(empty.totals.cost_coverage_percent, null);
  assert.equal(empty.totals.estimated_cost_usd, null);
  assert.match(buildCostReportMarkdown(empty), /No requests\./);
  assert.doesNotMatch(buildCostReportMarkdown(empty), /0\.000000|undefined|NaN/);

  const usage = { prompt_tokens: 100, output_tokens: 10 };
  const unknown = buildCostReport({ calls: [
    estimateCallCost('unknown', usage),
    estimateCallCost('gemini-3.8-flash', { ...usage, cached_tokens: 101 }),
    { estimated_cost_usd: null },
    { estimated_cost_usd: 0, usage_metadata_present: false }
  ] });
  assert.equal(unknown.totals.cost_coverage_percent, 0);
  assert.equal(unknown.totals.billable_output_tokens, 10);
  assert.equal(unknown.totals.estimated_cost_usd, null);
  assert.deepEqual(unknown.totals.unmeasured_reasons, {
    unknown_pricing: 1, invalid_usage: 1, unknown_cost: 1, missing_usage: 1
  });
  assert.ok(unknown.calls.every(call => call.estimated_cost_usd === null));
  assert.match(buildCostReportMarkdown(unknown), /Cost coverage: 0% \(0\/4\)/);
  const zero = buildCostReport({ calls: [{ estimated_cost_usd: 0 }] });
  assert.equal(zero.totals.cost_coverage_percent, 100);
  assert.equal(zero.totals.estimated_cost_usd, 0);
  assert.doesNotMatch(buildCostReportMarkdown(zero), /partial/);
});

test('a small measured charge remains visible in the summary and call row', () => {
  const cost = estimateCallCost('gemini-2.5-flash-lite', { prompt_tokens: 1, output_tokens: 0 });
  const report = buildCostReport({ calls: [cost] });
  const markdown = buildCostReportMarkdown(report);
  assert.equal(report.totals.estimated_cost_usd, 0.0000001);
  assert.equal(markdown.match(/0\.00000010/g).length, 2);
  assert.match(markdown, /Output tokens: 0/);
  const timeout = buildCostReport({ calls: [{ response_received: false, unmeasured_reason: 'timeout' }] });
  assert.equal(timeout.totals.output_tokens, null);
  assert.match(buildCostReportMarkdown(timeout), /Output tokens: n\/a/);
});

test('each grouping reconciles to the measured subtotal and keeps warnings advisory', () => {
  const report = buildCostReport({ calls: [
    { provider: 'a', stage_key: 'editor#1', model: 'm1', estimated_cost_usd: 0.25 },
    { provider: 'a', stage_key: 'reporter#1', model: 'm2', estimated_cost_usd: 0 },
    { provider: 'b', stage_key: 'editor#1', model: 'm2', estimated_cost_usd: null, unmeasured_reason: 'timeout' }
  ] });
  assert.equal(report.enforcement, 'warning-only');
  assert.equal(report.warnings.length, 2);
  assert.equal(report.totals.cost_coverage_percent, 66.67);
  assert.equal(report.by_provider.find(row => row.provider === 'b').estimated_cost_usd, null);
  assert.equal(report.by_model.find(row => row.model === 'm2').cost_coverage_percent, 50);
  for (const rows of [report.by_provider, report.by_model, report.by_stage]) {
    for (const field of ['request_count', 'measured_request_count', 'unmeasured_request_count', 'estimated_cost_usd']) {
      assert.equal(rows.reduce((sum, row) => sum + (row[field] ?? 0), 0), report.totals[field]);
    }
    assert.equal(rows.reduce((sum, row) => sum + (row.unmeasured_reasons.timeout ?? 0), 0), 1);
  }
  const markdown = buildCostReportMarkdown(report);
  assert.match(markdown, /Estimated cost USD: 0\.250000 \(partial\)/);
  assert.match(markdown, /Exclusion reasons: timeout \(1\)/);
});
