'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { buildShortlistReport } = require('../select/newsroom-selection');

const weeks = ['2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09',
  '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07'];
const holdout = new Set(['2026-11-09', '2026-11-30']);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

function assessEvents(events, collected, eligible, selected) {
  const ids = new Set();
  const rows = (events || []).map(event => {
    if (!event.id || ids.has(event.id) || !['required', 'optional', 'exclude'].includes(event.priority) ||
        !event.reason?.trim() || !Array.isArray(event.urls) || !event.urls.length ||
        !event.urls.every(url => typeof url === 'string' && /^https:\/\//.test(url))) {
      throw new Error('Invalid or duplicate editorial event');
    }
    ids.add(event.id);
    return { ...event, stage: [selected, eligible, collected].map((pool, i) =>
      event.urls.some(url => pool.has(url)) && ['selected', 'eligible', 'collected'][i]).find(Boolean) || 'missing' };
  });
  const required = rows.filter(row => row.priority === 'required');
  const misses = required.filter(row => !['selected', 'eligible'].includes(row.stage));
  return {
    events: rows, required: required.length, missing: misses.map(row => row.id),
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
    review: assessEvents(events, new Set(input.candidates.map(item => item.url)), new Set(report.eligible_candidate_urls), new Set(selected))
  };
}

function replay(root, reviews = {}, options = {}) {
  const read = file => fs.readFileSync(path.join(root, file));
  return {
    schema_version: 1, mode: 'fixed-policy-no-exposure', policy: digest(read('src/shared/config/newsletter-policy.json')),
    weeks: weeks.filter(date => options.includeHoldout || !holdout.has(date)).map(date =>
      replayWeek(date, read('articles/content/collected-news/' + date + '/merged-candidates.json'), reviews[date], options))
  };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const file = args.find(arg => !arg.startsWith('--'));
  const reviews = file ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  console.log(JSON.stringify(replay(process.cwd(), reviews, {
    includeHoldout: args.includes('--holdout'), issuePlanning: args.includes('--planned')
  }), null, 2));
}

module.exports = { assessEvents, replayWeek, replay };
