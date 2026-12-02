const { GERRIT_REVISION, gerritTarget, parseGerritDocumentHeader } = require('./gerrit-source-reader');
const { ensureArray } = require('../../shared/common/value-coercion');

const EDITOR_PRIMARY_SOURCE_BOUNDARY_PROMPT = 'primary_source_boundary가 있으면 같은 URL의 근거 범위를 source_verification_notes에 기록하세요. Source URL과 모든 evidence_ids를 각각 별도 배열 항목으로 쓰고, Primary source 항목에서는 reading_scope와 실제 상태만 설명하세요. linked_evidence_unresolved=true이면 접근하지 못한 버그·리뷰를 Linked evidence: unresolved로 시작하는 별도 항목에 적으세요. confirmed_facts에는 병합 상태를 반복하지 말고 확인된 동작과 발동 조건을 기록하세요. 패치 작성자가 보고한 기기 증상은 작성자에게 귀속하고, 테스트 코드에 추가된 단언문에서 기기 실측을 추론하지 마세요. 두 실패가 같은 값을 반환한다면 원문이 제공하는 분기 조건이나 로그로 다음 점검을 나누세요.';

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
  if (notes.some(note => /^(Source URL|Evidence ID):/i.test(String(note)))) {
    return normalizeScopedDiffNotes(section, candidate, notes);
  }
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
    if (documents.some(doc => doc.diff_omitted) && /patch diff/i.test(String(note))) return note;
    return match && match[1] === changeId ? `Primary source: ${note}` : note;
  });
  return [...scopedNotes, `Source URL: ${document.url}`, ...documents.map(doc => `Evidence ID: ${doc.evidence_id}`)];
}

function boundGerritRevision(candidate) {
  const reading = candidate.article_source_reading;
  if (reading?.status !== 'read' || !Array.isArray(reading.documents) || !candidate.url) return null;
  let target;
  try { target = gerritTarget(candidate.url); } catch { return null; }
  if (!target?.number) return null;

  const documents = [...reading.documents].sort((a, b) => a?.part - b?.part);
  const first = documents[0];
  if (!first || !GERRIT_REVISION.test(first.revision || '') ||
      (candidate.gerrit_commit_sha && candidate.gerrit_commit_sha !== first.revision)) return null;
  if (documents.some((doc, index) => doc?.url !== candidate.url || doc.truncated !== false ||
      doc.revision !== first.revision || doc.part !== index + 1 || doc.parts !== documents.length ||
      typeof doc.text !== 'string' || !doc.text || !/^source-body:[a-zA-Z0-9_-]+$/.test(doc.evidence_id || '') ||
      Boolean(doc.diff_omitted) !== Boolean(first.diff_omitted))) return null;
  const evidenceIds = documents.map(doc => doc.evidence_id);
  if (new Set(evidenceIds).size !== documents.length) return null;
  const header = parseGerritDocumentHeader(first.text);
  if (!header || header.diffOmitted !== Boolean(first.diff_omitted)) return null;
  const { metadata } = header;
  if (String(metadata?.change_number) !== target.number || metadata.project !== target.project ||
      metadata.revision !== first.revision || !['NEW', 'MERGED', 'ABANDONED'].includes(metadata.status)) return null;
  return { metadata, documents, diffOmitted: header.diffOmitted };
}

const CAMERAX_QUIRK_PATH = /^camera\/camera-[a-z\d-]+\/src\/(main|test|androidTest)\/(?:java|kotlin)\/androidx\/camera\/(?:[\w-]+\/)*quirk\/[\w-]+Quirk(?:Test)?\.(?:kt|java)$/;

