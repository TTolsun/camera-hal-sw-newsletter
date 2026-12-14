'use strict';

const reviewed = require('../data/editorial-feedback.json');
const { normalizeUrl } = require('../common/selection-normalizers');

// Store only explicit, reviewed preferences. Never read arbitrary text into the
// model or create a source from a suggestion.
function feedbackFor(date, extra = []) {
  if (!Array.isArray(extra)) throw new Error('Editorial feedback must be an array');
  return [...reviewed, ...extra].filter(row => {
    if (!row || !['interest', 'missed', 'skip'].includes(row.kind) ||
        !/^https:\/\/[^\s]+$/.test(row.url) || !/^\d{4}-\d\d-\d\d$/.test(row.reviewed) ||
        !['issue', 'ongoing'].includes(row.scope) ||
        !['patch_scope', 'integration', 'test_failure', 'workflow_resume', 'device_quirk', 'other'].includes(row.reason) ||
        (row.version != null && typeof row.version !== 'string')) throw Error('Invalid editorial feedback');
    return row.scope === 'issue' ? date === row.reviewed : date >= row.reviewed;
  });
}

function matches(item, entry) {
  return normalizeUrl(item.url) === normalizeUrl(entry.url) &&
    (!entry.version || entry.version === (item.version_or_release || item.version));
}

function preference(item, feedback) {
  return feedback.findLast(entry => matches(item, entry));
}

function feedbackReport(entries, decisions, trace = []) {
  return entries.map(entry => {
    const row = decisions.find(item => matches(item, entry));
    const dropped = trace.find(item => matches(item, entry));
    return { reason: entry.reason, version: row?.version || dropped?.version || '',
      state: row?.state || 'exclude', outcome: row?.reason || dropped?.stage || 'no_source_match' };
  });
}

module.exports = { feedbackFor, preference, feedbackReport };
