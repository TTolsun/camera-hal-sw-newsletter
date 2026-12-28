'use strict';

const fs = require('node:fs');
const path = require('node:path');
const archive = require('../../../articles/assets/js/newsletter-archive');
const { siteHeaderHtml } = require('../../../articles/assets/js/site-header');
const { keywords, findArticles, resultHtml, pager, validRow } = require('../../../articles/assets/js/article-search');
const reading = require('../../shared/data/homepage-reading.json');
const { pageSize, relatedLimit } = require('../../shared/config/newsletter-policy.json').articleExplorer;
const esc = archive.escapeHtml;
const topics = archive.TOPICS.slice(1);
const descriptions = {
  'camera-hal': ['세션 구성, 캡처 요청과 HAL 동작을 살펴봅니다.', 'Session configuration, capture requests and HAL behavior.'],
  android: ['Android 플랫폼과 CameraX의 API 및 호환성 변화를 살펴봅니다.', 'Platform and CameraX APIs, releases and compatibility.'],
  driver: ['센서 드라이버와 커널 미디어 인터페이스를 다룹니다.', 'Sensor drivers and kernel media interfaces.'],
  'image-processing': ['색 재현과 영상 처리 파이프라인의 변화를 살펴봅니다.', 'Color reproduction and image processing pipelines.'],
  ai: ['AI 도구와 온디바이스 추론의 개발 사례를 모았습니다.', 'AI development tools and on-device inference.'],
  'soc-platform': ['칩셋별 카메라 처리와 하드웨어 연동을 다룹니다.', 'Camera hardware and platform integration.'],
  cpp: ['C++ 언어, 컴파일러와 개발 도구를 다룹니다.', 'The C++ language, compilers and developer tools.']
};

function publicArticles(entries, locale) {
  const rows = [];
  for (const entry of archive.sortEntries(entries, 'latest')) {
    const lang = archive.entryDisplay(entry, locale).koreanOnly ? 'ko' : locale;
    const brief = archive.readerBrief(entry, lang);
    for (const item of brief?.items || []) {
      const { id, href, headline, lead, takeaway, tags } = item;
      const row = { id, href, headline, lead, takeaway, tags, locale: lang,
        weeklyKey: entry.weeklyKey, date: entry.date,
        keywords: keywords([headline, lead, takeaway].join(' ')) };
      if (!validRow(row) || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) throw new Error('Invalid public article: ' + href);
      rows.push(row);
    }
  }
  return rows;
}

// Build the history in publication order. Only earlier issues are eligible.
function relatedArticles(rows) {
  const byTerm = new Map();
  const result = new Map();
  for (const row of [...rows].reverse()) {
    const prior = new Map();
    for (const name of row.keywords) {
      const history = byTerm.get(name) || [];
      for (let i = history.length - 1; i >= 0; i--) {
        const previous = history[i];
        if (previous.date >= row.date || previous.id === row.id) continue;
        if (!prior.has(previous.id)) prior.set(previous.id, previous);
        if (prior.size >= relatedLimit) break;
      }
      if (prior.size >= relatedLimit) break;
    }
    result.set(row.href, [...prior.values()]);
    for (const name of row.keywords) {
      const history = byTerm.get(name) || [];
      history.push(row);
      byTerm.set(name, history);
    }
  }
  return result;
}

function timeline(name, prefix, en) {
  return `<a href="${prefix}search.html?q=${encodeURIComponent(name)}&amp;sort=oldest&amp;timeline=1">${esc(name)} ${en ? 'timeline' : '발행 이력'}</a>`;
}

