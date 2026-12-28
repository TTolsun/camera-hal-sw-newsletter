'use strict';

const { readBoundedBody } = require('./bounded-fetch-client');

// Only external project links survive this run. Never store Reddit posts or
// forward them to the editorial model. No unauthenticated RSS fallback.
function projectLinks(post, domains) {
  const links = new Set();
  const values = [post.url_overridden_by_dest, ...(String(post.selftext || '').match(/https:\/\/[^\s<>"\]]+/gi) || [])];
  for (const value of values) {
    if (!value || value.length > 2048 || links.size >= 20) continue;
    try {
      const url = new URL(value.replace(/[).,;]+$/, ''));
      if (url.protocol !== 'https:' || url.username || url.password || url.port ||
          !domains.includes(url.hostname) || url.pathname === '/') continue;
      // Strip tracking parameters and fragments. Do not request a URL supplied by a post.
      links.add(url.origin + url.pathname);
    } catch { /* malformed link */ }
  }
  return links;
}

function createRedditDiscovery({ env = process.env, fetchImpl = globalThis.fetch, clock = Date.now,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)) } = {}) {
  const { REDDIT_CLIENT_ID: id, REDDIT_CLIENT_SECRET: secret, REDDIT_CONTACT: contact } = env;
  const enabled = env.REDDIT_API_APPROVED === 'true';
  const userAgent = 'server:camera-hal-sw-newsletter:2.0 (by /u/' + contact + ')';
  let token;
  let expires = 0;
  let next = 0;
  let stopped = '';
  let retried = false;
  let rateLimit;

  async function request(url, options, retry = true) {
    const delay = next - clock();
    if (delay > 65000) throw new Error('rate_limited');
    if (delay > 0) await sleep(delay);
    next = clock() + 2000;
    let res;
    try {
      res = await fetchImpl(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(15000),
        headers: { ...options.headers, 'User-Agent': userAgent } });
    } catch { throw new Error('network_error'); }
    const remaining = res.headers.get('x-ratelimit-remaining');
    if (res.status === 429 || (remaining !== null && Number(remaining) < 1)) {
      const retryAfter = res.headers.get('retry-after') || '';
      const until = /^\d+$/.test(retryAfter) ? clock() + Number(retryAfter) * 1000 : Date.parse(retryAfter);
      const reset = Number(res.headers.get('x-ratelimit-reset')) * 1000;
      next = Math.max(next, until || 0, clock() + (reset || (until ? 0 : 60000)));
      rateLimit = { wait_seconds: Math.ceil((next - clock()) / 1000),
        retry_after_supplied: Boolean(retryAfter), reset_supplied: reset > 0 };
    }
    if (!res.ok) {
      await res.body?.cancel();
      if (res.status === 429 && retry && !retried && next - clock() <= 65000) {
        retried = true;
        return request(url, options, false);
      }
      throw new Error('http_' + res.status);
    }
    const result = await readBoundedBody(res, 2 * 1024 * 1024);
    if (result.truncated) throw new Error('response_too_large');
    try { return JSON.parse(result.body); } catch { throw new Error('invalid_json'); }
  }

  async function listing(url) {
    if (!token || Math.max(clock(), next) + 30000 >= expires) {
      const auth = await request('https://www.reddit.com/api/v1/access_token', {
        method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(id + ':' + secret).toString('base64'),
          'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=client_credentials'
      });
      if (!auth?.access_token || !(Number(auth.expires_in) > 0)) throw new Error('invalid_token_response');
      token = auth.access_token;
      expires = clock() + Number(auth.expires_in) * 1000;
    }
    return request(url, { headers: { Authorization: 'Bearer ' + token } });
  }

  return async function discover(source, coverage) {
    const stats = { source_id: source.id, pages: 0, weekly_hits: 0, status: 'not_checked' };
    const links = new Set();
    const done = reason => ({ stats: { ...stats, reason, ...(rateLimit ? { rate_limit: rateLimit } : {}) }, links });
    if (!enabled) return done('approval_required');
    if (!id || !secret || !/^[\w-]{3,20}$/.test(contact || '')) return done('configuration_missing');
    if (stopped) return done(stopped);
    const start = Date.parse(coverage.coverage_start_date) / 1000;
    const end = Date.parse(coverage.coverage_end_exclusive_at) / 1000;
    let query;
    try { query = new URL(source.rssUrl); } catch { return done('invalid_search'); }
    const sub = /^\/r\/(\w+)\/search\.rss$/.exec(query.pathname)?.[1];
    const policy = source.linkedEvidencePolicy;
    if (query.origin !== 'https://www.reddit.com' || !sub || !query.searchParams.get('q') || !policy?.enabled || !Array.isArray(policy.allowedDomains) ||
        !(end > start)) return done('invalid_search');
    rateLimit = undefined;
    const endpoint = new URL('https://oauth.reddit.com/r/' + sub + '/search');
    endpoint.search = new URLSearchParams({ q: query.searchParams.get('q'), restrict_sr: '1',
      sort: 'new', type: 'link', limit: '100', raw_json: '1' });
    const seen = new Set();
    try {
      for (let i = 0; i < 4; i++) {
        const data = (await listing(endpoint.href))?.data;
        if (!Array.isArray(data?.children) || !Object.hasOwn(data, 'after')) throw new Error('invalid_listing');
        stats.pages++;
        let older = false;
        for (const row of data.children) {
          const post = row?.data;
          if (!Number.isFinite(post?.created_utc)) throw new Error('invalid_post_date');
          if (post.created_utc < start) older = true;
          if (post.created_utc < start || post.created_utc >= end ||
              post.subreddit?.toLowerCase() !== sub.toLowerCase() || post.removed_by_category ||
              ['[deleted]', '[removed]'].includes(post.selftext) || seen.has(post.name)) continue;
          seen.add(post.name);
          stats.weekly_hits++;
          for (const link of projectLinks(post, policy.allowedDomains)) links.add(link);
        }
        if (!data.after || older) {
          stats.status = 'searched';
          return done(older ? 'window_start' : 'end_of_results');
        }
        endpoint.searchParams.set('after', data.after);
      }
      stats.status = 'partial';
      return done('page_limit');
    } catch (error) {
      const code = /^(http_\d{3}|rate_limited|network_error|response_too_large|invalid_\w+)$/.test(error.message)
        ? error.message : 'request_failed';
      if (!token || ['http_429', 'rate_limited', 'http_401', 'invalid_token_response'].includes(code)) stopped = 'deferred_' + code;
      stats.status = stats.pages ? 'partial' : 'failed';
      return done(code);
    }
  };
}

module.exports = { createRedditDiscovery };
