const { ensureArray } = require('../common/value-coercion');
const { STAGE_KEY_FORMAT } = require('./stage-catalog');
const TOKENS_PER_MILLION = 1000000;

function number(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function roundUsd(value) {
  return Number(value.toFixed(8));
}

// 이전 리포트의 호출도 judge 병합 시 같은 기준으로 판정한다.
function normalizeCostCall(call) {
  const amount = call.estimated_cost_usd;
  let reason = call.unmeasured_reason;
  if (!reason && call.response_received === false) reason = 'api_error';
  if (!reason && call.usage_metadata_present === false) reason = 'missing_usage';
  if (!reason && (!Number.isFinite(amount) || amount < 0)) reason = 'unknown_cost';
  return { ...call, estimated_cost_usd: reason ? null : amount, unmeasured_reason: reason || null };
}

function emptyCostTotals() {
  return {
    request_count: 0,
    unmeasured_request_count: 0,
    unmeasured_reasons: {},
    prompt_tokens: null,
    output_tokens: null,
    thinking_tokens: null,
    cached_tokens: null,
    total_tokens: null,
    billable_input_tokens: null,
    billable_output_tokens: null,
    estimated_cost_usd: 0
  };
}

function addCostTotals(target, call) {
  target.request_count += 1;
  for (const field of [
    'prompt_tokens',
    'output_tokens',
    'thinking_tokens',
    'cached_tokens',
    'total_tokens',
    'billable_input_tokens',
    'billable_output_tokens'
  ]) {
    if (Number.isSafeInteger(call[field]) && call[field] >= 0) {
      target[field] = (target[field] ?? 0) + call[field];
    }
  }
  const reason = call.unmeasured_reason;
  if (reason) {
    target.unmeasured_request_count += 1;
    target.unmeasured_reasons[reason] = (target.unmeasured_reasons[reason] || 0) + 1;
  } else {
    target.estimated_cost_usd += call.estimated_cost_usd;
  }
}

function finalizeCostTotals(totals) {
  const count = totals.request_count;
  const measured = count - totals.unmeasured_request_count;
  return {
    ...totals,
    measured_request_count: measured,
    cost_coverage_percent: count ? Number((100 * measured / count).toFixed(2)) : null,
    estimated_cost_usd: measured ? roundUsd(totals.estimated_cost_usd) : null
  };
}

function formatCostCoverage(totals) {
  if (!totals.request_count) return 'n/a (0/0)';
  return `${totals.cost_coverage_percent}% (${totals.measured_request_count}/${totals.request_count})`;
}

function formatEstimatedCost({ estimated_cost_usd: amount, unmeasured_request_count: excluded }) {
  if (!Number.isFinite(amount)) return 'n/a';
  // 가격표의 작은 단가도 JSON에 보존한 8자리까지 표시한다.
  const short = amount.toFixed(6);
  const usd = Number(short) === amount ? short : amount.toFixed(8);
  return usd + (excluded ? ' (partial)' : '');
}

function groupedCostTotals(calls, field) {
  const groups = new Map();
  for (const call of ensureArray(calls)) {
    const key = String(call[field] || 'unknown');
    if (!groups.has(key)) groups.set(key, emptyCostTotals());
    addCostTotals(groups.get(key), call);
  }
  return [...groups.entries()]
    .map(([name, totals]) => ({
      [field]: name,
      ...finalizeCostTotals(totals)
    }))
    .sort((a, b) => b.estimated_cost_usd - a.estimated_cost_usd || String(a[field]).localeCompare(String(b[field])));
}

// 사람이 읽는 자리에 쓸 호출 이름. 집계 키는 canonical stage key지만 리포트 본문과 경고문은
// label을 쓴다 -- 사람이 이미 그 문자열로 과거호를 읽어 왔다.
function callDisplayName(call) {
  return call.label || call.stage_key || 'unknown';
}

function pricingSourceForCalls(calls, fallback = null) {
  const sources = [...new Set(ensureArray(calls).map(call => call.pricing_source).filter(Boolean))];
  if (sources.length === 1) return sources[0];
  if (sources.length > 1) return 'multiple';
  return fallback;
}

function buildCostReport({
  date = '',
  calls: rawCalls = [],
  warnCostUsd = 0.15,
  maxCostUsd = 0.25,
  generatedAt = new Date().toISOString(),
  proPolicy = null,
  pricingSource = null
} = {}) {
  const totals = emptyCostTotals();
  const warnings = [];
  const calls = ensureArray(rawCalls).map(normalizeCostCall);
  for (const call of calls) {
    addCostTotals(totals, call);
    if (call.pricing_warning) warnings.push(call.pricing_warning);
    if (call.unmeasured_reason === 'missing_usage') {
      warnings.push(`No usage metadata for ${callDisplayName(call)} using ${call.model || 'unknown'}.`);
    }
  }
  const finalTotals = finalizeCostTotals(totals);
  if (warnCostUsd > 0 && finalTotals.estimated_cost_usd >= warnCostUsd) {
    warnings.push(`Estimated LLM cost ${finalTotals.estimated_cost_usd} USD reached NEWSROOM_WARN_COST_USD ${warnCostUsd} USD.`);
  }
  if (maxCostUsd > 0 && finalTotals.estimated_cost_usd >= maxCostUsd) {
    warnings.push(`Estimated LLM cost ${finalTotals.estimated_cost_usd} USD reached NEWSROOM_MAX_COST_USD ${maxCostUsd} USD. This PR is warning-only.`);
  }
  const proCalls = calls.filter(call => call.provider === 'gemini' && call.pro_model === true);
  if (proCalls.length > 0) {
    warnings.push(`Gemini Pro model call recorded in ${proCalls.length} call(s) while Pro policy is disabled.`);
  }
  return {
    schema_version: 1,
    // by_stage의 그룹 키와 calls[].stage_key가 어느 형식인지 알리는 표식(#982).
    stage_key_format: STAGE_KEY_FORMAT,
    date,
    generated_at: generatedAt,
    currency: 'USD',
    pricing_source: pricingSourceForCalls(calls, pricingSource),
    enforcement: 'warning-only',
    warning_threshold_usd: warnCostUsd,
    max_threshold_usd: maxCostUsd,
    pro_policy: proPolicy,
    totals: finalTotals,
    by_provider: groupedCostTotals(calls, 'provider'),
    by_stage: groupedCostTotals(calls, 'stage_key'),
    by_model: groupedCostTotals(calls, 'model'),
    calls,
    warnings: [...new Set(warnings)]
  };
}

function buildCostReportMarkdown(report) {
  const totals = report.totals || finalizeCostTotals(emptyCostTotals());
  const calls = ensureArray(report.calls);
  const reasons = Object.entries(totals.unmeasured_reasons || {})
    .map(([reason, count]) => `${reason} (${count})`).join(', ') || 'none';
  const callRows = calls.map(call => [
    `| ${call.provider || 'unknown'} `,
    ` ${callDisplayName(call)} `,
    ` ${call.stage_group || 'unknown'} `,
    ` ${call.primary_model || call.model || 'unknown'} `,
    ` ${call.attempt_model || call.model || 'unknown'} `,
    ` ${call.resolved_by || call.attempt_resolved_by || 'unknown'} `,
    ` ${ensureArray(call.fallback_models).join(', ') || 'none'} `,
    ` ${call.model || 'unknown'} `,
    ` ${call.attempt || 0} `,
    ` ${call.prompt_tokens ?? 'n/a'} `,
    ` ${call.output_tokens ?? 'n/a'} `,
    ` ${call.thinking_tokens ?? 'n/a'} `,
    ` ${call.thinking_budget_requested ?? 'n/a'} `,
    // 3.x는 budget 숫자 대신 thinkingLevel을 적용하므로 그 값을 Applied Budget 칸에 찍는다(#1204).
    ` ${call.thinking_level ?? call.thinking_budget_applied ?? 'n/a'} `,
    ` ${call.cached_tokens ?? 'n/a'} `,
    ` ${call.pro_model === true ? 'yes' : 'no'} `,
    ` ${formatEstimatedCost(call)} `,
    ` ${call.unmeasured_reason || '-'} |`
  ].join('|')).join('\n');
  const warnings = ensureArray(report.warnings).map(item => `- ${item}`).join('\n') || '- none';
  const proPolicy = report.pro_policy || {};
  const proPolicyStatus = proPolicy.status || 'n/a';
  return `# LLM cost report - ${report.date || 'unknown'}

## Summary

- Enforcement: ${report.enforcement || 'warning-only'}
- Pricing source: ${report.pricing_source || 'n/a'}
- Warning threshold USD: ${report.warning_threshold_usd}
- Max threshold USD: ${report.max_threshold_usd}
- Pro policy: ${proPolicyStatus}
- Request count: ${totals.request_count || 0}
- Prompt tokens: ${totals.prompt_tokens ?? 'n/a'}
- Output tokens: ${totals.output_tokens ?? 'n/a'}
- Thinking tokens: ${totals.thinking_tokens ?? 'n/a'}
- Cached tokens: ${totals.cached_tokens ?? 'n/a'}
- Total tokens: ${totals.total_tokens ?? 'n/a'}
- Estimated cost USD: ${formatEstimatedCost(totals)}
- Cost coverage: ${formatCostCoverage(totals)}
- Requests excluded from cost: ${totals.unmeasured_request_count || 0}
- Exclusion reasons: ${reasons}

## Calls

${calls.length ? `| Provider | Stage | Group | Primary | Attempt Model | Resolved By | Fallbacks | Model | Attempt | Prompt | Output | Thinking | Requested Budget | Applied Budget | Cached | Pro | Estimated USD | Exclusion reason |
| --- | --- | --- | --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: | --- |
${callRows}` : 'No requests.'}

## Warnings

${warnings}
`;
}

module.exports = {
  TOKENS_PER_MILLION,
  buildCostReport,
  buildCostReportMarkdown,
  ensureArray,
  formatCostCoverage,
  formatEstimatedCost,
  normalizeCostCall,
  number,
  roundUsd
};
