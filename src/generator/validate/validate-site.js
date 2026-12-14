const { ensureArray } = require('../../shared/common/value-coercion');
const fs = require('fs');
const { validateEnglishEntry } = require('./english-locale');
const path = require('path');
const {
  readJson,
  repoPath
} = require('../../shared/common/common');
const {
  newsroomDir,
  publicAssetPath
} = require('../../shared/common/artifact-paths');
const {
  articlePolicy,
  weeklyArticlePolicy,
  articleCountRangeText
} = require('../../shared/common/newsletter-policy');
const {
  HEADLINE_STATE_REL_PATH,
  validateHomepageHeadlineState
} = require('../reporter/homepage-headline');
const {
  historicalPolicyWarningReason,
  strictTargetDates,
  strictWeeklyKeys
} = require('../reporter/validation-targets');
const {
  HAL_PRIORITIES_HEADING,
  mainArticleBlocks,
  issueHighlightsCount,
  missingIssueClasses,
  validateArticleImages,
  validateNewsletterIndexes,
  validateRenderedIssueStructure
} = require('../quality/rendered-issue-structure');
const {
  AI_ENGINEERING_LEARNING_PATH
} = require('../render/seo-metadata');
const {
  buildRemediationMessage,
  latestDiagnosticsOnly,
  validateRetentionMetadata
} = require('../publish/public-state-reconciliation');
const {
  PUBLICATION_MODES,
  HOMEPAGE_VISIBILITY,
  FALLBACK_HOMEPAGE_BADGE
} = require('../../shared/common/publication-mode');

const { weeklyNewsletterStructureStatus, rootIndexContractErrors, weeklyPublicMatchesBaseline, datedPublicMatchesBaseline } = require('../publish/public-structure');
const { weeklyKeyForDate } = require('../reporter/weekly-newsletter');
const { publicOutputLane, legacyDatedOutputEnabled } = require('../publish/publication-state-schema');

const root = process.cwd();
const dataPath = path.join(root, 'articles', 'data', 'newsletters.json');
const weeklyDataPath = path.join(root, 'articles', 'data', 'newsletters-weekly.json');
const newsletterDatePath = path.join(root, '.tmp', 'newsletter-date.txt');
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const requiredFields = ['date', 'title', 'summary', 'html', 'md', 'tags'];
const briefingHeadings = [
  `## 1. ${HAL_PRIORITIES_HEADING}`,
  '## 1. 이번 주 3줄 브리핑',
  '## 1. 이 호의 핵심'
];
const legacySectionHeadings = [
  '## 2. AOSP Camera Watch',
  '## 3. Tech Trend Radar',
  '## 4. 이번 주 C++ / AI 실전 팁'
];
const errors = [];
const warnings = [];

function fail(message) {
  errors.push(message);
}

function warn(message) {
  warnings.push(message);
}

function read(filePath) {
  return fs.readFileSync(filePath, 'utf8');
}

function readJsonIfExists(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    return readJson(filePath);
  } catch (error) {
    warn(`Could not parse ${path.relative(root, filePath)} for quality warnings: ${error.message}`);
    return null;
  }
}

function finiteNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function isTruthy(value) {
  return value === true || value === 'true';
}

function countValue(value) {
  const parsed = finiteNumber(value);
  return parsed === null ? 0 : parsed;
}

function nonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function normalizedCategory(value) {
  return String(value || '').trim().toLowerCase();
}

function normalizedStatus(value) {
  return String(value || '').trim().toUpperCase();
}

function factCheckSourceGapCount(factCheck) {
  if (Number.isFinite(Number(factCheck?.source_gap_count))) return Number(factCheck.source_gap_count);
  return ensureArray(factCheck?.source_gaps).length;
}

function blockingDeductionCategories(quality) {
  const metricsCategories = ensureArray(quality?.metrics?.blocking_deduction_categories)
    .map(normalizedCategory)
    .filter(Boolean);
  if (metricsCategories.length > 0) return [...new Set(metricsCategories)];

  return [...new Set(ensureArray(quality?.deductions)
    .filter(deduction => deduction?.blocking === true)
    .map(deduction => normalizedCategory(deduction?.category))
    .filter(Boolean))];
}

function hasCompositionOnlyBlocker(quality) {
  const categories = blockingDeductionCategories(quality);
  if (categories.length !== 1 || categories[0] !== 'composition') return false;

  const blockingCount = finiteNumber(quality?.metrics?.blocking_deduction_count);
  if (blockingCount !== null) return blockingCount > 0;

  return ensureArray(quality?.deductions).some(deduction =>
    deduction?.blocking === true && normalizedCategory(deduction?.category) === 'composition'
  );
}

