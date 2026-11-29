const fs = require('fs');
const path = require('path');
const { ensureArray } = require('../../shared/common/value-coercion');

const {
  htmlAttr,
  readJson,
  repoPath
} = require('../../shared/common/common');
const { isSafeExternalImageUrl, isFallbackImagePath, REJECT_PATH_PATTERN } = require('../../shared/render/image-candidates');
const { repoLocalPath } = require('../render/article-image-resolver');
const koLocale = require('../render/locale/ko');
const enLocale = require('../render/locale/en');
const HAL_PRIORITIES_HEADING = koLocale.halPriorities;
const {
  toLegacyEditorIssue
} = require('../../shared/domain/newsletter-domain-normalize');

const {
  PUBLIC_CONTRACT_VERSIONS,
  STORY_CONTRACT_VERSIONS,
  storyContractVersionFromPublicContractVersion
} = require('../../shared/common/story-contract-version');

const REQUIRED_NEWSLETTER_FIELDS = ['date', 'title', 'summary', 'html', 'md', 'tags'];
// 필수 목록에는 넣지 않는다. 그 목록은 `field in item` 존재 검사라, 넣는 순간 기존
// 발행분 전부가 실패한다. 대신 값이 있을 때만 지원 여부를 본다.
const DEFAULT_STORY_CONTRACT_VERSION = STORY_CONTRACT_VERSIONS[0];

// 인덱스 엔트리가 선언한 계약 버전. 필드가 없으면 v1이다(발행분 전부가 그 상태이고
// backfill이 필요 없다). 값이 있는데 지원 목록 밖이면 0을 돌려준다 — "버전 없음"이
// 아니라 "판별 실패"라는 뜻이고, 인덱스 검증이 그것을 오류로 올린다.
function newsletterIndexContractVersion(entry = {}) {
  if (!Object.prototype.hasOwnProperty.call(entry || {}, 'public_contract_version')) {
    return DEFAULT_STORY_CONTRACT_VERSION;
  }
  return storyContractVersionFromPublicContractVersion(entry.public_contract_version);
}
const REQUIRED_ISSUE_CLASSES = ['issue-briefing', 'issue-section', 'source-list', 'reference-list'];
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// coverage(대상 주) 필드는 이 이슈들에서 optional이다 — hard fail(모두 필수화)은 이 태스크가
// 아니라 phase 3(#11)이다. 값이 있을 때만 형식을 본다.
//
// coverage_week_key/coverage_start_date/coverage_end_date 셋은 표시 계층(weekly-newsletter-page.js
// coverageDisplayBounds)이 원자적으로 판단한다 — 셋 다 유효할 때만 대상 주를 보여주고, 하나라도
// 무효하면 통째로 기존 표시로 폴백한다. 그 폴백이 데이터 결손을 조용히 감추지 않도록, 검증도
// 같은 단위로 본다: 셋 중 하나라도 있으면 셋 다 있어야 valid.
const COVERAGE_DISPLAY_FIELDS = ['coverage_week_key', 'coverage_start_date', 'coverage_end_date'];
const COVERAGE_WEEK_KEY_PATTERN = /^\d{4}-W\d{2}$/;
// coverage_mode·generation_anchor_date는 표시 3필드와 독립적인 optional 필드라, 있을 때만
// 각자 형식을 본다.
const COVERAGE_MODE_VALUES = ['iso_week', 'legacy_rolling', 'unverified'];
const LEGACY_SOURCE_LABEL = '\u7570\uc496\ucfc2';
const LEGACY_REFERENCES_LABEL = '\uf9e1\uba78\ud02c\u003f\uba2e\uc9ba';
const LEGACY_ACTION_LABEL = '\u003f\u317d\ubefe';

function hasAny(content, values) {
  return values.some(value => content.includes(value));
}

