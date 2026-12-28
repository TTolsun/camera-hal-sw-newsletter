'use strict';

const { releaseSignal } = require('../domain/release-signals');

function reviewSignal(item) {
  if (!item.has_dated_evidence || item.reliability !== 'official') return '';
  if (item.impact_classification?.impact_type === 'security_component_camera_related' &&
    item.source_extraction?.bullets?.some(line => /\bCVE-\d{4}-\d+\b/.test(line))) return 'security';
  return releaseSignal(item);
}

// Reserve review, never publication. Replace only unprotected items, observing
// both caps even when the source was already full before reservation.
function reserveReview(selected, pool, protectedItems, maxFinal, maxPerSource) {
  const result = selected.slice();
  const added = [];
  const displaced = [];
  for (const item of pool) {
    if (!protectedItems.has(item) || result.includes(item)) continue;
    const sameSource = other => other.source_id === item.source_id;
    const limit = typeof maxPerSource === 'function' ? maxPerSource(item) : maxPerSource;
    const fullSource = limit > 0 && result.filter(sameSource).length >= limit;
    if (fullSource || result.length >= maxFinal) {
      const index = result.findLastIndex(other => !protectedItems.has(other) &&
        (!fullSource || sameSource(other)) && !(other.main_eligible && other.relevance_bucket === 'cpp_ai_tooling_fallback'));
      if (index < 0) continue;
      displaced.push(...result.splice(index, 1));
    }
    result.push(item);
    added.push(item);
  }
  return { selected: result, added, displaced };
}

// Keep release rows distinct even when an index shares one canonical URL.
function releaseIdentity(item, url = item.url) {
  return item.source_kind === 'release_note_item' && item.version_or_release
    ? JSON.stringify([url, item.version_or_release]) : url;
}

function traceCollection(stages, track = () => true) {
  const dropped = [];
  for (let i = 1; i < stages.length; i++) {
    const survivors = new Set(stages[i].items);
    for (const item of stages[i - 1].items) {
      if (!survivors.has(item) && item.url && track(item)) {
        dropped.push({ url: item.url, version: item.version_or_release || '', source_id: item.source_id,
          stage: stages[i].reason, published: item.published_date || item.publishedAt || '' });
      }
    }
  }
  return dropped;
}

module.exports = { releaseIdentity, traceCollection, reviewSignal, reserveReview };
