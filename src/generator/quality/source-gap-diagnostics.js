const { createHash } = require('node:crypto');
const { ensureArray } = require('../../shared/common/value-coercion');
const { editorPrimarySourceBoundary } = require('../reporter/primary-reading-provenance');

const SOURCE_GAP_TEXT = /source gap|rolling page|no dated release|missing source|needs cross-check|needs-cross-check|출처\s*공백|소스\s*갭/i;
const MAX_SOURCE_GAP_NOTES = 8;
const MAX_CLAIM_CONTEXT_CHARS = 16000;

function sourceGapNotes(section) {
  return ensureArray(section.specificity_checks).flatMap((text, index) => {
    const label = typeof text === 'string' && /^Source Gap:\s*(.+)$/i.exec(text);
    return label && !SOURCE_GAP_TEXT.test(label[1]) ? [{ field: 'specificity_checks', index, text }] : [];
  });
}

function primaryReadingNotes(section, bound) {
  if (bound?.reading_scope !== 'commit_message_and_diff') return [];
  const notes = ensureArray(section.source_verification_notes);
  const urls = notes.filter(note => /^Source URL:/i.test(note));
  const ids = notes.filter(note => /^Evidence ID:/i.test(note));
  if (urls.length !== 1 || urls[0] !== `Source URL: ${bound.source_url}` || ids.length !== bound.evidence_ids.length ||
      !bound.evidence_ids.every(id => ids.includes(`Evidence ID: ${id}`))) return [];
  return notes.flatMap((text, index) => {
    if (typeof text !== 'string' || !/^Primary source:/i.test(text) || !/\bdiff\b/i.test(text) ||
        !/전체|모든|\ball\b|\bevery\b|\bentire\b/i.test(text) ||
        /linked|외부|링크|\b(?:bug|issue|issuetracker|github|cve)\b|https?:|\bb\/\d/i.test(text)) return [];
    const states = [...text.matchAll(/\b(?:MERGED|NEW|ABANDONED)\b/g)].map(match => match[0]);
    return states.length === 1 && states[0] === bound.status ? [{ field: 'source_verification_notes', index, text }] : [];
  });
}

function sourceGapClaimContext(section) {
  const article = section.public_article || {};
  return {
    headline: section.headline, what_changed: section.what_changed, confirmed_facts: section.confirmed_facts,
    evidence_summary: section.evidence_summary, article_sections: section.article_sections,
    source_verification_notes: section.source_verification_notes,
    public_source_links: article.source_links, public_source_subtitle: article.source_subtitle,
    claims: ensureArray(section.claims).map(claim => ({
      claim_id: claim?.claim_id, text: claim?.text, claim_type: claim?.claim_type, evidence_ids: claim?.evidence_ids,
      source_urls: claim?.source_urls, impact_level: claim?.impact_level, overclaim_risk: claim?.overclaim_risk
    }))
  };
}

function articleReviewIdentity(section) {
  const article = section.public_article || {};
  return createHash('sha256').update(JSON.stringify([
    section.source_candidate_url, section.source_candidate_hash,
    ensureArray(section.sources).map(source => [source?.url, source?.title, source?.source_role]),
    section.specificity_checks,
    ['headline', 'lead', 'body_markdown', 'body_paragraphs', 'camera_hal_takeaway'].map(key => article[key]),
    sourceGapClaimContext(section)
  ])).digest('hex');
}

function sourceGapReviewInput(section, sourceDocuments, primary) {
  const url = section.source_candidate_url;
  if (!url || primary?.url !== url || !ensureArray(section.sources).some(source => source?.url === url)) return null;
  const bound = editorPrimarySourceBoundary(primary);
  const notes = [...sourceGapNotes(section), ...primaryReadingNotes(section, bound)];
  if (!notes.length || notes.length > MAX_SOURCE_GAP_NOTES) return null;
  const articleClaims = sourceGapClaimContext(section);
  if (JSON.stringify([notes, articleClaims]).length > MAX_CLAIM_CONTEXT_CHARS) return null;
  const primaryDocuments = sourceDocuments.filter(doc => doc.url === url && doc.evidence_id && typeof doc.text === 'string' && doc.text.trim());
  const evidenceIds = bound ? bound.evidence_ids.filter(id => primaryDocuments.some(doc => doc.evidence_id === id)) :
    primaryDocuments.filter(doc => doc.excerpt === true || (primary.article_source_reading?.status === 'read' &&
      doc.truncated === false && !doc.revision && (doc.parts ?? 1) === 1)).map(doc => doc.evidence_id);
  if (bound && evidenceIds.length !== bound.evidence_ids.length) return null;
  return evidenceIds.length ? { source_url: url, evidence_ids: evidenceIds, notes, article_claims: articleClaims } : null;
}

function verifiedSourceGapReview(section, row, decisions) {
  const input = row.source_gap_check;
  if (!input || !Array.isArray(decisions) || decisions.length !== input.notes.length) return null;
  const scoped = [];
  for (const { field, index } of input.notes) {
    const matching = decisions.filter(decision => decision?.note_field === field && decision.note_index === index);
    if (matching.length !== 1) return null;
    const [decision] = matching;
    if (decision.disposition !== (field === 'specificity_checks' ? 'scope_limitation' : 'primary_reading_only')) continue;
    const { evidence_id, quote, reason } = decision;
    if (!input.evidence_ids.includes(evidence_id) || typeof quote !== 'string' || quote.trim().length < 8 ||
        quote.length > 220 || typeof reason !== 'string' || !reason.trim()) continue;
    const document = row.source_documents.find(doc => doc.evidence_id === evidence_id && doc.url === input.source_url);
    if (document?.text.includes(quote)) scoped.push({ field, index, evidence_id, quote, reason });
  }
  return scoped.length ? { source_url: input.source_url, article_identity: articleReviewIdentity(section), scoped } : null;
}

function reviewedNotes(section, factCheck, field) {
  const identity = articleReviewIdentity(section);
  const reviews = ensureArray(factCheck?.article_quality).map(item => item?.source_review?.verified_source_gap_review)
    .filter(receipt => receipt?.source_url === section.source_candidate_url && receipt.article_identity === identity);
  if (reviews.length !== 1) return [];
  return ensureArray(reviews[0].scoped).filter(item => item?.field === field && item.evidence_id &&
    typeof item.quote === 'string' && item.quote.trim().length >= 8 && typeof item.reason === 'string' && item.reason.trim());
}

function unverifiedSpecificityChecks(section, factCheck) {
  const notes = section.specificity_checks;
  if (!sourceGapNotes(section).length) return notes;
  const valid = new Set(reviewedNotes(section, factCheck, 'specificity_checks').map(note => note.index));
  return ensureArray(notes).filter((_, index) => !valid.has(index));
}

function verifiedPrimaryReadingNotes(section, candidate, factCheck) {
  if (!candidate) return new Set();
  const eligible = primaryReadingNotes(section, editorPrimarySourceBoundary(candidate));
  if (!eligible.length) return new Set();
  const verified = new Set(reviewedNotes(section, factCheck, 'source_verification_notes').filter(note =>
    candidate.article_source_reading.documents.some(doc => doc.evidence_id === note.evidence_id && doc.text.includes(note.quote)))
    .map(note => note.index));
  return new Set(eligible.filter(note => verified.has(note.index)).map(note => note.index));
}

module.exports = { SOURCE_GAP_TEXT, sourceGapReviewInput, verifiedSourceGapReview, unverifiedSpecificityChecks,
  verifiedPrimaryReadingNotes, articleReviewIdentity };
