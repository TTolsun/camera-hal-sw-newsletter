const { parseGoogleJson } = require('../../shared/collect/google-json');

const GERRIT_HOSTS = new Set(['android-review.googlesource.com', 'chromium-review.googlesource.com']);
// Keep complete, bounded patches; the caller divides them into existing 16k documents.
const MAX_GERRIT_CHARS = 64000;
const SHA = /^[a-f0-9]{40}$/;

// Only whole file diffs from the pinned patch, never prefixes of a hunk.
// Do not accept a diff-looking example in the commit message as another file.
function selectFileDiffs(patch, files, budget) {
  const parts = patch.split(/^(?=diff --git )/m).slice(1);
  if (parts.length !== files.length || files.length < 2) return [];
  const remaining = new Set(files);
  const choices = [];
  for (const part of parts) {
    const file = part.match(/^diff --git a\/(.+) b\/\1\r?\n/)?.[1];
    if (!file || !remaining.delete(file)) return [];
    if (!/^@@ /m.test(part) || /(?:^|\/)(?:generated|build|docs?|res)\//i.test(file) ||
        !/\.(?:kt|java|cpp|cc|c|h|hpp|aidl|rs)$/i.test(file)) continue;
    const test = /test/i.test(file);
    const core = /(?:session|device|stream|config|buffer|request|capture|error|callback|\.aidl)/i.test(file);
    choices.push({ file, part, test, core });
  }
  choices.sort((a, b) => Number(b.core) - Number(a.core) || a.file.localeCompare(b.file, 'en'));
  const chosen = [];
  for (const test of [false, true, false, false]) {
    const hit = choices.find(c => c.test === test && c.part.length <= budget && !chosen.includes(c));
    if (hit) {
      chosen.push(hit);
      budget -= hit.part.length;
    }
  }
  return chosen;
}

function gerritTarget(url) {
  const parsed = new URL(url);
  if (!GERRIT_HOSTS.has(parsed.hostname)) return null;
  const match = /^\/c\/(.+)\/\+\/([1-9]\d*)\/?$/.exec(parsed.pathname);
  try {
    return { origin: parsed.origin, project: match ? decodeURIComponent(match[1]) : '', number: match?.[2] || '' };
  } catch { return { origin: parsed.origin, project: '', number: '' }; }
}

async function readGerritSource(target, candidate, client) {
  const unavailable = error => ({ status: 'unavailable', error, blocks: [], related: [] });
  if (!target.number) return unavailable('unsupported_gerrit_change_url');
  const expected = candidate.gerrit_commit_sha;
  if (expected && !SHA.test(expected)) return unavailable('invalid_gerrit_revision');
  const base = `${target.origin}/changes/${target.number}`;
  const detailUrl = `${base}/detail?o=CURRENT_REVISION&o=CURRENT_COMMIT&o=CURRENT_FILES`;
  const detailResponse = await client.fetchBounded(detailUrl, { accept: 'application/json' });
  if (!detailResponse.ok) return unavailable(`gerrit_detail:${detailResponse.error}`);
  const detail = parseGoogleJson(detailResponse.body);
  if (!detail || String(detail._number) !== target.number || detail.project !== target.project) {
    return unavailable('gerrit_change_identity_mismatch');
  }
  const revision = detail.current_revision;
  if (!SHA.test(revision || '') || !detail.revisions?.[revision] || (expected && revision !== expected)) {
    return unavailable('gerrit_revision_mismatch');
  }
  const patchUrl = `${base}/revisions/${revision}/patch`;
  const patchResponse = await client.fetchBounded(patchUrl, { accept: 'text/plain' });
  if (!patchResponse.ok) return unavailable(`gerrit_patch:${patchResponse.error}`);
  const encoded = patchResponse.body.replace(/\s/g, '');
  // Buffer's decoder silently accepts invalid base64. Require a canonical encoding.
  const bytes = Buffer.from(encoded, 'base64');
  if (!encoded || bytes.toString('base64') !== encoded) return unavailable('invalid_gerrit_patch_encoding');
  let patch;
  try { patch = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return unavailable('invalid_gerrit_patch_text'); }
  if (!patch.startsWith(`From ${revision} `) || !/^diff --git /m.test(patch)) {
    return unavailable('invalid_gerrit_patch_content');
  }
  const metadata = {
    change_number: detail._number, project: detail.project, branch: detail.branch,
    status: detail.status, created: detail.created, submitted: detail.submitted || '',
    revision, subject: detail.subject,
    files: Object.keys(detail.revisions[revision].files || {})
  };
  const change = { ...metadata, message: detail.revisions[revision].commit?.message || '' };
  // Never strip HTML from a diff: handle<platform>, template types and +/- lines are evidence.
  const header = 'Official Gerrit metadata (UTC timestamps):\n' + JSON.stringify(metadata, null, 2);
  let body = header + '\n\nComplete revision patch (commit message and diff):\n' + patch;
  let diffOmitted = false;
  if (body.length > MAX_GERRIT_CHARS) {
    // Never cut a diff: a partial diff hides rejection and exception paths. Keep only the commit
    // message and say plainly that the diff was not read. Take the message from the detail response,
    // not by cutting the patch at the first "diff --git " line, which a message body may contain.
    const message = detail.revisions[revision].commit?.message;
    if (typeof message !== 'string' || !message.trim()) return unavailable('gerrit_source_exceeds_document_budget');
    diffOmitted = true;
    body = header + '\n\nRevision commit message (diff omitted):\n' + message +
      `\nDiff omitted: the complete patch (${patch.length} chars) exceeds the ${MAX_GERRIT_CHARS}-char document budget. ` +
      'Only the commit message and file list above are source evidence; do not infer code behavior from omitted diff lines.\n';
    if (body.length > MAX_GERRIT_CHARS) return unavailable('gerrit_source_exceeds_document_budget');
    const prefix = header + '\n\nRevision commit message (full diff omitted):\n' + message +
      '\nSelected file diffs only. No conclusions about omitted files or test execution.\n';
    const selected = selectFileDiffs(patch, metadata.files, Math.min(16000, MAX_GERRIT_CHARS - prefix.length));
    if (selected.length) {
      return { status: 'read', error: '', change, body: prefix + selected.map(c => c.part).join(''),
        fetched_from: [detailUrl, patchUrl], revision, diffOmitted, selectedFiles: selected.map(c => c.file) };
    }
  }
  return { status: 'read', error: '', change, body, fetched_from: [detailUrl, patchUrl], revision, diffOmitted };
}

module.exports = { GERRIT_REVISION: SHA, gerritTarget, readGerritSource };
