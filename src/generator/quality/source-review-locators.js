const MAX_QUOTE_CHARS = 600;
const MAX_QUOTE_LINES = 8;

function locateSourceFragment(fragment, check, row) {
  if (!fragment || !check.evidence_passage_ids?.includes(fragment.passage_id) ||
      !row.public_passages.some(passage => passage.id === fragment.passage_id) ||
      !row.gerrit_patch_evidence.evidence_ids.includes(fragment.evidence_id)) return null;
  const documents = row.source_documents.filter(doc =>
    doc.evidence_id === fragment.evidence_id && doc.url === row.gerrit_patch_evidence.source_url);
  if (documents.length !== 1) return null;
  const [document] = documents;
  if (typeof document.text !== 'string') return null;
  const part = document.part ?? 1;
  // Older receipts omit the redundant URL and part. The exact ID still resolves to one bound document.
  if ((Object.hasOwn(fragment, 'source_url') && fragment.source_url !== document.url) ||
      (Object.hasOwn(fragment, 'part') && fragment.part !== part)) return null;

  const quote = typeof fragment.quote === 'string' ? fragment.quote.replace(/\r\n/g, '\n') : '';
  if (quote.trim().length < 8 || quote.length > MAX_QUOTE_CHARS || quote.includes('\r')) return null;
  const quoteLines = quote.split('\n').length;
  if (quoteLines > MAX_QUOTE_LINES) return null;

  const source = document.text.replace(/\r\n/g, '\n');
  const first = source.indexOf(quote);
  if (first < 0) return null;
  let startLine = source.slice(0, first).split('\n').length;
  let position = source.indexOf(quote, first + 1);
  if (position >= 0) {
    const hintedStart = fragment.start_line ?? fragment.line;
    const hintedEnd = fragment.end_line ?? (quoteLines === 1 ? fragment.line : null);
    if (!Number.isInteger(hintedStart) || hintedStart < 1 || hintedEnd !== hintedStart + quoteLines - 1) return null;
    let matches = Number(startLine === hintedStart);
    let previous = first;
    let line = startLine;
    while (position >= 0) {
      line += source.slice(previous, position).split('\n').length - 1;
      if (line === hintedStart) matches++;
      if (line > hintedStart || matches > 1) break;
      previous = position;
      position = source.indexOf(quote, position + 1);
    }
    if (matches !== 1) return null;
    startLine = hintedStart;
  }
  return {
    check: fragment.check, passage_id: fragment.passage_id, evidence_id: document.evidence_id,
    source_url: document.url, part, start_line: startLine, end_line: startLine + quoteLines - 1, quote
  };
}

function locatePrimaryFragments(fragments, check, row) {
  if (!fragments.length || fragments.length > 4) return null;
  const located = fragments.map(fragment => locateSourceFragment(fragment, check, row));
  if (located.some(fragment => !fragment)) return null;
  const unique = new Set(located.map(fragment => JSON.stringify(fragment)));
  return unique.size === located.length ? located : null;
}

module.exports = { locatePrimaryFragments, MAX_QUOTE_CHARS, MAX_QUOTE_LINES };
