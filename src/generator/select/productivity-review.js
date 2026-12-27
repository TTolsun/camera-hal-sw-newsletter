'use strict';

const { workflowChange, claudeModels } = require('../../shared/domain/release-signals');

// Only evaluate actual articles and release notes. Compiler/NDK coverage and
// existing native-tooling roundups keep their independent editorial policy.
function reviewProductivity(item) {
  if (item.relevance_bucket !== 'cpp_ai_tooling_fallback' || item.tooling_workflow_type) return null;
  const change = String(item.behavior_change || item.summary || '');
  const subject = [item.api_or_component, item.title, change].join(' ');
  if (!/\b(?:AI|LLMs?|coding agents?|coding assistants?|Claude|Codex|Copilot|Gemini|GPT-\d|agentic|CI runners?|test runners?|build automation|code review automation|developer productivity)\b/i.test(subject)) return null;
  if (!item.source_kind && !item.source_type) return null;
  const signals = [];
  const result = { signals, priority: 0 };
  if (item.freshness_window !== 'primary' || item.reliability !== 'official' ||
      !item.has_dated_evidence || item.source_gap_risk || item.evidence_level !== 'primary') return result;

  // Never combine an unrelated option and a change from separate release bullets.
  return change.split(/(?:\r?\n|\s+[•▪]\s+|\s+(?=(?:Added|Fixed|Changed|Removed|Deprecated)\s))/)
    .map(evaluateChange)
    .reduce((best, part) => part.priority > best.priority ? part : best, result);
}

function evaluateChange(change) {
  const signals = [];
  const result = { signals, priority: 0 };
  const workflow = workflowChange(change);
  if (workflow) signals.push(workflow);
  if (/\b(?:added|changed|removed|fixed|deprecated|introduc\w+|now|no longer|migrat\w+)\b/i.test(change) &&
      /\b(?:defaults?|settings|configuration|permissions?|sandbox|builds?|CI|debugging|tests?|code review|model IDs?)\b/i.test(change)) {
    signals.push('workflow_change');
  }
  if (/(?:^|[\s\x60(])(?:--[a-z][\w-]+|\/[a-z][\w-]+|[A-Z][A-Z_]+_[A-Z_]+)\b/m.test(change)) signals.push('operator_control');
  if (/\b(?:opt out|roll back|revert|go back|restore|override|disable|migrate|pinning)\b/i.test(change)) signals.push('migration');
  if (/\b(?:exit (?:code|status)|failed tests?|test failures?|stack trace|build failures?|review comments?|permission prompts?)\b/i.test(change)) signals.push('observable');
  // A version, a benchmark or a generic promise of better coding is insufficient.
  if (workflow || (signals.includes('workflow_change') && signals.length >= 2)) {
    result.priority = signals.length + (workflow ? 2 : 0);
  }
  return result;
}

function orderWithProductivity(ordered, maxArticles) {
  const regular = [];
  let best;
  let priority = 0;
  for (const item of ordered) {
    const review = reviewProductivity(item);
    if (!review) regular.push(item);
    else if (review.priority > priority) {
      best = item;
      priority = review.priority;
    }
  }
  if (best && maxArticles > 0) regular.splice(maxArticles - 1, 0, best);
  return regular;
}

function modelAnnouncement(release, pool) {
  if (release.source_id !== 'claude-code-changelog' || !reviewProductivity(release)?.priority ||
      !/^https:\/\/github\.com\/anthropics\/claude-code\/releases\/tag\/v[\d.]+$/.test(release.url)) return;
  const added = claudeModels(release.behavior_change, true);
  const matches = pool.filter(item => item.source_id === 'anthropic-news' &&
    /^https:\/\/www\.anthropic\.com\/(?:news\/)?[\w-]+$/.test(item.url) &&
    item.freshness_window === 'primary' && item.reliability === 'official' &&
    item.has_dated_evidence && item.evidence_level === 'primary' && !item.source_gap_risk &&
    !item.manual_seed && !item.manualSeed && !item.compact_evidence && !item.source_extraction_ref && /\bClaude\b/i.test(item.title))
    .map(({ title, url }) => ({
      title, url, models: added.filter(name => claudeModels(title).includes(name))
    })).filter(row => row.models.length);
  if (matches.length === 1) return matches[0];
}

module.exports = { reviewProductivity, orderWithProductivity, modelAnnouncement };
