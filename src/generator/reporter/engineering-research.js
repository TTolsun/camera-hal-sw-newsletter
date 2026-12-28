'use strict';

const androidX = /^https:\/\/android-review\.googlesource\.com\/c\/platform\/frameworks\/support\/\+\/[1-9]\d*$/;

// Only trusted destinations. A primary document can trigger a lookup, never supply its URL.
function backgroundTarget(candidate, primaryText, modelEvidence = '') {
  if (candidate.source_id === 'claude-code-changelog' && /Terminal-Bench \d/.test(modelEvidence)) {
    return { url: 'https://www.anthropic.com/research/infrastructure-noise', marker: /infrastructure configuration alone/i };
  }
  if (candidate.source_id === 'androidx-gerrit-camera-changes' && androidX.test(candidate.url) &&
      /\bJPEG_R\b/.test(primaryText) && /\bHLG(?:10|_10_BIT)\b/i.test(primaryText)) {
    return { url: 'https://developer.android.com/media/platform/hdr-image-format', marker: /logarithmic range gain map|gain map image/i };
  }
  if (candidate.source_id === 'claude-code-changelog' &&
      /^https:\/\/github\.com\/anthropics\/claude-code\/releases\/tag\/v\d+\.\d+\.\d+$/.test(candidate.url) &&
      /\b(?:pipelines?|piped|pipefail)\b/i.test(primaryText)) {
    return { url: 'https://www.gnu.org/software/bash/manual/html_node/Pipelines.html', marker: /pipefail/i };
  }
  if (candidate.source_id === 'patchwork-libcamera-patches' &&
      /^https:\/\/patchwork\.libcamera\.org\/patch\/\d+\/$/.test(candidate.url) &&
      /CameraConfiguration|PipelineHandler/.test(primaryText)) {
    return { url: 'https://docs.libcamera.org/master/guides/pipeline-handler.html', marker: /validation status|CameraConfiguration::validate/i };
  }
  return null;
}

// The detail API supplies the message separately. Never look for bug IDs in a code diff.
function bugIds(change) {
  if (change?.status !== 'MERGED' || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(change.submitted) ||
      !change.branch || typeof change.message !== 'string') return [];
  return [...change.message.matchAll(/^Bug:[ \t]*([1-9]\d{4,})[ \t]*\r?$/gm)].map(match => match[1]);
}

function previousTarget(candidate, current, history, date, days) {
  if (!androidX.test(candidate.url) || !history.length || !bugIds(current).length) return null;
  const terms = title => new Set((String(title || '').split(' - platform/')[0].toLowerCase().match(/[a-z0-9_]{3,}/g) || [])
    .filter(term => !/^(?:the|and|for|with|from|camera|camerax|add|fix|update|remove)$/.test(term)));
  const currentTerms = terms(current.subject);
  // A title match pays for at most one lookup. It is never evidence.
  const oldest = Date.parse(date) - days * 86400000;
  const hits = history.filter(item => item.source_url !== candidate.url && androidX.test(item.source_url) &&
    item.newsletter_article_date < date && Date.parse(item.newsletter_article_date) >= oldest);
  return hits.map(item => ({ url: item.source_url, date: item.newsletter_article_date,
    overlap: [...terms(item.title)].filter(term => currentTerms.has(term)).length }))
    .filter(hit => hit.overlap >= 2)
    .sort((a, b) => b.overlap - a.overlap || b.date.localeCompare(a.date) || a.url.localeCompare(b.url))[0];
}

function priorMessage(current, prior) {
  const ids = bugIds(current);
  if (!bugIds(prior).some(id => ids.includes(id)) || prior.branch !== current.branch ||
      prior.submitted >= current.submitted || prior.message.length > 4000) return '';
  return prior.message.trim();
}

module.exports = { backgroundTarget, previousTarget, priorMessage };
