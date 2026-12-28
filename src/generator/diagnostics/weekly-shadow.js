'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { resolveCandidateInputArtifact } = require('../../shared/common/candidate-artifacts');
const { readRuntimeConfig } = require('../../shared/common/runtime-config');
const { buildShortlistReport } = require('../select/newsroom-selection');
const { decisions } = require('../select/issue-events');
const { buildReferenceArticlesForIssue } = require('../render/reference-articles');
const { assessEvents } = require('./weekly-replay');
const { geminiUsageBudget } = require('../../../config/newsroom-budget.json');

function selectionFingerprint(options) {
  const hash = createHash('sha256').update(JSON.stringify({
    policy: require('../../shared/config/newsletter-policy.json'), window: options.selectionWindowPolicy, cap: options.cap
  }));
  for (const file of ['../../shared/domain/camera-review', '../../shared/domain/release-signals',
    '../select/newsroom-selection', '../select/productivity-review', '../select/issue-events', '../select/selection-candidate-scoring',
    '../render/reference-articles', './weekly-replay', './weekly-shadow']) {
    hash.update(fs.readFileSync(require.resolve(file), 'utf8').replace(/\r\n/g, '\n'));
  }
  return hash.digest('hex');
}

function compareSelection(date, bytes, options = {}, events) {
  const input = JSON.parse(bytes);
  if (!Array.isArray(input.candidates) || (input.date || input.newsletter_date) !== date) throw new Error('Invalid shadow date or candidates');
  function select(issuePlanning) {
    const report = buildShortlistReport(date, structuredClone(input), { ...options, issuePlanning });
    const references = buildReferenceArticlesForIssue(report);
    const selected = report.selected_articles.map(item => item.url);
    const ledger = decisions(input.candidates, report, references);
    const review = assessEvents(events, new Set(input.candidates.map(item => item.url)), new Set(report.eligible_candidate_urls), new Set(selected));
    return { selected, references: references.map(item => item.url), selection_ready: report.publish_ready,
      review, ledger, errors: report.selection_errors };
  }
  const baseline = select(false);
  const planned = select(true);
  return {
    version: 1, date, scope: 'selection_only', input_sha256: createHash('sha256').update(bytes).digest('hex'),
    input_count: input.candidates.length, selection_sha256: selectionFingerprint(options), baseline, planned,
    added: planned.selected.filter(url => !baseline.selected.includes(url)),
    displaced: baseline.selected.filter(url => !planned.selected.includes(url)),
    usage: { model_calls: 0, external_requests: 0 }, reader_review: null
  };
}

function validUsage(usage) {
  return ['requests', 'bytes', 'model_calls', 'tokens', 'cost_usd', 'retries', 'duration_ms'].every(key =>
    Number.isFinite(usage?.[key]) && usage[key] >= 0) && usage.model_calls > 0 && usage.tokens > 0 &&
    usage.duration_ms > 0 && usage.model_calls <= geminiUsageBudget.hardLimitCallsPerRun;
}

function validSelection(result, count) {
  const rows = result?.ledger?.rows;
  return result?.selection_ready === true && !result.errors?.length &&
    Array.isArray(rows) && rows.length === count && rows.some(row => row?.state === 'main') &&
    rows.every((row, index) => row?.input_index === index && typeof row.reason === 'string' && row.reason.trim() &&
      ['main', 'brief', 'integrated', 'hold', 'exclude'].includes(row.state));
}

function readiness(reports) {
  const reasons = new Set();
  if (!Array.isArray(reports) || reports.length !== 2 || !reports.every(run =>
    /^\d{4}-\d{2}-\d{2}$/.test(run?.date) && Number.isFinite(Date.parse(run.date)) &&
    new Date(run.date).toISOString().slice(0, 10) === run.date) ||
      Date.parse(reports[1]?.date) - Date.parse(reports[0]?.date) !== 7 * 86400000) {
    return { ready_for_review: false, reasons: ['two_consecutive_weeks_required'] };
  }
  for (const run of reports) {
    if (!/^[a-f0-9]{64}$/.test(run.selection_sha256 || '') || run.selection_sha256 !== reports[0].selection_sha256) {
      reasons.add('inconsistent_selection_policy');
    }
    if (!/^[a-f0-9]{64}$/.test(run.input_sha256 || '') || reports[0].input_sha256 === reports[1].input_sha256 ||
        !validSelection(run.baseline, run.input_count) || !validSelection(run.planned, run.input_count)) reasons.add('incomplete_selection');
    const a = run.baseline?.review, b = run.planned?.review;
    if (a?.reviewed !== true || b?.reviewed !== true || !Number.isInteger(a?.required) || a.required <= 0 || a.required !== b?.required ||
        !Array.isArray(a.missing) || !Array.isArray(b?.missing) ||
        b.missing.some(id => !a.missing.includes(id)) || b.forbidden?.length !== 0 ||
        !Array.isArray(a.events) || !Array.isArray(b.events) ||
        a.events.filter(event => event.priority === 'required').length !== a.required ||
        a.events.some(event => event.priority === 'required' && !b.events.some(other =>
          other.id === event.id && other.priority === 'required' &&
          (event.stage !== 'selected' || other.stage === 'selected')))) reasons.add('editorial_review_required');
    const audit = run.generation_review;
    if (!validUsage(audit?.baseline_usage) || !validUsage(audit?.planned_usage)) reasons.add('usage_review_required');
    if (!audit || audit.input_sha256 !== run.input_sha256 || audit.source_errors !== 0 ||
        audit.overclaims !== 0 || audit.gates_passed !== true || audit.budget_passed !== true ||
        !audit.artifact?.trim()) reasons.add('generation_review_required');
    const readers = new Set();
    for (const role of ['engineer', 'lead']) {
      const reader = run.reader_review?.[role];
      if (typeof reader?.reader_id === 'string' && reader.reader_id.trim()) readers.add(reader.reader_id.trim().toLowerCase());
      if (!reader?.answer?.trim() || !reader.passage?.trim() || reader.misunderstandings !== 0) reasons.add('reader_review_required');
    }
    if (readers.size !== 2) reasons.add('reader_review_required');
  }
  if (!reports.some(run => run.reader_review?.changed_decision?.trim())) reasons.add('no_verified_improvement');
  return { ready_for_review: reasons.size === 0, reasons: [...reasons] };
}

function main(args, root = process.cwd(), env = process.env) {
  if (args[0] === '--evaluate') {
    const result = readiness(args.slice(1).map(file => JSON.parse(fs.readFileSync(file, 'utf8'))));
    console.log(JSON.stringify(result));
    if (!result.ready_for_review) process.exitCode = 1;
    return;
  }
  const config = readRuntimeConfig(env);
  const date = config.newsletterDate;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw new Error('NEWSLETTER_DATE required');
  const artifact = resolveCandidateInputArtifact({ root, date, env });
  const events = args[0] ? JSON.parse(fs.readFileSync(args[0], 'utf8'))[date] : undefined;
  const report = compareSelection(date, fs.readFileSync(artifact.path), {
    root, coverageWeekKeyOverride: config.coverageWeekKeyOverride || undefined, selectionWindowPolicy: config.selectionWindowPolicy
  }, events);
  fs.mkdirSync(path.join(root, '.tmp'), { recursive: true });
  fs.writeFileSync(path.join(root, '.tmp', 'weekly-shadow.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ date, inputs: report.input_count, added: report.added.length, displaced: report.displaced.length }));
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { compareSelection, readiness };