function isBoundCameraXQuirkPatch(candidate) {
  if (!candidate.gerrit_commit_sha) return false;
  const bound = boundGerritRevision(candidate);
  if (!bound || bound.diffOmitted || bound.metadata.project !== 'platform/frameworks/support') return false;
  const files = ensureArray(bound.metadata.files);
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

function editorPrimarySourceBoundary(candidate) {
  const bound = boundGerritRevision(candidate);
  if (!bound) return null;
  const { metadata, documents, diffOmitted } = bound;
  const submittedUtc = gerritSubmittedUtc(metadata);
  return {
    source_url: candidate.url,
    evidence_ids: documents.map(doc => doc.evidence_id),
    revision: metadata.revision,
    status: metadata.status,
    ...(submittedUtc ? { submitted_utc: submittedUtc } : {}),
    reading_scope: diffOmitted ? 'commit_message_and_file_list' : 'commit_message_and_diff',
    ...(candidate.linked_evidence_summary?.has_unresolved_evidence === true ? { linked_evidence_unresolved: true } : {})
  };
}

function gerritSubmittedUtc(metadata) {
  return metadata.status === 'MERGED' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/.test(metadata.submitted)
    ? metadata.submitted : '';
}

const ATOMIC_GERRIT_MERGE_FACT = /^(AndroidX )?Gerrit Change ([1-9]\d*)\(커밋 ([a-f0-9]{40})\)[이가] (\d{4})년 (\d{1,2})월 (\d{1,2})일 MERGED 상태로 병합되었습니다\.$/;
const BRANCH_GERRIT_MERGE_FACT = /^(Gerrit change ([1-9]\d*)\(([A-Za-z0-9._/-]+) 브랜치\)[이가] )(\d{4})년 (\d{1,2})월 (\d{1,2})일( MERGED 상태로 병합되었습니다\.)$/;
const REVISION_BRANCH_GERRIT_MERGE_FACT = /^Gerrit change ([1-9]\d*)\s*\(Revision\s+([a-f0-9]{40})\)[이가]\s+([A-Za-z0-9._/-]+)\s+브랜치에\s+MERGED\s+상태로\s+(?:제출|병합)되었습니다[.]?$/;
const SCOPED_DIFF_NOTE = /^Primary source: 원문 Gerrit 변경의 status=(MERGED|NEW|ABANDONED)와 전체 diff\(\+([0-9]+)\/-([0-9]+)\)를 확인하였으며 연결된 외부 링크 내용은 미확인 상태입니다\.$/;

// Keep the sentence boundary in the linked-evidence scan. The stored claims remain unchanged.
function neutralizeBoundGerritStatusFacts(section, candidate) {
  const facts = section.confirmed_facts;
  const statements = ensureArray(facts).map(fact =>
    typeof fact === 'string' ? REVISION_BRANCH_GERRIT_MERGE_FACT.exec(fact.trim()) : null);
  if (!statements.some(Boolean) || !candidate || section.source_candidate_url !== candidate.url ||
      !ensureArray(section.sources).some(source => source?.url === candidate.url)) return facts;
  const bound = boundGerritRevision(candidate);
  if (!bound || bound.diffOmitted || !gerritSubmittedUtc(bound.metadata)) return facts;
  const { change_number, revision, branch } = bound.metadata;
  return facts.map((fact, index) => {
    const match = statements[index];
    return match && match[1] === String(change_number) && match[2] === revision && match[3] === branch
      ? 'Primary source status.' : fact;
  });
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

function normalizeScopedDiffNotes(section, candidate, notes) {
  if (!notes.some(note => SCOPED_DIFF_NOTE.test(note)) ||
      !ensureArray(section.sources).some(source => source.url === candidate.url)) return notes;
  const bound = boundGerritRevision(candidate);
  if (!bound || bound.diffOmitted || candidate.linked_evidence_summary?.has_unresolved_evidence !== true) return notes;
  const urls = notes.filter(note => /^Source URL:/i.test(note));
  const ids = notes.filter(note => /^Evidence ID:/i.test(note));
  if (urls.length !== 1 || urls[0] !== `Source URL: ${candidate.url}` || ids.length !== bound.documents.length ||
      !bound.documents.every(doc => ids.includes(`Evidence ID: ${doc.evidence_id}`))) return notes;
  const counts = diffLineCounts(bound.documents);
  if (!counts) return notes;
  return notes.map(note => {
    const match = SCOPED_DIFF_NOTE.exec(note);
    if (!match || match[0] !== note || match[1] !== bound.metadata.status ||
        Number(match[2]) !== counts.additions || Number(match[3]) !== counts.deletions) return note;
    return note.replace('전체 diff', 'diff');
  });
}

// Canonicalize only the standalone primary metadata record, never article prose or linked claims.
function normalizePrimaryGerritMergeFacts(section, candidate) {
  const facts = section.confirmed_facts;
  if (!section.sources.some(source => source.url === candidate.url) ||
      !facts.some(fact => typeof fact === 'string' &&
        (ATOMIC_GERRIT_MERGE_FACT.test(fact) || BRANCH_GERRIT_MERGE_FACT.test(fact)))) return facts;
  const bound = boundGerritRevision(candidate);
  const submittedDate = bound && gerritSubmittedUtc(bound.metadata).slice(0, 10);
  if (!submittedDate) return facts;
  const { revision: sourceRevision, branch: sourceBranch, change_number: changeNumber, project } = bound.metadata;
  return facts.map(fact => {
    const branchMatch = typeof fact === 'string' && BRANCH_GERRIT_MERGE_FACT.exec(fact);
    if (branchMatch && branchMatch[0] === fact) {
      const [, prefix, change, branch, year, month, day, suffix] = branchMatch;
      const date = [year, month.padStart(2, '0'), day.padStart(2, '0')].join('-');
      return !bound.diffOmitted && change === String(changeNumber) && branch === sourceBranch && date === submittedDate
        ? `${prefix}${date}${suffix}` : fact;
    }
    const match = typeof fact === 'string' && ATOMIC_GERRIT_MERGE_FACT.exec(fact);
    if (!match || match[0] !== fact) return fact;
    const [, owner = '', change, revision, year, month, day] = match;
    const date = [year, month.padStart(2, '0'), day.padStart(2, '0')].join('-');
    if (change !== String(changeNumber) || revision !== sourceRevision || date !== submittedDate ||
        (owner && project !== 'platform/frameworks/support')) return fact;
    return `${owner}Gerrit change ${change} ${date} MERGED (revision ${revision}).`;
  });
}

function withEditorPrimarySourceBoundaries(input, candidates) {
  const byUrl = new Map(ensureArray(candidates).map(candidate => [candidate.url, candidate]));
  return {
    ...input,
    candidates: ensureArray(input.candidates).map(capsule => {
      const candidate = byUrl.get(capsule.url);
      const boundary = candidate && editorPrimarySourceBoundary(candidate);
      return boundary ? { ...capsule, primary_source_boundary: boundary } : capsule;
    })
  };
}

module.exports = {
  bindPrimaryReadingNotes, editorPrimarySourceBoundary, normalizePrimaryGerritMergeFacts,
  withEditorPrimarySourceBoundaries, EDITOR_PRIMARY_SOURCE_BOUNDARY_PROMPT, isBoundCameraXQuirkPatch,
  neutralizeBoundGerritStatusFacts
};
