const { createBoundedFetchClient } = require('../../shared/collect/bounded-fetch-client');
const { articleBody } = require('../../shared/collect/document-section-parsing');
const { decodeHtml } = require('../../shared/common/common');
const { createHash } = require('crypto');
const { codingModels, modelPublisher } = require('../../shared/domain/release-signals');
const { researchTargets, researchIndex } = require('./event-research');
const { backgroundTarget, previousTarget, priorMessage } = require('./engineering-research');
const { getSelectionWindowPolicy } = require('../../shared/common/newsletter-policy');
const { GERRIT_REVISION, gerritTarget, readGerritSource } = require('./gerrit-source-reader');
const { parseSourceSpecificItems } = require('../../shared/collect/source-item-parsers');

const MAX_SOURCE_READS = 24;
const MAX_DOCUMENT_CHARS = 16000;

// Keep column headings, scores and conditions together. Do not infer a
// model from the position of a cell in a different comparison table.
function modelExcerpt(body, models) {
  const lines = body.split('\n').map(line => line.trim());
  const mentions = line => models.some(name => codingModels(line).includes(name));
  const intro = lines.slice(0, 8).find(line => line.length <= 1500 && mentions(line));
  if (!intro) return '';
  const excerpts = new Map();
  let header;
  let rows = [];
  let chart;
  let attribution;
  for (const [i, line] of lines.entries()) {
    if (/^\|/.test(line) && /\w/.test(line)) {
      header = mentions(line) ? line : null;
      rows = [];
    } else if (header && /coding|terminal-bench(?!-)|swe-bench|frontiercode/i.test(line) && /\d%/.test(line) &&
        line.split('|').length === header.split('|').length) {
      rows.push(line);
    } else if (header && /^Unless otherwise noted.*effort/i.test(line)) {
      if (rows.length) excerpts.set(header, [header, ...rows, line.split('. ')[0] + '.'].join('\n'));
      header = null;
    }

    // Chart captions may name models and costs without naming the task.
    if (/score vs\. cost/i.test(line)) {
      chart = /FrontierCode|SWE-bench|Terminal-Bench(?!-)/i.test(line) ? { title: line, index: i } : null;
    }
    if (/^\[logo: /.test(line)) {
      attribution = line;
      continue;
    }
    const credit = attribution;
    if (line) attribution = null;
    if (!mentions(line) || line.length > 1500 || line.includes('|')) continue;
    if (chart && i - chart.index <= 20 && /effort/i.test(line) && /\d%/.test(line) && /cost|\$/.test(line)) {
      excerpts.set(chart.title, chart.title + '\n' + line);
      chart = null;
    }
    const categories = [
      ['investigation', /root.cause|production investigations?|incident response/i],
      ['repository', /monorepo|large codebase/i],
      ['efficiency', /(?:code fixes|regression tests?).*(?:tokens|faster|cost)/i],
      ['task_cost', /cost per task.*default effort/i]
    ];
    for (const [key, pattern] of categories) {
      if (!excerpts.has(key) && pattern.test(line)) excerpts.set(key, [credit, line].filter(Boolean).join('\n'));
    }
  }
  // Bound complete excerpts individually. Never split a table or a testimonial.
  let text = intro;
  for (const value of excerpts.values()) {
    if (text.length + value.length + 5 <= 6500) text += '\n[…]\n' + value;
  }
  return text === intro ? '' : text;
}

function modelBody(html) {
  // Preserve only the adjacent customer logo of a quote, never the site's header logo.
  return sourceBody(html.replace(/<img\b[^>]*\balt="([\w .&-]{1,60}) logo"[^>]*>(?:\s*<\/div>)*\s*<blockquote\b/gi,
    (_, company) => '<p>[logo: ' + company + ']</p><blockquote'));
}

// Read source content, not the first bytes of HTML (usually navigation/metadata).
// Keep table cells and diff lines separate so conditions and removed lines survive.
function sourceBody(html) {
  const cleaned = String(html || '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  let body = articleBody(cleaned);
  // A news article may contain testimonial cards that are themselves articles.
  // The shared devsite helper stops at the first closing tag; balance the outer
  // article here so pricing, limitations and footnotes after those cards survive.
  let depth = 0;
  let start = -1;
  for (const tag of cleaned.matchAll(/<\/?article\b[^>]*>/gi)) {
    if (!tag[0].startsWith('</')) {
      if (depth === 0) start = tag.index + tag[0].length;
      depth++;
    } else if (depth > 0 && --depth === 0) {
      body = cleaned.slice(start, tag.index);
      break;
    }
  }
  const patchStart = body.search(/<h2\b[^>]*>\s*(?:Commit Message|Message)\s*<\/h2>/i);
  if (patchStart >= 0) body = body.slice(patchStart);
  return decodeHtml(body
    .replace(/<(script|style|nav|footer|header)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<\/(?:p|div|h[1-6]|tr|li|pre)>|<br\s*\/?\s*>/gi, '\n')
    .replace(/<\/(?:td|th)>/gi, ' | ')
    .replace(/<[^>]+>/g, ''))
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
}

function publicSourceUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password ||
        !url.hostname.includes('.') || /^(?:\d+\.){3}\d+$/.test(url.hostname) ||
        /(?:^|\.)(?:localhost|local|internal)$/.test(url.hostname) || url.hostname.includes(':')) return '';
    url.hash = '';
    return url.href;
  } catch { return ''; }
}

