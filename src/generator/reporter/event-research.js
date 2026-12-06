'use strict';

const { createHash } = require('node:crypto');

function researchTargets(candidate) {
  const extraction = candidate.source_extraction || {};
  const rows = [];
  function add(raw, role, pattern) {
    if (typeof raw !== 'string' || !pattern.test(raw)) return;
    const url = raw.split('#')[0];
    if (!rows.some(row => row.url === url)) rows.push({ role, url });
  }
  const tag = extraction.compatibility;
  if (tag && candidate.source_id === 'aosp-camera-compatibility' && /^\d+(?:\.\d+){0,2}_r\d+$/.test(tag.version)) {
    const root = /^https:\/\/android\.googlesource\.com\/platform\/(?:cts|hardware\/interfaces)\/\+\/refs\/tags\/android-(?:cts|vts)-[\d.]+_r\d+$/;
    const module = /^https:\/\/android\.googlesource\.com\/platform\/(?:cts|hardware\/interfaces)\/\+\/refs\/tags\/android-(?:cts|vts)-[\d.]+_r\d+\/(?:tests\/camera|camera\/provider\/aidl\/vts)\/Android\.bp$/;
    if (!root.test(candidate.url) || !candidate.url.endsWith('-' + tag.version)) return [];
    if (tag.module_url?.startsWith(candidate.url + '/')) add(tag.module_url, 'test', module);
    if (tag.companion?.url?.endsWith('-' + tag.version) && root.test(tag.companion.url)) {
      add(tag.companion.url, 'companion_tag', root);
      if (tag.companion.module_url?.startsWith(tag.companion.url + '/')) add(tag.companion.module_url, 'test', module);
    }
    add(tag.downloads, 'distribution', /^https:\/\/source\.android\.com\/docs\/compatibility\/cts\/downloads(?:\?hl=en)?$/);
    add(tag.host_reference, 'background', /^https:\/\/source\.android\.com\/docs\/whatsnew\/android-\d+-release$/);
  }
  if (candidate.source_id === 'android-developers-blog' && extraction.platform &&
      /^https:\/\/developer\.android\.com\/blog\/posts\//.test(candidate.url)) {
    const sdk = candidate.behavior_change?.match(/\bSDK\s+(\d{1,3}\.\d{1,2})\b/)?.[1];
    if (sdk) {
      for (const name of ['hardware.camera2.params.OutputConfiguration', 'view.SurfaceView', 'view.SurfaceControl']) {
        add('https://developer.android.com/sdk/api_diff/' + sdk + '/changes/android.' + name, 'api_diff', /^https:\/\/developer\.android\.com\/sdk\//);
      }
    }
    for (const url of extraction.platform.links || []) {
      add(url, 'background', /^https:\/\/developer\.android\.com\/reference\/android\/(?:hardware\/camera2|view\/Surface)[\w./#(),%]*$/);
    }
  }
  return rows.slice(0, 5);
}

function researchIndex(candidate, reading, attempts) {
  const group = candidate.source_extraction?.compatibility?.version;
  const identity = group ? 'compatibility/' + group : candidate.url;
  return {
    version: 1, event_id: createHash('sha256').update(identity).digest('hex').slice(0, 20),
    dated_by: candidate.date_evidence_url || candidate.url,
    occurred_at: candidate.source_extraction?.compatibility?.tagged_at || candidate.effective_date || candidate.published_date,
    release: candidate.version_or_release || null,
    evidence: reading.documents.map(doc => ({
      id: doc.evidence_id, url: doc.url, role: doc.url === candidate.url ? 'primary' : doc.role || 'related',
      revision: doc.revision || null, part: doc.part || 1, offset: doc.offset || 0, excerpt: !!(doc.truncated || doc.diff_omitted)
    })),
    gaps: attempts.filter(row => row.status !== 'read')
  };
}

module.exports = { researchTargets, researchIndex };