function reviewPublicationExceptionFor(date, articleCount) {
  const dir = newsroomDir(root, date);
  const status = readJsonIfExists(path.join(dir, 'generation-status.json'));
  const quality = readJsonIfExists(path.join(dir, 'quality-report.json'));
  const factCheck = readJsonIfExists(path.join(dir, 'fact-check-report.json'));
  const staleClaim = readJsonIfExists(path.join(dir, 'stale-claim-report.json'));
  const reason =
    status?.review_publication_ready_reason ||
    status?.editor_review_reason ||
    quality?.review_publication_ready_reason ||
    quality?.editor_review_reason;
  const qualityArticleCount = finiteNumber(quality?.metrics?.article_count);
  const approved =
    status?.review_publication_ready === true &&
    status?.final_publish_ready === false &&
    status?.editor_review_required === true &&
    status?.public_newsletter_ready === true &&
    status?.homepage_visible_after_merge === true &&
    nonEmptyString(reason) &&
    normalizedStatus(quality?.status) === 'NEEDS_FIX' &&
    hasCompositionOnlyBlocker(quality) &&
    (qualityArticleCount === null || qualityArticleCount === articleCount) &&
    countValue(quality?.metrics?.source_integrity_violation_count) === 0 &&
    countValue(quality?.metrics?.must_fix_count) === 0 &&
    countValue(quality?.metrics?.source_gap_count) === 0 &&
    normalizedStatus(quality?.metrics?.stale_claim_status) !== 'NEEDS_FIX' &&
    countValue(quality?.metrics?.stale_claim_hard_failure_count) === 0 &&
    normalizedStatus(factCheck?.status) !== 'NEEDS_FIX' &&
    ensureArray(factCheck?.must_fix).length === 0 &&
    factCheckSourceGapCount(factCheck) === 0 &&
    normalizedStatus(staleClaim?.status) !== 'NEEDS_FIX' &&
    ensureArray(staleClaim?.hard_failures).length === 0;
  if (!approved) return null;
  return reason.trim();
}

function sectionText(content, heading, nextHeadingPattern = /^## /m) {
  const start = content.indexOf(heading);
  if (start === -1) return '';
  const afterHeading = content.slice(start + heading.length);
  const next = afterHeading.search(nextHeadingPattern);
  return next === -1 ? afterHeading : afterHeading.slice(0, next);
}

function hasAny(content, values) {
  return values.some(value => content.includes(value));
}

