'use strict';

const fs = require('node:fs');
const path = require('node:path');
const readingList = require('../../shared/data/homepage-reading.json');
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
function projectIssue(entry, locale, ids, latest, featuredId, heroId) {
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
      .map(item => ({
        ...pick(item, ['id', 'href', 'headline', 'tags']),
        lead: (latest && item.id === heroId) || item.id === featuredId ? item.lead : '',
        takeaway: latest && item.id === heroId ? item.takeaway : '',
        image: item.image && pick(item.image, ['src', 'alt', 'is_fallback'])
      }))
  };
  return result;
}

// Preserve published order within each pass, preferring a new topic first.
function varied(items, limit, excluded = new Set()) {
  const chosen = [];
  const ids = new Set(excluded);
  const tags = new Set();
  for (const diverse of [true, false]) {
    for (const item of items) {
      if (chosen.length >= limit) return chosen;
      if (ids.has(item.id) || (diverse && !item.tags.some(tag => !tags.has(tag)))) continue;
      ids.add(item.id);
      item.tags.forEach(tag => tags.add(tag));
      chosen.push(item);
    }
  }
  return chosen;
}

function planEdition(entries, locale, headline, matched) {
  const sorted = archive.sortEntries(entries, 'latest');
  const latest = sorted[0];
  const items = archive.readerBrief(latest, locale)?.items || [];
  const hero = (latest === matched && items.find(item => item.id === headline?.article_identity_key)) || items[0];
  const others = items.filter(item => item !== hero);
  const highlights = varied(others, policy.highlightLimit);
  const used = new Set([hero?.id, headline?.article_identity_key, ...highlights.map(item => item.id)]);
  const overview = {};
  if (items.length) {
    const rows = sorted.flatMap(entry => {
      const brief = archive.readerBrief(entry, locale);
      return (brief?.items || []).map(item => ({ id: item.id, tags: item.tags, date: entry.date, entry }));
    });
    for (const sort of ['latest', 'oldest']) {
      const ordered = sort === 'latest' ? rows : archive.sortEntries(rows, sort);
      // Diversity determines membership. Restore the requested chronological
      // order and the original publication order within each issue.
      const selected = new Set(varied(ordered, policy.previewLimit, used));
      overview[sort] = ordered.filter(row => selected.has(row));
    }
  }
  return { latest, hero, highlights, overview };
}

// Rotate only reviewed article identities. A missing translation or anchor never
// substitutes another article. The publication week is the clock, even on rebuilds.
function selectReading(entries, locale, excluded, exists, catalog = readingList) {
  const latest = archive.latestEntry(entries);
  const week = Date.parse(latest?.date);
  if (!Number.isFinite(week) || !catalog.length) return [];
  const offset = (Math.floor(week / 604800000) * policy.readingLimit) % catalog.length;
  const candidates = [];
  for (const pick of [...catalog.slice(offset), ...catalog.slice(0, offset)]) {
    const entry = entries.find(row => row.weeklyKey === pick.weeklyKey);
    if (!entry || !(Date.parse(entry.date) < week) || !pick[locale]) continue;
    const item = archive.readerBrief(entry, locale)?.items.find(item => item.id === pick.id);
    if (!item || !item.tags.length || !exists(item.href)) continue;
    candidates.push({ ...item, entry, reason: pick[locale] });
  }
  return varied(candidates, policy.readingLimit, excluded);
}

