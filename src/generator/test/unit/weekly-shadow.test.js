'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

test('isolated selection cannot count as a writing or reader trial', t => {
  // Install spies before loading the selection module and its CommonJS dependencies.
  const client = require('../../../shared/llm/llm-client');
  const unexpected = () => assert.fail('Selection must run offline');
  const calls = [t.mock.method(globalThis, 'fetch', unexpected),
    t.mock.method(client, 'callLlmJson', unexpected), t.mock.method(client, 'callLlmJsonBudgeted', unexpected)];
  const { compareSelection, readiness } = require('../../diagnostics/weekly-shadow');
  const weeks = ['2026-12-07', '2026-12-14'].map(date => compareSelection(date,
    JSON.stringify({ date, candidates: [{ url: 'https://example.org/camera', title: 'Camera HAL' }] }),
    { homepageHeadlineState: {} }));
  for (const call of calls) assert.equal(call.mock.callCount(), 0);
  assert.equal(weeks[0].usage.model_calls, 0);
  assert.equal(readiness(weeks).ready_for_review, false);
  assert.ok(readiness(weeks).reasons.includes('generation_review_required'));
  assert.ok(readiness(weeks).reasons.includes('reader_review_required'));
  assert.deepEqual(readiness([weeks[0], weeks[0]]).reasons, ['two_consecutive_weeks_required']);
});

test('readiness rejects source drift, false claims, lost decisions, excess cost and reader misunderstandings', () => {
  const { readiness } = require('../../diagnostics/weekly-shadow');
  const reader = { answer: 'Check the request', passage: 'article 1', misunderstandings: 0 };
  const review = { reviewed: true, required: 1, missing: [], forbidden: [],
    events: [{ id: 'camera', priority: 'required', stage: 'selected' }] };
  const selection = () => ({ selection_ready: true, ledger: { rows: [{ input_index: 0, state: 'main', reason: 'verified' }] }, review });
  const usage = { requests: 1, bytes: 100, model_calls: 1, tokens: 20, cost_usd: 0.01, retries: 0, duration_ms: 100 };
  const weeks = ['2026-12-07', '2026-12-14'].map((date, i) => ({
    date, selection_sha256: 'a'.repeat(64), input_sha256: String(i).repeat(64), input_count: 1, baseline: selection(), planned: selection(),
    reader_review: { engineer: { ...reader, reader_id: 'one' }, lead: { ...reader, reader_id: 'two' },
      changed_decision: 'Check the final request before the ISP.' },
    generation_review: { input_sha256: String(i).repeat(64), baseline_usage: usage, planned_usage: usage,
      source_errors: 0, overclaims: 0, gates_passed: true, budget_passed: true, artifact: 'review' }
  }));
  assert.equal(readiness(weeks).ready_for_review, true);
  for (const mutate of [
    week => { week.selection_sha256 = 'b'.repeat(64); },
    week => { week.reader_review.lead.reader_id = 'ONE'; },
    week => { week.planned.review = { ...review, events: [{ ...review.events[0], stage: 'eligible' }] }; },
    week => { week.baseline.selection_ready = false; },
    week => { week.planned.ledger.rows[0].reason = ' '; },
    week => { week.planned.ledger.rows[0].state = 'unchecked'; },
    week => { week.planned.ledger.rows[0].input_index = 1; },
    week => { week.input_sha256 = week.generation_review.input_sha256 = weeks[0].input_sha256; },
    week => { week.generation_review.input_sha256 = 'other'; },
    week => { week.generation_review.overclaims = 1; },
    week => { week.generation_review.budget_passed = false; },
    week => { week.generation_review.planned_usage.model_calls = 100000; },
    week => { delete week.generation_review.baseline_usage; },
    week => { week.reader_review.lead.misunderstandings = 1; },
    week => { week.planned.ledger.rows = []; },
    week => { week.planned.review = { ...review, missing: ['event'] }; }
  ]) {
    const copy = structuredClone(weeks);
    mutate(copy[1]);
    assert.equal(readiness(copy).ready_for_review, false);
  }
});
