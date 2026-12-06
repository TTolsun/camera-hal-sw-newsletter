'use strict';

const { cardText } = require('./dated-article-card-parsing');
const { MAX_BYTES_PER_ARTICLE } = require('./bounded-fetch-client');

const suites = [
  ['cts', 'cts', 'tests/camera/Android.bp', 'CtsCameraTestCases'],
  ['vts', 'hardware/interfaces', 'camera/provider/aidl/vts/Android.bp', 'VtsAidlHalCameraProvider_TargetTest']
];

function suiteTargets(version) {
  return suites.map(([suite, repo, file, moduleName]) => {
    const tag = 'android-' + suite + '-' + version;
    const url = 'https://android.googlesource.com/platform/' + repo + '/+/refs/tags/' + tag;
    return { suite, tag, url, moduleUrl: url + '/' + file, moduleName };
  });
}

function annotatedTag(html, tag) {
  const body = cardText(html);
  if (!body.includes('refs/tags/' + tag + ' - ')) return null;
  const match = body.match(/\btag\s+([a-f0-9]{40})\s+tagger\s+.{1,220}?\s+([A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2} \d\d:\d\d:\d\d \d{4} [+-]\d{4})\s+object\s+([a-f0-9]{40})\b/);
  if (!match || !Number.isFinite(Date.parse(match[2]))) return null;
  const label = tag.replace('android-', 'Android ').replace('-', ' ').replace('_r', ' release ');
  if (!body.toLowerCase().includes((match[3] + ' ' + label).toLowerCase())) return null;
  const commit = body.match(/\bcommitter\s+.{1,220}?\s+([A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2} \d\d:\d\d:\d\d \d{4} [+-]\d{4})/);
  return { tag, tag_sha: match[1], tagged_at: new Date(match[2]).toISOString(), target_sha: match[3],
    release_label: label, target_committed_at: commit && Number.isFinite(Date.parse(commit[1])) ? new Date(commit[1]).toISOString() : null };
}

async function compatibilityReleases({ text, source, fetchClient, now = new Date(), lookbackDays = 21, onDiagnostic }) {
  const versions = new Set();
  for (const match of cardText(text).matchAll(/(?:\(CTS\)|CTS Verifier)\s+(\d{1,2}(?:\.\d+){0,2})\s+R(\d+)\b/gi)) {
    versions.add(match[1] + '_r' + match[2]);
    if (versions.size === 2) break;
  }
  const items = [];
  if (!versions.size) onDiagnostic?.({ kind: 'fail_closed', url: source.sourceUrl || source.url,
    reason: 'compatibility_versions_missing', detail: 'No CTS versions found in the download index' });
  const read = async url => {
    const response = await fetchClient.fetchBounded(url, { maxBytes: MAX_BYTES_PER_ARTICLE });
    if (response.ok && !response.truncated && !response.sourceBudgetExhausted) return response.body;
    onDiagnostic?.({ kind: 'fail_closed', url, reason: 'compatibility_read_failed', detail: response.error || 'Incomplete source' });
    return '';
  };
  for (const version of versions) {
    for (const { suite, tag, url, moduleUrl, moduleName } of suiteTargets(version)) {
      const info = annotatedTag(await read(url), tag);
      if (!info) continue;
      const age = now.getTime() - Date.parse(info.tagged_at);
      if (age < 0 || age > lookbackDays * 86400000) continue;
      if (!cardText(await read(moduleUrl)).includes('"' + moduleName + '"')) continue;
      const summary = 'The ' + tag + ' source tag includes the camera test module ' + moduleName +
        '. Compare the test inventory before running compatibility tests. The tag alone does not establish changed pass criteria.';
      items.push({ source, url, title: 'AOSP ' + tag + ' camera compatibility tests in ' + moduleName, summary,
        relevanceBucketHint: 'direct_aosp_camera',
        sourceKind: 'release_note_item', collectionMode: 'release-note-item',
        publishedAt: info.tagged_at, date_evidence_url: url, date_source: 'visible_date',
        parentUrl: source.sourceUrl || source.url, parentTitle: source.name,
        version_or_release: tag, api_or_component: moduleName, behavior_change: info.release_label,
        source_extraction: { compatibility: { ...info, version, suite, module_url: moduleUrl,
          module_name: moduleName, downloads: source.sourceUrl || source.url,
          host_reference: 'https://source.android.com/docs/whatsnew/android-' + version.split(/[._]/)[0] + '-release' } } });
    }
  }
  for (const item of items) {
    const info = item.source_extraction.compatibility;
    const peer = items.find(other => other !== item && other.source_extraction.compatibility.version === info.version);
    if (peer) info.companion = { url: peer.url, module_url: peer.source_extraction.compatibility.module_url,
      tagged_at: peer.publishedAt, tag: peer.version_or_release };
  }
  return items;
}

module.exports = { annotatedTag, compatibilityReleases, suiteTargets };
