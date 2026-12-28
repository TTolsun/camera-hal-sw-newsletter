(function initNewsletterArchive(global) {
  const TOPICS = [
    { key: 'all', label: '전체', tag: '' },
    { key: 'camera-hal', label: 'Camera HAL', tag: 'Camera HAL' },
    { key: 'android', label: 'Android', tag: 'Android' },
    { key: 'driver', label: 'Driver', tag: 'Driver' },
    { key: 'image-processing', label: 'Image Processing', tag: 'Image Processing' },
    { key: 'ai', label: 'AI', tag: 'AI' },
    { key: 'soc-platform', label: 'SoC Platform', tag: 'SoC Platform' },
    { key: 'cpp', label: 'C++', tag: 'C++' }
  ];
  const DEFAULT_STATE = { topic: 'all', sort: 'latest', page: 1 };
  const MANAGED_QUERY_KEYS = ['topic', 'sort', 'page'];
  const TOPIC_KEYS = new Set(TOPICS.map(topic => topic.key));
  const SORT_KEYS = new Set(['latest', 'oldest']);
  const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
  const WEEKLY_KEY_PATTERN = /^\d{4}-W\d{2}$/;

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function ensureArray(value) {
    return Array.isArray(value) ? value : [];
  }

  function visibleTags(tags = []) {
    return ensureArray(tags)
      .map(tag => String(tag ?? '').trim())
      .filter(Boolean);
  }

  function sourceValue(source, key) {
    if (!source) return '';
    if (typeof URLSearchParams !== 'undefined' && source instanceof URLSearchParams) {
      return source.get(key) || '';
    }
    if (typeof source.get === 'function') {
      return source.get(key) || '';
    }
    return source[key] || '';
  }

  function normalizeTopicKey(value) {
    const key = String(value || '').trim();
    return TOPIC_KEYS.has(key) ? key : DEFAULT_STATE.topic;
  }

  function normalizeSortKey(value) {
    const key = String(value || '').trim();
    return SORT_KEYS.has(key) ? key : DEFAULT_STATE.sort;
  }

  function normalizePageNumber(value) {
    const page = Number.parseInt(String(value || '').trim(), 10);
    return Number.isFinite(page) && page > 0 ? page : DEFAULT_STATE.page;
  }

  function normalizeArchiveState(source = {}) {
    return {
      topic: normalizeTopicKey(sourceValue(source, 'topic')),
      sort: normalizeSortKey(sourceValue(source, 'sort')),
      page: normalizePageNumber(sourceValue(source, 'page'))
    };
  }

  function topicByKey(key) {
    return TOPICS.find(topic => topic.key === key) || TOPICS[0];
  }

  function sortableDate(entry) {
    const date = String(entry && entry.date || '').trim();
    return DATE_PATTERN.test(date) ? date : '';
  }

  function compareEntries(left, right, sort = DEFAULT_STATE.sort) {
    const normalizedSort = normalizeSortKey(sort);
    const leftDate = sortableDate(left);
    const rightDate = sortableDate(right);
    if (leftDate && rightDate) {
      return normalizedSort === 'oldest'
        ? leftDate.localeCompare(rightDate)
        : rightDate.localeCompare(leftDate);
    }
    if (leftDate) return -1;
    if (rightDate) return 1;
    return String(left && left.title || '').localeCompare(String(right && right.title || ''));
  }

  function sortEntries(entries, sort = DEFAULT_STATE.sort) {
    return ensureArray(entries).slice().sort((left, right) => compareEntries(left, right, sort));
  }

  function entryMatchesTopic(entry, topicKey) {
    const topic = topicByKey(topicKey);
    if (topic.key === DEFAULT_STATE.topic) return true;
    return visibleTags(entry && entry.tags).includes(topic.tag);
  }

  function filterEntries(entries, state = DEFAULT_STATE) {
    const normalized = normalizeArchiveState(state);
    return ensureArray(entries).filter(entry => entryMatchesTopic(entry, normalized.topic));
  }

  // All shows issues. A selected topic shows each matching public article with its own stable
  // identity. A weekly issue without a valid projection cannot borrow its lead article instead.
  function cardEntries(entries, state = DEFAULT_STATE, locale = 'ko') {
    const topic = topicByKey(normalizeArchiveState(state).topic);
    if (topic.key === 'all') return ensureArray(entries).slice();
    return ensureArray(entries).flatMap(entry => {
      if (!weeklyKeyOf(entry)) return entryMatchesTopic(entry, topic.key) ? [entry] : [];
      const display = entryDisplay(entry, locale);
      const brief = readerBrief(entry, display.koreanOnly ? 'ko' : locale);
      return ensureArray(brief?.items).filter(item => item.tags.includes(topic.tag))
        .map(item => ({ ...entry, display_article_id: item.id }));
    });
  }

  function latestEntry(entries) {
    return sortEntries(entries, 'latest')[0] || null;
  }

  function archivePreviewEntries(entries, state = DEFAULT_STATE, limit = 6) {
    const sortedEntries = sortEntries(entries, 'latest');
    const latest = sortedEntries[0] || null;
    const archiveEntries = latest ? sortedEntries.slice(1) : sortedEntries;
    const normalized = normalizeArchiveState(state);
    return sortEntries(filterEntries(archiveEntries, normalized), normalized.sort)
      .slice(0, Math.max(0, Number(limit) || 0));
  }

  function buildCanonicalArchiveUrl(location, state = DEFAULT_STATE) {
    const normalized = normalizeArchiveState(state);
    const pathname = String(location && location.pathname || 'archive.html');
    const hash = String(location && location.hash || '');
    const search = String(location && location.search || '').replace(/^\?/, '');
    const params = new URLSearchParams(search);
    for (const key of MANAGED_QUERY_KEYS) {
      params.delete(key);
    }
    if (normalized.topic !== DEFAULT_STATE.topic) {
      params.set('topic', normalized.topic);
    }
    if (normalized.sort !== DEFAULT_STATE.sort) {
      params.set('sort', normalized.sort);
    }
    if (normalized.page !== DEFAULT_STATE.page) {
      params.set('page', String(normalized.page));
    }
    const query = params.toString();
    return `${pathname}${query ? `?${query}` : ''}${hash}`;
  }

  function weeklyKeyOf(entry) {
    const key = String(entry && entry.weeklyKey || '').trim();
    return WEEKLY_KEY_PATTERN.test(key) ? key : '';
  }

  // coverage 필드 3개(coverage_week_key/coverage_start_date/coverage_end_date, optional, Task
  // 3·11이 채움)가 모두 유효할 때만 coverage 표시를 쓴다. cardKeyLabel과 weekRangeText가 이 판정을
  // 각자 따로 하면 하나만 채워진 경우(예: week_key만 있고 날짜가 없음) 라벨은 대상 주, range는
  // 발행 주를 가리키는 화면 불일치가 생긴다 — 한 함수로 모아 항상 같은 소스를 쓰게 한다. 라우팅용
  // weeklyKey(발행 identity)는 이 판정과 무관하게 그대로 둔다.
  //
  // coverage_mode는 discriminated union이다(리뷰 fix 3). legacy_rolling은 실제 ISO 주가 아닌
  // rolling 조회 범위일 뿐이라 주 라벨을 붙일 근거가 없다 — key: null을 돌려주고 날짜만 채운다.
  // cardKeyLabel이 key가 없으면 발행 주(weeklyKey)로 폴백하고, weekRangeText는 그대로 rolling
  // 범위를 쓴다.
  function entryCoverageDisplay(entry) {
    const key = String(entry && entry.coverage_week_key || '').trim();
    const start = String(entry && entry.coverage_start_date || '').trim();
    const end = String(entry && entry.coverage_end_date || '').trim();
    const datesValid = DATE_PATTERN.test(start) && DATE_PATTERN.test(end);
    if (entry && entry.coverage_mode === 'legacy_rolling') {
      return datesValid ? { key: null, start, end } : null;
    }
    const keyValid = WEEKLY_KEY_PATTERN.test(key);
    return (keyValid && datesValid) ? { key, start, end } : null;
  }

  // 표시 계약 v2: 카드는 발행 identity(weeklyKey)와 대상 identity(coverage)를 항상 함께
  // 보여준다(둘이 다를 때 서로 다른 기사가 같은 카드로 겹쳐 보이던 아카이브 중복 문제의 해법).
  // 세 variant로 나뉜다:
  //
  // - iso_week: coverage 3필드가 모두 유효하면 "대상"(coverage)과 "발행"(weeklyKey)을 둘 다 보여준다.
  // - legacy_rolling: 실제 ISO 주가 아닌 rolling 조회 범위라 "대상"엔 날짜만 있고 주 라벨이 없다.
  // - unverified: coverage_mode가 명시적으로 unverified이거나, weekly entry인데 coverage 필드가
  //   통째로 없을 때다. 후자는 의도된 변경이다 — 발행 주의 실제 달력 날짜를 "대상 기간"인 것처럼
  //   보여주면(예전 동작) 실제로는 모르는 기간을 아는 것처럼 꾸미는 셈이라, 대신 모른다고 말한다.
  //
  // coverage 필드가 부분적으로만 있는 경우(예: week_key만 있고 날짜가 없는 깨진 상태)는 이
  // discriminated union 밖이다 — 검증기가 이미 발행 전에 막는 상태라 여기서는 기존 폴백(발행 주
  // 표시 그대로)을 그대로 둔다. daily-era entry(weeklyKey 자체가 없는 옛 발행분)도 이 판정 밖이라
  // 기존 표시가 바이트 그대로 유지된다.
  function entryCoverageVariant(entry) {
    const mode = entry && entry.coverage_mode;
    const key = String(entry && entry.coverage_week_key || '').trim();
    const start = String(entry && entry.coverage_start_date || '').trim();
    const end = String(entry && entry.coverage_end_date || '').trim();
    const datesValid = DATE_PATTERN.test(start) && DATE_PATTERN.test(end);
    const keyValid = WEEKLY_KEY_PATTERN.test(key);
    const hasAnyCoverageField = Boolean(key || start || end);

    if (mode === 'legacy_rolling') {
      return datesValid ? { variant: 'legacy_rolling', start, end } : null;
    }
    if (mode === 'unverified') {
      return { variant: 'unverified' };
    }
    if (keyValid && datesValid) {
      return { variant: 'iso_week', key, start, end };
    }
    if (!hasAnyCoverageField && weeklyKeyOf(entry)) {
      return { variant: 'unverified' };
    }
    return null;
  }

  // Card date label prefers the coverage ISO week, then the published ISO week ("2026-W28" ->
  // "W28"), then a daily date. Falls back to empty (never the title, which the headline already
  // shows) so the meta line never duplicates it.
  function cardKeyLabel(entry) {
    const coverage = entryCoverageDisplay(entry);
    const key = (coverage && coverage.key) || weeklyKeyOf(entry);
    if (key) return key.slice(5);
    return sortableDate(entry);
  }

  // Full "YYYY.MM.DD – MM.DD" range shown after the week label when week bounds are known.
  // coverage(대상 주)가 유효하면 그것으로 range를 만든다 — cardKeyLabel과 같은 판정을 쓴다.
  function weekRangeText(entry) {
    const coverage = entryCoverageDisplay(entry);
    const start = coverage ? coverage.start : String((entry && (entry.weekStartDate || entry.week_start_date)) || '').trim();
    const end = coverage ? coverage.end : String((entry && (entry.weekEndDate || entry.week_end_date)) || '').trim();
    if (DATE_PATTERN.test(start) && DATE_PATTERN.test(end)) {
      return `${start.replace(/-/g, '.')} – ${end.slice(5).replace('-', '.')}`;
    }
    return '';
  }

  // Card title without the trailing "(MM.DD ~ MM.DD)" range (shown in the meta line instead).
  function cardTitle(entry) {
    return String((entry && entry.title) || '').replace(/\s*\([^)]*\)\s*$/, '');
  }

  // The card leads with the issue's top article headline (first summary line), falling back to
  // the issue title. Splits on newline or the legacy " · " separator used by older entries.
  function cardHeadline(entry) {
    const [firstLine] = String((entry && entry.summary) || '')
      .split(/\n+|\s+·\s+/)
      .map(line => line.trim())
      .filter(Boolean);
    return firstLine || cardTitle(entry);
  }

  const FALLBACK_IMAGE_PREFIX = 'assets/images/fallback/';

  // 저장소에 동봉된 fallback 그래픽인지 판정한다. article-image-resolver 는 카테고리별로 여러 장
  // (ai/android/cpp/newsletter-default) 을 내보내므로 특정 파일명이 아니라 폴더로 가른다.
  // 홈 hero는 생략하고, 카드에서는 출처 사진이 아닌 작은 장식으로 표시한다.
  //
  // 전제: site root 기준으로 정규화된 경로만 받는다. 이슈 페이지가 쓰는 `../../assets/...` 같은
  // 페이지 상대 경로는 조용히 false 가 되므로, 그 층에서는 먼저 정규화한다
  // (weekly-newsletter-output.js 의 normalizedFallbackImagePath 가 그 일을 한다).
  function isFallbackImage(src) {
    return String(src ?? '').trim().startsWith(FALLBACK_IMAGE_PREFIX);
  }

  function safeReaderImage(src) {
    if (typeof src !== 'string' || /[\s\\<>"']/.test(src)) return false;
    if (/^assets\/[A-Za-z0-9_./-]+$/.test(src)) return !src.split('/').includes('..');
    if (!/^https:\/\//i.test(src)) return false;
    try {
      const url = new URL(src);
      return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
    } catch {
      return false;
    }
  }

  function entryDisplay(entry, locale = 'ko') {
    const englishPath = entry?.en?.html;
    const translated = locale === 'en' && englishPath === `en/${getSafeNewsletterHref(entry)}`;
    return {
      href: translated ? englishPath : getSafeNewsletterHref(entry),
      title: translated ? entry.en.title : entry?.title,
      summary: translated ? entry.en.summary : locale === 'en' ? '' : entry?.summary,
      koreanOnly: locale === 'en' && !translated
    };
  }

  // Consume only the serialized public projection. Never reconstruct anchors or borrow
  // another article's media. Missing legacy data is normal; malformed projections diagnose.
  function readerBrief(entry, locale = 'ko') {
    const brief = locale === 'en' ? entry?.en?.reader_brief : entry?.reader_brief;
    if (brief == null) return null;
    const display = entryDisplay(entry, locale);
    const ids = new Set();
    const hrefs = new Set();
    const valid = !display.koreanOnly && Boolean(weeklyKeyOf(entry)) &&
      brief.schema_version === 1 && brief.locale === locale &&
      typeof brief.intro === 'string' && Array.isArray(brief.items) && brief.items.every(item => {
        if (!item || typeof item.id !== 'string' || !item.id.trim() || ids.has(item.id) ||
            typeof item.href !== 'string' || !item.href.startsWith(`${display.href}#`) ||
            !/^[A-Za-z0-9_-]+$/.test(item.href.slice(display.href.length + 1)) || hrefs.has(item.href) ||
            !['headline', 'lead', 'takeaway'].every(key => typeof item[key] === 'string') ||
            !item.headline.trim() || !Array.isArray(item.tags) || !item.tags.every(tag => typeof tag === 'string')) return false;
        ids.add(item.id);
        hrefs.add(item.href);
        const image = item.image;
        return image === null || Boolean(image && safeReaderImage(image.src) && typeof image.alt === 'string' &&
          typeof image.is_fallback === 'boolean' &&
          (image.is_fallback ? isFallbackImage(image.src) && image.alt === '' : !isFallbackImage(image.src)));
      });
    if (valid) return brief;
    global.console?.warn?.('Invalid reader_brief; using legacy display.', { issue: weeklyKeyOf(entry), locale });
    return null;
  }

  function readerMedia(item, rootPath = '', eager = false, card = false) {
    if ((!item?.image || item.image.is_fallback) && !card) return '';
    const fallbackSrc = rootPath + 'assets/images/fallback/newsletter-default.svg';
    const image = item?.image || { src: 'assets/images/fallback/newsletter-default.svg', alt: '', is_fallback: true };
    const src = /^https:/i.test(image.src) ? image.src : rootPath + image.src;
    const onerror = card
      ? "this.onerror=null;this.alt='';this.parentElement.classList.add('is-fallback');this.src=this.dataset.fallbackSrc"
      : "this.onerror=null;this.alt='';this.parentElement.hidden=true";
    return `<div class="card-thumb nc-thumb reader-media${image.is_fallback ? ' is-fallback' : ''}"><img class="card-thumb-img" src="${escapeHtml(src)}" alt="${escapeHtml(image.is_fallback ? '' : image.alt)}" loading="${eager ? 'eager' : 'lazy'}" decoding="async"${card ? ` data-fallback-src="${escapeHtml(fallbackSrc)}"` : ''} onerror="${onerror}"></div>`;
  }

  // #1286 binds this legacy field to the first article. It is never a substitute
  // for a present projection's null image, and article_images is never consulted.
  function legacyReaderItem(entry) {
    const src = typeof entry?.lead_article_image === 'string' ? entry.lead_article_image.trim() : '';
    return safeReaderImage(src)
      ? { image: { src, alt: '', is_fallback: isFallbackImage(src) } }
      : null;
  }

  function renderLatestIssue(entry, options = {}) {
    const locale = options.locale || 'ko';
    const rootPath = options.rootPath || '';
    const en = locale === 'en';
    const display = entryDisplay(entry, locale);
    const brief = readerBrief(entry, locale);
    const first = brief?.items.find(item => item.id === options.heroId) || brief?.items[0];
    const intro = brief?.intro && !brief.items.some(item => brief.intro.includes(item.headline)) ? brief.intro : '';
    const headlines = String(display.summary || '').split(/\n+|\s+·\s+/).map(line => line.trim()).filter(Boolean);
    const items = brief ? brief.items : headlines.map(headline => ({ headline }));
    const companions = first ? items.filter(item => item !== first && !options.highlights?.includes(item.id)) : items.slice(1);
    const stories = companions.length ? `<nav class="reader-stories" aria-label="${en ? 'Also in this issue' : '함께 볼 소식'}"><h2>${en ? 'Also in this issue' : '함께 볼 소식'}</h2><ul>${companions.map(item => `<li>${item.href ? `<a href="${escapeHtml(rootPath + item.href)}">${escapeHtml(item.headline)}</a>` : escapeHtml(item.headline)}</li>`).join('')}</ul></nav>` : '';
    return `<div class="reader-issue-copy">
      <p class="reader-kicker">${first ? (en ? 'Start here' : '먼저 읽을 변화') : (en ? 'Latest issue' : '최신호')} · ${escapeHtml(cardTitle({ title: display.title }))}</p>
      <h1 id="reader-title"${display.koreanOnly ? ' lang="ko"' : ''}>${escapeHtml(first?.headline || (!brief && headlines[0]) || display.title || (en ? 'Weekly newsletter' : '주간 뉴스레터'))}</h1>
      <div class="reader-meta">${cardMetaHtml(entry, locale)}</div>
      ${display.koreanOnly ? '<p class="reader-language" lang="en">Korean only</p>' : ''}
      <div class="reader-actions"><a class="reader-primary" href="${escapeHtml(rootPath + display.href)}">${en ? 'Read this issue →' : '주간호 읽기 →'}</a>${first ? `<a href="${escapeHtml(rootPath + first.href)}">${en ? 'Read article →' : '기사 읽기 →'}</a>` : ''}</div>
      ${first?.lead || first?.takeaway ? `<div class="reader-decision">
        ${first.lead ? `<section><h2>${en ? 'What changed' : '무엇이 바뀌나'}</h2><p class="reader-lead">${escapeHtml(first.lead)}</p></section>` : ''}
        ${first.takeaway ? `<section><h2>${en ? 'What to check in your work' : '업무에서 무엇을 확인하나'}</h2><p class="reader-takeaway">${escapeHtml(first.takeaway)}</p></section>` : ''}
      </div>` : ''}
      ${first?.tags.length ? `<p class="reader-tags">${escapeHtml(first.tags.join(' · '))}</p>` : ''}
      ${intro || stories ? `<details class="reader-context"><summary>${en ? 'About this issue' : '이번 호 전체 소개'}</summary>${intro ? `<p class="reader-intro">${escapeHtml(intro)}</p>` : ''}${stories}</details>` : ''}
    </div>${readerMedia(brief ? first : legacyReaderItem(entry), rootPath, true)}`;
  }

  function formatDotRange(start, end) {
    return `${start.replace(/-/g, '.')} – ${end.slice(5).replace('-', '.')}`;
  }

  // 표시 계약 v2: 카드 메타 줄은 발행 주(weeklyKey)와 대상 주(coverage)를 discriminated
  // union variant별로 다르게 조합한다. variant가 없으면(daily-era entry, 또는 부분/깨진
  // coverage 필드) 기존 단일 라벨 표시를 그대로 쓴다 — 재렌더 바이트 불변을 지킨다.
  function cardMetaHtml(entry, locale = 'ko') {
    const en = locale === 'en';
    const coverage = en ? 'Coverage' : '대상';
    const published = en ? 'Published' : '발행';
    const variant = entryCoverageVariant(entry);
    const count = Number(entry && entry.article_count) || 0;
    const countText = count > 0 ? (en ? `${count} ${count === 1 ? 'article' : 'articles'}` : `총 ${count}건`) : '';
    const weeklyKey = weeklyKeyOf(entry);
    const publishedLabel = weeklyKey ? weeklyKey.slice(5) : '';

    if (variant && variant.variant === 'iso_week') {
      const parts = [
        `<span class="issue-date">${coverage} ${escapeHtml(variant.key.slice(5))}</span>`,
        escapeHtml(formatDotRange(variant.start, variant.end))
      ];
      if (publishedLabel) parts.push(`<span class="issue-publish-badge">${published} ${escapeHtml(publishedLabel)}</span>`);
      if (countText) parts.push(countText);
      return parts.join(' · ');
    }

    if (variant && variant.variant === 'legacy_rolling') {
      const parts = [`<span class="issue-date">${coverage} ${escapeHtml(formatDotRange(variant.start, variant.end))}</span>`];
      if (publishedLabel) parts.push(`<span class="issue-publish-badge">${published} ${escapeHtml(publishedLabel)}</span>`);
      if (countText) parts.push(countText);
      return parts.join(' · ');
    }

    if (variant && variant.variant === 'unverified') {
      const parts = [];
      if (publishedLabel) parts.push(`<span class="issue-date">${published} ${escapeHtml(publishedLabel)}</span>`);
      parts.push(en ? 'Coverage period unverified' : '대상 기간 미확인');
      if (countText) parts.push(countText);
      return parts.join(' · ');
    }

    const range = weekRangeText(entry);
    const extras = [];
    if (range) extras.push(escapeHtml(range));
    if (countText) extras.push(countText);
    const suffix = extras.length ? ` · ${extras.join(' · ')}` : '';
    return `<span class="issue-date">${escapeHtml(cardKeyLabel(entry))}</span>${suffix}`;
  }

  function fallbackNewsletterHref(entry) {
    const weeklyKey = weeklyKeyOf(entry);
    if (weeklyKey) return `newsletters/${weeklyKey}/index.html`;
    const date = sortableDate(entry);
    return date ? `newsletters/${date}/index.html` : '';
  }

  function getSafeNewsletterHref(entry) {
    const raw = String(entry && entry.html || '').trim();
    const fallback = fallbackNewsletterHref(entry);
    const weeklyKey = weeklyKeyOf(entry);
    if (weeklyKey) {
      const allowedWeekly = new RegExp(`^newsletters/${weeklyKey}/(?:index\\.html)?$`);
      return raw && allowedWeekly.test(raw) ? raw : fallback;
    }
    const date = sortableDate(entry);
    if (!raw || !date) return fallback;
    const allowed = new RegExp(`^newsletters/${date}/(?:index\\.html)?$`);
    if (allowed.test(raw)) return raw;
    return fallback;
  }

  // Keep the chosen public item's copy, topic, media and anchor together on each card.
  function renderArchiveCard(entry, options = {}) {
    const locale = options.locale || 'ko';
    const rootPath = options.rootPath || '';
    const display = entryDisplay(entry, locale);
    const brief = readerBrief(entry, display.koreanOnly && entry.display_article_id ? 'ko' : locale);
    const selected = typeof entry.display_article_id === 'string';
    const item = selected ? brief?.items.find(item => item.id === entry.display_article_id) : brief?.items[0];
    if (selected && !item) return '';
    const koreanOnly = display.koreanOnly;
    const href = rootPath + (selected ? item.href : display.href);
    entry = { ...entry, title: display.title, summary: display.summary, ...(selected ? { article_count: 0 } : {}) };
    const headline = item?.headline || (brief ? cardTitle(entry) : cardHeadline(entry));
    const accessibleName = [headline, entry.date, entry.title !== headline ? entry.title : '',
      options.ariaSuffix || (selected ? (locale === 'en' ? 'Read article' : '기사 읽기') : (locale === 'en' ? 'Open newsletter' : '뉴스레터 열기')),
      koreanOnly ? 'Korean only' : ''].filter(Boolean).join(' · ');
    return `
      <a class="archive-card" href="${escapeHtml(href)}" aria-label="${escapeHtml(accessibleName)}">
        ${readerMedia(brief ? item : legacyReaderItem(entry), rootPath, false, true)}
        <div class="card-body">
          ${!item || item.tags.length ? `<div class="card-kicker">${escapeHtml(item ? item.tags.join(' · ') : entry.homepage_badge || (locale === 'en' ? 'Weekly issue' : '주간호'))}</div>` : ''}
          ${koreanOnly ? '<span class="tag" lang="en">Korean only</span>' : ''}
          <h3 class="card-title clamp-2 nc-h"${koreanOnly ? ' lang="ko"' : ''}>${escapeHtml(headline)}</h3>
          ${item?.takeaway && !options.compact ? `<p class="card-takeaway">${escapeHtml(item.takeaway)}</p>` : ''}
          <div class="card-meta archive-card-meta">${options.showDate && entry.date ? `<time datetime="${escapeHtml(entry.date)}">${escapeHtml(entry.date)}</time> · ` : ''}${cardMetaHtml(entry, locale)}</div>
        </div>
      </a>
    `;
  }

  // 영문 홈 헤드라인은 같은 기사의 번역을 쓴다. 번역 overlay(translation.en.json)에서 id가
  // 헤드라인의 article_identity_key인 기사를 찾아 제목과 리드를 돌려준다. 한국어 헤드라인 요약은
  // 발행 전 후보 요약이라 overlay에 없고, 발행된 리드가 그 기사의 공개 요약이다.
  function englishHeadlineCopy(headline, translation) {
    const key = headline && headline.article_identity_key;
    const sections = translation && Array.isArray(translation.sections) ? translation.sections : [];
    const section = key ? sections.find(item => item && item.id === key) : null;
    if (!section) return null;
    const title = String(section.headline || '').trim();
    const summary = String(section.lead || String(section.body_markdown || '').split(/\n\s*\n/)[0] || '').trim();
    if (!title || !summary) return null;
    return { title, summary, imageAlt: String(section.image_alt || '').trim() };
  }

  function headlinePeriodText(entry, fallbackDate = '') {
    const coverage = entryCoverageVariant(entry);
    if (coverage && coverage.variant === 'iso_week') {
      return `${coverage.key.slice(5)} · ${coverage.start}~${coverage.end}`;
    }
    if (coverage && coverage.variant === 'legacy_rolling') {
      return `${coverage.start}~${coverage.end}`;
    }
    return fallbackDate;
  }

  const api = {
    TOPICS,
    escapeHtml,
    entryDisplay,
    weekRangeText,
    DEFAULT_STATE,
    MANAGED_QUERY_KEYS,
    normalizeArchiveState,
    buildCanonicalArchiveUrl,
    sortEntries,
    filterEntries,
    cardEntries,
    latestEntry,
    archivePreviewEntries,
    getSafeNewsletterHref,
    isFallbackImage,
    renderArchiveCard,
    readerBrief,
    renderLatestIssue,
    englishHeadlineCopy,
    headlinePeriodText
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }

  global.NewsletterArchive = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
