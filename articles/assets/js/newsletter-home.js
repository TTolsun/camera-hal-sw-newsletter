'use strict';

window.NewsletterHome = { loadNewsletters };

function loadNewsletters({ locale, homepage }) {
  const english = locale === 'en';
  const rootPath = english ? '../' : '';
  const escapeHtml = (value) => String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');

  const isExternalUrl = value => /^https?:\/\//i.test(String(value || ''));
  const isHttpsUrl = value => /^https:\/\//i.test(String(value || ''));

  const safeInternalPath = value => {
    const raw = String(value || '').trim();
    if (!raw || raw.startsWith('/') || raw.includes('..') || /^[a-z][a-z0-9+.-]*:/i.test(raw)) return '';
    return raw;
  };

  const safeImageSrc = value => {
    const raw = String(value || '').trim();
    if (isHttpsUrl(raw)) return raw;
    const internal = safeInternalPath(raw);
    return internal ? rootPath + internal : '';
  };

  const archiveHelpers = window.NewsletterArchive;

  async function fetchHomepage() {
    const response = await homepage();
    if (!response.ok) throw new Error(`Homepage request failed: ${response.status}`);
    const data = await response.json();
    const validIssue = index => Number.isInteger(index) && archiveHelpers.getSafeNewsletterHref(data.issues[index]);
    if (data?.schemaVersion !== 2 || data.locale !== locale || !Array.isArray(data.issues) ||
        !Number.isSafeInteger(data.limit) || data.limit < 1 ||
        !Array.isArray(data.highlights) || (data.latestIndex !== null && !validIssue(data.latestIndex)) ||
        (data.featured !== null && !validIssue(data.featured))) throw new Error('Invalid homepage data');
    for (const { key } of archiveHelpers.TOPICS) {
      for (const sort of ['latest', 'oldest']) {
        const refs = data.topics?.[key]?.[sort];
        if (!Array.isArray(refs) || refs.length > data.limit) throw new Error('Invalid homepage preview');
        for (const ref of refs) {
          if (!Array.isArray(ref) || !validIssue(ref[0])) throw new Error('Invalid homepage issue');
          const issue = data.issues[ref[0]];
          if ((key === 'all' && !data.heroId) || !issue.weeklyKey) {
            if (ref.length !== 1) throw new Error('Invalid issue reference');
          } else {
            const brief = archiveHelpers.readerBrief(issue, issue.en ? 'en' : 'ko');
            if (ref.length !== 2 || !brief?.items.some(item => item.id === ref[1])) {
              throw new Error('Invalid homepage article');
            }
          }
        }
      }
    }
    return data;
  }

  // The separately selected headline keeps its own media and source attribution.
  function renderFeaturedMedia(headline) {
    const imageSrc = safeImageSrc(headline.image_url);
    if (!imageSrc || archiveHelpers.isFallbackImage(imageSrc.replace(/^\.\.\//, ''))) return '';
    return `<div class="featured-thumb nc-thumb"><img class="featured-img" src="${escapeHtml(imageSrc)}" alt="${escapeHtml(headline.image_alt || headline.title)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.alt='';this.parentElement.hidden=true"></div>`;
  }

  function featuredKicker(matchedNewsletter, headline) {
    return headline.snapshot && headline.snapshot.source_name || 'Camera SW Newsroom';
  }

  // Use a serialized weekly anchor only when the identity matches.
  function renderFeaturedLink(headline, matchedNewsletter) {
    const brief = archiveHelpers.readerBrief(matchedNewsletter, locale);
    const item = brief && brief.items.find(item => item.id === headline.article_identity_key);
    if (english) return item ? `<a class="featured-link" href="${escapeHtml(rootPath + item.href)}">Read article →</a>` : '';
    const weeklyHref = matchedNewsletter && archiveHelpers.getSafeNewsletterHref(matchedNewsletter);
    const href = item && item.href || weeklyHref || (isExternalUrl(headline.source_url) ? headline.source_url : '');
    if (!href) return '';
    const label = item ? '기사 읽기 →' : weeklyHref ? '주간호 읽기 →' : '원문 보기 →';
    return `<a class="featured-link" href="${escapeHtml(href)}"${weeklyHref ? '' : ' rel="noopener"'}>${label}</a>`;
  }

  // The separate editorial headline is hidden until a usable selection is available.
  function loadHomepageHeadline(data, latest) {
    const featuredCard = document.getElementById('featured-card');
    if (!featuredCard) return;

    try {
      let headline = data.headline;
      if (!headline) return;
      if (typeof headline !== 'object') throw new Error('Invalid homepage headline');
      if (!headline.title || !headline.summary || !headline.source_url || !headline.article_identity_key) return;

      const sourceName = headline.snapshot && headline.snapshot.source_name
        ? headline.snapshot.source_name
        : (english ? 'Source' : '출처');
      const matchedNewsletter = data.issues[data.featured];
      const latestBrief = archiveHelpers.readerBrief(latest, locale);
      if (latestBrief?.items.some(item => item.id === headline.article_identity_key)) return;
      if (english) {
        const brief = archiveHelpers.readerBrief(matchedNewsletter, locale);
        const item = brief?.items.find(item => item.id === headline.article_identity_key);
        if (!item) return;
        headline = { ...headline, title: item.headline, summary: item.lead,
          image_url: item.image?.src, image_alt: item.image?.alt };
      }
      const date = archiveHelpers.headlinePeriodText(matchedNewsletter, headline.newsletter_date || headline.selected_at || '');
      const issueLabel = matchedNewsletter?.weeklyKey && matchedNewsletter !== latest
        ? (english ? 'From ' : '지난 호 ') + matchedNewsletter.weeklyKey : '';
      const metaText = [issueLabel, date, sourceName].filter(Boolean).join(' · ');
      featuredCard.classList.add('is-article');
      const featuredSection = document.getElementById('featured');
      if (featuredSection) featuredSection.hidden = false;
      featuredCard.innerHTML = `
        ${renderFeaturedMedia(headline)}
        <div class="featured-copy">
          <p class="featured-kicker">${escapeHtml(featuredKicker(matchedNewsletter, headline))}</p>
          <h2 id="featured-title" class="featured-title">${escapeHtml(headline.title)}</h2>
          <p class="featured-lead">${escapeHtml(headline.summary)}</p>
          <div class="featured-meta">${escapeHtml(metaText)}</div>
          ${renderFeaturedLink(headline, matchedNewsletter)}
        </div>
      `;
    } catch (error) {
      console.error(error);
    }
  }

  const LATEST_TOPICS = archiveHelpers.TOPICS;
  let previews;
  let latestState = archiveHelpers.normalizeArchiveState(new URLSearchParams(window.location.search));

  function topicCountOf(topic) {
    return previews.topics[topic.key].latest.length;
  }

  function renderLatestTopics(activeTopic) {
    const topicsEl = document.getElementById('latest-topics');
    if (!topicsEl) return;
    const focusedTopic = document.activeElement?.getAttribute('data-latest-topic');
    topicsEl.innerHTML = LATEST_TOPICS.map(topic => {
      const isActive = topic.key === activeTopic;
      const disabled = topic.key !== 'all' && topicCountOf(topic) === 0;
      const classes = ['keyword', 'latest-topic-chip', isActive ? 'is-active' : ''].filter(Boolean).join(' ');
      return `<button type="button" class="${classes}" data-latest-topic="${topic.key}" aria-pressed="${isActive ? 'true' : 'false'}"${disabled ? ' disabled aria-disabled="true"' : ''}>${escapeHtml(topic.key === 'all' ? (previews.heroId ? (english ? 'All topics' : '전체') : (english ? 'Weekly issues' : '주간호')) : topic.label)}</button>`;
    }).join('');
    if (focusedTopic) topicsEl.querySelector(`[data-latest-topic="${focusedTopic}"]`)?.focus();
  }

  function renderLatestGrid() {
    const gridEl = document.getElementById('latest-grid');
    const emptyEl = document.getElementById('latest-empty');
    if (!gridEl) return;
    const filtered = previews.topics[latestState.topic][latestState.sort].map(([index, id]) =>
      id ? { ...previews.issues[index], display_article_id: id } : previews.issues[index]);
    const archive = document.getElementById('latest-archive');
    if (archive) archive.href = archiveHelpers.buildCanonicalArchiveUrl({ pathname: 'archive.html' }, latestState);
    gridEl.innerHTML = filtered.map(entry => archiveHelpers.renderArchiveCard(entry, { locale, rootPath, compact: true, showDate: true })).join('');
    if (emptyEl) emptyEl.hidden = filtered.length > 0;
    const status = document.getElementById('latest-status');
    const issues = latestState.topic === 'all' && !previews.heroId;
    if (status) status.textContent = english
      ? `${filtered.length} ${issues ? 'issues' : 'articles'}`
      : `${filtered.length}개 ${issues ? '주간호' : '기사'}`;
  }

  function applyLatestState(nextState, updateUrl = false) {
    const normalized = archiveHelpers.normalizeArchiveState(nextState);
    latestState = { topic: normalized.topic, sort: normalized.sort };
    const sortEl = document.getElementById('latest-sort');
    if (sortEl) sortEl.value = latestState.sort;
    if (!previews) return;
    renderLatestTopics(latestState.topic);
    renderLatestGrid();
    if (updateUrl) {
      const url = archiveHelpers.buildCanonicalArchiveUrl(window.location, latestState);
      const current = window.location.pathname + window.location.search + window.location.hash;
      if (url !== current) window.history.pushState(null, '', url);
    }
  }

  async function loadLatest() {
    const gridEl = document.getElementById('latest-grid');
    try {
      previews = await fetchHomepage();
      const reader = document.getElementById('reader-issue');
      const latest = previews.issues[previews.latestIndex];
      loadHomepageHeadline(previews, latest);
      if (reader) {
        const html = latest ? archiveHelpers.renderLatestIssue(latest, { locale, rootPath, heroId: previews.heroId, highlights: previews.highlights })
          : (english ? '<h1 id="reader-title">No newsletters yet.</h1>' : '<h1 id="reader-title">등록된 뉴스레터가 없습니다.</h1>');
        if (reader.innerHTML !== html) reader.innerHTML = html;
      }
      if (!latest) {
        if (gridEl) gridEl.innerHTML = (english ? '<p class="muted">No newsletters yet.</p>' : '<p class="muted">등록된 뉴스레터가 없습니다.</p>');
        renderLatestTopics(latestState.topic);
        return;
      }
      applyLatestState(latestState);
    } catch (error) {
      if (gridEl) gridEl.innerHTML = (english ? '<p class="muted">Could not load newsletters.</p>' : '<p class="muted">뉴스레터 정보를 불러오지 못했습니다.</p>');
      const reader = document.getElementById('reader-issue');
      if (reader && !reader.querySelector?.('.reader-issue-copy')) reader.innerHTML = (english ? '<h1 id="reader-title">Could not load the latest issue.</h1><a href="archive.html">View archive →</a>' : '<h1 id="reader-title">최신호를 불러오지 못했습니다.</h1><a href="archive.html">아카이브 보기 →</a>');
      console.error(error);
    }
  }

  const latestTopicsEl = document.getElementById('latest-topics');
  if (latestTopicsEl && typeof latestTopicsEl.addEventListener === 'function') {
    latestTopicsEl.addEventListener('click', event => {
      const button = event.target && typeof event.target.closest === 'function'
        ? event.target.closest('[data-latest-topic]')
        : null;
      if (!button) return;
      if (typeof button.hasAttribute === 'function' && button.hasAttribute('disabled')) return;
      applyLatestState({ topic: button.getAttribute('data-latest-topic'), sort: latestState.sort }, true);
    });
  }

  const latestSortEl = document.getElementById('latest-sort');
  if (latestSortEl && typeof latestSortEl.addEventListener === 'function') {
    latestSortEl.addEventListener('change', () => {
      applyLatestState({ topic: latestState.topic, sort: latestSortEl.value }, true);
    });
  }

  if (typeof window.addEventListener === 'function') {
    window.addEventListener('popstate', () => {
      applyLatestState(new URLSearchParams(window.location.search));
    });
  }

  return loadLatest();
}