function escapeRegExp(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sourceLabelMatch(section) {
  const sourceLabelPattern = ['Sources', '출처', LEGACY_SOURCE_LABEL].map(escapeRegExp).join('|');
  return String(section || '').match(new RegExp(`\\*\\*(${sourceLabelPattern})[^\\n]*\\*\\*([\\s\\S]*)`));
}

function sourceTail(section) {
  const match = sourceLabelMatch(section);
  return match ? match[2] : section;
}

/**
 * 출처 라벨 뒤의 본문만 돌려준다. 라벨이 없으면 빈 문자열이다.
 *
 * sourceTail 과 다른 점은 폴백뿐이다. sourceTail 은 라벨이 없을 때 절 전체를 돌려주는데,
 * 그것은 "출처 항목이 하나라도 있나"를 느슨하게 보는 hasSourceEntry 용 동작이다. 그 폴백을
 * URL 을 걷는 쪽이 받으면 본문에 인용된 이슈 트래커·커밋 링크까지 출처로 세게 된다.
 */
function sourceBlock(section) {
  const match = sourceLabelMatch(section);
  return match ? match[2] : '';
}

function hasSourceEntry(section) {
  return /-\s+(?:\[.+?\]\(https?:\/\/|.+?:\s+https?:\/\/)/.test(sourceTail(section));
}

function markdownSection(content, headingPattern, nextHeadingPattern = /^## /m) {
  const match = headingPattern.exec(content);
  if (!match) return '';
  const afterHeading = content.slice(match.index + match[0].length);
  const next = afterHeading.search(nextHeadingPattern);
  return next === -1 ? afterHeading : afterHeading.slice(0, next);
}

function briefingSection(markdown) {
  return markdownSection(markdown, /^##\s+1\.\s+.+$/m);
}

// Migrated daily pages have one navigation entry per preserved article, rather than a fixed
// three-line editorial briefing. All existing briefing formats keep their original count rule.
function issueHighlightsCount(markdown) {
  const heading = String(markdown).match(/^## 1\. (.+)$/m)?.[1];
  return [koLocale.issueCore, enLocale.issueCore, HAL_PRIORITIES_HEADING, enLocale.halPriorities].includes(heading?.trim()) ? mainArticleBlocks(markdown).length : null;
}

function hasReferencesSection(markdown) {
  const referencesLabelPattern = ['References', '참고자료', LEGACY_REFERENCES_LABEL].map(escapeRegExp).join('|');
  return new RegExp(`^##\\s+(${referencesLabelPattern})\\s*$`, 'm').test(markdown);
}

// 번호(`## N.`)가 붙었지만 기사가 아닌 절의 제목. 부분 문자열이 아니라 정확히 일치로만 거른다.
// 부분 문자열로 거르면 제목에 "GitHub Actions"·"실행"·"요약"이 든 기사가 검사를 건너뛴다(#1185,
// 실측: 2026-09-21호 4번 기사). 렌더러가 찍는 제목은 locale 상수에서 그대로 가져와 어긋나지 않게 한다.
// 번호로 거르지는 않는다: 브리핑을 번호 없이 찍던 형식에서는 `## 1.`이 첫 기사다
// (public-newsletter-validator.test.js의 "checks rendered markdown article 1").
const NON_ARTICLE_NUMBERED_TITLES = new Set([
  koLocale.weeklyCore,
  enLocale.weeklyCore,
  koLocale.issueCore,
  enLocale.issueCore,
  // 렌더러가 `## 1.`로 찍는 브리핑(newsletter-renderer.js briefingHeading).
  koLocale.briefing,
  koLocale.weeklyBriefing,
  enLocale.briefing,
  enLocale.weeklyBriefing,
  // 옛 판정기(validate-site·public-newsletter의 로컬 정의)가 거르던 비기사 제목.
  koLocale.references,
  enLocale.references,
  LEGACY_REFERENCES_LABEL,
  'Action Items',
  '실행 항목',
  LEGACY_ACTION_LABEL
]);

/**
 * 렌더된 뉴스레터 markdown에서 본문 기사 블록을 뽑는 정본 판정이다. 발행 검증(validate-site),
 * 생성 시점 terminal contract, 공개 본문 검사(public-newsletter), 게재 이력(published-article-urls)이
 * 모두 이 함수를 쓴다 — 검사마다 다른 기사 집합을 보지 않게 하려는 것이다.
 *
 * @param {string} markdown newsletter.md 전문
 * @returns {{heading: string, number: number, title: string, text: string}[]}
 */
function mainArticleBlocks(markdown) {
  const content = String(markdown || '');
  const matches = [...content.matchAll(/^##\s+(\d+)\.\s+(.+)$/gm)];
  const blocks = [];
  for (let i = 0; i < matches.length; i += 1) {
    const title = matches[i][2].trim();
    if (i === 0 && matches[i][1] === '1' && [HAL_PRIORITIES_HEADING, enLocale.halPriorities].includes(title)) continue;
    if (NON_ARTICLE_NUMBERED_TITLES.has(title)) continue;

    const start = matches[i].index + matches[i][0].length;
    const nextMatch = matches[i + 1];
    const end = nextMatch ? nextMatch.index : content.length;
    blocks.push({ heading: matches[i][0], number: Number(matches[i][1]), title, text: content.slice(start, end) });
  }
  return blocks;
}

function classTokenCount(content, className) {
  return [...String(content || '').matchAll(/class=["']([^"']*)["']/gi)]
    .filter(match => String(match[1] || '').split(/\s+/).includes(className)).length;
}

// 기사가 1건인 호는 "이번 주 핵심" 상자가 본문과 같은 내용만 반복하므로 렌더러가 상자를 넣지
// 않는다(소유자 결정, #1278). 그 경우에만 issue-briefing을 요구하지 않는다.
function missingIssueClasses(content) {
  const singleArticle = classTokenCount(content, 'issue-section') === 1;
  return REQUIRED_ISSUE_CLASSES.filter(className =>
    !(singleArticle && className === 'issue-briefing') && !hasClassToken(content, className));
}

function hasClassToken(content, className) {
  const classPattern = /class=["']([^"']*)["']/gi;
  let match;
  while ((match = classPattern.exec(String(content || ''))) !== null) {
    if (String(match[1] || '').split(/\s+/).includes(className)) return true;
  }
  return false;
}

// 발행 인덱스는 둘이고 규칙은 같다. daily는 품질 재계산이 읽는 정본이고, weekly는 홈·아카이브가
// 실제로 fetch하는 정본이다(index.html / archive.html). 한쪽만 스캔하면 다른 쪽에 미지원 계약
// 버전이 들어와도 게이트가 통과시킨다.
const NEWSLETTER_INDEX_PATHS = [
  'articles/data/newsletters.json',
  'articles/data/newsletters-weekly.json'
];

function validateNewsletterIndex(root, relativePath, errors) {
  const dataPath = path.join(root, ...relativePath.split('/'));
  if (!fs.existsSync(dataPath)) {
    errors.push(`Missing ${relativePath}`);
    return;
  }

  let newsletters = [];
  try {
    newsletters = readJson(dataPath);
  } catch (error) {
    errors.push(`Invalid JSON in ${relativePath}: ${error.message}`);
    return;
  }

  if (!Array.isArray(newsletters)) {
    errors.push(`${relativePath} must contain an array`);
    return;
  }

  const seenDates = new Set();
  for (const [index, item] of newsletters.entries()) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      errors.push(`${relativePath} entry ${index} must be an object.`);
      continue;
    }
    for (const field of REQUIRED_NEWSLETTER_FIELDS) {
      if (!(field in item)) {
        errors.push(`${relativePath} entry ${index} is missing "${field}"`);
      }
    }
    if (newsletterIndexContractVersion(item) === 0) {
      errors.push(
        `${relativePath} entry ${index} declares an unsupported public_contract_version ` +
        `"${item.public_contract_version}" (supported: ${PUBLIC_CONTRACT_VERSIONS.join(', ')})`
      );
    }
    if (!DATE_PATTERN.test(item.date || '')) {
      errors.push(`${relativePath} entry ${index} has invalid date: ${item.date}`);
    }
    if (seenDates.has(item.date)) {
      errors.push(`${relativePath} entry ${index} duplicates newsletter date: ${item.date}`);
    }
    seenDates.add(item.date);
    if (!Array.isArray(item.tags)) {
      errors.push(`${relativePath} entry ${index} tags must be an array`);
    }
    for (const key of ['html', 'md']) {
      if (!repoPath(root, item[key] || '')) {
        errors.push(`${relativePath} entry ${index} ${key} path escapes repository: ${item[key]}`);
      }
    }

    // coverage_mode는 discriminated union이다(리뷰 fix 3, 표시 계약 v2에서 unverified 추가).
    // legacy_rolling은 실제 ISO 주가 아닌 rolling 조회 범위를 담을 뿐이라 coverage_week_key를
    // 붙일 근거가 없다 — 있으면 잘못된 주 라벨을 보여주는 셈이므로 오류다. 대신 날짜
    // 2개(coverage_start_date/coverage_end_date)는 표시에 반드시 필요하므로 필수다.
    // unverified는 "대상 기간을 모른다"는 뜻 자체가 값이므로 coverage_week_key/날짜 3필드를
    // 하나라도 실으면 모순이다(모른다면서 날짜를 아는 셈이 된다) — 셋 다 금지한다.
    // 그 외(iso_week 또는 coverage_mode 부재)는 표시 계층(coverageDisplayBounds 등)이 3필드를
    // 원자적으로 판단하는 것과 같은 단위로, 하나라도 있으면 셋 다 있어야 한다는 기존 규칙을
    // 그대로 유지한다.
    if (item.coverage_mode === 'legacy_rolling') {
      if (item.coverage_week_key !== undefined) {
        errors.push(
          `${relativePath} entry ${index} coverage_mode=legacy_rolling must not include coverage_week_key`
        );
      }
      if (item.coverage_start_date === undefined || item.coverage_end_date === undefined) {
        errors.push(
          `${relativePath} entry ${index} coverage_mode=legacy_rolling requires coverage_start_date and coverage_end_date`
        );
      }
      if (item.coverage_start_date !== undefined && !DATE_PATTERN.test(item.coverage_start_date)) {
        errors.push(`${relativePath} entry ${index} has invalid coverage_start_date: ${item.coverage_start_date}`);
      }
      if (item.coverage_end_date !== undefined && !DATE_PATTERN.test(item.coverage_end_date)) {
        errors.push(`${relativePath} entry ${index} has invalid coverage_end_date: ${item.coverage_end_date}`);
      }
    } else if (item.coverage_mode === 'unverified') {
      for (const field of COVERAGE_DISPLAY_FIELDS) {
        if (item[field] !== undefined) {
          errors.push(`${relativePath} entry ${index} coverage_mode=unverified must not include ${field}`);
        }
      }
    } else {
      const hasAnyCoverageDisplayField = COVERAGE_DISPLAY_FIELDS.some(field => item[field] !== undefined);
      if (hasAnyCoverageDisplayField) {
        const missingCoverageDisplayFields = COVERAGE_DISPLAY_FIELDS.filter(field => item[field] === undefined);
        if (missingCoverageDisplayFields.length) {
          errors.push(
            `${relativePath} entry ${index} has partial coverage display fields ` +
            `(missing ${missingCoverageDisplayFields.join(', ')})`
          );
        }
        if (item.coverage_week_key !== undefined && !COVERAGE_WEEK_KEY_PATTERN.test(item.coverage_week_key)) {
          errors.push(`${relativePath} entry ${index} has invalid coverage_week_key: ${item.coverage_week_key}`);
        }
        if (item.coverage_start_date !== undefined && !DATE_PATTERN.test(item.coverage_start_date)) {
          errors.push(`${relativePath} entry ${index} has invalid coverage_start_date: ${item.coverage_start_date}`);
        }
        if (item.coverage_end_date !== undefined && !DATE_PATTERN.test(item.coverage_end_date)) {
          errors.push(`${relativePath} entry ${index} has invalid coverage_end_date: ${item.coverage_end_date}`);
        }
      }
    }
    if (item.coverage_mode !== undefined && !COVERAGE_MODE_VALUES.includes(item.coverage_mode)) {
      errors.push(`${relativePath} entry ${index} has invalid coverage_mode: ${item.coverage_mode}`);
    }
    if (item.generation_anchor_date !== undefined && !DATE_PATTERN.test(item.generation_anchor_date)) {
      errors.push(`${relativePath} entry ${index} has invalid generation_anchor_date: ${item.generation_anchor_date}`);
    }
  }
}

// briefingBulletCount는 일간호에서만 정확한 개수를 요구한다. 주간호는 그 주에 실린 기사 수만큼
// 브리핑 줄을 갖기 때문에(2026-W37은 5줄) 일간 규칙을 그대로 겨누면 정상 호가 오류로 잡힌다.
// null이면 개수를 세지 않고 "브리핑이 비어 있지 않다"만 확인한다 — 나머지 markdown 규칙
// (TODO 금지, 참고자료 섹션, 출처 heading, 출처 항목)은 주간호에도 그대로 유효하므로 남긴다.
function validateMarkdownStructure(date, markdown, errors, { briefingBulletCount = 3 } = {}) {
  const content = String(markdown || '');
  const highlightsCount = issueHighlightsCount(content);
  if (highlightsCount !== null) briefingBulletCount = highlightsCount;
  if (/\bTODO\b/.test(content)) {
    errors.push(`Published newsletter contains TODO: newsletters/${date}/newsletter.md`);
  }

  const briefing = briefingSection(content);
  if (!briefing) {
    errors.push(`Newsletter ${date} markdown missing briefing section`);
  } else {
    const briefingBullets = briefing
      .split('\n')
      .filter(line => /^- /.test(line.trim()));
    if (highlightsCount !== null) {
      const anchors = [...content.matchAll(/^<a id="(article-[^"]+)"><\/a>$/gm)].map(match => match[1]);
      const targets = briefingBullets.map(line => line.match(/\]\(#([^)]+)\)/)?.[1]);
      if (targets.some(target => !target || !anchors.includes(target)) || new Set(targets).size !== targets.length) {
        errors.push(`Newsletter ${date} issue highlights must link distinct preserved article anchors`);
      }
    }
    if (briefingBulletCount === null) {
      if (briefingBullets.length === 0) {
        errors.push(`Newsletter ${date} briefing section has no bullets`);
      }
    } else if (briefingBullets.length !== briefingBulletCount) {
      errors.push(`Newsletter ${date} must have exactly ${briefingBulletCount} briefing bullets, found ${briefingBullets.length}`);
    }
  }

  if (!hasReferencesSection(content)) {
    errors.push(`Newsletter ${date} markdown missing References/참고자료 section`);
  }

  for (const article of mainArticleBlocks(content)) {
    if (!hasAny(article.text, ['Sources', '출처', LEGACY_SOURCE_LABEL])) {
      errors.push(`Newsletter ${date} section missing sources heading: ${article.heading}`);
    }
    if (!hasSourceEntry(article.text)) {
      errors.push(`Newsletter ${date} article has no source entries: ${article.heading}`);
    }
  }
}

function attributedImageCaptions(figure) {
  const captions = [];
  let active = [];
  // Track same-tag nesting so a nested div cannot hide a later attribution link
  // in a legacy div caption. Only actual class/href attributes count.
  for (const tag of String(figure || '').matchAll(/<(\/?)([a-z][\w:-]*)\b([^>]*)>/gi)) {
    const name = tag[2].toLowerCase();
    if (tag[1]) {
      for (const caption of active) {
        if (caption.name === name && --caption.depth === 0) caption.closed = true;
      }
      active = active.filter(caption => caption.depth > 0);
      continue;
    }
    for (const caption of active) if (caption.name === name) caption.depth++;
    const attrs = Object.fromEntries([...tag[3].matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)]
      .map(attr => [attr[1].toLowerCase(), attr[2] ?? attr[3] ?? attr[4]]));
    if (String(attrs.class || '').split(/\s+/).includes('article-image-caption')) {
      const caption = { name, depth: 1, hasSourceLink: false };
      captions.push(caption);
      active.push(caption);
    }
    if (name === 'a' && /^https:\/\//i.test(attrs.href || '')) {
      for (const caption of active) caption.hasSourceLink = true;
    }
  }
  return captions.filter(caption => caption.hasSourceLink);
}

function validateArticleImages(relPath, html, root, errors) {
  const content = String(html || '');
  // Renderer figures are not nested. Keep captions inside the containing figure;
  // neither article sources nor a following figure can supply image attribution.
  const figures = [...content.matchAll(/<figure\b[^>]*>(?:(?!<figure\b)[\s\S])*?<\/figure\s*>/gi)];
  const imageTags = content.matchAll(/<img\b(?=[^>]*class=["'][^"']*\barticle-image\b)[^>]*>/gi);
  for (const imageMatch of imageTags) {
    const tag = imageMatch[0];
    const src = htmlAttr(tag, 'src');
    const alt = htmlAttr(tag, 'alt');
    const loading = htmlAttr(tag, 'loading');
    if (!src) {
      errors.push(`Newsletter article image missing src: ${relPath}`);
      continue;
    }
    if (/^data:/i.test(src) || /^http:/i.test(src)) {
      errors.push(`Newsletter article image uses disallowed URL scheme: ${relPath}`);
    }
    if (/^https:\/\//i.test(src)) {
      if (!isSafeExternalImageUrl(src) || REJECT_PATH_PATTERN.test(src)) {
        errors.push(`Newsletter article image uses rejected external URL: ${relPath}`);
      }
    } else {
      if (!isFallbackImagePath(src)) {
        errors.push(`Newsletter article image must be HTTPS or repo-local fallback: ${relPath}`);
      }
      const localPath = repoLocalPath(root, src);
      if (!localPath || !fs.existsSync(localPath)) {
        errors.push(`Newsletter article image fallback file is missing: ${relPath} (${src})`);
      }
    }
    if (!alt.trim()) {
      errors.push(`Newsletter article image missing alt text: ${relPath}`);
    }
    if (loading !== 'lazy') {
      errors.push(`Newsletter article image missing loading="lazy": ${relPath}`);
    }

    // 출처 캡션 규칙은 그림이 어디서 왔는지에 따라 방향이 반대입니다.
    //
    // - 기사 출처에서 가져온 그림: 출처 캡션을 반드시 붙인다.
    // - repo fallback 그림: 어느 출처에서도 오지 않았으므로 출처 캡션을 붙이면 안 된다.
    //
    // 두 방향을 다 검사해야 게이트가 닫힙니다. fallback 쪽을 검사에서 빼기만 하면, 가짜 출처
    // 캡션이 다시 생겨도 게이트가 통과시킵니다.
    const figure = figures.find(match => match.index < imageMatch.index
      && imageMatch.index + tag.length <= match.index + match[0].length);
    const captions = attributedImageCaptions(figure?.[0]);
    if (isFallbackImagePath(src)) {
      // 가짜 출처 캡션 금지는 발행 대상 호만이 아니라 모든 호에 적용합니다. 예전에는 이 규칙이
      // 생기기 전에 발행된 호 53건이 이미 이 캡션을 달고 있어서 발행 대상 호에만 적용했지만,
      // #863에서 그 53건을 지웠으므로 더 이상 예외를 둘 이유가 없습니다. 예외를 되살리면
      // 과거 호에 가짜 출처 캡션이 다시 들어가도 게이트가 통과시킵니다.
      // A fabricated fallback attribution is forbidden even in a non-semantic
      // caption element (for example, a legacy paragraph instead of figcaption).
      if (captions.length > 0) {
        errors.push(`Newsletter fallback article image must not carry a source attribution caption: ${relPath}`);
      }
    } else if (!captions.some(caption => caption.name === 'figcaption' && caption.closed)) {
      errors.push(`Newsletter article image missing caption attribution link: ${relPath}`);
    }
  }
}

function validateHtmlStructure(date, html, root, errors) {
  const content = String(html || '');
  const relPath = `newsletters/${date}/index.html`;
  if (!/<!doctype html>/i.test(content) || !/<html\b/i.test(content) || !/<\/html>/i.test(content)) {
    errors.push(`Newsletter HTML is structurally invalid: ${relPath}`);
  }

  const openAnchors = content.match(/<a\b/gi)?.length || 0;
  const closeAnchors = content.match(/<\/a>/gi)?.length || 0;
  if (openAnchors !== closeAnchors) {
    errors.push(`Anchor tag mismatch in ${relPath}`);
  }
  if (/\bTODO\b/.test(content)) {
    errors.push(`Published HTML contains TODO: ${relPath}`);
  }

  for (const className of missingIssueClasses(content)) {
    errors.push(`Newsletter HTML missing ${className}: ${relPath}`);
  }

  const sourceBlocks = [];
  const sourceClassPattern = /class=["'][^"']*source-list[^"']*["']/gi;
  let sourceMatch;
  while ((sourceMatch = sourceClassPattern.exec(content)) !== null) {
    sourceBlocks.push(content.slice(sourceMatch.index, sourceMatch.index + 1200));
  }
  if (sourceBlocks.length === 0) {
    errors.push(`Newsletter HTML has no source-list blocks: ${relPath}`);
  }
  for (const block of sourceBlocks) {
    if (!/<a\s+[^>]*href=["']https?:\/\//i.test(block)) {
      errors.push(`Newsletter HTML source-list has no source links: ${relPath}`);
    }
  }

  validateArticleImages(relPath, content, root, errors);
}

function validateSelectedImageContract(date, editor, root, errors) {
  if (!editor || !Array.isArray(editor.sections)) return;

  for (const [index, section] of editor.sections.entries()) {
    const label = section.headline || section.category || `section ${index + 1}`;
    const selectedImage = String(section.selectedImage || '').trim();
    if (!selectedImage) continue;

    const normalizedImage = selectedImage.replace(/\\/g, '/');
    if (/^https:\/\//i.test(normalizedImage)) {
      if (section.resolvedImage?.usedFallback === true) {
        errors.push(`Newsletter ${date} selectedImage still points to an external URL after fallback: ${label}`);
      }
      const imageCandidates = ensureArray(section.imageCandidates);
      if (!imageCandidates.some(image => image && image.url === selectedImage)) {
        errors.push(`Newsletter ${date} selectedImage is not in imageCandidates: ${label}`);
      }
      if (!isSafeExternalImageUrl(normalizedImage) || REJECT_PATH_PATTERN.test(normalizedImage)) {
        errors.push(`Newsletter ${date} selectedImage is not an allowed HTTPS article image: ${label}`);
      }
      for (const field of ['imageSource', 'imageAttribution', 'imageAlt', 'imageUsageDecisionReason']) {
        if (!String(section[field] || '').trim()) {
          errors.push(`Newsletter ${date} selectedImage missing ${field}: ${label}`);
        }
      }
      if (!/^https:\/\//i.test(String(section.imageSource || '').trim())) {
        errors.push(`Newsletter ${date} selectedImage imageSource must be an HTTPS URL: ${label}`);
      }
      if (!['unknown', 'allowed'].includes(section.imageLicenseStatus || '')) {
        errors.push(`Newsletter ${date} selectedImage has invalid imageLicenseStatus: ${label}`);
      }
      continue;
    }

    if (!isFallbackImagePath(normalizedImage)) {
      errors.push(`Newsletter ${date} selectedImage must be HTTPS or repo-local fallback: ${label}`);
    }
    const localPath = repoLocalPath(root, selectedImage);
    if (!localPath || !fs.existsSync(localPath)) {
      errors.push(`Newsletter ${date} selectedImage fallback file is missing: ${label} (${selectedImage})`);
    }
    if (section.resolvedImage?.usedFallback !== true) {
      errors.push(`Newsletter ${date} fallback selectedImage missing resolvedImage.usedFallback=true: ${label}`);
    }
    const resolvedUrl = section.resolvedImage?.url || section.resolvedImage?.src || '';
    if (resolvedUrl !== selectedImage) {
      errors.push(`Newsletter ${date} fallback selectedImage does not match resolvedImage.url: ${label}`);
    }
  }
}

function validateNewsletterIndexes(root = process.cwd(), errors = []) {
  for (const relativePath of NEWSLETTER_INDEX_PATHS) {
    validateNewsletterIndex(root, relativePath, errors);
  }
  return errors;
}

function validateRenderedIssueStructure({
  date,
  editor = null,
  markdown = '',
  html = '',
  root = process.cwd(),
  validateDataIndex = true,
  briefingBulletCount = 3
} = {}) {
  editor = toLegacyEditorIssue(editor, { date });
  const errors = [];
  const issueDate = date || editor?.date || 'unknown';

  if (validateDataIndex) {
    validateNewsletterIndexes(root, errors);
  }
  validateMarkdownStructure(issueDate, markdown, errors, { briefingBulletCount });
  validateHtmlStructure(issueDate, html, root, errors);
  validateSelectedImageContract(issueDate, editor, root, errors);

  return {
    ok: errors.length === 0,
    errors,
    text: errors.length > 0 ? errors.map(error => `- ${error}`).join('\n') : 'Rendered issue structure validation passed.'
  };
}

module.exports = {
  HAL_PRIORITIES_HEADING,
  REQUIRED_ISSUE_CLASSES,
  missingIssueClasses,
  hasAny,
  hasClassToken,
  validateArticleImages,
  validateNewsletterIndexes,
  newsletterIndexContractVersion,
  mainArticleBlocks,
  issueHighlightsCount,
  sourceBlock,
  validateRenderedIssueStructure
};
