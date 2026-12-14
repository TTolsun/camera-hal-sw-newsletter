'use strict';

const { createHash } = require('node:crypto');
const { sourceSignature } = require('./article-result-matching');

function digest(value) {
  const json = JSON.stringify(value, (_, v) => v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
  return createHash('sha256').update(json).digest('hex');
}

function reviewVersion(section) {
  if (!section.public_article || !sourceSignature(section)) return null;
  return {
    body: digest([section.headline, section.public_article]),
    sources: digest(section.sources.map(digest).sort()),
    evidence: digest([section.claims, section.source_candidate_hash, section.evidence_summary])
  };
}

// Advisory only. Matching an old source set is not proof that the edited text was reviewed.
function comparePublication(issue, report) {
  const sections = issue?.sections;
  const rows = report?.article_results;
  if (!Array.isArray(sections) || !Array.isArray(rows)) return null;
  const changes = [];
  const matched = new Set();
  for (const [i, section] of sections.entries()) {
    const key = sourceSignature(section);
    const matches = rows.filter(row => key && sourceSignature(row) === key);
    const entry = { article: i + 1, state: 'unknown' };
    changes.push(entry);
    if (!key || matches.length > 1 || sections.filter(s => sourceSignature(s) === key).length > 1) continue;
    if (!matches.length) {
      if (rows.every(sourceSignature)) entry.state = 'added';
      continue;
    }
    const [row] = matches;
    matched.add(row);
    entry.original = row.index;
    const version = reviewVersion(section);
    if (!version || !Object.keys(version).every(k => row.review_version?.[k])) continue;
    entry.fields = Object.keys(version).filter(k => row.review_version[k] !== version[k]);
    entry.state = entry.fields.length ? 'changed' : row.index !== i + 1 ? 'reordered' : 'unchanged';
  }
  for (const row of rows) {
    if (matched.has(row)) continue;
    const key = sourceSignature(row);
    const removed = key && sections.every(s => sourceSignature(s) && sourceSignature(s) !== key);
    changes.push({ original: row.index, state: removed ? 'removed' : 'unknown' });
  }
  return changes;
}

module.exports = { comparePublication, reviewVersion };
