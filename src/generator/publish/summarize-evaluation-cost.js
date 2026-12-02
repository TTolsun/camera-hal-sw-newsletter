const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { roundUsd } = require('../../shared/llm/llm-cost');

const TOKEN_FIELDS = ['prompt_tokens', 'output_tokens', 'thinking_tokens', 'cached_tokens', 'total_tokens'];
const RUN_MODES = ['fresh', 'cached_replay', 'forced_fallback'];
const FINALIZATION_STAGES = new Set(['weekly_merge', 'intro_letter', 'intro_letter_review']);

function isNonNegativeNumber(value) {
  return Number.isFinite(value) && value >= 0;
}

function summarizeCalls(calls) {
  const priced = calls.filter(call => call.estimated_cost_usd !== null);
  const measured = calls.filter(call => call.usage_metadata_present === true);
  return {
    recorded_responses: calls.length,
    api_retry_responses: calls.filter(call => call.retry === true).length,
    quality_retry_responses: calls.filter(call => call.quality_attempt > 1).length,
    fallback_responses: calls.filter(call => call.fallback === true).length,
    unpriced_responses: calls.length - priced.length,
    responses_without_usage: calls.length - measured.length,
    responses_without_billing_usage: calls.filter(call => call.billing_usage_present === false).length,
    responses_with_partial_usage: measured.filter(call => TOKEN_FIELDS.some(field => call[field] === null)).length,
    known_estimated_cost_usd: priced.length
      ? roundUsd(priced.reduce((sum, call) => sum + call.estimated_cost_usd, 0))
      : null,
    ...Object.fromEntries(TOKEN_FIELDS.map(field => {
      const observed = measured.map(call => call[field]).filter(isNonNegativeNumber);
      return [field, observed.length ? observed.reduce((sum, value) => sum + value, 0) : null];
    }))
  };
}

function normalizeCall(call) {
  const routeKnown = Object.hasOwn(call, 'fallback_index');
  const tokens = Object.fromEntries(TOKEN_FIELDS.map(field => [
    field,
    call.usage_metadata_present === true && isNonNegativeNumber(call[field]) ? call[field] : null
  ]));
  const costKnown = call.usage_metadata_present === true && call.billing_usage_present !== false &&
    isNonNegativeNumber(call.estimated_cost_usd) &&
    (call.estimated_cost_usd > 0 || TOKEN_FIELDS.every(field => tokens[field] !== null));
  return {
    stage_id: call.stage_id || 'unknown',
    stage_key: call.stage_key || null,
    parent_run_key: call.parent_run_key || null,
    quality_attempt: call.quality_attempt ?? null,
    provider: call.provider || null,
    requested_model: call.attempt_model || call.model || null,
    reported_model_version: call.reported_model_version || null,
    api_attempt: call.attempt ?? null,
    fallback_index: call.fallback_index ?? null,
    fallback: routeKnown ? Number.isInteger(call.fallback_index) : null,
    retry: Number.isInteger(call.attempt) ? call.attempt > 1 : null,
    requested_at: call.requested_at || null,
    latency_ms: isNonNegativeNumber(call.latency_ms) ? call.latency_ms : null,
    usage_metadata_present: call.usage_metadata_present ?? null,
    billing_usage_present: call.billing_usage_present ?? null,
    ...tokens,
    estimated_cost_usd: costKnown ? call.estimated_cost_usd : null
  };
}

function readCalls(report) {
  if (!Array.isArray(report?.calls) || report.calls.some(call => !call || typeof call !== 'object')) {
    throw new TypeError('Expected a cost report JSON with a calls array');
  }
  return report.calls.map(normalizeCall);
}

function generationPhase(call) {
  if (call.stage_id === 'unknown') return 'unknown';
  if (call.stage_id === 'post_generation_quality_judge') return 'post_generation_judge';
  if (FINALIZATION_STAGES.has(call.stage_id)) return 'finalization';
  if (call.quality_attempt > 1 || /(?:^|[._])(?:repair|completion)(?:$|[._])/.test(call.stage_id)) {
    return 'revision';
  }
  return 'first_pass';
}

function summarizeEvaluationCost(report, { runId, mode, translation = null, issueBytes = null } = {}) {
  if (!runId || !RUN_MODES.includes(mode)) throw new TypeError('Expected a run ID and evaluation mode');
  const generationCalls = readCalls(report);
  const translationCalls = translation ? readCalls(translation) : [];
  if (generationCalls.some(call => call.stage_id === 'translate') ||
      translationCalls.some(call => call.stage_id !== 'translate')) {
    throw new TypeError('Use the final generation report and a separate translation report');
  }
  if (translation && (translation.date !== report.date || !translation.weekly_key || !translation.source_hash)) {
    throw new TypeError('Translation must carry its weekly key, Korean source hash and matching date');
  }
  if (translation) {
    if (!Buffer.isBuffer(issueBytes)) throw new TypeError('Expected the Korean issue bytes from this run');
    const sourceHash = 'sha256:' + createHash('sha256').update(issueBytes).digest('hex');
    const issue = JSON.parse(issueBytes.toString('utf8'));
    if (translation.source_hash !== sourceHash || translation.weekly_key !== issue.weekly_key) {
      throw new TypeError('Translation does not match the Korean issue in this run');
    }
  }

  const calls = [...generationCalls, ...translationCalls];
  const byStage = Object.groupBy(calls, call => call.stage_id);
  const byPhase = Object.groupBy(generationCalls, generationPhase);
  return {
    run_id: runId,
    mode,
    date: report.date ?? null,
    totals: summarizeCalls(calls),
    translation_report_present: translation !== null,
    generation: {
      totals: summarizeCalls(generationCalls),
      by_phase: Object.fromEntries(Object.entries(byPhase).map(([phase, phaseCalls]) => [
        phase, summarizeCalls(phaseCalls)
      ]))
    },
    translation: translation ? {
      weekly_key: translation.weekly_key,
      source_hash: translation.source_hash,
      totals: summarizeCalls(translationCalls)
    } : null,
    by_stage: Object.entries(byStage).map(([stageId, stageCalls]) => ({
      stage_id: stageId,
      ...summarizeCalls(stageCalls)
    })),
    calls
  };
}

if (require.main === module) {
  const [mode, runId, runDirectory, ...extra] = process.argv.slice(2);
  if (!mode || !runId || !runDirectory || extra.length) {
    console.error('Usage: node src/generator/publish/summarize-evaluation-cost.js <mode> <run-id> <run-directory>');
    process.exitCode = 1;
  } else {
    const report = JSON.parse(fs.readFileSync(path.join(runDirectory, 'newsroom-cost-report.json'), 'utf8'));
    const translationPath = path.join(runDirectory, 'translation-cost-report.json');
    const translation = fs.existsSync(translationPath) ? JSON.parse(fs.readFileSync(translationPath, 'utf8')) : null;
    const issueBytes = translation ? fs.readFileSync(path.join(runDirectory, 'issue.json')) : null;
    console.log(JSON.stringify(summarizeEvaluationCost(report, { mode, runId, translation, issueBytes }), null, 2));
  }
}

module.exports = { summarizeEvaluationCost };
