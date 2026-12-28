'use strict';

(function (archive) {
  const { escapeHtml: esc, TOPICS } = archive;
  // Match technical names in published text, not in URLs or internal source IDs.
  const names = [
    ['CameraX', /\bCameraX\b|카메라엑스/i],
    ['Camera HAL', /\bcamera[ -]?hal\b|카메라\s*HAL/i],
    ['Camera2', /\bcamera2(?:interop)?\b/i],
    ['CameraPipe', /\bcamera[ -]?pipe\b/i],
    ['libcamera', /\blibcamera\b/i],
    ['V4L2', /\bv4l2\b/i],
    ['ISP', /\bisp\b/i],
    ['AIDL', /\baidl\b/i],
    ['HEIF', /\bheif\b/i],
    ['HDR', /\bhdr(?:10)?\b/i],
    ['RAW', /\braw\b/i],
    ['Perfetto', /\bperfetto\b/i],
    ['C++', /\bc\+\+/i],
    ['MediaCodec', /\bmediacodec\b/i],
    ['Android Camera API', /\bandroid camera api\b|안드로이드 카메라 API/i],
    ['Buffer Management', /\bbuffer management\b|버퍼\s*관리/i],
    ['Camera Metadata', /\bcamera metadata\b|카메라\s*메타데이터/i]
  ];

  function keywords(text) {
    return names.filter(([, pattern]) => pattern.test(text)).map(([name]) => name);
  }

  function normalize(text) {
    return text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}+]+/gu, ' ').trim();
  }

  // Filter before grouping so an older issue can still be located by week or topic.
  function findArticles(rows, { q = '', topic = 'all', sort = 'relevance', timeline = false } = {}) {
    const tag = TOPICS.find(item => item.key === topic)?.tag;
    const phrase = normalize(q);
    const key = q.normalize('NFKC').trim().toUpperCase();
    const exactField = /^\d{4}-W\d{2}$/.test(key) ? 'weeklyKey' : /^\d{4}-\d{2}-\d{2}$/.test(key) ? 'date' : null;
    if (q && !/[\p{L}\p{N}]/u.test(phrase)) return [];
    const words = phrase.split(' ');
    const ranked = [];
    for (const row of rows) {
      if (timeline && !row.keywords.some(name => normalize(name) === phrase)) continue;
      if (tag && !row.tags.includes(tag)) continue;
      let score = 0;
      if (exactField) {
        if (row[exactField] !== key) continue;
      } else if (phrase) {
        const title = normalize(row.headline);
        const terms = normalize([...row.keywords, ...row.tags, row.weeklyKey, row.date].join(' '));
        const full = title + ' ' + terms + ' ' + normalize(row.lead + ' ' + row.takeaway);
        if (!words.every(word => full.includes(word))) continue;
        score = title.includes(phrase) ? 3 : terms.includes(phrase) ? 2 : 1;
      }
      ranked.push({ row, score });
    }
    ranked.sort((a, b) => (sort === 'relevance' && b.score - a.score) ||
      (sort === 'oldest' ? a.row.date.localeCompare(b.row.date) : b.row.date.localeCompare(a.row.date)));
    const unique = new Map();
    for (const { row } of ranked) {
      const match = unique.get(row.id);
      if (!match) unique.set(row.id, { ...row, other: [] });
      else if (match.href !== row.href && !match.other.some(item => item.href === row.href)) {
        match.other.push({ href: row.href, weeklyKey: row.weeklyKey });
      }
    }
    return [...unique.values()];
  }

  function resultHtml(row, root, en) {
    const lang = row.locale === 'ko' && en ? ' lang="ko"' : '';
    const summary = [row.lead, row.takeaway].find(text => text.trim() && text.trim() !== row.headline.trim());
    const links = row.other.map(item => `<a href="${esc(root + item.href)}">${esc(item.weeklyKey)}</a>`).join(' · ');
    return `<li class="explore-result">
      <div class="explore-meta"><time datetime="${esc(row.date)}">${esc(row.date)}</time>
        <a href="${esc(root + row.href.split('#')[0])}">${esc(row.weeklyKey)}</a>
        <span>${esc(row.tags.join(' · '))}</span>${lang ? '<span>Korean only</span>' : ''}</div>
      <h2${lang}><a href="${esc(root + row.href)}">${esc(row.headline)}</a></h2>
      ${summary ? `<p${lang}>${esc(summary)}</p>` : ''}
      ${links ? `<p class="explore-meta">${en ? 'Also in' : '함께 수록된 호'} ${links}</p>` : ''}
    </li>`;
  }

  function pager(page, total, href, en) {
    if (total <= 1) return '';
    return `<nav class="explore-pages" aria-label="${en ? 'Pages' : '페이지 이동'}">
      ${page > 1 ? `<a rel="prev" href="${esc(href(page - 1))}">← ${en ? 'Previous' : '이전'}</a>` : ''}
      <span>${page} / ${total}</span>
      ${page < total ? `<a rel="next" href="${esc(href(page + 1))}">${en ? 'Next' : '다음'} →</a>` : ''}
    </nav>`;
  }

  function validRow(row) {
    return row && ['id', 'headline', 'lead', 'takeaway', 'date', 'weeklyKey', 'href'].every(key => typeof row[key] === 'string') &&
      ['ko', 'en'].includes(row.locale) && /^\d{4}-W\d{2}$/.test(row.weeklyKey) &&
      row.href.startsWith((row.locale === 'en' ? 'en/' : '') + 'newsletters/' + row.weeklyKey + '/index.html#') &&
      /^[a-zA-Z0-9_-]+$/.test(row.href.slice(row.href.indexOf('#') + 1)) &&
      [row.tags, row.keywords].every(list => Array.isArray(list) && list.every(text => typeof text === 'string'));
  }

  async function mount(form) {
    const en = document.documentElement.lang === 'en';
    const root = en ? '../' : '';
    const params = new URLSearchParams(location.search);
    const { q, topic, sort, year } = form.elements;
    q.value = (params.get('q') || '').trim();
    for (const field of [topic, sort, year]) {
      const value = params.get(field.name);
      if (Array.from(field.options).some(option => option.value === value)) field.value = value;
    }
    q.value = q.value.slice(0, q.maxLength);
    if (!q.value) return;
    const timeline = params.get('timeline') === '1';
    const criteria = { q: q.value, topic: topic.value, sort: sort.value, timeline };
    if (timeline) {
      document.querySelector('.explorer h1').textContent = q.value + (en ? ' timeline' : ' 발행 이력');
      form.addEventListener('formdata', event => {
        if (event.formData.get('q') === criteria.q) event.formData.set('timeline', '1');
      });
    }
    const status = document.querySelector('#search-status');
    const target = document.querySelector('#search-results');
    status.textContent = en ? 'Searching…' : '검색 중입니다.';
    try {
      const years = Array.from(year.options, option => option.value).filter(value => value && (!year.value || value === year.value));
      const rows = [];
      for (let start = 0; start < years.length; start += 4) {
        const groups = await Promise.all(years.slice(start, start + 4).map(async value => {
          const response = await fetch(root + 'data/search/' + (en ? 'en/' : 'ko/') + value + '.json', { cache: 'no-cache' });
          if (!response.ok) throw new Error('Search index unavailable');
          const data = await response.json();
          if (data.schemaVersion !== 1 || !Array.isArray(data.items) || !data.items.every(validRow)) throw new Error('Invalid search index');
          return data.items;
        }));
        for (const group of groups) rows.push(...group);
      }
      const results = findArticles(rows, criteria);
      const size = Number(form.dataset.size);
      const total = Math.max(1, Math.ceil(results.length / size));
      const page = Math.min(archive.normalizeArchiveState(params).page, total);
      const label = en ? `${results.length} articles` : `기사 ${results.length}개`;
      status.textContent = results.length ? label : en ? 'No matches. Try another keyword or clear a filter.' : '검색 결과가 없습니다. 다른 검색어를 입력하거나 필터를 해제해 보세요.';
      const links = pager(page, total, number => {
        const next = new URLSearchParams(params);
        next.set('page', number);
        return '?' + next.toString() + '#search-status';
      }, en);
      const items = results.slice((page - 1) * size, page * size);
      target.classList.toggle('article-timeline', timeline);
      target.innerHTML = '<ol class="explore-list">' + items.map(row => resultHtml(row, root, en)).join('') + '</ol>' + links;
      if (location.hash === '#search-status') {
        status.focus();
        status.scrollIntoView();
      }
    } catch (error) {
      status.textContent = en ? 'Search unavailable. Try again or browse the archive.' : '검색 데이터를 불러오지 못했습니다. 다시 시도하거나 아카이브를 이용하세요.';
      console.error(error);
    }
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { keywords, findArticles, resultHtml, pager, validRow };
  } else {
    mount(document.getElementById('article-search'));
  }
})(typeof module !== 'undefined' && module.exports ? require('./newsletter-archive') : window.NewsletterArchive);
