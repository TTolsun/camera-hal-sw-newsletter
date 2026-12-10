const { gerritTarget, GERRIT_REVISION } = require('./gerrit-source-reader');

// A split patch is one source. Require the complete sequence for the same URL,
// revision and header before attesting to the reading.
function boundGerritRevision(candidate = {}) {
  const reading = candidate.article_source_reading;
  if (reading?.status !== 'read' || !Array.isArray(reading.documents) || !reading.documents.length) return null;
  let target;
  try { target = gerritTarget(candidate.url); } catch { return null; }
  if (!target?.number) return null;
  const docs = [...reading.documents].sort((a, b) => a?.part - b?.part);
  const first = docs[0];
  if (!GERRIT_REVISION.test(first?.revision || '') ||
      (candidate.gerrit_commit_sha && candidate.gerrit_commit_sha !== first.revision)) return null;
  if (!docs.every((doc, i) => doc?.url === candidate.url && doc.truncated === false &&
      doc.revision === first.revision && (doc.part ?? 1) === i + 1 &&
      (doc.parts ?? 1) === docs.length && Boolean(doc.diff_omitted) === Boolean(first.diff_omitted) &&
      typeof doc.text === 'string' && doc.text && /^source-body:[a-zA-Z0-9_-]+$/.test(doc.evidence_id))) return null;
  const ids = docs.map(doc => doc.evidence_id);
  if (new Set(ids).size !== ids.length) return null;
  const header = first.text.match(/^Official Gerrit metadata \(UTC timestamps\):\s*\n(\{[\s\S]*?\n\})\s*\n\n(Complete revision patch|Revision commit message)/);
  if (!header || (header[2] === 'Revision commit message') !== Boolean(first.diff_omitted)) return null;
  let meta;
  try { meta = JSON.parse(header[1]); } catch { return null; }
  if (String(meta?.change_number) !== target.number || meta.project !== target.project ||
      meta.revision !== first.revision || !['MERGED', 'NEW', 'ABANDONED'].includes(meta.status)) return null;
  return { metadata: meta, documents: docs, diffOmitted: Boolean(first.diff_omitted) };
}

const CAMERAX_QUIRK_PATH = /^camera\/camera-[a-z\d-]+\/src\/(main|test|androidTest)\/(?:java|kotlin)\/androidx\/camera\/(?:[\w-]+\/)*quirk\/[\w-]+Quirk(?:Test)?\.(?:kt|java)$/;

function isBoundCameraXQuirkPatch(candidate) {
  if (!candidate.gerrit_commit_sha) return false;
  const bound = boundGerritRevision(candidate);
  if (!bound || bound.diffOmitted || bound.metadata.project !== 'platform/frameworks/support') return false;
  const files = (Array.isArray(bound.metadata.files) ? bound.metadata.files : []);
  const scopes = files.map(file => CAMERAX_QUIRK_PATH.exec(file)?.[1]);
  if (scopes.includes(undefined) || !scopes.includes('main') || !scopes.some(scope => scope !== 'main')) return false;

  const body = bound.documents.map(doc => doc.text).join('');
  if (!body.includes(`\nFrom ${bound.metadata.revision} `)) return false;
  const diffPaths = [...body.matchAll(/^diff --git (.*)$/gm)].map(([, line]) => {
    const match = /^a\/(\S+) b\/(\S+)$/.exec(line);
    return match && match[1] === match[2] ? match[1] : null;
  });
  return diffPaths.length === files.length && new Set(diffPaths).size === files.length &&
    diffPaths.every(file => files.includes(file));
}

function primaryReadingReceipt(candidate = {}) {
  const bound = boundGerritRevision(candidate);
  if (!bound) return null;
  const { metadata: meta, documents, diffOmitted } = bound;
  const change = String(meta.change_number);
  const labels = [`Source URL: ${candidate.url}`, ...documents.map(doc => `Evidence ID: ${doc.evidence_id}`)];
  const unresolved = candidate.linked_evidence_summary?.has_unresolved_evidence === true;
  if (unresolved) labels.push('Linked evidence: unresolved — 열람하지 못한 연결 문서의 내용은 확인하지 못함.');
  const scope = diffOmitted ? '커밋 메시지를 열람했으며 패치 전문은 제공되지 않음.' : '커밋 메시지와 패치 전문을 열람함.';
  labels.push(`Primary source: 변경 ${change}의 원문 메타데이터에서 status=${meta.status}를 확인함. ${scope}`);
  return { change, status: meta.status, revision: meta.revision, full_diff: !diffOmitted, labels };
}

function diffLineCounts(documents) {
  const text = documents.map(doc => doc.text).join('');
  const firstDiff = text.search(/^diff --git /m);
  if (firstDiff < 0) return null;
  let oldLines = 0;
  let newLines = 0;
  let additions = 0;
  let deletions = 0;
  let hasHunk = false;
  for (const line of text.slice(firstDiff).split(/\r?\n/)) {
    if (oldLines === 0 && newLines === 0) {
      const range = line.match(/^@@ -\d+(?:,(\d+))? \+\d+(?:,(\d+))? @@/);
      if (!range) continue;
      hasHunk = true;
      oldLines = Number(range[1] ?? 1);
      newLines = Number(range[2] ?? 1);
      continue;
    }
    if (line.startsWith('\\ No newline at end of file')) continue;
    if (line.startsWith('+')) { additions += 1; newLines -= 1; }
    else if (line.startsWith('-')) { deletions += 1; oldLines -= 1; }
    else if (line.startsWith(' ')) { oldLines -= 1; newLines -= 1; }
    else return null;
    if (oldLines < 0 || newLines < 0) return null;
  }
  return hasHunk && oldLines === 0 && newLines === 0 ? { additions, deletions } : null;
}

