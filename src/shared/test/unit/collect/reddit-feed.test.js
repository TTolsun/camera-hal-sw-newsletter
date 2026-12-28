'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createRedditFeedReader } = require('../../../cli/collect-news-candidates');

const url = 'https://www.reddit.com/r/androiddev/search.rss?q=camera';
test('Reddit 404 recovery only retains camera entries from the same subreddit', async () => {
  const calls = [];
  const read = createRedditFeedReader(async target => {
    calls.push(target);
    if (target === url) throw Object.assign(new Error('missing'), { status: 404 });
    return '<feed><entry><title>CameraX preview</title></entry><entry><title>Unrelated</title></entry></feed>';
  });
  assert.equal(await read(url), '<entry><title>CameraX preview</title></entry>');
  assert.deepEqual(calls, [url, 'https://www.reddit.com/r/androiddev/new/.rss']);
});

test('Reddit 429 defers other feeds until Retry-After and never retries via latest', async () => {
  let now = 0;
  let calls = 0;
  const read = createRedditFeedReader(async () => {
    if (++calls === 1) throw Object.assign(new Error('limit'), { status: 429, retryAfter: '90' });
    return 'feed';
  }, () => now);
  await assert.rejects(read(url), /limit/);
  now = 89000;
  await assert.rejects(read(url.replace('androiddev', 'cpp')), /deferred/);
  assert.equal(calls, 1);
  now = 90000;
  assert.equal(await read(url), 'feed');
});

test('Reddit respects HTTP dates and spaces later requests after a successful retry', async () => {
  let now = 0;
  const calls = [];
  const read = createRedditFeedReader(async target => {
    calls.push([target, now]);
    if (calls.length === 1) throw Object.assign(new Error('limit'), {
      status: 429, retryAfter: new Date(9000).toUTCString()
    });
    return '<feed/>';
  }, () => now, async ms => { now += ms; });
  await read(url);
  const next = url.replace('androiddev', 'cpp');
  await read(next);
  assert.deepEqual(calls, [[url, 0], [url, 9000], [next, 11000]]);
});

test('repeated 429 without a hint waits once across all feeds and never changes endpoint', async () => {
  let now = 0;
  const calls = [];
  const read = createRedditFeedReader(async target => {
    calls.push(target);
    throw Object.assign(new Error('limit'), { status: 429 });
  }, () => now, async ms => { now += ms; });
  await assert.rejects(read(url), /limit/);
  await assert.rejects(read(url.replace('androiddev', 'cpp')), /deferred/);
  assert.equal(now, 60000);
  assert.deepEqual(calls, [url, url]);
});
