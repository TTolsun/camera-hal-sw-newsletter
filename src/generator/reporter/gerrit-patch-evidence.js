const { editorPrimarySourceBoundary, withEditorPrimarySourceBoundaries } = require('./primary-reading-provenance');
const { ensureArray } = require('../../shared/common/value-coercion');

const MAX_LINES = 48;
const MAX_LINE_LENGTH = 220;
const TEST_ASSERTION = /\b(?:assert\w*|expect|verify)\s*\(/i;
const TEST_PATH = /(?:^|\/)(?:(?:test|tests|androidTest|unitTest|integrationTest)\/|[^/]*Tests?\.[^/]+$)/i;
const CONTROL_FLOW_OR_SIGNAL = /\b(?:if|else|return|throw|warn|error|log)\b/i;

// Source positions are one-based within the frozen evidence part, not file line numbers.
function gerritPatchEvidence(candidate) {
  const boundary = editorPrimarySourceBoundary(candidate);
  if (boundary?.reading_scope !== 'commit_message_and_diff') return null;
  const documents = boundary.evidence_ids.map(id => candidate.article_source_reading.documents.find(doc => doc.evidence_id === id));
  const lines = [];
  let file = '';
  let hunk = null;
  let oldLines = 0;
  let newLines = 0;
  for (const [partIndex, doc] of documents.entries()) {
    const partLines = doc.text.split(/\r?\n/);
    const previous = documents[partIndex - 1];
    for (const [index, text] of partLines.entries()) {
      if (index === 0 && previous && !previous.text.endsWith('\n')) continue;
      const splitAtEnd = index === partLines.length - 1 && partIndex < documents.length - 1;
      if (text.startsWith('diff --git ')) {
        file = splitAtEnd ? '' : text.match(/\sb\/(.+)$/)?.[1] || '';
        hunk = null;
      } else if (file && text.startsWith('@@ ')) {
        const range = text.match(/^@@ -\d+(?:,(\d+))? \+\d+(?:,(\d+))? @@/);
        hunk = range && !splitAtEnd ? `${doc.evidence_id}:${index + 1}` : null;
        oldLines = Number(range?.[1] ?? 1);
        newLines = Number(range?.[2] ?? 1);
      } else if (hunk && (oldLines > 0 || newLines > 0) && /^[ +\-]/.test(text)) {
        const kind = { '+': 'addition', '-': 'deletion', ' ': 'context' }[text[0]];
        const test_assertion = TEST_PATH.test(file) && TEST_ASSERTION.test(text.slice(1));
        if (!splitAtEnd) lines.push({ hunk, evidence_id: doc.evidence_id, line: index + 1, file, kind, text,
          ...(test_assertion ? { test_assertion: true } : {}) });
        if (kind !== 'addition') oldLines -= 1;
        if (kind !== 'deletion') newLines -= 1;
      }
    }
  }
  if (!lines.some(item => item.kind === 'addition' || item.kind === 'deletion')) return null;
  const selected = new Set();
  const consider = index => {
    const item = lines[index];
    if (item && selected.size < MAX_LINES && item.text.trim().length > 1 && item.text.length <= MAX_LINE_LENGTH) {
      selected.add(index);
    }
  };
  const byHunk = new Map();
  for (const [index, item] of lines.entries()) {
    if (!byHunk.has(item.hunk)) byHunk.set(item.hunk, []);
    byHunk.get(item.hunk).push(index);
  }
  const hunks = [...byHunk.values()];
  // Sample tests across hunks before allocating the remaining budget to changes.
  const selectedTests = new Set();
  for (const indices of hunks) {
    const assertions = indices.filter(index => lines[index].test_assertion);
    for (const fraction of [0, 0.5, 0.75, 1]) {
      const index = assertions[Math.round(fraction * (assertions.length - 1))];
      if (index === undefined || selectedTests.size >= 12 || selectedTests.has(index)) continue;
      selectedTests.add(index);
      consider(index);
      if (lines[index + 1]?.hunk === lines[index].hunk && /^\s*\./.test(lines[index + 1].text.slice(1))) {
        consider(index + 1);
      }
    }
  }
  for (const indices of hunks) {
    const changed = indices.filter(index => lines[index].kind !== 'context' && /\w/.test(lines[index].text));
    const signals = changed.filter(index => !TEST_PATH.test(lines[index].file) && CONTROL_FLOW_OR_SIGNAL.test(lines[index].text));
    for (const index of new Set([signals[0] ?? changed[0], signals.at(-1)])) {
      consider(index);
      if (index === undefined) continue;
      for (const nearby of [index - 2, index - 1, index + 1, index + 2, index + 3]) {
        const neighbor = lines[nearby];
        if (neighbor?.hunk === lines[index].hunk &&
            ((neighbor.kind === 'context' && CONTROL_FLOW_OR_SIGNAL.test(neighbor.text)) ||
             (nearby === index + 1 && lines[index].text.trimEnd().endsWith('{')))) consider(nearby);
      }
    }
  }
  for (const [index, item] of lines.entries()) {
    if (item.kind !== 'addition' && item.kind !== 'deletion') continue;
    consider(index);
    for (const nearby of [index - 1, index + 1]) {
      if (lines[nearby]?.hunk === item.hunk && lines[nearby]?.kind === 'context') consider(nearby);
    }
  }
  return {
    source_url: boundary.source_url,
    revision: boundary.revision,
    evidence_ids: boundary.evidence_ids,
    scope: 'Selected lines only. Use the full source documents to verify claims and inspect omitted hunks.',
    lines: lines.filter((_, index) => selected.has(index))
  };
}

function withEditorGerritEvidence(input, candidates) {
  const bounded = withEditorPrimarySourceBoundaries(input, candidates);
  const byUrl = new Map(ensureArray(candidates).map(candidate => [candidate.url, candidate]));
  return { ...bounded, candidates: bounded.candidates.map(capsule => {
    const candidate = byUrl.get(capsule.url);
    const evidence = candidate && gerritPatchEvidence(candidate);
    return evidence ? { ...capsule, gerrit_patch_evidence: evidence } : capsule;
  }) };
}

const GERRIT_EVIDENCE_WRITING_PROMPT = 'gerrit_patch_evidence는 원문 문서에서 고른 탐색용 목록입니다. 다른 hunk가 없다는 뜻은 아닙니다. 출처 ID와 줄 번호는 원문 조각의 번호입니다. 바뀐 동작은 addition/deletion과 기존 context를 대조하고, 테스트 코드의 단언은 실행 결과와 구분하세요. Reporter 요약·노트, Background context, Internal editorial plan은 편집 단서입니다. 어느 것도 동작 변경, 장애 원인, 효과 또는 테스트 결과를 확인하는 근거가 될 수 없습니다. 그 문서들이 원문과 다르면 원문을 따르고 확인되지 않은 부분은 한정하세요.';

module.exports = { gerritPatchEvidence, withEditorGerritEvidence, GERRIT_EVIDENCE_WRITING_PROMPT };
