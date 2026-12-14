'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { comparePublication, reviewVersion } = require('../../quality/publication-comparison');

test('public edits, reorder, weekly additions, removals and historical reports remain distinguishable', () => {
  const [a, b, c, d] = ['a', 'b', 'c', 'd'].map(key => ({
    public_article: { lead: key }, claims: [{ evidence_ids: [key] }], sources: [{ url: 'https://example.com/' + key }]
  }));
  const rows = [a, b, c].map((s, i) => ({ index: i + 1, sources: s.sources, review_version: reviewVersion(s) }));
  const compare = (sections, article_results = rows) => comparePublication({ sections }, { article_results });
  assert.deepEqual(compare([a, b, c]).map(r => r.state), ['unchanged', 'unchanged', 'unchanged']);
  const changed = compare([b, { ...a, public_article: d.public_article, claims: d.claims }, d]);
  assert.deepEqual(changed.map(r => r.state), ['reordered', 'changed', 'added', 'removed']);
  assert.deepEqual(changed[1].fields, ['body', 'evidence']);
  assert.equal(compare([a], [{ sources: a.sources }])[0].state, 'unknown');
  assert.equal(compare([a, a])[0].state, 'unknown');
  assert.equal(compare([a, b, c])[0].state, 'unchanged');
});
