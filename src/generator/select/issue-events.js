'use strict';

const { normalizeUrl } = require('../../shared/common/selection-normalizers');

const urlOf = item => normalizeUrl(item?.url || item?.article_url || item?.articleUrl || '');

function eventKey(item) {
  const info = item.source_extraction?.compatibility;
  if (item.source_id === 'aosp-camera-compatibility' && info?.version &&
      info.companion?.tag && item.url?.endsWith('-' + info.version)) return 'compatibility:' + info.version;
  return urlOf(item);
}

function priority(item) {
  const extraction = item.source_extraction || {};
  const dated = item.hasDatedEvidence === true && item.reliability === 'official';
  const broad = dated && ((item.source_id === 'android-developers-blog' && extraction.platform?.paragraphs?.length) ||
    (item.source_id === 'aosp-camera-compatibility' && extraction.compatibility?.module_name));
  return [Number(Boolean(broad)), Number(item.score_breakdown?.practical_actionability || 0),
    Number(item.score_breakdown?.evidence_specificity || 0)];
}

// Input already passed eligibility and policy sorting. Prefer a different source on equal merit.
function orderEvents(items) {
  const seen = new Set();
  const ranked = items.map((item, index) => ({ item, index, rank: priority(item) }));
  const ordered = [];
  while (ranked.length) {
    const compare = (a, b) => b.rank[0] - a.rank[0] || b.rank[1] - a.rank[1] || b.rank[2] - a.rank[2] ||
      Number(seen.has(a.item.source_id)) - Number(seen.has(b.item.source_id)) || a.index - b.index;
    const best = ranked.reduce((a, b) => compare(a, b) <= 0 ? a : b);
    ranked.splice(ranked.indexOf(best), 1);
    ordered.push(best.item);
    seen.add(best.item.source_id);
  }
  return ordered;
}

function eventBrief(capsules) {
  return capsules.map(c => ({
    url: c.url, event: c.event_research?.event_id || c.url, date: c.effective_date || c.published_date,
    evidence: (c.event_research?.evidence || []).map(e => e.id),
    unknowns: (c.event_research?.gaps || []).map(gap => gap.role)
  }));
}

function decisions(candidates, report, references = [], plans = []) {
  const ranked = new Map([...(report.excluded_candidates || []), ...(report.reference_context_candidates || []),
    ...(report.shortlisted_candidates || []), ...report.selected_articles].map(item => [urlOf(item), item]));
  const dropped = new Set((report.demoted_candidates || []).map(urlOf));
  const mains = new Set(report.selected_articles.map(urlOf).filter(url => !dropped.has(url)));
  const briefs = new Set(references.map(urlOf));
  const excluded = new Map((report.excluded_candidates || []).map(item => [urlOf(item), item.exclusion_reasons]));
  const proposed = new Map(plans.map(plan => [urlOf(plan), plan]));
  const representatives = new Map();
  candidates.forEach((item, index) => {
    const url = urlOf(item);
    const chosen = ranked.get(url);
    const score = !chosen ? 0 : Number(item.title === chosen.title) + 2 * Number(item.source_id === chosen.source_id) +
      4 * Number(!!item.source_candidate_hash && item.source_candidate_hash === chosen.source_candidate_hash);
    if (!representatives.has(url) || score > representatives.get(url).score) representatives.set(url, { index, score });
  });
  const rows = candidates.map((item, index) => {
    const url = urlOf(item);
    const plan = proposed.get(url);
    const scored = representatives.get(url).index === index ? ranked.get(url) || item : item;
    const row = { input_index: index, url, event: eventKey(item), priority: scored.score_breakdown ? priority(scored) : null,
      score: scored.deterministic_score ?? null, source_id: item.source_id || '', event_id: scored.event_research?.event_id || null };
    const record = (state, reason, extra) => ({ ...row, state, reason, ...extra });
    if (!url || representatives.get(url).index !== index) return record('exclude', url ? 'duplicate_url' : 'invalid_url');
    if (dropped.has(url)) return record('hold', 'editor_demoted');
    if (mains.has(url)) return record('main', plan?.why_it_matters || 'selected_within_policy', {
      action: plan?.reader_takeaway || '', limitations: plan?.source_limitations || []
    });
    if (briefs.has(url)) return record('brief', 'dated_reference');
    // A paired tag may be deduplicated, but cannot override a source or date exclusion.
    const reasons = excluded.get(url);
    if (excluded.has(url) && !(reasons?.length === 1 && reasons[0] === 'duplicate URL or near-duplicate title')) {
      return record('exclude', reasons?.join(', ') || 'selection_policy');
    }
    if (plan?.coverage_decision === 'exclude') return record('exclude', plan.change_assessment || 'editorial_exclusion');
    const parent = normalizeUrl(item.source_extraction?.compatibility?.companion?.url || '');
    if (parent && parent !== url && (mains.has(parent) || briefs.has(parent)) &&
        candidates.some(other => urlOf(other) === parent && eventKey(other) === row.event)) {
      return record('integrated', 'paired_test_release', { parent });
    }
    if (excluded.has(url)) return record('exclude', excluded.get(url)?.join(', ') || 'selection_policy');
    return record('hold', plan ? 'capacity_or_policy' : 'not_planned');
  });
  return { schema_version: 1, lead: mains.values().next().value || '', rows };
}

module.exports = { eventKey, orderEvents, eventBrief, decisions };