function normalizePatchReading(note, receipt, documents) {
  const match = /^Primary source: (?:원문 )?Gerrit (?:변경|Change) (\d+)의 커밋 메시지, 메타데이터\(status=(MERGED|NEW|ABANDONED)\), 전체 코드 diff(?:\(\+(\d+)\/-(\d+)\))?를 직접 확인 완료함\.$/.exec(note);
  if (!match || !receipt.full_diff || match[1] !== receipt.change || match[2] !== receipt.status) return note;
  const counts = match[3] ? `(+${match[3]}/-${match[4]})` : '';
  if (counts) {
    const stats = diffLineCounts([...documents].sort((a, b) => a.part - b.part));
    if (!stats || stats.additions !== Number(match[3]) || stats.deletions !== Number(match[4])) return note;
  }
  return `Primary source: 변경 ${receipt.change}의 원문 메타데이터에서 status=${receipt.status}를 확인함. 커밋 메시지와 패치 전문${counts}을 열람함.`;
}

// Bind existing primary-reading notes to fetched evidence; never resolve linked evidence here.
function bindPrimaryReadingNotes(section, candidate = {}) {
  const originalNotes = Array.isArray(section.source_verification_notes) ? section.source_verification_notes : [];
  const notes = originalNotes.flatMap(note => {
    const match = String(note).match(/^Source URL:\s*(https?:\/\/[^\s,]+),\s*Evidence ID:\s*(source-body:[a-zA-Z0-9_-]+)\s*$/i);
    if (!match || candidate.article_source_reading?.status !== 'read') return [note];
    const document = (candidate.article_source_reading.documents || []).find(doc =>
      doc.url === candidate.url && doc.url === match[1] && doc.evidence_id === match[2] &&
      doc.truncated === false && doc.text);
    return document ? [`Source URL: ${document.url}`, `Evidence ID: ${document.evidence_id}`] : [note];
  });
  if (candidate.article_source_reading?.status !== 'read') return notes;
  const receipt = primaryReadingReceipt(candidate);
  if (receipt && section.sources?.[0]?.url === candidate.url) {
    const labels = notes.filter(note => /^(?:Source URL|Evidence ID):/i.test(note));
    const expected = receipt.labels.filter(label => /^(?:Source URL|Evidence ID):/.test(label));
    if (labels.length === expected.length && expected.every(label => labels.includes(label))) {
      for (const [index, note] of notes.entries()) {
        notes[index] = normalizePatchReading(note, receipt, candidate.article_source_reading.documents);
      }
    }
    // Shared labels also scope primary-reading statements in the quality gate.
    // Do not lend them to arbitrary model claims or conflicting identifiers.
    const verifiedStatus = new RegExp(`^Primary source: Gerrit Change ${receipt.change} (?:전문 및 패치 파일|패치 및 커밋 메시지) 확인 완료 \\(status=${receipt.status}\\)\\.$`, 'i');
    const primaryNotes = notes.filter(note => !String(note).startsWith('Linked evidence:') && !receipt.labels.includes(note));
    if (primaryNotes.every(note => receipt.full_diff && verifiedStatus.test(note))) {
      return [...new Set([...notes, ...receipt.labels])];
    }
  }
  if (notes.some(note => /^(Source URL|Evidence ID):/i.test(String(note)))) return notes;
  const ids = [...new Set(notes.flatMap(note => String(note).match(/source-body:[a-zA-Z0-9_-]+/g) || []))];
  if (!ids.length) return notes;
  const documents = ids.map(id => (candidate.article_source_reading.documents || []).find(doc =>
    doc.evidence_id === id && doc.url === candidate.url && doc.truncated === false && doc.text));
  if (documents.some(doc => !doc)) return notes;
  const document = documents[0];
  const changeId = String(candidate.url || '').match(/\/\+\/(\d+)\/?$/)?.[1];
  const scopedNotes = notes.map(note => {
    const match = String(note).match(/^Verified against (?:primary )?Gerrit change (\d+) (?:documents?(?: and commit message)?|commit message and patch diff)\.?$/i);
    // Only this exact primary-reading statement is scoped. Other URLs, bugs,
    // blanket confirmations and factual assertions remain untouched for the gate.
    // A document whose diff was omitted never supports a statement that the patch diff was read.
    if (document.diff_omitted && /patch diff/i.test(String(note))) return note;
    return match && match[1] === changeId ? `Primary source: ${note}` : note;
  });
  return [...scopedNotes, `Source URL: ${document.url}`, `Evidence ID: ${document.evidence_id}`];
}

module.exports = { bindPrimaryReadingNotes, primaryReadingReceipt, isBoundCameraXQuirkPatch };