function enrichIssues(outDir, rows, en) {
  const related = relatedArticles(rows);
  const files = Map.groupBy(rows.filter(row => row.locale === (en ? 'en' : 'ko')), row => row.href.split('#')[0]);
  for (const [file, articles] of files) {
    const target = path.join(outDir, file);
    const source = fs.readFileSync(target, 'utf8');
    const anchors = new Map(articles.map(row => [row.href.split('#')[1], row]));
    const root = en ? '../../../' : '../../';
    const stack = [];
    // Match balanced sections so nested blocks cannot absorb adjacent stories.
    const html = source.replace(/<section\b[^>]*>|<\/section>/gi, token => {
      if (!token.startsWith('</')) {
        const id = token.match(/\sid="([^"]+)"/)?.[1];
        stack.push(anchors.get(id));
        anchors.delete(id);
        return token;
      }
      const row = stack.pop();
      if (!row) return token;
      const links = related.get(row.href).map(other =>
        `<li><a href="${esc(root + other.href)}">${esc(other.headline)}</a> · ${esc(other.date)}</li>`);
      const navigation = row.keywords.map(name => timeline(name, '../../', en));
      if (!links.length && !navigation.length) return token;
      return `<aside class="article-history"><strong>${en ? 'Explore this technology' : '같은 기술의 다른 기사'}</strong>
        ${links.length ? '<ul>' + links.join('') + '</ul>' : ''}
        ${navigation.join(' · ')}</aside>` + token;
    });
    if (anchors.size) throw new Error('Missing public article anchors: ' + file + ' ' + [...anchors].join(', '));
    if (html !== source) fs.writeFileSync(target, html.replace('</head>', `<link rel="stylesheet" href="${root}css/explorer.css" /></head>`));
  }
}

