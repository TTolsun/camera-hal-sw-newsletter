'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createRedditDiscovery } = require('../../../collect/reddit-discovery');
const { collectFromSource, prepareTriage, parseStructuredSources } = require('../../../cli/collect-news-candidates');

const [source, other] = parseStructuredSources().filter(item => item.id.startsWith('reddit-'));
const env = { REDDIT_API_APPROVED: 'true', REDDIT_CONTACT: 'test_app',
  REDDIT_CLIENT_ID: 'client', REDDIT_CLIENT_SECRET: 'test-only' };
const coverage = { coverage_start_date: '2026-12-21', coverage_end_date: '2026-12-27',
  coverage_end_exclusive_at: '2026-12-28T00:00:00.000Z' };
const start = Date.parse(coverage.coverage_start_date) / 1000;
const link = 'https://developer.android.com/blog/posts/camera';
const post = { name: 't3_abc', subreddit: 'androiddev', created_utc: start,
  title: 'private title', author: 'not-exported', selftext: link + '?tracking=private https://developer.android.com.invalid/' };
const page = (posts = [], after = null, headers) =>
  Response.json({ data: { children: posts.map(data => ({ data })), after } }, { headers });

function stub(responses, config = env) {
  let now = 0;
  const calls = [];
  const discovery = createRedditDiscovery({ env: config, clock: () => now, sleep: async ms => { now += ms; },
    fetchImpl: async (url, options) => {
      calls.push({ url, options, now });
      if (calls.length === 1) return Response.json({ access_token: 'app-token', expires_in: 3600 });
      return responses.shift();
    } });
  return { calls, read: (item = source) => collectFromSource(item, { coverage, redditDiscovery: discovery,
    fetchTextImpl: () => assert.fail('no RSS fallback') }) };
}

test('no credentials or approval means no network call and no false empty search', async () => {
  for (const config of [{ ...env, REDDIT_API_APPROVED: '' }, { ...env, REDDIT_CLIENT_SECRET: '' }]) {
    const { calls, read } = stub([], config);
    const result = await read();
    assert.equal(calls.length, 0);
    assert.equal(result.reddit.stats.status, 'not_checked');
    assert.deepEqual(result.candidates, []);
  }
});

test('approved app uses one token, exact community, UTC week, pagination and project links only', async () => {
  const { calls, read } = stub([page([post, { ...post, name: 'future', created_utc: start + 7 * 86400 },
    { ...post, name: 'other', subreddit: 'other' }], 't3_abc'),
  page([post, { ...post, name: 'past', created_utc: start - 1 }], 't3_old'), page()]);
  const result = await read();
  await read(other);
  assert.equal(calls.length, 4);
  assert.equal(calls[0].url, 'https://www.reddit.com/api/v1/access_token');
  assert.equal(calls[0].options.body, 'grant_type=client_credentials');
  assert.match(calls[0].options.headers.Authorization, /^Basic /);
  assert.equal(calls[1].options.headers.Authorization, 'Bearer app-token');
  assert.equal(calls[1].options.redirect, 'error');
  assert.equal(new URL(calls[1].url).origin, 'https://oauth.reddit.com');
  assert.equal(new URL(calls[2].url).searchParams.get('after'), 't3_abc');
  assert.equal(result.reddit.stats.weekly_hits, 1);
  assert.equal(result.reddit.stats.reason, 'window_start');
  assert.deepEqual([...result.reddit.links], [link]);
  assert.doesNotMatch(JSON.stringify(result), /private|not-exported|app-token|test-only/);
  const official = { url: link, reliability: 'official', has_dated_evidence: true,
    effective_date: coverage.coverage_start_date, published_date: coverage.coverage_start_date };
  const items = [official, { ...official, reliability: 'community' }];
  const { reviewItems } = prepareTriage(items, new Date('2026-12-28'), coverage, [], result.reddit.links);
  assert.deepEqual([...reviewItems], [official]);
});

test('429 uses the later server deadline, retries once on the same endpoint then defers all feeds', async () => {
  const limit = headers => new Response('', { status: 429, headers });
  const { read, calls } = stub([limit({ 'retry-after': new Date(9000).toUTCString(), 'x-ratelimit-reset': '11' }), limit()]);
  assert.equal((await read()).reddit.stats.reason, 'http_429');
  assert.equal((await read(other)).reddit.stats.reason, 'deferred_http_429');
  assert.deepEqual(calls.map(x => x.now), [0, 2000, 13000]);
  assert.equal(calls[1].url, calls[2].url);
});

test('a long Retry-After stops without retry and missing hint waits one minute', async () => {
  const long = stub([new Response('', { status: 429, headers: { 'retry-after': '90' } })]);
  assert.equal((await long.read()).reddit.stats.reason, 'http_429');
  assert.equal(long.calls.length, 2);
  const retry = stub([new Response('', { status: 429 }), page()]);
  assert.equal((await retry.read()).reddit.stats.status, 'searched');
  assert.equal(retry.calls[2].now - retry.calls[1].now, 60000);
});

test('empty quota on success delays the next request and a broken page is partial coverage', async () => {
  const { calls, read } = stub([page([post], 't3_next', { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '12' }),
    Response.json({ error: 'not a listing' })]);
  assert.equal((await read()).reddit.stats.status, 'partial');
  assert.equal(calls[2].now - calls[1].now, 12000);
});
