'use strict';

const { normalizeUrl } = require('../../shared/common/selection-normalizers');
const { releaseSignal } = require('../../shared/domain/release-signals');

const urlOf = item => normalizeUrl(item?.url || item?.article_url || item?.articleUrl || '');

function eventKey(item) {
  const info = item.source_extraction?.compatibility;
  if (item.source_id === 'aosp-camera-compatibility' && info?.version &&
      info.companion?.tag && item.url?.endsWith('-' + info.version)) return 'compatibility:' + info.version;
  return urlOf(item);
}

function readerSignal(item) {
  if (!(item.hasDatedEvidence ?? item.has_dated_evidence)) return '';
  if (item.reliability === 'official' && item.impact_classification?.impact_type === 'security_component_camera_related' &&
      item.source_extraction?.bullets?.some(line => /\bCVE-\d{4}-\d+\b/.test(line))) return 'security';
  const release = releaseSignal(item);
  if (release && item.reliability === 'official') return release;
  const details = [item.title, item.behavior_change].join(' ');
  const quirk = /\bquirk\b/i.test(item.title) || /\/quirk(\/|$)/i.test(item.api_or_component);
  if (quirk &&
      /\b(?:for|on|only)\s+[A-Z][\w.-]+(?:\s+[\w.-]+){0,2}\s*[\w.-]*\d/.test(item.title) &&
      !/\b(?:CVE-|security|multiple devices|all devices|across (?:devices|vendors)|other models)/i.test(details)) {
    return 'device_quirk';
  }
  return '';
}

function priority(item) {
  const extraction = item.source_extraction || {};
  const dated = item.hasDatedEvidence === true && item.reliability === 'official';
  const broad = dated && ((item.source_id === 'android-developers-blog' && extraction.platform?.paragraphs?.length) ||
    (item.source_id === 'aosp-camera-compatibility' && extraction.compatibility?.module_name));
  const signal = readerSignal(item);
  const proposal = /^\[PATCH\b/i.test(item.title);
  const caseStudy = item.source_id === 'android-developers-blog' && /^How .+ (?:scaled|built|grew|achieved)\b/i.test(item.title);
  let tier = item.finalSelectionEligibility === 'main' ? 2 : 0;
  if (signal === 'security') tier = 6;
  else if (signal === 'device_quirk' || item.review_preference === 'skip') tier = -2;
  else if (caseStudy) tier = -1;
  else if (broad) tier = 5;
  else if (signal === 'test_failure') tier = 4;
  else if (['interest', 'missed'].includes(item.review_preference)) tier = 3;
  else if (signal === 'workflow_resume') tier = 1;
  else if (proposal) tier = 0;
  return [tier, Number(item.score_breakdown?.practical_actionability || 0),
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

function applyIssueOrder(sections, selected) {
  const positions = new Map(selected.map((item, index) => [urlOf(item), index]));
  positions.delete('');
  return sections.map(section => {
    const url = normalizeUrl(section.source_candidate_url || section.sources?.[0]?.url || '');
    const { reader_order: ignored, ...clean } = section;
    return positions.has(url) ? { ...clean, reader_order: positions.get(url) } : clean;
  });
}

// Advisory only. Match the verified monthly excerpt to the actual public
// section. A deliberately scoped article need not enumerate a whole bulletin.
function reviewOmissions(sections, selected) {
  const notes = [];
  for (const candidate of selected) {
    const section = sections.find(item => normalizeUrl(item.source_candidate_url) === urlOf(candidate));
    if (!section) continue;
    const body = section.public_article?.body_markdown || '';
    if (readerSignal(candidate) === 'security') {
      const primary = candidate.article_source_reading?.documents?.find(doc =>
        doc.url === candidate.url && doc.text);
      const ids = new Set(primary?.text.match(/\bCVE-\d{4}-\d+\b/g));
      const mentioned = new Set(body.match(/\bCVE-\d{4}-\d+\b/g));
      for (const id of ids) if (!mentioned.has(id)) notes.push('보안 공지 본문에서 언급하지 않은 식별자 ' + id);
    }
    if (readerSignal(candidate) === 'test_failure' && /종료 코드|exit (?:code|status)/i.test(body)) {
      notes.push('도구의 실패 표시와 셸 종료 코드를 구분하고, 원문에 없는 구현 설명을 확인하세요.');
    }
  }
  return notes;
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
      signal: readerSignal(scored), version: item.version_or_release || '',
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

module.exports = { eventKey, orderEvents, eventBrief, decisions, readerSignal, applyIssueOrder, reviewOmissions };