function textFromHtml(html) {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function publicationNoticeText(html) {
  const match = String(html || '').match(/<[^>]+class=["'][^"']*\bpublication-notice\b[^>]*>[\s\S]*?<\/(?:div|section|aside)>/i);
  return match ? textFromHtml(match[0]) : '';
}

function sameOrderedValues(left, right) {
  if (left.length !== right.length) return false;
  return left.every((value, index) => value === right[index]);
}

function issueTagsFromHtml(html) {
  const tagRowMatch = html.match(/<div\b[^>]*class=["'][^"']*\bissue-tags\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
  if (!tagRowMatch) return null;
  return [...tagRowMatch[1].matchAll(/<span\b[^>]*class=["'][^"']*\btag\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/gi)]
    .map(match => textFromHtml(match[1]))
    .filter(Boolean);
}

function validateNewsletterHtmlTags(item, html, strictArtifactValidation, indexLabel = 'data/newsletters.json') {
  const actualTags = issueTagsFromHtml(html);
  const expectedTags = ensureArray(item.tags).map(tag => String(tag));
  const key = item.weeklyKey || item.date;
  const message = actualTags === null
    ? `Newsletter ${key} HTML missing issue tag row for ${indexLabel} tags: ${expectedTags.join(', ') || 'none'}.`
    : `Newsletter ${key} HTML issue tags [${actualTags.join(', ') || 'none'}] do not match articles/${indexLabel} tags [${expectedTags.join(', ') || 'none'}].`;

  if (actualTags !== null && sameOrderedValues(actualTags, expectedTags)) return;
  if (strictArtifactValidation) {
    fail(message);
  }
}

function isFallbackPublicIssue(item, status = {}) {
  return item?.publication_mode === PUBLICATION_MODES.FALLBACK_PUBLIC || status?.publication_mode === PUBLICATION_MODES.FALLBACK_PUBLIC;
}

function validatePublicationModeInvariants(item, status = {}) {
  const publicationMode = item.publication_mode || status.publication_mode || '';
  const homepageVisibility = item.homepage_visibility || status.homepage_visibility || HOMEPAGE_VISIBILITY.NORMAL;
  const cameraAnchorCount = finiteNumber(item.camera_anchor_count ?? status.camera_anchor_count);
  if (cameraAnchorCount === 0 && homepageVisibility !== HOMEPAGE_VISIBILITY.HIDDEN) {
    if (publicationMode !== PUBLICATION_MODES.FALLBACK_PUBLIC) {
      fail(`Newsletter ${item.date} with camera_anchor_count=0 must use publication_mode=fallback_public or be hidden.`);
    }
    if (homepageVisibility !== HOMEPAGE_VISIBILITY.VISIBLE_WITH_FALLBACK_BADGE) {
      fail(`Newsletter ${item.date} fallback-only public issue must use homepage_visibility=visible_with_fallback_badge.`);
    }
  }
  if (publicationMode !== PUBLICATION_MODES.FALLBACK_PUBLIC) return;
  if (homepageVisibility !== HOMEPAGE_VISIBILITY.VISIBLE_WITH_FALLBACK_BADGE) {
    fail(`Newsletter ${item.date} fallback_public issue must use homepage_visibility=visible_with_fallback_badge.`);
  }
  if (!isTruthy(item.fallback_only ?? status.fallback_only)) {
    fail(`Newsletter ${item.date} fallback_public issue must expose fallback_only=true.`);
  }
  if (cameraAnchorCount !== 0) {
    fail(`Newsletter ${item.date} fallback_public issue must expose camera_anchor_count=0.`);
  }
  if (status.publication_mode === PUBLICATION_MODES.FALLBACK_PUBLIC && !isTruthy(status.fallback_public_ready)) {
    fail(`Newsletter ${item.date} fallback_public generation status must expose fallback_public_ready=true.`);
  }
}

function validateFallbackPublicPresentation(item, html, markdown, status = {}) {
  if (!isFallbackPublicIssue(item, status)) return;
  const tags = ensureArray(item.tags).map(String);
  const cameraAnchorCount = finiteNumber(item.camera_anchor_count ?? status.camera_anchor_count);
  if (item.homepage_badge !== FALLBACK_HOMEPAGE_BADGE) {
    fail(`Newsletter ${item.date} fallback_public entry must expose homepage_badge=Tooling Watch Edition.`);
  }
  if (item.homepage_visibility !== HOMEPAGE_VISIBILITY.VISIBLE_WITH_FALLBACK_BADGE) {
    fail(`Newsletter ${item.date} fallback_public entry must use homepage_visibility=visible_with_fallback_badge.`);
  }
  if (!tags.includes(FALLBACK_HOMEPAGE_BADGE)) {
    fail(`Newsletter ${item.date} fallback_public tags must include Tooling Watch Edition.`);
  }
  if (!tags.includes('Tooling Watch')) {
    fail(`Newsletter ${item.date} fallback_public tags must include Tooling Watch.`);
  }
  if (cameraAnchorCount === 0 && tags.includes('Camera HAL')) {
    fail(`Newsletter ${item.date} fallback-only metadata must not expose Camera HAL as a homepage tag.`);
  }
  if (!/Tooling Watch Edition/.test(publicationNoticeText(html))) {
    fail(`Newsletter ${item.date} fallback_public HTML must show a visible Tooling Watch Edition publication notice.`);
  }
  if (!/Tooling Watch Edition/.test(markdown)) {
    fail(`Newsletter ${item.date} fallback_public markdown must disclose Tooling Watch Edition status.`);
  }
}

function sourceTail(section) {
  const match = section.match(/\*\*(Sources|출처)[^\n]*\*\*([\s\S]*)/);
  return match ? match[2] : section;
}

function hasSourceEntry(section) {
  return /-\s+(?:\[.+?\]\(https?:\/\/|.+?:\s+https?:\/\/)/.test(sourceTail(section));
}

function getBriefingHeading(md) {
  return briefingHeadings.find(heading => md.includes(heading)) || '';
}

function hasEngineeringPerspective(text) {
  return /Camera HAL|HAL|Android Camera|CameraX|AOSP Camera|stream|buffer|metadata|request|result|CTS|VTS|CDD|NPU|GPU|ISP|thermal|latency|성능|검증|호환/.test(text);
}

function isNewFormat(md) {
  return md.includes('## 1. 이번 주 3줄 브리핑') &&
    !legacySectionHeadings.some(heading => md.includes(heading));
}

function validateArticleQuality(item, md, newFormat, strictArtifactValidation, options = {}) {
  const articles = mainArticleBlocks(md);
  const maximum = options.maximum ?? articlePolicy.mainArticleCount.max;
  const range = options.maximum ? articlePolicy.mainArticleCount.min + '-' + maximum : articleCountRangeText();
  const articleCountOutOfRange = articles.length < articlePolicy.mainArticleCount.min || articles.length > maximum;
  if (articleCountOutOfRange) {
    const message = `Newsletter ${item.date} main article count is ${articles.length}; expected Newsletter Policy range ${range}.`;
    const exceptionReason = articles.length < articlePolicy.mainArticleCount.min
      ? reviewPublicationExceptionFor(options.reviewDate || item.date, articles.length)
      : null;
    if (strictArtifactValidation && exceptionReason) {
      warn(`${message} review publication exception: ${exceptionReason}.`);
    } else if (strictArtifactValidation) {
      fail(message);
    } else {
      warn(`${message} ${historicalPolicyWarningReason()}.`);
    }
  }

  if (newFormat) {
    if (!/AI|Gemini|agent|on-device|NPU|LLM|인공지능/i.test(md)) {
      warn(`Newsletter ${item.date} has no AI-related article or AI Corner signal.`);
    }
  }

  for (const article of articles) {
    if (!hasAny(article.text, ['Sources', '출처'])) {
      fail(`Newsletter ${item.date} section missing sources heading: ${article.heading}`);
    }
    if (!hasSourceEntry(article.text)) {
      fail(`Newsletter ${item.date} article has no source entries: ${article.heading}`);
    }
    if (newFormat && !hasAny(article.text, ['Action Item', 'Action Items', '확인할 Action Item', '확인해볼 아이템', '실행 항목', '확인할 점'])) {
      warn(`Newsletter ${item.date} article may be missing Action Item content: ${article.heading}`);
    }
    if (newFormat && !hasAny(article.text, ['Camera HAL 관점', 'Camera HAL에서']) && !hasEngineeringPerspective(article.text)) {
      warn(`Newsletter ${item.date} article may be missing Camera HAL perspective: ${article.heading}`);
    }
  }
}

function validateSourceGapArtifact(date, strictArtifactValidation) {
  const factCheck = readJsonIfExists(path.join(newsroomDir(root, date), 'fact-check-report.json'));
  if (!factCheck) return;
  const sourceGapCount = factCheckSourceGapCount(factCheck);
  if (sourceGapCount >= 3) {
    warn(`Newsletter ${date} fact-check source_gap_count is ${sourceGapCount}.`);
  }
  if (factCheck.status === 'NEEDS_FIX' && Array.isArray(factCheck.must_fix) && factCheck.must_fix.length > 0) {
    const message = `Newsletter ${date} has unresolved fact-check must_fix items.`;
    if (strictArtifactValidation) {
      fail(message);
    } else {
      warn(`${message} ${historicalPolicyWarningReason()}.`);
    }
  }
}

function validateRootHomepageContract(newsletters) {
  const indexPath = path.join(root, 'index.html');
  if (!fs.existsSync(indexPath)) return;
  const html = read(indexPath);
  if (!/fetch\(\s*['"]data\/newsletters-weekly\.json['"]/.test(html)) {
    fail('root index.html must fetch data/newsletters-weekly.json as the homepage/archive source of truth.');
  }
  if (!/fetch\(\s*['"]data\/homepage-headline\.json['"]/.test(html)) {
    fail('root index.html must fetch data/homepage-headline.json through a separate headline loader.');
  }
  // 홈의 인라인 스크립트는 이 모듈의 window.NewsletterArchive(토픽·정렬·카드 렌더·fallback 판정)에
  // 의존한다. 스크립트 태그가 빠지면 히어로와 최신 소식 그리드가 동시에 비는데, data fetch 계약만
  // 잠겨 있으면 그 상태로도 게이트를 통과한다. archive.html 과 같은 검사를 홈에도 건다.
  if (!/assets\/js\/newsletter-archive\.js/.test(html)) {
    fail('root index.html must load assets/js/newsletter-archive.js.');
  }
  if (html.includes('window.NewsletterHome') && (!html.includes('src="assets/js/newsletter-home.js"') ||
    !fs.existsSync(path.join(root, 'articles/assets/js/newsletter-home.js')))) {
    fail('root index.html requires assets/js/newsletter-home.js.');
  }
  const exposedDates = [...html.matchAll(/newsletters\/(\d{4}-\d{2}-\d{2})\//g)]
    .map(match => match[1]);
  const publicDates = new Set(newsletters.map(item => item?.date).filter(Boolean));
  for (const date of [...new Set(exposedDates)]) {
    if (!publicDates.has(date)) {
      fail(`root index.html hardcodes stale newsletter exposure for ${date}. ${buildRemediationMessage(date)}`);
    }
  }
  if (!/<a\b[^>]*\bhref=["']archive\.html["'][^>]*>\s*전체 아카이브 보기\s*<\/a>/i.test(html)) {
    fail('root index.html must link the 전체 아카이브 보기 archive action to archive.html.');
  }
}

function validateArchivePageContract(newsletters) {
  const relPath = 'archive.html';
  const archivePath = publicAssetPath(root, relPath);
  if (!fs.existsSync(archivePath)) {
    fail('Missing required public archive route: archive.html');
    return;
  }
  const html = read(archivePath);
  if (!/<body\b[^>]*class=["'][^"']*\bhomepage\b[^"']*["']/i.test(html)) {
    fail('archive.html must use the same body.homepage shell as index.html.');
  }
  if (!/assets\/js\/newsletter-archive\.js/.test(html)) {
    fail('archive.html must load assets/js/newsletter-archive.js.');
  }
  if (!/fetch\(\s*['"]data\/newsletters-weekly\.json['"]/.test(html)) {
    fail('archive.html must fetch data/newsletters-weekly.json as the archive source of truth.');
  }
  for (const hook of [
    'data-page="archive"',
    'data-archive-status',
    'data-archive-controls',
    'data-topic-filter',
    'data-sort-control',
    'data-result-summary',
    'data-archive-grid',
    'data-archive-pagination',
    'data-empty-state',
    'data-error-state'
  ]) {
    if (!html.includes(hook)) {
      fail(`archive.html missing required archive hook: ${hook}`);
    }
  }
  const exposedDates = [...html.matchAll(/newsletters\/(\d{4}-\d{2}-\d{2})\//g)]
    .map(match => match[1]);
  const publicDates = new Set(newsletters.map(item => item?.date).filter(Boolean));
  for (const date of [...new Set(exposedDates)]) {
    if (!publicDates.has(date)) {
      fail(`archive.html hardcodes stale newsletter exposure for ${date}. ${buildRemediationMessage(date)}`);
    }
  }
}

function validateHomepageHeadlineData() {
  const filePath = path.join(root, HEADLINE_STATE_REL_PATH);
  if (!fs.existsSync(filePath)) return;
  let state = null;
  try {
    state = readJson(filePath);
  } catch (error) {
    fail(`${HEADLINE_STATE_REL_PATH} must be valid JSON: ${error.message}`);
    return;
  }
  const result = validateHomepageHeadlineState(state);
  if (!result.ok) {
    for (const error of result.errors) {
      fail(`${HEADLINE_STATE_REL_PATH}: ${error}`);
    }
  }
  const headline = state.current_headline;
  if (!headline) return;
  if (headline.newsletter_url) {
    const newsletterPath = publicAssetPath(root, headline.newsletter_url);
    if (!newsletterPath) {
      fail(`${HEADLINE_STATE_REL_PATH}: current_headline.newsletter_url escapes repository.`);
    }
  }
  if (headline.newsletter_article_url) {
    const [newsletterArticleRelPath, articleAnchor = ''] = String(headline.newsletter_article_url).split('#');
    if (!newsletterArticleRelPath) {
      fail(`${HEADLINE_STATE_REL_PATH}: current_headline.newsletter_article_url must include a repository-relative HTML path before #anchor.`);
    } else {
      const newsletterArticlePath = publicAssetPath(root, newsletterArticleRelPath);
      if (!newsletterArticlePath) {
        fail(`${HEADLINE_STATE_REL_PATH}: current_headline.newsletter_article_url escapes repository.`);
      } else if (articleAnchor) {
        const html = read(newsletterArticlePath);
        const escapedAnchor = articleAnchor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (!new RegExp(`\\bid=["']${escapedAnchor}["']`).test(html)) {
          fail(`${HEADLINE_STATE_REL_PATH}: current_headline.newsletter_article_url anchor is missing from ${newsletterArticleRelPath}.`);
        }
      }
    }
  }
  if (headline.image_url) {
    const imageUrl = String(headline.image_url || '').trim();
    const isHttps = /^https:\/\//i.test(imageUrl);
    const imagePath = isHttps ? '' : publicAssetPath(root, imageUrl);
    if (!isHttps && (!imagePath || !fs.existsSync(imagePath))) {
      fail(`${HEADLINE_STATE_REL_PATH}: current_headline.image_url must be https URL or existing repository-relative path.`);
    }
    if (!String(headline.image_alt || '').trim()) {
      fail(`${HEADLINE_STATE_REL_PATH}: current_headline.image_alt is required when image_url is present.`);
    }
  }
  if (!/^https?:\/\//i.test(String(headline.source_url || ''))) {
    fail(`${HEADLINE_STATE_REL_PATH}: current_headline.source_url must be an absolute http(s) URL.`);
  }
}

function validateRetentionForDate(date) {
  const retention = validateRetentionMetadata({ root, date });
  if (retention.exists && !retention.valid) {
    fail(`Invalid ${retention.path}: ${retention.error}\n${buildRemediationMessage(date)}`);
  }
  return retention;
}

function validateAllRetentionFiles() {
  const contentDir = path.join(root, 'articles', 'content', 'newsroom');
  if (!fs.existsSync(contentDir)) return;
  for (const entry of fs.readdirSync(contentDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || !datePattern.test(entry.name)) continue;
    const retentionPath = path.join(contentDir, entry.name, 'public-retention.json');
    if (!fs.existsSync(retentionPath)) continue;
    validateRetentionForDate(entry.name);
  }
}

function validateLatestPublicState(item) {
  const status = readJsonIfExists(path.join(newsroomDir(root, item.date), 'generation-status.json'));
  if (!status) return;
  if (publicOutputLane(status) === 'weekly' && !legacyDatedOutputEnabled(status)) return;
  const retention = validateRetentionForDate(item.date);
  if (latestDiagnosticsOnly(status) && !retention.valid) {
    fail([
      `Newsletter ${item.date} is diagnostics-only but articles/data/newsletters.json exposes it.`,
      `latest status=${status.status || status.generation_status || 'UNKNOWN'}`,
      `public_newsletter_ready=${String(status.public_newsletter_ready)}`,
      `final_publish_ready=${String(status.final_publish_ready)}`,
      `review_publication_ready=${String(status.review_publication_ready)}`,
      `retention_valid=${String(retention.valid)}`,
      buildRemediationMessage(item.date)
    ].join('\n'));
  }
}

if (!fs.existsSync(dataPath)) {
  fail('Missing data/newsletters.json');
}

if (process.env.REQUIRE_NEWSLETTER_DATE_FILE === '1' && !fs.existsSync(newsletterDatePath)) {
  fail('Missing .tmp/newsletter-date.txt. The newsletter generate step likely failed before or during Gemini generation.');
}

let newsletters = [];
try {
  newsletters = readJson(dataPath);
} catch (error) {
  fail(`Invalid JSON in data/newsletters.json: ${error.message}`);
}

if (!Array.isArray(newsletters)) {
  fail('data/newsletters.json must contain an array');
  newsletters = [];
}

// newsletters.json 은 dated 호만 담는다. 현재 발행 레인은 위클리이고 그 목록은 이 파일에 있으므로,
// 여기를 안 읽으면 아래 HTML 계약 검사가 발행 중인 이슈 페이지를 통째로 건너뛴다.
//
// 여기서는 읽기만 한다. 존재·JSON·배열 검사는 rendered-issue-structure.js 의
// NEWSLETTER_INDEX_PATHS 가 두 인덱스에 대해 이미 같은 문장으로 하고 있어서, 여기에 또 두면
// 한 번의 실패에 같은 말이 두 번 나온다(실제로 그렇게 짰다가 mutation 으로 확인하고 걷어냈다).
// 두 인덱스의 전수 검사는 아래에서 dated 루프와 독립적으로 한 번 수행한다(#1315).
// 인덱스가 멀쩡한데 페이지가 없는 경우는 아래 공개 파일 검사에서 잡는다.
let weeklyNewsletters = [];
try {
  const parsed = readJson(weeklyDataPath);
  if (Array.isArray(parsed)) weeklyNewsletters = parsed;
} catch (error) {
  weeklyNewsletters = [];
}

// #1315: public index checks must also run when the dated archive is empty.
validateNewsletterIndexes(root, errors);
errors.push(...rootIndexContractErrors(root));

const seenDates = new Set();
const strictDates = strictTargetDates({ root, newsletterDatePath });
validateRootHomepageContract(newsletters);
validateArchivePageContract(newsletters);
validateHomepageHeadlineData();
validateAllRetentionFiles();
for (const [index, item] of newsletters.entries()) {
  for (const field of requiredFields) {
    if (!(field in item)) {
      fail(`Newsletter entry ${index} is missing "${field}"`);
    }
  }

  if (!datePattern.test(item.date || '')) {
    fail(`Newsletter entry ${index} has invalid date: ${item.date}`);
  }

  if (seenDates.has(item.date)) {
    fail(`Duplicate newsletter date: ${item.date}`);
  }
  seenDates.add(item.date);

  if (!Array.isArray(item.tags)) {
    fail(`Newsletter ${item.date} tags must be an array`);
  }

  validateLatestPublicState(item);

  for (const key of ['html', 'md']) {
    const relPath = item[key];
    // item.html/md는 서빙 URL(newsletters/<date>/...)이며 디스크상으로는 articles/ 아래에 있다.
    const absPath = publicAssetPath(root, relPath || '');
    if (!absPath) {
      fail(`Newsletter ${item.date} ${key} path escapes repository: ${relPath}`);
      continue;
    }
    if (!fs.existsSync(absPath)) {
      fail(`Newsletter ${item.date} ${key} file does not exist: ${relPath}`);
      continue;
    }

    const content = read(absPath);
    if (/\bTODO\b/.test(content)) {
      fail(`Published newsletter contains TODO: ${relPath}`);
    }
  }

  if (item.md) {
    const mdPath = publicAssetPath(root, item.md);
    if (mdPath && fs.existsSync(mdPath)) {
      const md = read(mdPath);
      const briefingHeading = getBriefingHeading(md);
      if (!briefingHeading) {
        fail(`Newsletter ${item.date} markdown missing briefing section`);
      } else {
        const briefing = sectionText(md, briefingHeading);
        const briefingBullets = briefing
          .split('\n')
          .filter(line => /^- /.test(line.trim()));
        const expectedCount = issueHighlightsCount(md) ?? 3;
        if (briefingBullets.length !== expectedCount) {
          fail(`Newsletter ${item.date} must have exactly ${expectedCount} briefing bullets, found ${briefingBullets.length}`);
        }
      }

      if (!hasAny(md, ['## References', '## 참고자료'])) {
        fail(`Newsletter ${item.date} markdown missing References/참고자료 section`);
      }

      const declaredStatus = readJsonIfExists(path.join(newsroomDir(root, item.date), 'generation-status.json')) || {};
      const preservedDated = publicOutputLane(declaredStatus) === 'weekly' && !legacyDatedOutputEnabled(declaredStatus);
      const strictArtifactValidation = preservedDated ? !datedPublicMatchesBaseline(root, item) : strictDates.has(item.date);
      const htmlPath = publicAssetPath(root, item.html || '');
      const html = htmlPath && fs.existsSync(htmlPath) ? read(htmlPath) : '';
      const editor = preservedDated ? null : readJsonIfExists(path.join(newsroomDir(root, item.date), 'editor-draft.json'));
      const status = preservedDated ? {} : declaredStatus;
      validatePublicationModeInvariants(item, status);
      validateFallbackPublicPresentation(item, html, md, status);
      validateNewsletterHtmlTags(item, html, strictArtifactValidation);
      const structural = validateRenderedIssueStructure({
        date: item.date,
        editor,
        markdown: md,
        html,
        root,
        validateDataIndex: false
      });
      if (!structural.ok) {
        errors.push(...structural.errors);
      }
      validateArticleQuality(item, md, isNewFormat(md), strictArtifactValidation);
      if (!preservedDated) validateSourceGapArtifact(item.date, strictArtifactValidation);
    }
  }
}

// #1315: current/changed weekly output must pass the same structural and content
// contracts even when no dated entry was written. Historical schemas stay outside
// this strict lane unless explicitly changed or selected for this run.
for (const weeklyKey of strictWeeklyKeys({ root, newsletterDatePath })) {
  const result = weeklyNewsletterStructureStatus(root, weeklyKey);
  errors.push(...result.errors.map(error => 'Weekly newsletter ' + weeklyKey + ': ' + error));
  if (result.dataIndex.entry) {
    const entry = result.dataIndex.entry;
    const item = { ...entry, date: weeklyKey };
    const html = result.statuses.find(status => status.path.endsWith('/index.html'))?.text || '';
    const markdown = result.statuses.find(status => status.path.endsWith('/newsletter.md'))?.text || '';
    const issue = readJsonIfExists(path.join(root, 'articles/newsletters', weeklyKey, 'issue.json')) || {};
    validateNewsletterHtmlTags(item, html, true, 'data/newsletters-weekly.json');
    validatePublicationModeInvariants(item, issue);
    validateFallbackPublicPresentation(item, html, markdown, issue);
    for (const field of ['publication_mode', 'homepage_visibility', 'fallback_only', 'camera_anchor_count', 'fallback_public_ready', 'homepage_badge']) {
      if ((entry[field] !== undefined || issue[field] !== undefined) && entry[field] !== issue[field]) fail('Weekly newsletter ' + weeklyKey + ': ' + field + ' differs between issue.json and index');
    }
    const explicitDates = [...strictDates].filter(date => datePattern.test(date) && weeklyKeyForDate(date) === weeklyKey);
    const anchor = entry.generation_anchor_date || issue.generation_anchor_date;
    const runDates = explicitDates.length > 0 ? explicitDates : anchor ? [anchor] : [];
    const renderedCount = mainArticleBlocks(markdown).length;
    const sectionCount = ensureArray(issue.sections).filter(section => section && section.public_article !== false).length;
    if (sectionCount !== renderedCount || (entry.article_count !== undefined && (!Number.isInteger(entry.article_count) || entry.article_count !== renderedCount))) {
      fail('Weekly newsletter ' + weeklyKey + ': article_count must match public Markdown and issue sections');
    }
    validateArticleQuality(item, markdown, isNewFormat(markdown), true, { maximum: weeklyArticlePolicy.weeklyArticleLimit, reviewDate: runDates[0] });
    for (const date of runDates) {
      if (!datePattern.test(date) || weeklyKeyForDate(date) !== weeklyKey) {
        fail('Weekly newsletter ' + weeklyKey + ': invalid generation_anchor_date: ' + date);
        continue;
      }
      const statusPath = path.join(newsroomDir(root, date), 'generation-status.json');
      const status = readJsonIfExists(statusPath);
      if ((!status && fs.existsSync(statusPath)) || (status?.public_output_lane === 'weekly' && status.date !== date)) fail('Invalid weekly execution status for ' + date);
      const failed = status && (latestDiagnosticsOnly(status) || status.public_output_expected === false || status.weekly_output_status === 'failed');
      if (failed) {
        if (!weeklyPublicMatchesBaseline(root, weeklyKey)) fail('Weekly newsletter ' + weeklyKey + ': diagnostics-only execution ' + date + ' has changed or unmeasured public exposure');
        continue;
      }
      if (status) validatePublicationModeInvariants({ ...status, date }, status);
      validateSourceGapArtifact(date, true);
    }
  }
}

// 공개 표면 전체를 훑는다. dated 호만 돌던 시절에는 위클리 이슈 페이지와 AI Engineering Lab
// 페이지가 anchor 균형·TODO 검사(위클리는 이슈 전용 클래스·source-list 링크까지)를 한 번도 받지
// 않았다 — 하필 위클리가 현재 발행 레인이다.
for (const item of [...newsletters, ...weeklyNewsletters]) {
  errors.push(...validateEnglishEntry(item, root));
}

const htmlFiles = [...new Set([
  'index.html',
  'archive.html',
  'en/index.html',
  'en/archive.html',
  ...[...newsletters, ...weeklyNewsletters].map(item => item.en?.html).filter(Boolean),
  ...newsletters.map(item => item.html).filter(Boolean),
  ...weeklyNewsletters.map(item => item.html).filter(Boolean),
  `${AI_ENGINEERING_LEARNING_PATH}index.html`
])];

// 이미지 캡션 계약(#855)은 dated 호에만 걸려 있었다 — 이 파일에서는 위 dated 루프의
// validateRenderedIssueStructure 로만 도달하기 때문이다. 저장소의 나머지 두 진입점
// (public-structure.js, orchestrator-terminal-contracts.js)도 dated 키 전용이라 결론은 같다.
// 규칙 자체는 위클리에도 그대로 유효하다.
// dated 호는 이미 그 경로에서 같은 검사를 받으므로, 여기서는 위클리 페이지에만 건다.
const weeklyHtmlPaths = new Set(weeklyNewsletters.map(item => item.html).filter(Boolean));

// 인덱스에 있는데 파일이 없으면 아래 루프가 조용히 건너뛴다. dated 호는 위에서 파일 존재를 이미
// 확인하므로(`file does not exist`) 위클리에도 같은 계약을 건다 — 그러지 않으면 렌더가 실패해
// 페이지가 없는 주에도 홈·아카이브는 그 카드를 링크한 채 게이트가 통과한다.
for (const item of weeklyNewsletters) {
  const relPath = item && item.html;
  if (!relPath) continue;
  const absPath = publicAssetPath(root, relPath);
  if (!absPath || !fs.existsSync(absPath)) {
    fail(`Weekly newsletter ${item.weeklyKey || relPath} html file does not exist: ${relPath}`);
  }
}

for (const relPath of htmlFiles) {
  // 서빙 URL(index.html/archive.html/newsletters/<date>/...)을 디스크 위치로 매핑.
  const absPath = publicAssetPath(root, relPath);
  if (!absPath || !fs.existsSync(absPath)) continue;
  const content = read(absPath);
  const openAnchors = content.match(/<a\b/gi)?.length || 0;
  const closeAnchors = content.match(/<\/a>/gi)?.length || 0;
  if (openAnchors !== closeAnchors) {
    fail(`Anchor tag mismatch in ${relPath}`);
  }
  if (/\bTODO\b/.test(content)) {
    fail(`Published HTML contains TODO: ${relPath}`);
  }

  if (weeklyHtmlPaths.has(relPath)) {
    validateArticleImages(relPath, content, root, errors);
  }

  if (/^(?:en\/)?newsletters\//.test(relPath)) {
    // 목록도 판정도 rendered-issue-structure 의 것을 그대로 쓴다. 예전에는 클래스 이름을 여기에
    // 다시 적어 두었고, 그 사본이 부분 문자열로 보는 동안 정본은 토큰으로 봐서 위클리 레인이
    // 약한 쪽으로 잠겨 있었다(#1019 가 판정만 맞췄다). 목록까지 한 곳으로 모아야 다음에 클래스가
    // 늘 때 한쪽만 따라가는 일이 없다.
    for (const className of missingIssueClasses(content)) {
      fail(`Newsletter HTML missing ${className}: ${relPath}`);
    }
    const sourceBlocks = [];
    const sourceClassPattern = /class=["'][^"']*source-list[^"']*["']/gi;
    let sourceMatch;
    while ((sourceMatch = sourceClassPattern.exec(content)) !== null) {
      sourceBlocks.push(content.slice(sourceMatch.index, sourceMatch.index + 1200));
    }
    if (sourceBlocks.length === 0) {
      fail(`Newsletter HTML has no source-list blocks: ${relPath}`);
    }
    for (const block of sourceBlocks) {
      if (!/<a\s+[^>]*href=["']https?:\/\//i.test(block)) {
        fail(`Newsletter HTML source-list has no source links: ${relPath}`);
      }
    }
  }
}

if (warnings.length > 0) {
  console.warn(warnings.map(warning => `Warning: ${warning}`).join('\n'));
}

if (errors.length > 0) {
  console.error(errors.map(error => `- ${error}`).join('\n'));
  process.exit(1);
}

console.log(`Validated ${newsletters.length} newsletter entries.`);
