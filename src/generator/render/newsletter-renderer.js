const { ensureArray } = require('../../shared/common/value-coercion');
const { articleCategoryLabel: displayCategoryLabel, cameraLayerLabel, orderedArticleSections, resolvedArticleImage: resolveDisplayImage, sectionRelevanceBucket, weeklyTopicTags } = require('./article-display');
const { loreThreadUrl } = require('../../shared/common/article-groups');
const { isFallbackImagePath } = require('../../shared/render/image-candidates');
const {
  PUBLICATION_MODES,
  FALLBACK_TAGS,
  fallbackEditionNoticeLines
} = require('../../shared/common/publication-mode');
const {
  articleSectionContractRows: buildArticleSectionContractRows,
  articleSectionContractRowValues
} = require('../reporter/article-structure-summary');
const {
  publicArticleForSection,
  storyContractMarkers
} = require('../reporter/public-article-contract');
const {
  parseBodyBlocks
} = require('../reporter/public-body-markdown');
const {
  DEFAULT_STORY_CONTRACT_VERSION,
  usesBodyMarkdown
} = require('../../shared/common/story-contract-version');

const {
  SITE_BASE_URL,
  DEFAULT_OG_IMAGE
} = require('./seo-metadata');

const { renderableDeviceWorkarounds } = require('./device-workarounds');
const { guideBlocks } = require('../reporter/reader-guides');
const locales = { ko: require('./locale/ko'), en: require('./locale/en') };

