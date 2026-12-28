'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const archive = require('../../../../../articles/assets/js/newsletter-archive');
const { homepage } = require('../../../../shared/config/newsletter-policy.json');
const { buildHomepage, selectReading } = require('../../../publish/homepage-data');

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
          if (key === 'all' && data.heroId) {
            const refs = data.topics.all[sort];
            assert.ok(refs.length <= homepage.previewLimit);
            assert.equal(new Set(refs.map(ref => ref[1])).size, refs.length);
            for (const [index, id] of refs) {
              assert.ok(![data.heroId, ...data.highlights].includes(id));
              assert.ok(archive.readerBrief(data.issues[index], locale).items.some(item => item.id === id));
            }
          } else {
            assert.deepEqual(actual, expected.map(render));
          }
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

test('editorial hero respects issue identity and reserves distinct companion and overview stories', () => {
  const current = issue(21);
  const older = issue(19);
  const items = current.reader_brief.items;
  items[1].takeaway = 'Specific hero check';
  for (const id of ['c', 'd', 'e', 'f']) {
    items.push({ ...items[0], id, headline: id, href: current.html + '#' + id, tags: [id === 'f' ? 'AI' : 'Android'] });
  }
  const state = { current_headline: { newsletter_date: current.date, article_identity_key: 'b' } };
  const data = buildHomepage([older, current], state, 'ko');
  assert.equal(data.heroId, 'b');
  assert.deepEqual(data.highlights, ['a', 'f', 'c']);
  const html = archive.renderLatestIssue(data.issues[data.latestIndex], data);
  assert.match(html, /Specific hero check/);
  assert.ok(html.includes('href="' + current.html + '#b"'));
  assert.ok(!html.includes(current.html + '#a"'));
  assert.ok(html.includes(current.html + '#d"'));
  state.current_headline.newsletter_date = older.date;
  assert.equal(buildHomepage([older, current], state, 'ko').heroId, 'a');
});

test('reading requires a reviewed older identity, published anchor and locale, and respects exclusions', () => {
  const entries = [issue(20), issue(19), issue(18)];
  const picks = entries.flatMap(row => ['a', 'b'].map(id => ({ weeklyKey: row.weeklyKey, id, ko: 'why', en: 'why' })));
  const read = (locale, exists) => selectReading(entries, locale, new Set(['b']), exists, picks);
  assert.deepEqual(read('ko', () => false), []);
  assert.deepEqual(read('en', () => true).map(item => item.href), [entries[1].en.html + '#a']);
  assert.deepEqual(read('ko', href => href.startsWith(entries[2].html)).map(item => item.href), [entries[2].html + '#a']);
  assert.deepEqual(selectReading(entries, 'ko', new Set(), () => true, []), []);
});

test('reading rotates reviewed picks with the publication week, independently of wall time', () => {
  const old = issue(1);
  const picks = ['one', 'two', 'three', 'four'].map(id => ({ id, weeklyKey: old.weeklyKey, ko: id }));
  old.reader_brief.items = picks.map(({ id }) => ({
    ...old.reader_brief.items[0], id, href: old.html + '#' + id, tags: [id]
  }));
  const read = i => selectReading([old, issue(i)], 'ko', new Set(), () => true, picks).map(item => item.id);
  assert.equal(read(2).length, homepage.readingLimit);
  assert.deepEqual(read(2), read(2));
  assert.ok(read(3).every(id => !read(2).includes(id)));
});

test('mixed topics preserve both chronological orders after filling duplicate topics', () => {
  const rows = ['Android', 'Android', 'AI', 'Android', 'Android', 'AI'].map((tag, index) => {
    const entry = issue(index);
    entry.reader_brief.items = [{ ...entry.reader_brief.items[0], tags: [tag], id: String(index) }];
    return entry;
  });
  const home = buildHomepage(rows, null, 'ko');
  for (const sort of ['latest', 'oldest']) {
    const cards = home.topics.all[sort].map(([index]) => home.issues[index]);
    assert.equal(cards.length, homepage.previewLimit);
    assert.deepEqual(cards, archive.sortEntries(cards, sort));
    assert.ok(cards.some(card => card.reader_brief.items[0].tags.includes('AI')));
  }
});
