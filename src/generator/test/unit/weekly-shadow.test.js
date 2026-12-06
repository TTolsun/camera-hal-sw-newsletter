'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { compareSelection, readiness } = require('../../diagnostics/weekly-shadow');

test('isolated selection cannot count as a writing or reader trial', () => {
  const weeks = ['2026-12-07', '2026-12-14'].map(date => compareSelection(date,
    JSON.stringify({ date, candidates: [] }), { homepageHeadlineState: {} }));
  assert.equal(weeks[0].usage.model_calls, 0);
  assert.equal(readiness(weeks).ready_for_review, false);
  assert.ok(readiness(weeks).reasons.includes('generation_review_required'));
  assert.ok(readiness(weeks).reasons.includes('reader_review_required'));
  assert.equal(readiness([weeks[0], weeks[0]]).ready_for_review, false);
});

test('readiness rejects source drift, false claims, lost decisions, excess cost and reader misunderstandings', () => {
  const reader = { answer: 'Check the request', passage: 'article 1', misunderstandings: 0 };
  const review = { reviewed: true, required: 1, missing: [], forbidden: [] };
  const selection = () => ({ selection_ready: true, ledger: { rows: [{ input_index: 0, state: 'main', reason: 'verified' }] }, review });
  const usage = { requests: 1, bytes: 100, model_calls: 1, tokens: 20, cost_usd: 0.01, retries: 0, duration_ms: 100 };
  const weeks = ['2026-12-07', '2026-12-14'].map((date, i) => ({
    date, input_sha256: String(i).repeat(64), input_count: 1, baseline: selection(), planned: selection(),
    reader_review: { engineer: reader, lead: reader, changed_decision: 'Check the final request before the ISP.' },
    generation_review: { input_sha256: String(i).repeat(64), baseline_usage: usage, planned_usage: usage,
      source_errors: 0, overclaims: 0, gates_passed: true, budget_passed: true, artifact: 'review' }
  }));
  assert.equal(readiness(weeks).ready_for_review, true);
  for (const mutate of [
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