function createRenderer(locale = 'ko', archive = null) {
  const t = Object.hasOwn(locales, locale) ? locales[locale] : null;
  if (!t) throw new Error(`Unsupported locale: ${locale}`);
  const highlightsHeading = archive ? (archive.daily ? t.issueCore : t.weeklyCore) : t.halPriorities;
  const highlightsBackLabel = archive ? (archive.daily ? t.backToIssueHighlights : t.backToHighlights) : t.backToHalPriorities;
  const hasEnglishEdition = issue => Boolean(issue?.weekly_key) && archive?.daily !== true;

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function markdownLink(source) {
  const title = source.title || source.url || t.source;
  const thread = loreThreadUrl(source.url);
  const suffix = thread ? ` — [${t.patchSeries}](${thread})` : '';
  return `- [${title}](${source.url})${suffix}`;
}

function publishedInlineMarkdown(tokens) {
  return tokens.map(token => token.type === 'link' ? `[${token.text}](${token.url})` : token.text).join('');
}

function publishedInlineHtml(tokens) {
  return tokens.map(token => {
    const content = token.type === 'link' ? `<a href="${escapeHtml(token.url)}">${escapeHtml(token.text)}</a>` : escapeHtml(token.text);
    return token.meta ? `<span class="reference-meta">${content}</span>` : content;
  }).join('');
}

function sourceListMarkdown(sources, published) {
  if (published) return published.map(tokens => `- ${publishedInlineMarkdown(tokens)}`).join('\n');
  return ensureArray(sources).filter(source => source && source.url).map(markdownLink).join('\n');
}

function sourceListHtml(sources, published) {
  if (published) return published.map(tokens => `<li>${publishedInlineHtml(tokens)}</li>`).join('');
  return ensureArray(sources)
    .filter(source => source && source.url)
    .map(source => {
      const thread = loreThreadUrl(source.url);
      const suffix = thread ? ` — <a href="${escapeHtml(thread)}">${t.patchSeries}</a>` : '';
      return `<li><a href="${escapeHtml(source.url)}">${escapeHtml(source.title || source.url)}</a>${suffix}</li>`;
    })
    .join('');
}

function bulletsMarkdown(items) {
  return ensureArray(items).map(item => `- ${item}`).join('\n');
}

function bulletsHtml(items) {
  return ensureArray(items).map(item => `<li>${escapeHtml(item)}</li>`).join('');
}

function paragraphHtml(value) {
  return `<p>${escapeHtml(value || '')}</p>`;
}

function httpsUrlOrFallback(value, fallback) {
  return /^https:\/\//i.test(String(value || '').trim()) ? String(value).trim() : fallback;
}

function resolvedArticleImage(section) {
  return resolveDisplayImage(section, locale);
}

function articleImageSource(section) {
  return httpsUrlOrFallback(
    section.imageSource ||
      section.sources?.[0]?.url ||
      section.originalImage ||
      section.resolvedImage?.originalUrl ||
      section.resolvedImage?.originalSrc,
    section.imageSource || section.sources?.[0]?.url || ''
  );
}

// 그림이 repo 안의 fallback 그림인지 봅니다. fallback 그림은 어느 기사 출처에서도 오지
// 않았으므로 출처 캡션을 붙이면 안 됩니다. 붙이면 그 기사에서 가져온 그림처럼 보입니다.
//
// 판정 기준은 "최종적으로 렌더되는 경로"입니다. resolvedImage.usedFallback 플래그는 쓰지
// 않습니다. 두 가지 이유가 있습니다.
//
// 1. 플래그로는 못 잡는 형태가 실제 발행물에 있습니다. selectedImage가 이미 fallback
//    경로인데 usedFallback은 false인 기사가 있고, 그런 기사에도 출처 캡션이 붙어 있었습니다.
// 2. 반대로 플래그를 함께 보면 렌더러와 게이트의 답이 갈립니다. 게이트는 렌더된 HTML만
//    보므로 경로로 판정할 수밖에 없는데, 렌더러만 플래그를 더 보면 "플래그는 true인데 경로는
//    fallback이 아닌" 그림에서 렌더러는 캡션을 빼고 게이트는 캡션을 요구해 발행이 막힙니다.
//
// 그래서 렌더러와 게이트가 같은 함수 하나로 판정합니다.
function articleImageMarkdown(section, publicArticle = null) {
  const image = resolvedArticleImage(section);
  if (!image || !image.src) return '';
  const alt = section.imageAlt || `${publicArticle?.headline || section.headline || 'Article'} image`;
  if (isFallbackImagePath(image.src)) {
    return `\n![](${image.src})\n`;
  }
  const attribution = section.imageAttribution || section.sources?.[0]?.title || t.sourceArticle;
  const source = articleImageSource(section);
  return `\n![${alt}](${image.src})\n\n_${t.image} [${attribution}](${source})_\n`;
}

function articleMediaHtml(section, publicArticle = null) {
  const image = resolvedArticleImage(section);
  if (image && image.src) {
    const alt = section.imageAlt || `${publicArticle?.headline || section.headline || 'Article'} image`;
    const fallback = isFallbackImagePath(image.src);
    const imageHtml = `<img class="article-image" src="${escapeHtml(image.src)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async">`;
    if (fallback) {
      return `<figure class="article-media article-media-decoration" aria-hidden="true">
            ${imageHtml}
          </figure>`;
    }
    const imageSource = articleImageSource(section);
    const attribution = section.imageAttribution || section.sources?.[0]?.title || t.sourceArticle;
    return `<figure class="article-media">
            ${imageHtml}
            <figcaption class="article-image-caption">${t.image} <a href="${escapeHtml(imageSource)}">${escapeHtml(attribution)}</a></figcaption>
          </figure>`;
  }

  return '';
}

function issueCameraAnchorCount(issue) {
  const parsed = Number(issue?.camera_anchor_count);
  return Number.isFinite(parsed) ? parsed : null;
}

function articlePerspectiveLabel(issue, section) {
  return t.perspective;
}

function articlePerspectiveHeading(issue, section) {
  return `${articlePerspectiveLabel(issue, section)}${t.perspectiveSuffix}`;
}

// HTML 페이지 전용 관점 박스 라벨(mockup). markdown 산출물은 articlePerspectiveHeading 을 유지해
// 재렌더 시 newsletter.md 가 변하지 않는다.
function articlePerspectiveHeadingHtml() {
  return t.perspectiveHtml;
}

// mockup 카테고리 눈썹 라벨: relevance bucket -> 표시 라벨.
// bucket 은 sectionRelevanceBucket 이 8개 필드 변형에서 해석한다. article_type 은
// 예전 아티팩트가 bucket 값을 article_type 에 실었던 경우를 위한 보조 키다.
function articleCategoryLabel(section = {}) {
  return displayCategoryLabel(section, { locale });
}

// relevance bucket -> archive/home 카드 topic 태그. archive 필터 TOPICS(Camera HAL / Android /
// Driver / Image Processing / AI / SoC Platform / C++) 값에 맞춘다. 각 리스트의 첫 항목이 그 bucket 의
// primary topic 이고, lead 기사(첫 section)의 primary 가 카드 kicker(tags[0]) 가 된다.
// generic_tech_watchlist 는 topic 이 아니라 편집 상태 마커라 비워 둔다.
// android bucket 의 SoC Platform 과 cpp_ai_tooling_fallback bucket 의 C++/AI 는 bucket 하나로
// 정해지지 않아 articleTopicTags 가 기사 자신의 필드로 가른다.
function issueTags(issue) {
  const tags = ensureArray(issue.tags).length > 0 ? issue.tags : ['Camera HAL', 'Android'];
  if (issue?.publication_mode !== PUBLICATION_MODES.FALLBACK_PUBLIC && issue?.fallback_only !== true) return tags;
  const cameraAnchorCount = issueCameraAnchorCount(issue);
  const cleaned = tags
    .map(String)
    .filter(Boolean)
    .filter(tag => !(cameraAnchorCount === 0 && String(tag).trim().toLowerCase() === 'camera hal'));
  return [...new Set([...FALLBACK_TAGS, ...cleaned])];
}

function reviewPublicationNoticeLines() {
  return [
    t.reviewNotice,
    t.reviewBoundary
  ];
}

function publicationNoticeLines(issue) {
  if (archive?.noticeLines) return archive.noticeLines;
  const fallbackNotice = issue?.publication_mode === PUBLICATION_MODES.FALLBACK_PUBLIC || issue?.fallback_only === true;
  if (fallbackNotice) {
    if (locale === 'ko' && Array.isArray(issue.publication_notice) && issue.publication_notice.length > 0) {
      return issue.publication_notice.map(String).filter(Boolean);
    }
    return locale === 'ko' ? fallbackEditionNoticeLines() : t.fallbackNotice;
  }
  if (issue?.review_publication_ready === true || issue?.publication_mode === PUBLICATION_MODES.REVIEW_ONLY) {
    return reviewPublicationNoticeLines();
  }
  return [];
}

function publicationNoticeMarkdown(issue) {
  const lines = publicationNoticeLines(issue);
  if (lines.length === 0) return '';
  return `\n${lines.map(line => `> ${line}`).join('\n')}\n`;
}

function publicationNoticeHtml(issue) {
  const lines = publicationNoticeLines(issue);
  if (lines.length === 0) return '';
  return `<div class="publication-notice" role="note">
          ${lines.map(line => `<p>${escapeHtml(line)}</p>`).join('\n          ')}
        </div>`;
}

function tagsHtml(tags) {
  return ensureArray(tags).map(tag => `<span class="tag">${escapeHtml(tag)}</span>`).join('');
}

function normalizedLabel(value) {
  return String(value || '').trim().toLowerCase();
}

function articleTagsHtml(section, headingCategory) {
  const tags = ensureArray(section.tags)
    .filter(tag => normalizedLabel(tag) !== normalizedLabel(headingCategory));
  if (tags.length === 0) return '';
  return `<div class="article-tags">${tagsHtml(tags)}</div>`;
}

function issueDisplayDate(issue = {}) {
  const explicitDate = String(issue.date || '').trim();
  if (explicitDate) return explicitDate;
  const titleDate = String(issue.title || '').match(/\d{4}-\d{2}-\d{2}/);
  return titleDate ? titleDate[0] : '';
}

// Weekly pages list the week's article titles under the issue title, so the section is "이번 주 기사".
function briefingHeading(issue = {}) {
  return issue.weekly_key ? highlightsHeading : t.briefing;
}

// HTML 페이지 전용 브리핑 박스 타이틀(mockup "이번 호 기사"). markdown 은 briefingHeading 유지.
function briefingHeadingHtml(issue = {}) {
  return briefingHeading(issue);
}

// coverage 필드 3개(coverage_week_key/coverage_start_date/coverage_end_date, optional)가 모두
// 유효할 때만 coverage 표시를 쓴다. issueWeekLabel과 issueKickerText가 이 판정을 각자 따로 하면
// 하나만 채워진 경우(예: week_key만 있고 날짜가 없음) 라벨은 대상 주, range는 발행 주를 가리키는
// 화면 불일치가 생긴다 — 한 함수로 모아 라벨·range가 항상 같은 소스(coverage 전체 또는 발행 주
// 전체)를 쓰게 한다.
//
// coverage_mode는 discriminated union이다(리뷰 fix 3). legacy_rolling은 실제 ISO 주가 아닌
// rolling 조회 범위일 뿐이라 주 라벨을 붙일 근거가 없다 — key: null로 돌려주고 날짜만 채운다.
// 호출부(issueWeekLabel)가 key가 없으면 발행 주(weekly_key)로 폴백하고, 날짜(issueKickerText)는
// 그대로 rolling 범위를 쓴다.
function issueCoverageDisplay(issue = {}) {
  const key = String(issue.coverage_week_key || '').trim();
  const start = String(issue.coverage_start_date || '').trim();
  const end = String(issue.coverage_end_date || '').trim();
  const datesValid = /^\d{4}-\d{2}-\d{2}$/.test(start) && /^\d{4}-\d{2}-\d{2}$/.test(end);
  if (issue.coverage_mode === 'legacy_rolling') {
    return datesValid ? { key: null, start, end } : null;
  }
  const keyValid = /^\d{4}-W\d{2}$/.test(key);
  return (keyValid && datesValid) ? { key, start, end } : null;
}

// 표시 계약 v2: 이슈 페이지(HTML)도 발행 identity(weekly_key)와 대상 identity(coverage)를 항상
// 함께 보여준다. 세 variant는 카드(articles/assets/js/newsletter-archive.js entryCoverageVariant)와
// 같은 판정을 쓴다 — 판정 기준이 갈리면 카드와 이슈 페이지가 서로 다른 표시를 보여준다.
//
// - iso_week: coverage 3필드가 모두 유효. 제목/kicker는 issueCoverageDisplay(위)가 이미 대상
//   주로 바꿔치기하므로 여기서는 "발행 WNN" 보조 배지만 추가한다.
// - legacy_rolling: 실제 ISO 주가 아닌 rolling 조회 범위라 대상엔 날짜만 있다. kicker에 "대상"
//   접두를 붙인다(제목은 이미 issueCoverageDisplay가 rolling range로 바꿔치기했으므로 그대로 둔다).
// - unverified: coverage_mode가 명시적으로 unverified이거나, weekly_key가 있는데 coverage 필드가
//   통째로 없다. 이 경우 issueCoverageDisplay는 null을 돌려주고 kicker/제목은 발행 주의 실제
//   달력 날짜로 폴백하는데, 그 날짜를 "대상 기간"인 것처럼 보여주면 모르는 기간을 아는 것처럼
//   꾸미는 셈이다 — 그래서 이 variant에서만 별도로 "대상 기간 미확인"으로 바꿔 보여준다.
//
// coverage 필드가 부분적으로만 있는 경우와 daily-era issue(weekly_key가 아예 없음)는 이
// discriminated union 밖이다 — 기존 폴백(발행 주 표시 그대로)을 그대로 둔다.
function issueCoverageVariant(issue = {}) {
  const mode = issue.coverage_mode;
  const key = String(issue.coverage_week_key || '').trim();
  const start = String(issue.coverage_start_date || '').trim();
  const end = String(issue.coverage_end_date || '').trim();
  const datesValid = /^\d{4}-\d{2}-\d{2}$/.test(start) && /^\d{4}-\d{2}-\d{2}$/.test(end);
  const keyValid = /^\d{4}-W\d{2}$/.test(key);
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
  if (!hasAnyCoverageField && String(issue.weekly_key || '').trim()) {
    return { variant: 'unverified' };
  }
  return null;
}

// iso_week variant에서만 "발행 WNN" 배지를 보여준다 — legacy_rolling/unverified는 제목이나
// kicker가 이미 발행 주 기준으로 남아 있어서 별도 배지가 발행 identity를 중복 표시할 뿐이다.
function issuePublishedWeekBadgeText(issue = {}) {
  const variant = issueCoverageVariant(issue);
  if (!variant || variant.variant !== 'iso_week') return '';
  const weeklyKey = String(issue.weekly_key || '').trim();
  return /^\d{4}-W\d{2}$/.test(weeklyKey) ? `${t.published}${weeklyKey.slice(5)}` : '';
}

// Weekly issues are labeled by ISO week ("2026-W22" -> "2026 W22"); daily issues fall back to date.
// coverage(대상 주)가 유효하면 그것을 우선 쓴다 — 발행 identity(weekly_key)는 그대로 두고 표시만
// 대상 주로 바꾼다. 없으면(과거호·전환 전, 또는 legacy_rolling이라 key가 없으면) 기존 weekly_key
// 표시를 그대로 유지한다.
function issueWeekLabel(issue = {}) {
  const coverage = issueCoverageDisplay(issue);
  const key = (coverage && coverage.key) || String(issue.weekly_key || '').trim();
  return /^\d{4}-W\d{2}$/.test(key) ? key.replace('-W', ' W') : '';
}

// Weekly issue hero kicker shows the week's date range in the mockup format ("2026.05.25 – 05.31").
// 연말처럼 주가 연도를 걸치면 끝 날짜의 연도를 생략하지 않는다.
// coverage(대상 주)가 유효하면 그것으로 range를 만든다 — issueWeekLabel과 같은 판정을 쓴다.
//
// 표시 계약 v2: unverified variant는 발행 주의 실제 날짜를 대상 기간인 것처럼 보여주지 않고
// "대상 기간 미확인"으로 바꾼다. legacy_rolling은 실제 ISO 주가 아닌 rolling 범위임을 밝히려고
// "대상 " 접두를 붙인다. iso_week는 기존 표시(접두 없는 range) 그대로다 — 카드와 달리 이슈
// 페이지는 h1 옆 "발행 WNN" 배지가 따로 발행 identity를 맡는다.
function issueKickerText(issue = {}) {
  const dot = value => String(value).replace(/-/g, '.');
  const variant = issueCoverageVariant(issue);
  if (variant && variant.variant === 'unverified') {
    return t.unknownCoverage;
  }
  const coverage = issueCoverageDisplay(issue);
  const start = coverage ? coverage.start : String(issue.week_start_date || '').trim();
  const end = coverage ? coverage.end : String(issue.week_end_date || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(start) && /^\d{4}-\d{2}-\d{2}$/.test(end)) {
    const sameYear = start.slice(0, 4) === end.slice(0, 4);
    const range = `${dot(start)} – ${sameYear ? dot(end).slice(5) : dot(end)}`;
    const prefix = (variant && variant.variant === 'legacy_rolling') ? t.coverage : '';
    return `${prefix}${range}`;
  }
  return `${archive?.daily ? t.newsletter + ' ' : t.weeklyNewsletter}${issue.date || ''}`.trim();
}

// 표시 계약 v2: iso_week variant만 "(발행 WNN)" 접미를 붙인다 — 브라우저 탭 제목/공유 카드에서도
// 대상 주(제목의 주 라벨)와 발행 주가 다르다는 것을 알 수 있게 한다. 그 외 variant는 기존 그대로다.
function issuePageTitle(issue = {}) {
  const weekLabel = issueWeekLabel(issue);
  if (weekLabel) {
    const badge = issuePublishedWeekBadgeText(issue);
    return `${weekLabel} Camera SW Newsletter${badge ? ` (${badge})` : ''}`;
  }
  const date = issueDisplayDate(issue);
  return date ? `Camera SW Newsletter - ${date}` : 'Camera SW Newsletter';
}

// 표시 계약 v2: unverified variant는 h1 자체에 "(대상 기간 미확인)"을 덧붙인다. iso_week/
// legacy_rolling은 h1 문구를 바꾸지 않는다(둘 다 issueWeekLabel이 이미 옳은 주 라벨을 고른다).
function issueTitleHtml(issue = {}) {
  const weekLabel = issueWeekLabel(issue);
  if (weekLabel) {
    const variant = issueCoverageVariant(issue);
    const suffix = (variant && variant.variant === 'unverified') ? ` (${t.unknownCoverage})` : '';
    return `<span>${escapeHtml(weekLabel + suffix)}</span>`;
  }
  const date = issueDisplayDate(issue);
  return `<span>Camera SW</span><span>Newsletter${date ? ` - ${escapeHtml(date)}` : ''}</span>`;
}

function homepageHeaderHtml(rootPath = '') {
  const navPath = `${rootPath}${locale === 'ko' ? '' : `${locale}/`}`;
  return `<header class="site-header homepage-site-header">
    <div class="homepage-nav content-wrap">
      <a class="site-brand homepage-brand" href="${escapeHtml(navPath)}index.html" aria-label="Camera SW Newsroom">
        <img class="brand-logo" src="${escapeHtml(rootPath)}assets/images/brand/HALley-logo.png" alt="" width="30" height="30">
        <span class="brand-name">Camera SW <span class="brand-subtitle">Newsroom</span></span>
      </a>
      <div class="nav-links homepage-nav-links" aria-label="Primary navigation">
        <a href="${escapeHtml(navPath)}index.html">${t.home}</a>
        <a href="${escapeHtml(navPath)}archive.html">${t.archive}</a>
        <a href="https://github.com/TTolsun/camera-hal-sw-newsletter">GitHub</a>
      </div>
    </div>
  </header>`;
}

function siteFooterHtml(rootPath = '') {
  const root = escapeHtml(rootPath);
  const nav = `${root}${locale === 'ko' ? '' : `${locale}/`}`;
  return `<footer class="site-footer">
    <div class="content-wrap footer-inner">
      <div class="footer-cols">
        <div class="footer-col">
          <span class="footer-col-title">${t.newsletter}</span>
          <a class="footer-link" href="${nav}index.html">${t.home}</a>
          <a class="footer-link" href="${nav}archive.html">${t.archive}</a>
        </div>
        <div class="footer-col">
          <span class="footer-col-title">${t.topics}</span>
          <span class="footer-note">Camera HAL · Android</span>
          <span class="footer-note">Driver · Image Processing</span>
          <span class="footer-note">AI · SoC Platform · C++</span>
        </div>
        <div class="footer-col">
          <span class="footer-col-title">${t.resources}</span>
          <a class="footer-link" href="${root}learning/ai-engineering/index.html">AI Engineering Lab</a>
          <a class="footer-link" href="https://github.com/TTolsun/camera-hal-sw-newsletter">GitHub</a>
          <span class="footer-note">${t.rss}</span>
          <span class="footer-note">${t.policy}</span>
        </div>
      </div>
      <div class="footer-legal"><small>${t.legal}</small></div>
    </div>
  </footer>`;
}

function catchUpWeeksLabel(section) {
  const days = Number(section.catch_up_age_days);
  if (!Number.isFinite(days)) return '';
  const weeks = Math.max(1, Math.round(days / 7));
  const label = (weeks === 1 && t.weekAgo) || t.weeksAgo;
  return ` (${label.replace('{n}', weeks)})`;
}

// 주간호의 기사 순서는 buildWeeklyNewsletterPage가 발행 시점에 정해 issue.json에 남긴다. 여기서
// 다시 정렬하면 그 뒤 바뀐 우선순위 규칙으로 과거 호의 순서가 바뀐다(2026-W19~W28 중 8개 호에서
// 실측). 발행 시점에는 같은 규칙으로 이미 정렬된 입력이라 새 호의 출력은 달라지지 않는다.
function normalizedSections(issue) {
  return orderedArticleSections(issue, { archive }).map(({ section, category, anchorId, articleNumber }) => {
    const isCatchUp = section.coverage_type === 'catch_up';
    const badge = isCatchUp ? catchUpWeeksLabel(section) : '';
    return {
      heading: archivedArticle(section, issue)?.markdownHeading || `## ${articleNumber + 1}. ${category}${badge}`,
      htmlHeading: `${articleNumber + 1}. ${category}${badge}`,
      headingCategory: category,
      anchorId,
      articleNumber,
      isCatchUp,
      section
    };
  });
}

const CATCH_UP_DIVIDER_HEADING = t.catchUp;

function sectionsMarkdownWithCatchUpDivider(issue, brief) {
  let dividerEmitted = false;
  return normalizedSections(issue)
    .map(({ heading, section, isCatchUp, anchorId }) => {
      let prefix = '';
      if (isCatchUp && !dividerEmitted) {
        prefix = `## ${CATCH_UP_DIVIDER_HEADING}\n\n`;
        dividerEmitted = true;
      }
      return prefix + `<a id="${anchorId}"></a>\n\n` + publicArticleMarkdown(issue, heading, section, brief);
    })
    .join('\n---\n\n');
}

function sectionsHtmlWithCatchUpDivider(issue, brief) {
  let dividerEmitted = false;
  const rows = normalizedSections(issue);
  return rows
    .map(({ htmlHeading, headingCategory, anchorId, articleNumber, section, isCatchUp }, index) => {
      let prefix = '';
      if (isCatchUp && !dividerEmitted) {
        prefix = `      <h2 class="catch-up-divider">${escapeHtml(CATCH_UP_DIVIDER_HEADING)}</h2>\n`;
        dividerEmitted = true;
      }
      return prefix + publicArticleHtml(issue, htmlHeading, headingCategory, anchorId, articleNumber, section, rows[index - 1], rows[index + 1], brief);
    })
    .join('\n\n');
}

function markdownTableCell(value) {
  return String(value ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\|/g, '\\|') || 'none';
}

function normalizeParagraphForDeduplication(value) {
  return String(value || '')
    .replace(/\[[^\]]+\]\([^)]+\)/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function duplicatesPerspectiveParagraph(paragraph, perspective) {
  const normalizedParagraph = normalizeParagraphForDeduplication(paragraph);
  const normalizedPerspective = normalizeParagraphForDeduplication(perspective);
  if (!normalizedParagraph || !normalizedPerspective) return false;
  if (normalizedParagraph === normalizedPerspective) return true;
  if (Math.min(normalizedParagraph.length, normalizedPerspective.length) < 120) return false;
  return normalizedParagraph.includes(normalizedPerspective) || normalizedPerspective.includes(normalizedParagraph);
}

function bodyParagraphsForRender(publicArticle) {
  const perspective = publicArticle?.camera_hal_takeaway || '';
  return ensureArray(publicArticle?.body_paragraphs)
    .filter(paragraph => !duplicatesPerspectiveParagraph(paragraph, perspective));
}

function uniquePublicParagraphs(values, existingValues = []) {
  const seen = new Set(ensureArray(existingValues)
    .map(normalizeParagraphForDeduplication)
    .filter(Boolean));
  const output = [];
  for (const value of ensureArray(values)) {
    const text = String(value || '').trim();
    if (!text) continue;
    const normalized = normalizeParagraphForDeduplication(text);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    output.push(text);
  }
  return output;
}

function storyBodyParagraphsForRender(publicArticle) {
  return uniquePublicParagraphs(
    bodyParagraphsForRender(publicArticle),
    [publicArticle?.lead, publicArticle?.camera_hal_takeaway]
  );
}

// v1 story 기사 판정이다. 생산자가 찍는 버전이 아니라 v1 상수로 비교한다 — 생산자 버전을
// 쓰면 producer flip 한 번에 이 술어가 v2를 가리키게 되고, body_paragraphs를 들고 있는
// 과거 기사가 story 기사가 아닌 것으로 읽혀 v1 렌더가 통째로 바뀐다.
function isStoryArticle(publicArticle = {}) {
  return Number(publicArticle.story_contract_version) === DEFAULT_STORY_CONTRACT_VERSION &&
    publicArticle.editorial_story &&
    typeof publicArticle.editorial_story === 'object';
}

// 렌더 분기는 **계약 마커가 선언한 버전**으로 정한다. 정규화된 필드의 유무로 정하면
// "버전은 v2인데 본문이 비었다"가 조용히 v1 경로로 흘러 본문 0문단 기사가 발행된다 —
// 이 모듈이 막으려는 무음 다운렌더와 같은 부류다.
//
// 미지원 버전과 빈 본문은 둘 다 render 진입에서 throw한다. 정상 경로는 validation이
// 먼저 차단하는 것이고 이 throw는 최후 방어선이다. 판정은 새로 만들지 않고 계약 모듈의
// 마커 판정(storyContractMarkers)과 버전 술어(usesBodyMarkdown)를 그대로 쓴다.
//
// **이 방어선의 범위**: 마커가 한 버전을 가리키거나(정상) 지원 밖 값일 때(throw)를 덮는다.
// 마커 2개가 서로 다른 버전을 가리키는 조합은 계약 모듈이 unsupported가 아니라 mismatch로
// 분류하고, 여기서는 폴백 버전(v1)으로 내려간다 — 그 상태는 상류 validateEditor가
// story_contract_version_mismatch로 이미 차단한다. mismatch까지 render에서 throw로 올리면
// 마커가 부분적인 **과거 발행분 재렌더**(syncWeeklyArticleImages)가 깨지므로 넓히지 않는다.
function unsupportedContractDetail(item) {
  // family mismatch 항목에는 value가 없고 선언된 세 버전이 각각 실려 온다. value만 읽으면
  // 발행이 막힌 이유가 `(story_contract_version=undefined)`로 지워진다.
  if (item.value !== undefined) return `${item.type}(${item.key}=${item.value})`;
  const declared = ['public_contract_version', 'generation_contract_version', 'story_contract_version']
    .filter(key => item[key] !== undefined)
    .map(key => `${key}=${item[key]}`)
    .join(' ');
  return `${item.type}(${declared || item.key})`;
}

function storyContractRenderVersion(issue, section) {
  const markers = storyContractMarkers(issue, section);
  if (markers.hasUnsupportedMarker) {
    const detail = markers.unsupported.map(unsupportedContractDetail).join(', ');
    throw new Error(`newsletter-renderer: refusing to render an unsupported story contract — ${detail}`);
  }
  return markers.version;
}

function assertRenderableBody(publicArticle, storyContractVersion) {
  if (!usesBodyMarkdown(storyContractVersion)) return;
  const body = publicArticle.body_markdown;
  if (typeof body === 'string' && body.trim() !== '') return;
  throw new Error('newsletter-renderer: refusing to render a story contract '
    + `v${storyContractVersion} article with an empty body_markdown (headline=${publicArticle.headline || 'unknown'})`);
}

function guideHtml(block) {
  if (!block.valid) throw new Error('Invalid reader guide: ' + block.type);
  if (block.type === 'checklist') {
    return '<ul class="reader-checks">' + block.rows.map(([text]) => '<li>' + escapeHtml(text) + '</li>').join('') + '</ul>';
  }
  const [header, ...rows] = block.rows;
  return '<table class="reader-comparison"><thead><tr>' +
    header.map(cell => '<th scope="col">' + escapeHtml(cell) + '</th>').join('') +
    '</tr></thead><tbody>' + rows.map(row => '<tr>' +
      row.map(cell => '<td>' + escapeHtml(cell) + '</td>').join('') + '</tr>').join('') +
    '</tbody></table>';
}

function guideMarkdown(block) {
  if (!block.valid) throw new Error('Invalid reader guide: ' + block.type);
  if (block.type === 'checklist') return block.rows.map(([text]) => '- ' + text).join('\n');
  const [header, ...rows] = block.rows;
  return [header, header.map(() => '---'), ...rows]
    .map(row => '| ' + row.map(cell => markdownTableCell(cell)).join(' | ') + ' |').join('\n');
}

function storyV2BodyHtml(publicArticle) {
  return guideBlocks(parseBodyBlocks(publicArticle.body_markdown)).map(block => {
    if (block.rows) return '        ' + guideHtml(block);
    if (block.type === 'subheading') return `        <h3 class="article-subheading">${escapeHtml(block.text)}</h3>`;
    return '        ' + paragraphHtml(block.text);
  }).join('\n');
}

function articleSectionContractRows(issue, qualityReport = null) {
  return buildArticleSectionContractRows(ensureArray(issue?.sections), {
    articleResults: ensureArray(qualityReport?.article_results)
  });
}

function articleSectionContractMarkdown(issue, qualityReport = null) {
  const rows = articleSectionContractRows(issue, qualityReport);
  if (rows.length === 0) return '- none';
  return [
    '| # | Article | 5-section | Fact boundary | HAL impact axis | Actionability | Limitations |',
    '| ---: | --- | --- | --- | --- | --- | --- |',
    ...rows.map(row => `| ${articleSectionContractRowValues(row).map(markdownTableCell).join(' | ')} |`)
  ].join('\n');
}

// 기사 markdown 셸은 하나뿐이다. 버전별로 다른 것은 본문 식과 출처 서브타이틀 유무이고,
// 셸을 복제하면 v1 바이트 불변을 사람이 눈으로 맞춰야 한다(해시 잠금이 그것을 검사한다).
function articleBodyMarkdown(publicArticle, storyContractVersion) {
  if (usesBodyMarkdown(storyContractVersion)) {
    const blocks = guideBlocks(parseBodyBlocks(publicArticle.body_markdown));
    if (blocks.some(block => block.rows)) {
      return blocks.map(block => block.rows ? guideMarkdown(block) :
        (block.type === 'subheading' ? '### ' : '') + block.text).join('\n\n');
    }
    return publicArticle.body_markdown;
  }
  const paragraphs = isStoryArticle(publicArticle)
    ? storyBodyParagraphsForRender(publicArticle)
    : bodyParagraphsForRender(publicArticle);
  return paragraphs.join('\n\n');
}

// Only the explicit archive adapter supplies these recovered public blocks. No story version is
// inferred or stamped on historical data. Unknown markup is rejected by the recovery boundary.
function archivedArticle(section, issue) {
  return archive?.articles?.[ensureArray(issue.sections).indexOf(section)];
}

function archivedBlocksMarkdown(blocks) {
  return blocks.map((block, index) => `${index ? block.origin === 'published-markdown' && block.type === 'bullet' && blocks[index - 1].type === 'bullet' ? '\n' : '\n\n' : ''}${block.type === 'subheading' ? '### ' : block.type === 'bullet' ? '- ' : ''}${block.text}`).join('');
}

function archivedInlineHtml(text) {
  return String(text).split(/(`[^`\n]+`)/g).map(part => /^`[^`\n]+`$/.test(part)
    ? `<code>${escapeHtml(part.slice(1, -1))}</code>` : escapeHtml(part)).join('');
}

function publicArticleMarkdown(issue, heading, section, brief) {
  const storyContractVersion = storyContractRenderVersion(issue, section);
  const publicArticle = publicArticleForSection(section, { issue });
  assertRenderableBody(publicArticle, storyContractVersion);
  const recovered = archivedArticle(section, issue);
  const perspectiveHeading = articlePerspectiveHeading(issue, section);
  const layer = !archive && cameraLayerLabel(section, locale);
  const subtitle = [layer, recovered?.subtitle || publicArticle.source_subtitle].filter(Boolean).join(' · ');
  const sourceSubtitle = subtitle
    ? `_${subtitle}_\n\n`
    : '';
  const [lead, meaning] = summaryProse(publicArticle.headline, publicArticle.lead, publicArticle.camera_hal_takeaway);
  const takeaway = meaning
    ? `### ${recovered?.perspectiveHeading || perspectiveHeading}\n\n${meaning}\n\n`
    : '';
  return `${heading}

${sourceSubtitle}${lead}

${takeaway}${articleImageMarkdown(section, publicArticle)}

${recovered ? archivedBlocksMarkdown(recovered.blocks) : articleBodyMarkdown(publicArticle, storyContractVersion)}

${articleBackLink(brief) ? `[${articleBackLink(brief).label}](#${articleBackLink(brief).href})

` : ''}**${t.source}**

${sourceListMarkdown(publicArticle.source_links, archive?.sourceLists?.articles?.[ensureArray(issue.sections).indexOf(section)])}
`;
}

// CONTEXT 모드 표시는 라벨이지 문장이 아니다(#856).
//
// publish_mode 는 compositionSummary 카운트만 보고 정해지는 파이프라인 내부 판정이라, 그 값이
// 그 기간에 실제로 무슨 일이 있었는지를 보증하지 못한다. 예전에는 이 자리에서 "이번 기간 카메라
// 코어 직접 변경은 없었습니다" 라는 기간-수준 사실 주장을 인쇄했고, 2026-W26 은 V4L2 이미지 센서
// 드라이버 기사(정확히 카메라 코어 변경) 바로 위에 그 문장을 실었다. LLM 이 쓴 적도 팩트체커가
// 검증한 적도 없는 문장이었다.
//
// 그래서 코드가 직접 쓰는 문자열은 참/거짓을 가릴 수 있는 명제가 아니라, 그 호를 어떤 관점으로
// 읽는지만 알리는 관점 라벨로 제한한다. 사실 주장은 LLM 이 쓰고 팩트체커가 검증하는 본문 몫이다.
const CONTEXT_LENS_LABEL = t.context;
const WATCH_POINTS_HEADING = t.watch;

function hasWatchPoints(issue) {
  return Array.isArray(issue?.watch_points) && issue.watch_points.length > 0;
}

function isContextPublishMode(issue) {
  return issue?.publish_mode === 'CONTEXT';
}

function contextLensLabelMarkdown(issue) {
  if (!isContextPublishMode(issue)) return '';
  return `\n**${CONTEXT_LENS_LABEL}**\n`;
}

function watchPointsMarkdown(issue) {
  if (!hasWatchPoints(issue)) return '';
  return `## ${WATCH_POINTS_HEADING}

${bulletsMarkdown(issue.watch_points)}

`;
}

function contextLensLabelHtml(issue) {
  if (!isContextPublishMode(issue)) return '';
  return `\n      <section class="section issue-context-lens-label" role="note">
        <p class="issue-context-lens-label-text">${escapeHtml(CONTEXT_LENS_LABEL)}</p>
      </section>\n`;
}

function watchPointsHtml(issue) {
  if (!hasWatchPoints(issue)) return '';
  return `\n      <section class="section issue-watch-points" aria-labelledby="issue-watch-points-title">
        <div class="card issue-watch-points-card">
          <div class="issue-section-heading">
            <h2 id="issue-watch-points-title">${escapeHtml(WATCH_POINTS_HEADING)}</h2>
          </div>
          <ul>${bulletsHtml(issue.watch_points)}</ul>
        </div>
      </section>\n`;
}

// 기기 우회 표(#1387). 표의 값은 issue.device_workarounds(장부에서 결정론적으로 고른 데이터)에서만 나오고,
// 문장은 locale 고정 문구에 숫자와 이름만 채운다. 블록이 없거나 모양이 어긋나면 아무것도 그리지 않는다.
function fillTemplate(template, values) {
  return template.replace(/\{(\w+)\}/g, (match, key) => (Object.hasOwn(values, key) ? String(values[key]) : match));
}

function monthDay(date) {
  return String(date).slice(5).replace('-', '.');
}

function deviceWorkaroundClassText(quirk) {
  const change = t.deviceWorkaroundsChange[quirk.change];
  return change ? `${quirk.name} (${change})` : quirk.name;
}

function deviceWorkaroundsSummary(block) {
  if (!block.recent) return '';
  const recent = block.recent;
  const repeated = ensureArray(recent.repeated_quirk_classes);
  const repeatedText = repeated.length
    ? fillTemplate(t.deviceWorkaroundsRepeated, { list: repeated.map(item => fillTemplate(t.deviceWorkaroundsRepeatedItem, item)).join(', ') })
    : t.deviceWorkaroundsNoRepeat;
  return `${fillTemplate(t.deviceWorkaroundsRecent, { weeks: recent.weeks, start: monthDay(recent.start_date), end: monthDay(recent.end_date), count: recent.change_count })} ${repeatedText}`;
}

function deviceWorkaroundsMarkdown(issue) {
  const block = renderableDeviceWorkarounds(issue);
  if (!block) return '';
  const rows = block.rows.map(row => `| ${[
    markdownTableCell(row.devices.join(', ')),
    markdownTableCell(row.quirk_classes.map(deviceWorkaroundClassText).join(', ')),
    `[${markdownTableCell(escapeMarkdownLinkText(row.subject))}](<${row.url}>)`,
    markdownTableCell(row.submitted_date)
  ].join(' | ')} |`);
  const summary = deviceWorkaroundsSummary(block);
  return `## ${t.deviceWorkarounds}

${t.deviceWorkaroundsIntro}

| ${t.deviceWorkaroundsColumns.join(' | ')} |
| --- | --- | --- | --- |
${rows.join('\n')}

${summary ? `${summary}\n\n` : ''}${t.deviceWorkaroundsScope}

`;
}

function deviceWorkaroundsHtml(issue) {
  const block = renderableDeviceWorkarounds(issue);
  if (!block) return '';
  const rows = block.rows.map(row => `<tr><td>${escapeHtml(row.devices.join(', '))}</td><td>${escapeHtml(row.quirk_classes.map(deviceWorkaroundClassText).join(', '))}</td><td><a href="${escapeHtml(row.url)}">${escapeHtml(row.subject)}</a></td><td>${escapeHtml(row.submitted_date)}</td></tr>`).join('');
  const summary = deviceWorkaroundsSummary(block);
  return `\n      <section class="section issue-device-workarounds" aria-labelledby="issue-device-workarounds-title">
        <h2 id="issue-device-workarounds-title">${escapeHtml(t.deviceWorkarounds)}</h2>
        <p>${escapeHtml(t.deviceWorkaroundsIntro)}</p>
        <div class="device-workarounds-table-wrap" tabindex="0" role="region" aria-labelledby="issue-device-workarounds-title">
          <table class="device-workarounds-table">
            <thead><tr>${t.deviceWorkaroundsColumns.map(column => `<th scope="col">${escapeHtml(column)}</th>`).join('')}</tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
${summary ? `        <p>${escapeHtml(summary)}</p>\n` : ''}        <p class="device-workarounds-scope">${escapeHtml(t.deviceWorkaroundsScope)}</p>
      </section>\n`;
}

const REFERENCE_ARTICLES_HEADING = t.reading;

function escapeMarkdownLinkText(value) {
  return String(value).replace(/[[\]]/g, '\\$&');
}

function referenceArticleGroups(articles) {
  const groups = [];
  let chromeos;
  for (const article of articles) {
    if (/^https:\/\/chromium-review\.googlesource\.com\/c\/chromiumos\/platform2\//.test(article.url)) {
      if (!chromeos) {
        chromeos = [];
        groups.push(chromeos);
      }
      chromeos.push(article);
    } else {
      groups.push([article]);
    }
  }
  return groups;
}

// 공식 주소와 태그의 브랜치가 일치하는 빌드만 참고란에서 비교한다. 원문 링크와 메모는 남긴다.
function buildReferences(articles) {
  const builds = [];
  for (const item of articles) {
    const match = /^Android GKI (android\d+-\d+\.\d+) - (\1-\d{4}-\d{2}_r\d+) - GKI (\d+\.\d+\.\d+)$/.exec(item.title);
    if (!match || !/^\d{4}-\d\d-\d\d$/.test(item.published_date)) continue;
    const [, branch, tag, version] = match;
    const url = 'https://source.android.com/docs/core/architecture/kernel/gki-' + branch.replace('.', '_') + '-release-builds';
    if (String(item.url).split('#')[0] !== url || !version.startsWith(branch.split('-')[1] + '.')) continue;
    builds.push({ item, tag, version });
  }
  if (builds.length < 2) return { articles, html: '', markdown: '' };
  const heading = t.gkiReleases;
  const header = t.gkiColumns;
  const notes = [...new Set(builds.map(({ item }) => item.note).filter(Boolean))];
  const rows = builds.map(({ item, tag, version }) => [item.published_date, tag, version]);
  const table = { type: 'comparison', rows: [header, ...rows], valid: true };
  const html = '<h3>' + heading + '</h3>' + guideHtml(table) +
    notes.map(note => '<p>' + escapeHtml(note) + '</p>').join('');
  const markdown = ['### ' + heading, guideMarkdown(table), ...notes].join('\n\n') + '\n\n';
  return { articles: articles.map(article => {
    const build = builds.find(({ item }) => item === article);
    return build ? { ...article, title: build.tag, note: t.gkiSource } : article;
  }), html, markdown };
}

function referenceArticlesMarkdown(issue) {
  if (archive?.reading?.length) return archive.reading.map(section => `## ${section.markdownHeading}\n\n${section.markdown}\n\n`).join('');
  const articles = Array.isArray(issue?.reference_articles) ? issue.reference_articles : [];
  if (!articles.length) return '';
  const reading = buildReferences(articles);
  const bullets = referenceArticleGroups(reading.articles)
    .map(group => group.length > 1
      ? `- ${t.chromeosReferences}: ${group.map(article => `[${escapeMarkdownLinkText(article.title)}](<${article.url}>) (${article.published_date})`).join(' · ')}`
      : group.map(article => `- [${escapeMarkdownLinkText(article.title)}](<${article.url}>) — ${article.source} (${article.published_date}) · ${article.note}`).join(''))
    .join('\n');
  return `## ${REFERENCE_ARTICLES_HEADING}

${reading.markdown}${bullets}

`;
}

// HTML 페이지 전용 헤딩(mockup 중점 표기). markdown 은 REFERENCE_ARTICLES_HEADING 유지.
const REFERENCE_ARTICLES_HEADING_HTML = t.readingHtml;

function referenceArticlesHtml(issue) {
  if (archive?.reading?.length) return archive.reading.map(section => `
      <section class="section issue-reference-articles" aria-labelledby="issue-reference-articles-title">
        <h2 id="issue-reference-articles-title">${escapeHtml(section.heading)}</h2>
        <ul class="reference-articles-list">${section.items.map(tokens => `<li>${publishedInlineHtml(tokens)}</li>`).join('')}</ul>
      </section>\n`).join('');
  const articles = Array.isArray(issue?.reference_articles) ? issue.reference_articles : [];
  if (!articles.length) return '';
  const reading = buildReferences(articles);
  const items = referenceArticleGroups(reading.articles)
    .map(group => group.length > 1
      ? `<li>${escapeHtml(t.chromeosReferences)}: ${group.map(article => `<a href="${escapeHtml(article.url)}">${escapeHtml(article.title)}</a> (${escapeHtml(article.published_date)})`).join(' · ')}</li>`
      : group.map(article => `<li><a href="${escapeHtml(article.url)}">${escapeHtml(article.title)}</a><span class="reference-meta">${escapeHtml(article.source)} (${escapeHtml(article.published_date)}) · ${escapeHtml(article.note)}</span></li>`).join(''))
    .join('');
  return `\n      <section class="section issue-reference-articles" aria-labelledby="issue-reference-articles-title">
        <h2 id="issue-reference-articles-title">${escapeHtml(REFERENCE_ARTICLES_HEADING_HTML)}</h2>
        ${reading.html}<ul class="reference-articles-list">${items}</ul>
      </section>\n`;
}

function buildPublicMarkdown(issue) {
  const brief = readerBriefForIssue(issue);
  return `# ${issue.title}

${showsHighlights(brief) ? '' : issue.summary}

${publicationNoticeMarkdown(issue)}

${brief ? readerBriefMarkdown(brief) : ''}

${brief ? '' : `## 1. ${briefingHeading(issue)}\n\n${bulletsMarkdown(issue.briefing)}\n${contentsMarkdown(issue)}`}
${contextLensLabelMarkdown(issue)}
${sectionsMarkdownWithCatchUpDivider(issue, brief)}

${deviceWorkaroundsMarkdown(issue)}${watchPointsMarkdown(issue)}${referenceArticlesMarkdown(issue)}## ${t.references}

${sourceListMarkdown(issue.references, archive?.sourceLists?.references)}
`;
}

// Public lead and takeaway precede media and detailed evidence. No internal QA fields are shown.
function publicArticleHtml(issue, htmlHeading, headingCategory, anchorId, articleNumber, section, previous, next, brief) {
  const storyContractVersion = storyContractRenderVersion(issue, section);
  const publicArticle = publicArticleForSection(section, { issue });
  assertRenderableBody(publicArticle, storyContractVersion);
  const perspectiveHeading = articlePerspectiveHeadingHtml();
  const storyV2 = usesBodyMarkdown(storyContractVersion);
  const recovered = archivedArticle(section, issue);
  const subtitle = recovered?.subtitle || publicArticle.source_subtitle;
  const sourceSubtitle = subtitle
    ? `        <p class="article-source-subtitle">${escapeHtml(subtitle)}</p>`
    : '';
  const displayNumber = String(articleNumber).padStart(2, '0');
  const [lead, meaning] = summaryProse(publicArticle.headline, publicArticle.lead, publicArticle.camera_hal_takeaway);
  const mediaHtml = articleMediaHtml(section, publicArticle)
    .split('\n')
    .map(line => `        ${line.trimStart()}`)
    .join('\n');
  const bodyBlocksHtml = recovered ? recovered.blocks.map(block => block.type === 'subheading'
    ? `        <h3 class="article-subheading">${escapeHtml(block.text)}</h3>` : block.type === 'bullet'
      ? `        <ul><li>${block.origin === 'published-markdown' ? archivedInlineHtml(block.text) : escapeHtml(block.text)}</li></ul>` : `        <p>${block.origin === 'published-markdown' ? archivedInlineHtml(block.text) : escapeHtml(block.text)}</p>`) : storyV2
    ? [storyV2BodyHtml(publicArticle)]
    : (isStoryArticle(publicArticle)
      ? storyBodyParagraphsForRender(publicArticle)
      : bodyParagraphsForRender(publicArticle)
    ).map(paragraph => `        ${paragraphHtml(paragraph)}`);
  const articleBodyBlocks = [
    sourceSubtitle,
    lead ? `        <p class="article-lead">${escapeHtml(lead)}</p>` : '',
    meaning ? `        <div class="article-block camera-hal-takeaway"><strong class="article-block-title">${escapeHtml(perspectiveHeading)}</strong>${paragraphHtml(meaning)}</div>` : '',
    mediaHtml,
    ...bodyBlocksHtml
  ].filter(Boolean).join('\n');
  const articleTypeClass = storyV2 || isStoryArticle(publicArticle) ? ' story-article' : '';
  const articleImageClass = resolvedArticleImage(section) ? 'has-image' : 'has-placeholder-image';
  const articleTags = articleTagsHtml(section, headingCategory);
  const articleTagsBlock = articleTags ? `\n        ${articleTags}` : '';
  // 클래스는 결정론 훅만 붙인다. article_type(LLM 자유 텍스트)을 클래스로 찍으면
  // "Android Camera / Platform API" 처럼 공백·슬래시가 든 값이 class 속성에 그대로 들어간다.
  return `      <section class="section issue-story issue-section article-card${articleTypeClass} ${articleImageClass}" id="${escapeHtml(anchorId)}" tabindex="-1" aria-labelledby="${escapeHtml(anchorId)}-title">
        <div class="issue-story-eyebrow">
          <span class="issue-story-number" aria-label="Article ${escapeHtml(articleNumber)}">${escapeHtml(displayNumber)}</span>
          <span class="issue-story-category">${escapeHtml(articleCategoryLabel(section))}</span>
        </div>
        <h2 id="${escapeHtml(anchorId)}-title" class="article-title">${escapeHtml(publicArticle.headline || htmlHeading)}</h2>${articleTagsBlock}
${articleBodyBlocks}
        <div class="source-list"><strong>${t.source}</strong><ul>${sourceListHtml(publicArticle.source_links, archive?.sourceLists?.articles?.[ensureArray(issue.sections).indexOf(section)])}</ul></div>
${articleNavigationHtml(previous, next, articleBackLink(brief))}      </section>`;
}

function articleNavigationHtml(previous, next, back) {
  // 이동할 곳이 하나도 없으면(단일 기사 호) 빈 nav 랜드마크를 남기지 않습니다.
  if (!previous && !next && !back) return '';
  return `        <nav class="article-navigation" aria-label="${escapeHtml(t.articleNavigation)}">
          ${previous ? `<a href="#${escapeHtml(previous.anchorId)}" aria-label="${escapeHtml(`${t.previousArticle}: ${previous.headingCategory}`)}">← ${t.previousArticle}</a>` : ''}
          ${back ? `<a href="#${back.href}">${back.label}</a>` : ''}
          ${next ? `<a href="#${escapeHtml(next.anchorId)}" aria-label="${escapeHtml(`${t.nextArticle}: ${next.headingCategory}`)}">${t.nextArticle} →</a>` : ''}
        </nav>
`;
}

// Show the coverage week with a separate publication-week badge.
function issueHeroHtml(issue, brief) {
  const publishedWeekBadge = issuePublishedWeekBadgeText(issue);
  const publishedWeekBadgeHtml = publishedWeekBadge
    ? `\n        <p class="issue-publish-badge">${escapeHtml(publishedWeekBadge)}</p>`
    : '';
  return `<header class="article-header issue-hero">
        <a class="issue-back" href="../../index.html">← ${t.newsroom}</a>
        <div class="article-meta issue-hero-meta">
          <span class="issue-kicker">${escapeHtml(issueKickerText(issue))}</span>
        </div>
        <h1 class="issue-title">${issueTitleHtml(issue)}</h1>${publishedWeekBadgeHtml}
        ${showsHighlights(brief) ? '' : `<p class="subtitle">${escapeHtml(issue.summary)}</p>`}
        <div class="tag-row issue-tags">${tagsHtml(issueTags(issue))}</div>
      </header>`;
}

function readerBriefForIssue(issue) {
  if (!issue.weekly_key && !archive) return null;
  // #1276 owns this builder; both body and index consume the same final public projection.
  const { buildReaderBrief } = require('./reader-brief');
  const issueHref = `${locale === 'en' ? 'en/' : ''}newsletters/${issue.weekly_key || issue.date}/index.html`;
  const brief = buildReaderBrief(issue, { locale, issueHref, archive });
  if (brief?.schema_version !== 1 || brief.locale !== locale || typeof brief.intro !== 'string' ||
    !Array.isArray(brief.items) || brief.items.length !== ensureArray(issue.sections).length || brief.items.some(item => !item ||
      !['id', 'href', 'headline', 'lead', 'takeaway'].every(key => typeof item[key] === 'string') ||
      !Array.isArray(item.tags) || item.tags.some(tag => typeof tag !== 'string') ||
      (item.image !== null && (!item.image || typeof item.image.src !== 'string' ||
        typeof item.image.alt !== 'string' || typeof item.image.is_fallback !== 'boolean')) ||
      !item.href.startsWith(`${issueHref}#`))) {
    console.warn('newsletter-renderer: invalid reader_brief; using legacy briefing');
    return null;
  }
  if (archive) return brief;
  return { ...brief, items: brief.items.map((item, index) => ({ ...item, layer: cameraLayerLabel(issue.sections[index], locale) })) };
}

// 보존본의 단일 기사 레이아웃은 유지한다. 새 주간호는 기사 한 건에도 첫 점검을 표시한다.
function showsHighlights(brief) {
  return Boolean(brief) && (!archive || brief.items.length !== 1);
}

// 기사 끝에서 돌아갈 곳입니다. 상자가 없는 단일 기사 호는 돌아갈 곳이 없어 링크를 두지 않습니다.
function articleBackLink(brief) {
  if (!brief) return { href: 'issue-contents', label: t.backToContents };
  return showsHighlights(brief) ? { href: 'issue-briefing', label: highlightsBackLabel } : null;
}

// 과거 호에서 제목과 요약이 완전히 같으면 화면에서만 반복을 생략합니다.
// 공유 projection과 원래 공개 문장은 수정하지 않습니다.
function summaryProse(headline, lead, takeaway) {
  const seen = new Set([String(headline || '').trim()]);
  return [lead, takeaway].map(value => {
    const text = String(value || '');
    if (!text.trim() || seen.has(text.trim())) return '';
    seen.add(text.trim());
    return text;
  });
}

function readerBriefHtml(brief) {
  const headings = !archive && brief.items.length > 1
    ? `<div class="brief-columns" aria-hidden="true"><span>${t.briefScope}</span><span>${t.briefDecision}</span></div>`
    : '';
  return `${headings}<ol class="reader-brief-items">${brief.items.map(item => {
    const [lead, meaning] = summaryProse(item.headline, item.lead, item.takeaway);
    return `<li>
            <a href="#${escapeHtml(item.href.split('#')[1])}">${escapeHtml(item.headline)}</a>${item.layer ? ` <span class="issue-story-category">${escapeHtml(item.layer)}</span>` : ''}
            ${meaning ? `<p class="reader-brief-takeaway">${escapeHtml(meaning)}</p>` : lead ? paragraphHtml(lead) : ''}
          </li>`;
  }).join('')}</ol>${brief.intro ? `<details class="reader-brief-context"><summary>${t.aboutIssue}</summary><p class="reader-brief-intro">${escapeHtml(brief.intro)}</p></details>` : ''}`;
}

function readerBriefMarkdown(brief) {
  const coreHeading = highlightsHeading;
  // 단일 기사 호: Markdown은 기사 번호(## 2.)와 구조 검사가 기대하는 ## 1. 섹션을 남기되 제목 링크만
  // 둔다. 소개 문장은 제목 아래에, 리드·의미 문장은 본문에 한 번씩만 나온다.
  if (!showsHighlights(brief)) {
    return `## 1. ${coreHeading}\n\n` + brief.items.map(item =>
      `- [${escapeMarkdownLinkText(item.headline)}](#${item.href.split('#')[1]})`).join('\n') + '\n';
  }
  return `<a id="issue-briefing"></a>\n\n## 1. ${coreHeading}\n\n${brief.intro}\n\n` + brief.items.map(item => {
    const [lead, meaning] = summaryProse(item.headline, item.lead, item.takeaway);
    return `- [${escapeMarkdownLinkText(item.headline)}](#${item.href.split('#')[1]})${item.layer ? ` · ${item.layer}` : ''}\n${meaning || lead ? `\n  ${meaning || lead}\n` : ''}`;
  }).join('\n');
}

function contentsMarkdown(issue) {
  const rows = normalizedSections(issue);
  if (!rows.length) return '';
  return `<a id="issue-contents"></a>\n\n## ${t.contents}\n\n` + rows.map(row =>
    `- [${escapeMarkdownLinkText(row.headingCategory)}](#${row.anchorId})`
  ).join('\n');
}

function contentsHtml(issue) {
  const rows = normalizedSections(issue);
  if (!rows.length) return '';
  return `<nav class="issue-contents" id="issue-contents" tabindex="-1" aria-labelledby="issue-contents-title">
          <details${issue.weekly_key ? '' : ' open'}>
          <summary id="issue-contents-title">${t.contents}</summary>
          <ol>${rows.map(row => `<li><a href="#${escapeHtml(row.anchorId)}">${escapeHtml(row.headingCategory)}</a></li>`).join('')}</ol>
          </details>
        </nav>`;
}

function issueBriefingHtml(issue, brief) {
  if (brief && !showsHighlights(brief)) return '';
  return `<section class="section issue-briefing"${brief ? ' id="issue-briefing" tabindex="-1"' : ''} aria-labelledby="issue-briefing-title">
        <div class="issue-briefing-card">
          <h2 id="issue-briefing-title">${brief ? highlightsHeading : briefingHeadingHtml(issue)}</h2>
          ${brief ? readerBriefHtml(brief) : `<ul>${bulletsHtml(issue.briefing)}</ul>`}
        </div>
        ${brief ? '' : contentsHtml(issue)}
      </section>`;
}

function issueCanonicalUrl(issue = {}) {
  const slug = String(issue.weekly_key || issue.date || '').trim();
  return `${SITE_BASE_URL}${locale === 'ko' ? '' : `${locale}/`}newsletters/${slug}/index.html`;
}

// #51 후속: 기사 페이지(newsletters/<slug>/index.html)의 share/SEO 메타.
// og:type=article, canonical/og:url은 발행물의 공개 경로(주간이면 weekly_key, 아니면 date),
// description은 issue summary, 대표 이미지는 기본 preview(HALley)를 쓴다.
function alternateIssuePath(issue) {
  const slug = String(issue.weekly_key || issue.date || '').trim();
  return new URL(`${locale === 'ko' ? 'en/' : ''}newsletters/${slug}/index.html`, SITE_BASE_URL).pathname;
}

function articleSeoHead(issue = {}) {
  const title = issuePageTitle(issue);
  const description = String(issue.summary || '').trim();
  const url = issueCanonicalUrl(issue);
  const image = DEFAULT_OG_IMAGE;
  return [
    ...(hasEnglishEdition(issue) ? ['ko', 'en', 'x-default'] : ['ko', 'x-default']).map(language => `  <link rel="alternate" hreflang="${language}" href="${SITE_BASE_URL}${language === 'en' ? 'en/' : ''}newsletters/${escapeHtml(issue.weekly_key || issue.date)}/index.html" />`),
    `  <meta property="og:locale" content="${locale === 'ko' ? 'ko_KR' : 'en_US'}" />`,
    `  <meta name="description" content="${escapeHtml(description)}" />`,
    `  <link rel="canonical" href="${escapeHtml(url)}" />`,
    '  <meta property="og:type" content="article" />',
    '  <meta property="og:site_name" content="Camera SW Newsletter" />',
    `  <meta property="og:title" content="${escapeHtml(title)}" />`,
    `  <meta property="og:description" content="${escapeHtml(description)}" />`,
    `  <meta property="og:url" content="${escapeHtml(url)}" />`,
    `  <meta property="og:image" content="${escapeHtml(image)}" />`,
    '  <meta name="twitter:card" content="summary_large_image" />',
    `  <meta name="twitter:title" content="${escapeHtml(title)}" />`,
    `  <meta name="twitter:description" content="${escapeHtml(description)}" />`,
    `  <meta name="twitter:image" content="${escapeHtml(image)}" />`
  ].join('\n');
}

function buildPublicHtml(issue) {
  const brief = readerBriefForIssue(issue);
  const publicationNotice = publicationNoticeHtml(issue);
  const publicationNoticeBlock = publicationNotice ? `      ${publicationNotice}\n\n` : '';
  const rootPath = locale === 'ko' ? '../../' : '../../../';
  return `<!DOCTYPE html>
<html lang="${locale}"${hasEnglishEdition(issue) ? ` data-alternate-href="${escapeHtml(alternateIssuePath(issue))}"` : ''}>
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(issuePageTitle(issue))}</title>
${articleSeoHead(issue)}
  <link rel="preconnect" href="https://cdn.jsdelivr.net" />
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable.min.css" />
  <link rel="stylesheet" href="${rootPath}css/styles.css" />
  <script src="${rootPath}assets/js/site-header.js" defer></script>
</head>
<body class="homepage newsletter-issue-page">
  <a class="skip-link" href="#main-content">${t.skipToContent}</a>
  ${homepageHeaderHtml(rootPath)}

  <main id="main-content" tabindex="-1" class="site-main article-page newsletter-main">
    <article class="wrap issue-wrap">
      ${issueHeroHtml(issue, brief)}

${publicationNoticeBlock}      ${issueBriefingHtml(issue, brief)}
${contextLensLabelHtml(issue)}
${sectionsHtmlWithCatchUpDivider(issue, brief)}
${deviceWorkaroundsHtml(issue)}${watchPointsHtml(issue)}${referenceArticlesHtml(issue)}
      <section class="section issue-references" aria-labelledby="issue-references-title">
        <h2 id="issue-references-title">${t.references}</h2>
        <div class="reference-list"><ul>${sourceListHtml(issue.references, archive?.sourceLists?.references)}</ul></div>
      </section>

      <nav class="issue-footer-navigation" aria-label="${t.footerNavigation}">
        <a href="../../index.html">← ${t.back}</a>
        <span aria-hidden="true">·</span>
        <a href="../../archive.html">${t.allArchive} →</a>
      </nav>

    </article>
  </main>
  ${siteFooterHtml(rootPath)}
</body>
</html>
`;
}

function buildMarkdown(issue) {
  return buildPublicMarkdown(issue);
}

function buildHtml(issue) {
  return buildPublicHtml(issue);
}

return {
  ...require('./review-report-renderer')({ bulletsMarkdown, articleSectionContractMarkdown }),
  articleSectionContractMarkdown,
  articleSectionContractRows,
  buildMarkdown,
  buildHtml,
  issueTags,
  sectionRelevanceBucket,
  weeklyTopicTags
};

}

module.exports = {
  ...createRenderer(),
  buildHtml: (issue, { locale = 'ko', archive } = {}) => createRenderer(locale, archive).buildHtml(issue),
  buildMarkdown: (issue, { locale = 'ko', archive } = {}) => createRenderer(locale, archive).buildMarkdown(issue)
};