function relatedPatchUrls(html, url) {
  if (!/^https:\/\/patchwork\.libcamera\.org\/patch\/\d+\/$/.test(url)) return [];
  // Only the page's Related table, never arbitrary links or guessed patch IDs.
  const related = /<th\b[^>]*>\s*Related\s*<\/th>([\s\S]*?)<\/tr>/i.exec(html)?.[1] || '';
  return [...new Set([...related.matchAll(/href=["']([^"']+)["']/g)]
    .map(match => { try { return new URL(match[1], url).href; } catch { return ''; } })
    .filter(link => /^https:\/\/patchwork\.libcamera\.org\/(?:cover|patch)\/\d+\/$/.test(link) && link !== url))].slice(0, 5);
}

// Seed evidence has a separate reviewed provenance contract; do not refetch it.
// 예외는 seed가 기록한 리비전으로 고정된 Gerrit 변경이다. Gerrit 경로는 seed와 같은 공식 REST에서
// 그 리비전의 patch만 읽으므로 provenance가 바뀌지 않는다. 막으면 seed로 들어왔거나 seed와 병합된
// 변경만 diff 없이 기사가 쓰이고, 1차 변경의 병합 상태도 원문 근거로 인정받지 못한다
// (2026-10-26 실측: 4381410·4375770).
function keepsSeedProvenance(candidate, url) {
  const seeded = candidate.compact_evidence || candidate.source_extraction_ref || candidate.manual_seed || candidate.manualSeed;
  if (!seeded) return false;
  return !(url && gerritTarget(url) && GERRIT_REVISION.test(candidate.gerrit_commit_sha || ''));
}

