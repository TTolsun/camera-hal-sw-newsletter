'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const archive = require('../../../../../articles/assets/js/newsletter-archive');
const { homepage } = require('../../../../shared/config/newsletter-policy.json');
const { buildHomepage } = require('../../../publish/homepage-data');

function issue(i) {
  const weeklyKey = Math.floor(2000 + i / 52) + '-W' + String(i % 52 + 1).padStart(2, '0');
  const date = new Date(Date.UTC(2000, 0, 3 + i * 7)).toISOString().slice(0, 10);
  const html = 'newsletters/' + weeklyKey + '/index.html';
  function edition(locale, path) {
    const items = ['a', 'b'].map(id => ({
      id, href: path + '#' + id, headline: locale + ' ' + weeklyKey + id,
      lead: 'Public lead', takeaway: 'Public takeaway', image: null,
      tags: i % 19 === 0 ? ['Driver', 'Android'] : ['Android'], internal: 'PRIVATE'
    }));
    return { html: path, title: weeklyKey, reader_brief: { locale, schema_version: 1, intro: '', items } };
  }
  return { weeklyKey, date, ...edition('ko', html), internal: 'PRIVATE',
    ...(i % 2 ? { en: edition('en', 'en/' + html) } : {}) };
}

for (const size of [0, 1, 5, 35, 100, 500, 1000]) {
  test('bounded homepage preserves archive order and anchors for ' + size + ' issues', () => {
    const entries = Array.from({ length: size }, (_, i) => issue(i)).reverse();
    for (const locale of ['ko', 'en']) {
      const state = { headline_history: ['PRIVATE'], current_headline: { newsletter_date: entries[15]?.date,
        article_identity_key: 'b', snapshot: { internal: 'PRIVATE' } } };
      const data = buildHomepage(entries, state, locale);
      const json = JSON.stringify(data);
      assert.equal(json, JSON.stringify(buildHomepage(entries, state, locale)));
      assert.ok(Buffer.byteLength(json) <= homepage.maxBytes);
      assert.doesNotMatch(json, /PRIVATE|headline_history/);
      if (entries[15]) assert.equal(data.issues[data.featured].date, entries[15].date);
      for (const { key } of archive.TOPICS) {
        const cards = archive.cardEntries(entries, { topic: key }, locale);
        for (const sort of ['latest', 'oldest']) {
          const expected = archive.sortEntries(cards, sort).slice(0, homepage.previewLimit);
          const render = entry => archive.renderArchiveCard(entry, { locale, compact: true });
          const actual = data.topics[key][sort].map(([index, id]) =>
            render({ ...data.issues[index], display_article_id: id }));
          assert.deepEqual(actual, expected.map(render));
        }
      }
      if (size) assert.equal(archive.renderLatestIssue(data.issues[0], { locale }),
        archive.renderLatestIssue(entries[0], { locale }));
    }
  });
}

test('homepage rejects an invalid index or a missing public destination', () => {
  assert.throws(() => buildHomepage([issue(0), issue(0)], null, 'ko'), /Duplicate homepage/);
  for (const input of [{}, [null], [{ html: 'https://example.org' }]]) {
    assert.throws(() => buildHomepage(input, null, 'ko'), /Invalid homepage/);
  }
});
