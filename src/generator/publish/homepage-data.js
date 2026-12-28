'use strict';

const fs = require('node:fs');
const path = require('node:path');
const archive = require('../../../articles/assets/js/newsletter-archive');
const { homepage: policy } = require('../../shared/config/newsletter-policy.json');

function pick(source, fields) {
  return Object.fromEntries(fields.filter(key => source?.[key] !== undefined).map(key => [key, source[key]]));
}

function headlineIssue(entries, date) {
  if (!date) return null;
  return entries.find(entry => (entry.weekStartDate || entry.week_start_date) <= date &&
    (entry.weekEndDate || entry.week_end_date) >= date) || entries.find(entry => entry.date === date);
}

// Keep the renderer's validated projection and published anchors. Compact cards
// never need the issue introduction or the article's decision paragraphs.
function projectIssue(entry, locale, ids, latest, featuredId) {
  const result = pick(entry, ['weeklyKey', 'date', 'title', 'html', 'article_count', 'homepage_badge',
    'coverage_mode', 'coverage_week_key', 'coverage_start_date', 'coverage_end_date',
    'weekStartDate', 'weekEndDate', 'week_start_date', 'week_end_date']);
  const translated = locale === 'en' && entry.en?.html === 'en/' + archive.getSafeNewsletterHref(entry);
  if (translated) result.en = pick(entry.en, ['title', 'html']);
  const target = translated ? result.en : result;
  const brief = archive.readerBrief(entry, translated ? 'en' : 'ko');
  if (!brief) {
    target.summary = (translated ? entry.en : entry).summary;
    result.lead_article_image = entry.lead_article_image;
    return result;
  }
  target.reader_brief = {
    schema_version: 1, locale: brief.locale, intro: latest ? brief.intro : '',
    items: brief.items.filter((item, i) => latest || (i === 0 && ids.has(null)) || ids.has(item.id) || item.id === featuredId)
      .map((item, i) => ({
        ...pick(item, ['id', 'href', 'headline', 'tags']),
        lead: (latest && i === 0) || item.id === featuredId ? item.lead : '',
        takeaway: latest && i === 0 ? item.takeaway : '',
        image: item.image && pick(item.image, ['src', 'alt', 'is_fallback'])
      }))
  };
  return result;
}

function buildHomepage(entries, state, locale) {
  if (!Array.isArray(entries) || !entries.every(entry => entry && archive.getSafeNewsletterHref(entry))) {
    throw new Error('Invalid homepage newsletter index');
  }
  const routes = new Set(entries.map(archive.getSafeNewsletterHref));
  if (routes.size !== entries.length) throw new Error('Duplicate homepage issue route');
  const limit = policy.previewLimit;
  if (!Number.isSafeInteger(limit) || limit < 1) throw new Error('Invalid homepage previewLimit');
  const current = state?.current_headline;
  const headline = current ? {
    ...pick(current, ['title', 'summary', 'source_url', 'article_identity_key', 'newsletter_date',
      'selected_at', 'image_url', 'image_alt']),
    snapshot: pick(current.snapshot, ['source_name'])
  } : null;
  const matched = headlineIssue(entries, headline?.newsletter_date);
  // Store an issue once across all previews. [index] opens an issue, while
  // [index, id] opens a specific public article within that issue.
  const pool = new Map();
  function reference(entry) {
    const key = archive.getSafeNewsletterHref(entry);
    if (!pool.has(key)) pool.set(key, { index: pool.size, entry, ids: new Set() });
    const row = pool.get(key);
    row.ids.add(entry.display_article_id || null);
    return entry.display_article_id ? [row.index, entry.display_article_id] : [row.index];
  }

  const topics = {};
  for (const { key } of archive.TOPICS) {
    const cards = archive.cardEntries(entries, { topic: key }, locale);
    topics[key] = {};
    for (const sort of ['latest', 'oldest']) {
      topics[key][sort] = archive.sortEntries(cards, sort).slice(0, limit).map(reference);
    }
  }
  const featured = matched ? reference(matched)[0] : null;
  const issues = Array.from(pool.values(), ({ entry, ids, index }) =>
    projectIssue(entry, locale, ids, index === topics.all.latest[0]?.[0],
      index === featured ? headline.article_identity_key : null));
  return { schemaVersion: 1, locale, limit, issues, topics, headline, featured };
}

function writeHomepageData(outDir) {
  const data = path.join(outDir, 'data');
  const read = name => JSON.parse(fs.readFileSync(path.join(data, name), 'utf8'));
  const entries = read('newsletters-weekly.json');
  const state = read('homepage-headline.json');
  for (const locale of ['ko', 'en']) {
    const home = buildHomepage(entries, state, locale);
    const json = JSON.stringify(home);
    const bytes = Buffer.byteLength(json);
    if (!Number.isSafeInteger(policy.maxBytes) || bytes > policy.maxBytes) {
      throw new Error(`Homepage ${locale} exceeds budget: ${bytes} > ${policy.maxBytes} bytes`);
    }
    const english = locale === 'en';
    fs.writeFileSync(path.join(data, english ? 'homepage-en.json' : 'homepage.json'), json);
    const file = path.join(outDir, english ? 'en/index.html' : 'index.html');
    if (!home.issues.length || !fs.existsSync(file)) continue;
    const html = fs.readFileSync(file, 'utf8');
    const latest = home.issues[home.topics.all.latest[0][0]];
    const reader = archive.renderLatestIssue(latest, { locale, rootPath: english ? '../' : '' });
    const rendered = html.replace(/(<article id="reader-issue"[^>]*>)[\s\S]*?<\/article>/,
      (_, opening) => opening + reader + '</article>');
    fs.writeFileSync(file, rendered);
  }
}

module.exports = { buildHomepage, writeHomepageData };