async function readArticleSources(report, { fetchImpl = globalThis.fetch, history = [] } = {}) {
  let requests = 0;
  // Devsite redirects to a locale URL. Permit bounded same-origin redirects only.
  const client = createBoundedFetchClient({
    fetchImpl: async (url, init) => {
      let target = url;
      for (let hop = 0; hop < 4; hop++) {
        requests++;
        const response = await fetchImpl(target, { ...init, redirect: 'manual' });
        if (![301, 302, 303, 307, 308].includes(response.status)) return response;
        const location = response.headers?.get?.('location');
        await response.body?.cancel?.();
        const next = location && publicSourceUrl(new URL(location, target).href);
        if (!next || new URL(next).origin !== new URL(url).origin) throw Error('unsupported_source_redirect');
        target = next;
      }
      throw Error('source_redirect_limit');
    },
    timeoutMs: report.reference_context_candidates?.some(item => item.dated_build_reference) ? 20000 : 8000,
    maxBytesPerSourceRun: 6 * 1024 * 1024
  });
  const documents = new Map();
  async function read(url, candidate = {}) {
    const key = `${url}\n${candidate.gerrit_commit_sha || ''}`;
    if (documents.has(key)) return documents.get(key);
    if (!url || documents.size >= MAX_SOURCE_READS) return { status: 'skipped', blocks: [] };
    const gerrit = gerritTarget(url);
    if (gerrit) {
      const source = await readGerritSource(gerrit, candidate, client);
      const result = { status: source.status, error: source.error, blocks: [], related: [], change: source.change };
      if (source.body) {
        for (let offset = 0; offset < source.body.length; offset += MAX_DOCUMENT_CHARS) {
          const content = source.body.slice(offset, offset + MAX_DOCUMENT_CHARS);
          result.blocks.push({
            evidence_id: `source-body:${createHash('sha256').update(url + '\n' + source.revision + '\n' + offset + '\n' + content).digest('hex').slice(0, 20)}`,
            url, text: content, truncated: false, revision: source.revision,
            fetched_from: source.fetched_from,
            ...(source.diffOmitted ? { diff_omitted: true } : {}),
            ...(source.selectedFiles ? { selected_diff_files: source.selectedFiles } : {}),
            part: result.blocks.length + 1, parts: Math.ceil(source.body.length / MAX_DOCUMENT_CHARS)
          });
        }
      }
      documents.set(key, result);
      return result;
    }
    const englishPage = /^https:\/\/(?:developer\.android\.com\/blog\/posts\/[^?#]+|source\.android\.com\/docs\/whatsnew\/android-\d+-release)$/.test(url);
    const fetchUrl = englishPage || candidate.dated_build_reference ||
      url === 'https://developer.android.com/media/platform/hdr-image-format' ? url + '?hl=en' : url;
    // GKI tables contain years of builds. Read a complete page within the shared
    // byte ceiling, then keep only the matching branch, version and release date.
    const response = await client.fetchBounded(fetchUrl, candidate.dated_build_reference ? { maxBytes: 2304 * 1024 } : {});
    let extracted = response.ok ? sourceBody(response.body) : '';
    if (response.ok && candidate.source_id === 'samsung-mobile-security-updates') {
      // The page contains multiple monthly panels. Bind only this month's
      // entries, including fixes below the generic excerpt cutoff.
      const item = parseSourceSpecificItems(response.body, { id: candidate.source_id, url, name: candidate.source })
        .find(row => row.url === url && row.publishedAt === (candidate.publishedAt || candidate.published_date));
      extracted = item ? [item.version_or_release, item.publishedAt, item.summary].join('\n') : '';
    }
    if (response.ok && candidate.dated_build_reference) {
      const rows = parseSourceSpecificItems(response.body, { id: candidate.source_id, url, name: candidate.source });
      const row = rows.find(item => item.version_or_release === candidate.version_or_release &&
        item.publishedAt === candidate.published_date && item.behavior_change === candidate.behavior_change);
      extracted = row ? row.behavior_change : '';
    }
    const shell = /To use PolyGerrit, please enable JavaScript/i.test(extracted);
    const body = shell ? '' : extracted;
    const result = { status: body ? 'read' : 'unavailable', error: response.error || (shell ? 'polygerrit_shell' : !body ? 'empty_source_body' : ''), truncated: body.length > MAX_DOCUMENT_CHARS, blocks: [], related: response.ok ? relatedPatchUrls(response.body, url) : [] };
    if (body && modelPublisher(candidate.source_id, url) && !url.startsWith('https://github.com/')) {
      result.modelBody = modelBody(response.body);
    }
    if (body) {
      // The full excerpt travels separately from the compact summary. Its ID is
      // also indexed by the existing deterministic claim/source binding checks.
      const content = body.slice(0, MAX_DOCUMENT_CHARS);
      result.blocks.push({
        evidence_id: `source-body:${createHash('sha256').update(url + '\n' + content).digest('hex').slice(0, 20)}`,
        url, text: content, truncated: result.truncated
      });
    }
    documents.set(key, result);
    return result;
  }
  const enriched = new Map();
  const candidates = [...(report.selected_articles || []), ...(report.shortlisted_candidates || []),
    ...(report.reference_context_candidates || []).filter(item => item.dated_build_reference)];
  for (const candidate of candidates) {
    const url = publicSourceUrl(candidate.url || candidate.article_url || candidate.articleUrl);
    if (keepsSeedProvenance(candidate, url)) continue;
    const key = `${url}\n${candidate.gerrit_commit_sha || ''}`;
    if (!url || enriched.has(key)) continue;
    const primary = await read(url, candidate);
    enriched.set(key, { ...primary, blocks: [...primary.blocks], background: [], error: primary.error || '' });
  }
  for (const entry of enriched.values()) {
    for (const related of entry.related || []) entry.blocks.push(...(await read(related)).blocks);
  }
  // Spend the remaining shared allowance on secondary material only after primary reads.
  const attempts = new Map();
  for (const candidate of candidates) {
    const url = publicSourceUrl(candidate.url || candidate.article_url || candidate.articleUrl);
    const key = url + '\n' + (candidate.gerrit_commit_sha || '');
    const entry = enriched.get(key);
    if (!entry || attempts.has(key) || keepsSeedProvenance(candidate, url)) continue;
    const rows = [];
    attempts.set(key, rows);
    const target = candidate.model_announcement;
    const provider = modelPublisher(candidate.source_id, url);
    if (target && provider && entry.status === 'read' && modelPublisher(target.source_id, target.url) === provider &&
        target.models?.length && target.models.every(name => codingModels(entry.blocks[0]?.text, target.url !== url).includes(name))) {
      const related = await read(target.url, target);
      const text = modelExcerpt(related.modelBody || '', target.models);
      rows.push({ url: target.url, role: 'model_evaluation', status: text ? 'read' : 'skipped',
        error: text ? '' : related.error || 'no_matching_model_evidence' });
      if (text) entry.blocks.push({
        url: target.url, role: 'model_evaluation', text, truncated: true,
        evidence_id: 'source-body:' + createHash('sha256').update(target.url + '\n' + text).digest('hex').slice(0, 20)
      });
    }
    for (const target of researchTargets({ ...candidate, url })) {
      if (entry.status !== 'read') {
        rows.push({ ...target, status: 'skipped', error: 'primary_unavailable' });
        continue;
      }
      const related = await read(target.url);
      rows.push({ ...target, status: related.status, error: related.error || (related.status === 'skipped' ? 'read_limit' : '') });
      if (related.status !== 'read') continue;
      for (const block of related.blocks) {
        if (entry.blocks.some(existing => existing.evidence_id === block.evidence_id)) continue;
        // Never give a partial excerpt the full document's identifier.
        const marker = target.role === 'background' && candidate.source_extraction?.compatibility
          ? /\bPython (?:version|[0-9])|CTS Verifier host[- ]side/i
          : /CTS Verifier|CtsCameraTestCases|VtsAidlHalCameraProvider_TargetTest|getPhysicalCameraId|registerOnJankDataListener/i;
        const position = block.text.search(marker);
        if (position < 0 && block.text.length > 2200) {
          rows[rows.length - 1] = { ...target, status: 'skipped', error: 'no_relevant_excerpt' };
          continue;
        }
        const start = Math.max(0, position - 480);
        const excerpt = block.text.slice(start, start + 2200);
        if (excerpt === block.text) entry.blocks.push({ ...block, role: target.role });
        else entry.blocks.push({ ...block, role: target.role, truncated: true, offset: start, text: excerpt,
          evidence_id: 'source-body:' + createHash('sha256').update(block.url + '\n' + start + '\n' + excerpt).digest('hex').slice(0, 20) });
      }
    }
  }
  // Optional context comes last. Never compete with primary reads or required event evidence.
  const researched = new Set();
  for (const candidate of candidates) {
    const url = publicSourceUrl(candidate.url);
    const key = url + '\n' + (candidate.gerrit_commit_sha || '');
    const entry = enriched.get(key);
    if (entry?.status !== 'read' || researched.has(key) || keepsSeedProvenance(candidate, url)) continue;
    researched.add(key);
    const primaryText = entry.blocks.filter(block => block.url === url).map(block => block.text).join('');
    const guide = backgroundTarget(candidate, primaryText, entry.blocks.find(doc => doc.role === 'model_evaluation')?.text);
    const previous = previousTarget(candidate, entry.change, history, report.coverage_end_date || report.date,
      getSelectionWindowPolicy().referenceContextDays);
    for (const target of [previous, guide].filter(Boolean)) {
      const related = await read(target.url);
      const role = target === previous ? 'previous_change' : 'background';
      const row = { url: target.url, role, status: related.status, error: related.error || '' };
      attempts.get(key).push(row);
      if (related.status !== 'read') continue;
      const doc = related.blocks[0];
      const position = target === previous ? 0 : doc.text.search(target.marker);
      const offset = Math.max(0, position - 400);
      const text = target === previous ? priorMessage(entry.change, related.change)
        : position < 0 ? '' : doc.text.slice(offset, offset + 1800);
      if (!text) {
        row.status = 'skipped';
        row.error = target === previous ? 'unconfirmed_predecessor' : 'no_relevant_excerpt';
        continue;
      }
      const identity = [target.url, doc.revision || '', role, offset, text].join('\n');
      entry.background.push({
        url: target.url, role, text, context_only: true, truncated: true,
        ...(target === previous ? { revision: doc.revision, submitted: related.change.submitted } : { offset }),
        evidence_id: 'source-body:' + createHash('sha256').update(identity).digest('hex').slice(0, 20)
      });
    }
  }
  report.source_read_budget = { requests, bytes: client.consumedBytes(), documents: documents.size };
  const attached = new WeakSet();
  for (const value of Object.values(report)) {
    if (!Array.isArray(value)) continue;
    for (const candidate of value) {
      if (!candidate || typeof candidate !== 'object' || attached.has(candidate)) continue;
      const url = publicSourceUrl(candidate.url || candidate.article_url || candidate.articleUrl);
      if (keepsSeedProvenance(candidate, url)) continue;
      const read = enriched.get(`${url}\n${candidate.gerrit_commit_sha || ''}`);
      if (!read) continue;
      attached.add(candidate);
      const old = candidate.article_source_reading;
      const previousIds = new Set([...(old?.documents || []), ...(old?.background_documents || [])].map(d => d.evidence_id));
      candidate.article_source_reading = { status: read.status, error: read.error, documents: read.blocks };
      // Keep the primary Gerrit part sequence intact for the revision receipt.
      if (read.background.length) candidate.article_source_reading.background_documents = read.background;
      const extra = attempts.get(url + '\n' + (candidate.gerrit_commit_sha || '')) || [];
      candidate.event_research = researchIndex({ ...candidate, url }, candidate.article_source_reading,
        [{ url, role: 'primary', status: read.status, error: read.error }, ...extra]);
      candidate.source_extraction = {
        ...candidate.source_extraction,
        evidence_blocks: [...(candidate.source_extraction?.evidence_blocks || [])
          .filter(block => !previousIds.has(block.evidence_id)), ...read.blocks, ...read.background]
      };
    }
  }
  return report;
}

module.exports = { sourceBody, publicSourceUrl, relatedPatchUrls, readArticleSources };