function editorialSections(outDir, entries, home) {
  const { locale, headline } = home;
  const en = locale === 'en';
  const rootPath = en ? '../' : '';
  const latest = home.issues[home.latestIndex];
  const items = archive.readerBrief(latest, locale)?.items || [];
  const highlights = home.highlights.map(id => items.find(item => item.id === id));
  const previous = archive.sortEntries(entries, 'latest').slice(1, 1 + policy.pastIssueLimit);
  const pastLeads = previous.map(entry => archive.readerBrief(entry, locale)?.items[0]?.id);
  const exclude = new Set([...pastLeads, headline?.article_identity_key, ...home.highlights,
    home.heroId, ...home.topics.all.latest.map(([, id]) => id)]);
  const reading = selectReading(entries, locale, exclude, href => {
    const [file, anchor] = href.split('#');
    const target = path.join(outDir, file);
    return fs.existsSync(target) && fs.readFileSync(target, 'utf8').includes(`id="${anchor}"`);
  });
  const escape = archive.escapeHtml;
  const section = (key, title, rows) => rows.length ? `
    <section class="home-group content-wrap" aria-labelledby="${key}-title">
      <h2 id="${key}-title">${title}</h2>
      <ul class="home-${key}">${rows.join('')}</ul>
    </section>` : '';
  const story = item => `<li><a class="home-story" href="${escape(rootPath + item.href)}">
    <span class="home-label">${escape(item.tags.join(' · '))}</span>
    <h3>${escape(item.headline)}</h3>
    ${item.reason ? `<p>${escape(item.reason)}</p><span class="home-date">${en ? 'Published' : '발행'} ${escape(item.entry.date)} · ${escape(item.entry.weeklyKey)}</span>` : ''}
  </a></li>`;
  const past = previous.map(entry => {
    const display = archive.entryDisplay(entry, locale);
    const lead = archive.readerBrief(entry, locale)?.items[0]?.headline;
    const title = display.title && !/^(?:\d{4}[- ]W\d{2})$/.test(display.title) ? display.title : lead || display.title;
    return `<li><a href="${escape(rootPath + display.href)}">
      <span class="home-label">${escape(entry.weeklyKey || entry.date)}</span>
      <strong${display.koreanOnly ? ' lang="ko"' : ''}>${escape(title)}</strong>
      <span class="home-date">${en ? 'Coverage' : '대상'} ${escape(archive.weekRangeText(entry) || entry.date)}${display.koreanOnly ? ' · Korean only' : ''}</span>
    </a></li>`;
  });
  return {
    highlights: section('highlights', en ? 'More from this issue' : '이번 주 주목할 기사', highlights.map(story)),
    reading: section('reading', en ? 'Worth revisiting' : '다시 읽을 가치가 있는 기사', reading.map(story)),
    past: section('past', en ? 'Past issues' : '지난 뉴스레터', past)
  };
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

  const plan = planEdition(entries, locale, headline, matched);
  const latestIndex = plan.latest ? reference(plan.latest)[0] : null;
  const highlights = plan.highlights.map(item => item.id);
  const topics = {};
  for (const { key } of archive.TOPICS) {
    const cards = archive.cardEntries(entries, { topic: key }, locale);
    topics[key] = {};
    for (const sort of ['latest', 'oldest']) {
      topics[key][sort] = key === 'all' && plan.overview[sort]
        ? plan.overview[sort].map(item => reference({ ...item.entry, display_article_id: item.id }))
        : archive.sortEntries(cards, sort).slice(0, limit).map(reference);
    }
  }
  const featured = matched ? reference(matched)[0] : null;
  const issues = Array.from(pool.values(), ({ entry, ids, index }) =>
    projectIssue(entry, locale, ids, index === latestIndex,
      index === featured ? headline.article_identity_key : null, plan.hero?.id));
  return { schemaVersion: 2, locale, limit, issues, topics, headline, featured,
    latestIndex, heroId: plan.hero?.id || null, highlights };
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
    const latest = home.issues[home.latestIndex];
    const reader = archive.renderLatestIssue(latest, { heroId: home.heroId, highlights: home.highlights, locale, rootPath: english ? '../' : '' });
    let rendered = html.replace(/(<article\b(?=[^>]*\bid="reader-issue")[^>]*>)[\s\S]*?<\/article>/,
      (_, opening) => opening + reader + '</article>');
    if (html.includes('window.NewsletterHome')) {
      if (rendered === html) throw new Error('Missing homepage reader template: ' + file);
      for (const [key, section] of Object.entries(editorialSections(outDir, entries, home))) {
        const marker = '<!-- homepage:' + key + ' -->';
        if (!rendered.includes(marker)) throw new Error('Missing homepage slot: ' + key);
        rendered = rendered.replace(marker, () => section);
      }
    }
    fs.writeFileSync(file, rendered);
  }
}

module.exports = { buildHomepage, writeHomepageData, selectReading };
