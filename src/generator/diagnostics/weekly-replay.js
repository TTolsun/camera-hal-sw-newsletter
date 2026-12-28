'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { buildShortlistReport } = require('../select/newsroom-selection');
const { normalizeUrl } = require('../../shared/common/selection-normalizers');

const weeks = ['2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09',
  '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07'];
const holdout = new Set(['2026-11-09', '2026-11-30']);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

function assessEvents(events, collected, eligible, selected) {
  if (events !== undefined && !Array.isArray(events)) throw new Error('Invalid weekly review');
  const pools = [selected, eligible, collected].map(pool => new Set(Array.from(pool || [], normalizeUrl)));
  const ids = new Set();
  const rows = (events || []).map(event => {
    if (!event.id || ids.has(event.id) || !['required', 'optional', 'exclude'].includes(event.priority) ||
        !event.reason?.trim() || !Array.isArray(event.urls) || !event.urls.length ||
        !event.urls.every(url => typeof url === 'string' && /^https:\/\//.test(url))) {
      throw new Error('Invalid or duplicate editorial event');
    }
    ids.add(event.id);
    return { ...event, stage: pools.map((pool, i) =>
      event.urls.some(url => pool.has(normalizeUrl(url))) && ['selected', 'eligible', 'collected'][i]).find(Boolean) || 'missing' };
  });
  const required = rows.filter(row => row.priority === 'required');
  // Unlabelled articles are unknown, never implicit negatives.
  const approved = new Set(rows.filter(row => row.priority !== 'exclude').flatMap(row => row.urls.map(url => normalizeUrl(url))));
  const labelled = new Set(rows.flatMap(row => row.urls.map(url => normalizeUrl(url))));
  const unreviewed = [...pools[0]].filter(url => !labelled.has(url));
  const misses = required.filter(row => !['selected', 'eligible'].includes(row.stage));
  return {
    collection_recall: required.length ? required.filter(row => row.stage !== 'missing').length / required.length : null,
    selection_misses: required.filter(row => row.stage !== 'selected').map(row => row.id),
    selection_precision: pools[0].size && !unreviewed.length
      ? [...pools[0]].filter(url => approved.has(url)).length / pools[0].size : null,
    unreviewed,
    reviewed: events !== undefined, events: rows, required: required.length, missing: misses.map(row => row.id),
    selection_recall: required.length ? required.filter(row => row.stage === 'selected').length / required.length : null,
    recall: required.length ? (required.length - misses.length) / required.length : null,
    forbidden: rows.filter(row => row.priority === 'exclude' && row.stage === 'selected').map(row => row.id)
  };
}

function replayWeek(date, bytes, events, options = {}) {
  const input = JSON.parse(bytes);
  if (input.date !== date || !Array.isArray(input.candidates)) throw new Error('Invalid replay input ' + date);
  // Isolate comparisons from future exposures and the current homepage.
  const report = buildShortlistReport(date, input, { ...options, homepageHeadlineState: {}, exposureHistory: null, root: undefined });
  const selected = report.selected_articles.map(item => item.url);
  return {
    date, split: holdout.has(date) ? 'holdout' : date === weeks.at(-1) ? 'regression' : 'development',
    sha256: digest(bytes), collected: input.candidates.length, failures: input.failures?.length ?? null,
    eligible: report.eligible_candidate_count, selected, ready: report.publish_ready,
    shortlist: report.shortlisted_candidates.map(item => ({ url: item.url, score: item.score_breakdown })),
    exclusions: report.exclusion_reason_summary,
    productivity_review: report.productivity_review,
    review_signals: report.shortlisted_candidates.filter(item => item.camera_review_signals?.length)
      .map(item => ({ url: item.url, signals: item.camera_review_signals, selected: selected.includes(item.url) })),
    triage_misses: (input.candidate_triage?.not_selected || []).filter(item => item.review_signals?.length)
      .map(({ url, review_signals, reason }) => ({ url, review_signals, reason })),
    review: assessEvents(events, new Set(input.candidates.map(item => item.url)), new Set(report.eligible_candidate_urls), new Set(selected))
  };
}

function replay(root, reviews = {}, options = {}) {
  const read = file => fs.readFileSync(path.join(root, file));
  // The data directory can be an archive. Selection uses this checkout's policy.
  const { includeHoldout, raw, dates: requestedDates, issuePlanning = false, root: ignoredRoot, exposureHistory, homepageHeadlineState, ...overrides } = options;
  const dates = requestedDates || weeks;
  if (!Array.isArray(dates) || dates.some(date => !/^\d{4}-\d{2}-\d{2}$/.test(date))) throw new Error('Invalid replay dates');
  const policy = require('../../shared/config/newsletter-policy.json');
  return {
    input_kind: raw ? 'raw' : 'merged', schema_version: 2, mode: 'fixed-policy-no-exposure', issue_planning: issuePlanning,
    policy: digest(JSON.stringify({ policy, overrides })),
    weeks: dates.filter(date => includeHoldout || !holdout.has(date)).map(date => {
      const file = raw ? 'candidates.json' : 'merged-candidates.json';
      return replayWeek(date, read('articles/content/collected-news/' + date + '/' + file), reviews[date], { ...overrides, issuePlanning });
    })
  };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const file = args.find(arg => !arg.startsWith('--'));
  const reviews = file ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  console.log(JSON.stringify(replay(process.cwd(), reviews, {
    dates: args.find(arg => arg.startsWith('--dates='))?.slice(8).split(','),
    raw: args.includes('--raw'),
    includeHoldout: args.includes('--holdout'), issuePlanning: args.includes('--planned')
  }), null, 2));
}

module.exports = { assessEvents, replayWeek, replay };