function writeArticleExplorer(outDir) {
  const entries = JSON.parse(fs.readFileSync(path.join(outDir, 'data/newsletters-weekly.json'), 'utf8'));
  const write = (file, content) => {
    const dest = path.join(outDir, file);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, content);
  };

  for (const locale of ['ko', 'en']) {
    const en = locale === 'en';
    const local = en ? 'en/' : '';
    const rows = publicArticles(entries, locale);
    enrichIssues(outDir, rows, en);
    const years = Map.groupBy(rows, row => row.date.slice(0, 4));
    for (const [year, items] of years) {
      write(`data/search/${locale}/${year}.json`, JSON.stringify({ schemaVersion: 1, items }));
    }

    function page(file, title, content, search = false) {
      const prefix = '../'.repeat(file.split('/').length - 1);
      const root = prefix + (en ? '../' : '');
      write(local + file, `<!DOCTYPE html>
<html lang="${locale}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(title)} · Camera SW Newsroom</title>
  <link rel="stylesheet" href="${root}css/styles.css" />
  <link rel="stylesheet" href="${root}css/explorer.css" />
  <script src="${root}assets/js/site-header.js" defer></script>
  ${search ? `<script src="${root}assets/js/newsletter-archive.js" defer></script>
  <script src="${root}assets/js/article-search.js" defer></script>` : ''}
</head>
<body class="homepage">
  <a class="skip-link" href="#main-content">${en ? 'Skip to content' : '본문 바로가기'}</a>
  ${siteHeaderHtml({ locale, rootPath: root })}
  <main class="content-wrap explorer" id="main-content" tabindex="-1">
    <nav class="explore-links" aria-label="${en ? 'Explore' : '기사 탐색'}">
      <a href="${prefix}topics/index.html">${en ? 'Browse topics' : '분야별 기사'}</a>
      <a href="${prefix}search.html">${en ? 'Search articles' : '기사 검색'}</a>
    </nav>
    <h1>${esc(title)}</h1>
    ${content}
  </main>
  <footer class="site-footer"><div class="content-wrap footer-inner">
    <a class="footer-link" href="${prefix}archive.html">${en ? 'View full archive' : '전체 아카이브 보기'}</a>
    <a class="footer-link" href="${root}learning/ai-engineering/index.html">AI Engineering Lab</a>
  </div></footer>
</body>
</html>\n`);
    }

    const directory = [];
    for (const { key, label } of topics) {
      const description = descriptions[key][en ? 1 : 0];
      const latest = findArticles(rows, { topic: key, sort: 'latest' });
      directory.push(`<li><a href="${key}/index.html"><strong>${esc(label)}</strong>
        <span>${latest.length}${en ? ' articles' : '개 기사'}</span><p>${description}</p></a></li>`);
      for (const sort of ['latest', 'oldest']) {
        const list = sort === 'latest' ? latest : findArticles(rows, { topic: key, sort });
        const total = Math.max(1, Math.ceil(list.length / pageSize));
        const filename = n => sort === 'latest' ? (n === 1 ? 'index.html' : 'page-' + n + '.html')
          : (n === 1 ? 'oldest.html' : 'oldest-' + n + '.html');
        for (let n = 1; n <= total; n++) {
          const slice = list.slice((n - 1) * pageSize, n * pageSize);
          const picks = n === 1 && sort === 'latest' ? reading.flatMap(pick => {
            const match = list.find(item => item.id === pick.id && item.weeklyKey === pick.weeklyKey);
            if (!match || !pick[locale] || match.locale !== locale || slice.includes(match)) return [];
            return [`<li><a href="${en ? '../../../' : '../../'}${esc(match.href)}">${esc(match.headline)}</a> · ${esc(match.date)}</li>`];
          }) : [];
          const controls = `<div class="explore-links">
            <a href="index.html" ${sort === 'latest' ? 'aria-current="page"' : ''}>${en ? 'Latest first' : '최신순'}</a>
            <a href="oldest.html" ${sort === 'oldest' ? 'aria-current="page"' : ''}>${en ? 'Oldest first' : '오래된순'}</a>
            <a href="../../search.html?topic=${key}">${en ? 'Search this topic' : '이 분야에서 검색'}</a>
          </div>`;
          page('topics/' + key + '/' + filename(n), label, `
            <p>${description}</p>
            ${picks.length ? `<details class="article-history"><summary>${en ? 'From the archive' : '다시 읽을 기사'}</summary><ul>${picks.join('')}</ul></details>` : ''}
            <div class="explore-bar"><strong>${list.length}${en ? ' articles' : '개 기사'}</strong>${controls}</div>
            ${list.length ? '' : `<p>${en ? 'No published articles yet.' : '아직 발행된 기사가 없습니다.'}</p>`}
            <ol class="explore-list">${slice.map(row => resultHtml(row, en ? '../../../' : '../../', en)).join('')}</ol>
            ${pager(n, total, filename, en)}`);
        }
      }
    }
    page('topics/index.html', en ? 'Browse topics' : '분야별 기사',
      `<ul class="explore-topics">${directory.join('')}</ul>`);

    const tracks = ['CameraX', 'Camera HAL', 'V4L2', 'HDR', 'C++'].filter(name => rows.some(row => row.keywords.includes(name)));
    page('search.html', en ? 'Search articles' : '기사 검색', `
      <form id="article-search" role="search" action="search.html#search-status" method="get" data-size="${pageSize}">
        <label class="query">${en ? 'Technology, keyword or weekly issue' : '기술명, 검색어 또는 주간호'}
          <input name="q" type="search" placeholder="CameraX, V4L2, C++" maxlength="160" required>
        </label>
        <label>${en ? 'Topic' : '분야'}<select name="topic"><option value="all">${en ? 'All topics' : '전체 분야'}</option>
          ${topics.map(t => `<option value="${t.key}">${esc(t.label)}</option>`).join('')}</select></label>
        <label>${en ? 'Year' : '발행 연도'}<select name="year"><option value="">${en ? 'Any year' : '전체 연도'}</option>
          ${[...years.keys()].map(y => `<option>${y}</option>`).join('')}</select></label>
        <label>${en ? 'Sort' : '정렬'}<select name="sort">
          <option value="relevance">${en ? 'Relevance' : '관련도순'}</option>
          <option value="latest">${en ? 'Latest first' : '최신순'}</option>
          <option value="oldest">${en ? 'Oldest first' : '오래된순'}</option>
        </select></label>
        <button type="submit">${en ? 'Search' : '검색'}</button>
      </form>
      <div class="explore-links">${tracks.map(name => timeline(name, '', en)).join('')}</div>
      <p id="search-status" role="status" tabindex="-1">${en ? 'Timelines show related coverage by publication date.' : '기술별 발행 이력은 해당 기술을 다룬 기사를 발행일순으로 보여줍니다.'}</p>
      <div id="search-results"></div>
      <noscript>${en ? 'Enable JavaScript for search or browse topics above.' : '검색은 JavaScript가 필요합니다. 위의 분야별 기사에서 바로 탐색할 수 있습니다.'}</noscript>`, true);
  }
}

module.exports = { publicArticles, relatedArticles, writeArticleExplorer };
