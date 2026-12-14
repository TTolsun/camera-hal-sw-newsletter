'use strict';

const { ensureArray } = require('../../shared/common/value-coercion');
const { evidenceUrlKey } = require('../../shared/common/article-identity');

function sourceSignature(article) {
  const urls = ensureArray(article?.sources).map(source => evidenceUrlKey(source?.url));
  return urls.length && urls.every(Boolean) ? JSON.stringify([...new Set(urls)].sort()) : '';
}

function articleResultMatchesSection(result, section) {
  const key = sourceSignature(section);
  if (!key || key !== sourceSignature(result)) return false;
  return ['source_candidate_hash', 'article_group_key'].every(field =>
    !result[field] || !section[field] || result[field] === section[field]);
}

// Results use one-based indices. A reordered draft can only rebind a unique source set.
function articleResultForSection(section, qualityReport, sections = [section]) {
  const rows = ensureArray(qualityReport?.article_results);
  const matches = rows.filter(row => articleResultMatchesSection(row, section));
  if (matches.length !== 1) return null;
  const [match] = matches;
  if (match.index !== undefined && (!Number.isInteger(match.index) || match.index < 1 ||
    match.index > rows.length || rows.filter(row => row?.index === match.index).length !== 1)) return null;
  if (sections.filter(item => articleResultMatchesSection(match, item)).length !== 1) return null;
  return match;
}

module.exports = { sourceSignature, articleResultMatchesSection, articleResultForSection };
