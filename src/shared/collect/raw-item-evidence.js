'use strict';

const { CANDIDATE_TEXT_MAX_LENGTH } = require('../common/summary-truncation');
const { resolveCandidateDateEvidence } = require('../common/date-signals');
const { ROUNDUP_BEHAVIOR_CHANGE_PATTERN } = require('./roundup-child-topic-extractor');
const { STRONG_CAMERA_DRIVER_PATTERNS, detectNativeAndroidToolingWorkflow } = require('../domain/aosp-camera-scope');

const FEED_HINTS = [
  {
    match: 'android-developers.googleblog.com',
    feed: 'https://android-developers.googleblog.com/feeds/posts/default?alt=rss'
  },
  {
    match: 'isocpp.org/blog',
    feed: 'https://isocpp.org/blog/rss/category/news'
  },
  {
    match: 'github.blog/changelog',
    feed: 'https://github.blog/changelog/feed/'
  },
  {
    match: 'developers.googleblog.com',
    feed: 'https://developers.googleblog.com/feeds/posts/default?alt=rss'
  },
  {
    match: 'openai.com/news',
    feed: 'https://openai.com/news/rss.xml'
  }
];
const WATCH_SOURCE_MODES = new Set(['release-note-watch', 'documentation-watch', 'homepage-watch']);
const WATCH_CANDIDATE_MODES = new Set(['html-watch-page', 'release-note-page', 'homepage-watch']);
const FINAL_SELECTION_ELIGIBILITIES = new Set(['main', 'short', 'watchlist', 'exclude']);
const FALLBACK_INELIGIBLE_SOURCE_KINDS = new Set(['documentation_page', 'rolling_page', 'blog_index']);
// seed 레인에서 파서 항목 없이 seed 주소 자체를 후보로 삼을 때의 출처 종류. 사람이 고른 문서 한 건이므로
// 등록부 감시 페이지(rolling_page 등)가 아니라 날짜 항목과 같은 근거(날짜·컴포넌트·동작 변경)를 요구한다.
const SEED_PAGE_SOURCE_KIND = 'seed_page';
const ITEM_LEVEL_SOURCE_KINDS = new Set(['rss_item', 'release_note_item', 'blog_post_item', SEED_PAGE_SOURCE_KIND]);
const VERSION_OR_RELEASE_PATTERN = /\b(?:Android\s+\d+(?:\s+QPR\d+)?|Android\s+CLI\s+\d+(?:\.\d+){0,2}|CameraX\s+\d+\.\d+\.\d+(?:[-\w.]*)?|Media3\s+\d+\.\d+\.\d+(?:[-\w.]*)?|LLVM\s+\d+\.\d+(?:\.\d+)?|libcamera\s+v?\d+\.\d+(?:\.\d+)?|v?\d+\.\d+\.\d+(?:[-\w.]*)?|release notes?|security bulletin|stable\s+\d+(?:\.\d+)*)\b/i;
const API_OR_COMPONENT_PATTERN = /\b(?:CameraX|androidx\.camera|Camera2|Camera HAL|AOSP Camera|CDD|CTS|VTS|Camera ITS|Android framework|Android Security Bulletin|MediaCodec|Media3|MediaRecorder|MediaStore|Photo\s+Picker|SurfaceView|TextureView|WebRTC|A\/V\s+Sync|AV\s+sync|Android Studio|Android CLI|Google AI Studio|Gemini in Android Studio|Android Gradle Plugin|AGP|Gradle|libcamera|V4L2|media controller|image sensor|ISP|MIPI\s*CSI-?2|DMA-?BUF|SoC|CPU|GPU|NPU|DSP|DVFS|EAS|LLVM|Clang|GCC|NDK|JNI|SDK|API)\b/i;
// #976: revert는 커널·libcamera에서 흔한 변경 형태다. 이 어휘가 없으면 실제 동작 변경을 서술한
// 되돌림 릴리스가 근거 미달로 떨어지고, 아무 사실도 말하지 않는 템플릿 문장이 `release` 한 단어로
// 대신 통과하는 역전이 생긴다.
const BEHAVIOR_CHANGE_PATTERN = /\b(?:add(?:ed|s)?|change(?:d|s)?|fix(?:ed|es)?|remove(?:d|s)?|revert(?:ed|s)?|deprecat(?:ed|es)|support(?:ed|s)?|update(?:d|s)?|improve(?:d|s|ment)?|migrat(?:ed|es|ion)|accelerat(?:e|ed|es|ing)|build(?:s|ing)?|test(?:s|ing)?|debug(?:s|ging)?|profil(?:e|ed|es|ing)|stable|security|vulnerability|CVE|bulletin|release(?:d|s)?|compatibility|requirement|API|behavior)\b/i;

// #975: 마크업 제거와 HTML entity 해제는 서로 다른 일이라 따로 부를 수 있어야 한다. 피드 블록을
// 읽는 파서는 둘 다 필요하지만, 이미 entity가 풀린 텍스트를 받는 normalizeCandidate는 마크업
// 제거만 필요하다. 둘을 묶어 두면 entity 해제가 두 번 걸리고, 첫 해제로 되살아난 본문의 꺾쇠
// 표기(`Signed-off-by: … <naush@raspberrypi.com>`)가 두 번째 마크업 제거에 삼켜진다.
//
// 태그 판정을 이름 꼴(`[a-zA-Z]`로 시작하고 그 뒤가 공백·`/`·`>`)로 제한하는 것도 같은 이유다.
// `<naush@raspberrypi.com>`은 이름 뒤에 `@`가 와서 태그가 아니고, `<p>`·`</p>`·`<br />`·
// `<a href="…">`는 태그다. 태그를 빈 문자열이 아니라 공백으로 치환하는 이유는
// `now<br />embedded`에서 단어가 붙지 않게 하기 위해서다.
const MARKUP_PATTERN = /<!--[\s\S]*?-->|<![^>]*>|<\/?[a-zA-Z][a-zA-Z0-9:._-]*(?:\s[^<>]*)?\/?>/g;

// `String(value || '')`로 받는다. `String(null)`은 `'null'`이라, 이 자리에서 String(value)만
// 쓰면 title이나 summary가 null인 후보에서 리터럴 "null"이 영속 후보로 들어간다. 옛 decode는
// null에 `.replace`를 걸어 예외로 죽었으므로, 조용히 문자열을 오염시키는 쪽으로 바뀌지 않게 한다.
function stripMarkup(value = '') {
  return String(value || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(MARKUP_PATTERN, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function feedFor(url) {
  const hint = FEED_HINTS.find(item => url.includes(item.match));
  return hint ? hint.feed : null;
}

function sourceFeed(source) {
  return source.rssUrl || (source.allowFeedHint ? feedFor(source.url) : null);
}

function normalizeCollectionModeHint(value) {
  const normalized = String(value || '').trim().toLowerCase().replace(/_/g, '-');
  const aliases = {
    rss: 'rss-source',
    feed: 'rss-source',
    'rss-item': 'rss-source',
    release: 'release-note-watch',
    'release-note': 'release-note-watch',
    'release-notes': 'release-note-watch',
    changelog: 'release-note-watch',
    documentation: 'documentation-watch',
    docs: 'documentation-watch',
    doc: 'documentation-watch',
    homepage: 'homepage-watch',
    home: 'homepage-watch',
    blog: 'homepage-watch',
    media: 'media-lead',
    'media-source': 'media-lead',
    lead: 'media-lead'
  };
  const mode = aliases[normalized] || normalized;
  return ['rss-source', 'release-note-watch', 'documentation-watch', 'homepage-watch', 'media-lead'].includes(mode)
    ? mode
    : '';
}

function sourceCollectionMode(source) {
  if (source.collectionModeHint) return source.collectionModeHint;
  if (source.rssUrl || sourceFeed(source)) return 'rss-source';
  const value = `${source.id || ''} ${source.name || ''} ${source.url || ''} ${source.reliability || ''}`;
  if (/release|changelog|bulletin|securityupdate|linuxchanges|latest-updates|what'?s new/i.test(value)) {
    return 'release-note-watch';
  }
  if (/documentation|docs\/core\/camera|introduction|cdd|compatibility\/cdd|newsletter/i.test(value)) {
    return 'documentation-watch';
  }
  if (/media|newsletter|community|lwn|phoronix|infoq|register|stack|spectrum|eetimes|embedded|zdnet|yozm/i.test(value)) {
    return 'media-lead';
  }
  return 'homepage-watch';
}

function firstMatch(pattern, value) {
  const match = String(value || '').match(pattern);
  return match ? match[0] : '';
}

function firstBehavior(value) {
  const sentences = String(value || '')
    .split(/(?<=[.!?])\s+|[•\n]/)
    .map(item => item.trim())
    .filter(Boolean);
  return sentences.find(sentence => BEHAVIOR_CHANGE_PATTERN.test(sentence)) || sentences[0] || '';
}

function isOfficialAndroidDeveloperSource(source = {}, raw = {}) {
  const sourceIdentity = [
    source.id,
    source.name
  ].map(item => String(item || '')).join(' ');
  const sourceUrls = [
    source.id,
    source.name,
    source.url,
    source.sourceUrl,
    raw.url,
    raw.sourceUrl,
    raw.source_url
  ].map(item => String(item || '')).join(' ');
  return /\bandroid-developers-blog\b|Android Developers Blog/i.test(sourceIdentity) ||
    /android-developers\.googleblog\.com/i.test(sourceUrls);
}

function nativeAndroidToolingEvidence(raw = {}, source = {}, title = '', summary = '') {
  const candidate = {
    ...raw,
    title,
    summary,
    source: source.name,
    source_name: source.name,
    category: source.category,
    source_category: source.category,
    section: source.section,
    source_section: source.section,
    usageHint: source.usageHint,
    source_usage_hint: source.usageHint
  };
  const detected = detectNativeAndroidToolingWorkflow(candidate);
  return {
    ...detected,
    official_android_developer_source: isOfficialAndroidDeveloperSource(source, raw),
    eligible: detected.detected && isOfficialAndroidDeveloperSource(source, raw)
  };
}

// #976: 수집기가 출처 본문 대신 채워 넣은 템플릿 문장인지 판정한다. 표식(collector_template_sentence)이
// 필드 이름이 아니라 문장 텍스트인 이유는, 같은 문장이 behavior_change로도 summary로도 흘러오기
// 때문이다. 표식을 다는 쪽은 그 문장을 만든 수집기다.
//
// 비교가 성립하려면 표식과 판정 입력이 같은 변환을 거쳐야 한다. 판정 입력 중 summary 계열은
// normalizeCandidate가 stripMarkup()을 한 번 더 걸어 만든 값이고, stripMarkup()은 태그 꼴 구간을
// 공백으로 지운다. 그래서 표식 원문과 stripMarkup()을 한 번 건 형태를 둘 다 본다. 릴리스 이름은
// 자유 텍스트라 꺾쇠도 합법이다(`v1.0 <experimental>`).
//
// 조각 비교를 접두(startsWith)로 하는 이유는 두 가지 절단이 모두 앞 조각을 남기기 때문이다.
// normalizeCandidate의 500자 상한이 뒤를 자르고, firstBehavior의 문장 분할은 첫 문장을 돌려준다
// (표식은 언제나 "Released"로 시작하고 그 낱말이 어휘 패턴에 걸리므로 첫 문장에서 탐색이 끝난다).
// 남는 한계: 표식의 중간이나 뒷 조각만 남은 값은 못 잡는다. 지금 판정 경로는 그런 값을 만들지
// 않지만, 새 후보 칸이 생기면 여기도 함께 봐야 한다.
function collapseWhitespace(value) {
  return String(value).replace(/\s+/g, ' ').trim();
}

function isCollectorTemplateSentence(raw, value) {
  const candidate = collapseWhitespace(value);
  const template = collapseWhitespace(raw?.collector_template_sentence);
  if (!candidate || !template) return false;
  return template.startsWith(candidate) || stripMarkup(template).startsWith(candidate);
}

// #1076: 일부 수집기는 title을 `${source.name} - ${tag}` 형태로 조립한다. 그 접두부는 출처가 쓴
// 문장이 아니라 수집기 저작물이므로 동작 변경 근거로 세지 않는다. summary가 비어 판정이 title로
// 폴백할 때 접두부가 남아 있으면, 소스 이름에 든 낱말이 BEHAVIOR_CHANGE_PATTERN에 걸려 아무
// 사실도 말하지 않는 후보가 근거를 얻는다(이 주석 작성 시점 실측으로 등록부 73개 중 19개).
// 이 헬퍼가 다루는 것은 위 접두부 형태뿐이다. 다른 구분자로 title을 조립하는 수집기도 있으나,
// 그쪽은 raw.behavior_change를 직접 채우므로 title 폴백 경로에 닿지 않는다.
// 떼는 것은 접두부뿐이고, 제목의 나머지는 종전대로 근거 후보로 남는다.
const COLLECTOR_TITLE_PREFIX_SEPARATOR = ' - ';

function withoutCollectorSourceNamePrefix(title, source) {
  const value = String(title || '');
  const sourceName = String(source?.name || '').trim();
  if (!sourceName) return value;
  const prefix = `${sourceName}${COLLECTOR_TITLE_PREFIX_SEPARATOR}`;
  return value.startsWith(prefix) ? value.slice(prefix.length).trim() : value;
}

// These workflow changes must be present in the extracted article body, rather
// than inferred from a title, model name, or registry hint.
function hasExtractedWorkflowBehavior(raw, behaviorChange) {
  const workflowSections = raw?.source_extraction?.workflow?.sections;
  if (raw.sourceKind !== 'blog_post_item' || !behaviorChange || !Array.isArray(workflowSections) ||
    !workflowSections.some(section => (section.items || []).some(item =>
      String(item.text || '').includes(behaviorChange)))) {
    return false;
  }
  return /\b(?:works?|pairs?|runs?|used)\b[^\n]{0,160}\bas a subagent\b[^\n]{0,80}\bcoding\b/i.test(behaviorChange) ||
    (/\b(?:CI|tests?|build|code review|pull requests?|PRs?)\b/i.test(behaviorChange) &&
      /\b(?:increas(?:e|es|ed|ing)|reduc(?:e|es|ed|ing)|scal(?:e|es|ed|ing)|automat(?:e|es|ed|ing)|accelerat(?:e|es|ed|ing))\b/i.test(behaviorChange));
}

function hasBehaviorChangeForRaw(raw, behaviorChange) {
  const passages = raw?.source_extraction?.platform?.paragraphs;
  if (raw.sourceKind === 'blog_post_item' && Array.isArray(passages) &&
      passages.some(value => stripMarkup(value).slice(0, CANDIDATE_TEXT_MAX_LENGTH).trim() === behaviorChange) &&
      /\b(?:SurfaceView|SurfaceControl)\b.{0,90}\bnow exposes?\s+registerOnJankDataListener\b/i.test(behaviorChange) &&
      /\bcamera viewfinders?\b/i.test(behaviorChange)) return true;
  if (raw?.source_extraction?.mode === 'roundup_child_topic') {
    return ROUNDUP_BEHAVIOR_CHANGE_PATTERN.test(behaviorChange);
  }
  return hasExtractedWorkflowBehavior(raw, behaviorChange) || BEHAVIOR_CHANGE_PATTERN.test(behaviorChange);
}

// 컨텍스트 스팬 패턴(예: /\bLinux\b[^.\n]{0,120}\bcamera subsystem\b/)의 매치는 문장 조각이라
// component 라벨로 부적합하다. 토큰/짧은 구절 매치만 evidence 라벨로 채택한다(그 외는 커밋 전과
// 동일하게 미인정 유지).
const MAX_DRIVER_COMPONENT_LABEL_LENGTH = 48;

function componentFromText(value, source) {
  const match = firstMatch(API_OR_COMPONENT_PATTERN, value);
  if (match) return match;
  // #805: rkisp1/camss처럼 "ISP"가 토큰 내부에 있는 벤더 드라이버명은 위 패턴의 \bISP\b가 놓친다.
  // 분류기·스코어러(#744/#792)와 같은 단일출처 어휘로 fallback해 세 소비자의 인식 범위를 정합시킨다.
  for (const pattern of STRONG_CAMERA_DRIVER_PATTERNS) {
    const driverMatch = firstMatch(pattern, value);
    if (driverMatch && driverMatch.length <= MAX_DRIVER_COMPONENT_LABEL_LENGTH) return driverMatch;
  }
  return '';
}

function inferFallbackSourceKind(source) {
  const url = source.url || source.sourceUrl || '';
  const id = source.id || '';
  const name = source.name || '';
  if (/documentation|docs\/core\/camera|introduction|cdd|compatibility\/cdd/i.test(`${id} ${url} ${name}`)) {
    return 'documentation_page';
  }
  if (/blog|news-and-blog|research\.google\/blog|deepmind\.google\/blog/i.test(`${id} ${url} ${name}`)) {
    return 'blog_index';
  }
  return 'rolling_page';
}

function fallbackCandidateCollectionMode(source) {
  const mode = sourceCollectionMode(source);
  if (mode === 'release-note-watch') return 'release-note-page';
  if (mode === 'homepage-watch' || mode === 'media-lead') return 'homepage-watch';
  return 'html-watch-page';
}

function candidateCollectionMode(raw, source, sourceKind) {
  const explicit = String(raw.collectionMode || raw.collection_mode || '').trim();
  if (explicit) return explicit;
  if (sourceKind === 'rss_item') return 'rss-item';
  if (sourceKind === 'release_note_item') return 'release-note-item';
  if (sourceKind === 'blog_post_item') return 'article-item';
  return fallbackCandidateCollectionMode(source);
}

function hasConcreteReleaseEvidence(metadata) {
  return metadata.has_published_date &&
    metadata.has_version_or_release &&
    metadata.has_api_or_component &&
    metadata.has_behavior_change;
}

function selectionExclusionReason(classification, metadata) {
  if (classification.finalSelectionEligibility === 'main') return 'Eligible for main article selection.';
  if (classification.finalSelectionEligibility === 'short') return 'Eligible for short newsletter use.';
  if (classification.isWatchPage && !classification.hasDatedEvidence) {
    return 'No RSS item, no published date, no concrete release/API/behavior change detected.';
  }
  if (classification.finalSelectionEligibility === 'watchlist') {
    return 'Watchlist/reference material; select only after extracting concrete dated release/API/behavior evidence.';
  }
  if (metadata.source_gap_risk) {
    return 'Excluded from main/short selection because source evidence is incomplete or source-gap risk is present.';
  }
  return 'Excluded or low-confidence item below the main/short candidate tier.';
}

function evidenceSignalKindFor(classification, metadata) {
  if (classification.hasDatedEvidence && classification.collectionMode === 'release-note-item') return 'dated-release-evidence';
  if (classification.hasDatedEvidence && classification.collectionMode === 'rss-item') return 'dated-rss-article';
  if (classification.hasDatedEvidence) return 'dated-concrete-evidence';
  if (classification.isWatchPage) return 'undated-watch-page';
  if (metadata.evidence_score >= 4) return 'partial-evidence';
  return 'low-confidence';
}

function classifySelection(raw, source, metadata, score, candidateOnly) {
  const sourceMode = sourceCollectionMode(source);
  let collectionMode = candidateCollectionMode(raw, source, metadata.source_kind);
  if (metadata.source_role === 'reference_index' || metadata.source_role === 'official_documentation_reference') {
    const classification = {
      collectionMode,
      sourceCollectionMode: sourceMode,
      isArticleCandidate: false,
      isWatchPage: true,
      hasDatedEvidence: false,
      finalSelectionEligibility: 'exclude'
    };
    return {
      ...classification,
      evidenceSignalKind: 'reference-index',
      selectionExclusionReason: 'Reference index source; use only as context/background and exclude from final article inputs.'
    };
  }
  const isReleaseNoteItem = metadata.source_kind === 'release_note_item';
  const isDatedArticleItem = ['rss_item', 'blog_post_item'].includes(metadata.source_kind);
  const releaseNoteItemHasConcreteEvidence = isReleaseNoteItem && hasConcreteReleaseEvidence(metadata);
  if (isReleaseNoteItem && sourceMode === 'release-note-watch' && !releaseNoteItemHasConcreteEvidence) {
    collectionMode = 'release-note-page';
  }
  const isWatchPage = WATCH_CANDIDATE_MODES.has(collectionMode) || FALLBACK_INELIGIBLE_SOURCE_KINDS.has(metadata.source_kind);
  const hasDatedEvidence = isWatchPage || isReleaseNoteItem
    ? hasConcreteReleaseEvidence(metadata)
    : isDatedArticleItem ? metadata.has_published_date : hasConcreteReleaseEvidence(metadata);
  const isArticleCandidate = Boolean(raw.url) &&
    !candidateOnly &&
    !isWatchPage &&
    (isReleaseNoteItem ? hasDatedEvidence : isDatedArticleItem && metadata.has_published_date);
  let finalSelectionEligibility = 'exclude';

  if (isWatchPage && !hasDatedEvidence) {
    finalSelectionEligibility = 'watchlist';
  } else if (metadata.source_gap_risk || candidateOnly || !hasDatedEvidence) {
    finalSelectionEligibility = isWatchPage ? 'watchlist' : 'exclude';
  } else if (score >= 80) {
    finalSelectionEligibility = 'main';
  } else if (score >= 50) {
    finalSelectionEligibility = 'short';
  }

  if (!FINAL_SELECTION_ELIGIBILITIES.has(finalSelectionEligibility)) {
    finalSelectionEligibility = 'exclude';
  }

  const classification = {
    collectionMode,
    sourceCollectionMode: sourceMode,
    isArticleCandidate,
    isWatchPage,
    hasDatedEvidence,
    finalSelectionEligibility
  };
  return {
    ...classification,
    evidenceSignalKind: evidenceSignalKindFor(classification, metadata),
    selectionExclusionReason: selectionExclusionReason(classification, metadata)
  };
}

function evidenceMetadata(raw, source, title, summary, score, candidateOnly) {
  const sourceKind = raw.sourceKind || raw.source_kind || inferFallbackSourceKind(source);
  const sourceRole = String(raw.sourceRole || raw.source_role || source.sourceRole || source.source_role || '').trim();
  const evidenceText = `${title} ${summary} ${raw.version_or_release || ''} ${raw.api_or_component || ''} ${raw.behavior_change || ''}`;
  const toolingEvidence = nativeAndroidToolingEvidence(raw, source, title, summary);
  const versionOrRelease = String(raw.version_or_release || firstMatch(VERSION_OR_RELEASE_PATTERN, evidenceText)).trim();
  const apiOrComponent = String(
    raw.api_or_component ||
    componentFromText(evidenceText, source) ||
    (toolingEvidence.eligible ? 'Android native tooling workflow' : '')
  ).trim();
  // 동작 변경 문장의 후보 순서는 종전과 같다(raw 필드 → summary/title에서 뽑은 첫 문장 → tooling 문장).
  //
  // raw.behavior_change 도 summary 와 **같은** 변환을 거친다: 마크업 제거 + 같은 길이 상한.
  // 두 칸에 같은 문장이 흘러오는데 한쪽만 정규화하면 판정이 갈린다 — 본문이 `<fix>` 처럼 마크업
  // 한 덩어리일 때 summary 는 비어 근거가 되지 못하는데 raw 필드는 그대로 남아 `fix` 한 낱말로
  // 게이트를 통과했다. 표식 비교(isCollectorTemplateSentence)도 정규화된 값끼리 해야 어긋나지
  // 않는다. 길이 상한을 함께 맞추는 이유도 같다: 긴 본문에서 두 칸이 서로 다른 지점에서 잘리면
  // 표식·게이트가 다시 다른 문자열을 보게 된다.
  const behaviorChangeTexts = titleFallback => [
    stripMarkup(raw.behavior_change).slice(0, CANDIDATE_TEXT_MAX_LENGTH),
    firstBehavior(summary || titleFallback),
    toolingEvidence.eligible ? 'Official Android tooling article describes native Android app workflow behavior.' : ''
  ].map(value => String(value || ''));
  const behaviorChange = (behaviorChangeTexts(title).find(value => value) || '').trim();
  // #976: 수집기가 만든 템플릿 문장은 출처가 말한 사실이 아니므로 동작 변경 근거로 세지 않는다.
  // 수집기가 collector_template_sentence로 그 문장을 표식해 주면 여기서 건너뛰고 다음 후보 문장을
  // 본다. 본문이 없는 릴리스는 summary도 같은 문장이라, 표식이 raw 필드와 firstBehavior 칸을 함께
  // 걸러 낸다.
  // 표식이 없는 후보의 판정 경로는 그대로다 — 어휘 패턴은 건드리지 않았다.
  //
  // #1076: 같은 이유로, title 폴백에서는 수집기가 붙인 `${source.name} - ` 접두부를 뺀 제목을 본다.
  // 보고되는 behavior_change 값은 종전 그대로다(하류 소비자가 읽는 값이라 판정만 바꾼다).
  const behaviorChangeEvidence = (behaviorChangeTexts(withoutCollectorSourceNamePrefix(title, source))
    .find(value => value && !isCollectorTemplateSentence(raw, value)) || '').trim();
  // 정본이 판정한다. raw.published_date/publishedAt/published_at 중 실제로 파싱되는 값만
  // "발행일 있음"으로 인정한다(resolveCandidateDateEvidence가 못 읽으면 effective_date로
  // 넘어가는데, 여기서는 그것도 publish_ready_date_evidence 기준으로 함께 본다).
  const hasPublishedDate = resolveCandidateDateEvidence(raw).publish_ready_date_evidence;
  const hasVersionOrRelease = Boolean(versionOrRelease);
  const hasApiOrComponent = Boolean(apiOrComponent);
  const hasBehaviorChange = Boolean(behaviorChangeEvidence && hasBehaviorChangeForRaw(raw, behaviorChangeEvidence));
  const evidenceScore =
    (hasPublishedDate ? 2 : 0) +
    (hasVersionOrRelease ? 2 : 0) +
    (hasApiOrComponent ? 2 : 0) +
    (hasBehaviorChange ? 2 : 0);
  const fallbackIneligible = FALLBACK_INELIGIBLE_SOURCE_KINDS.has(sourceKind);
  const itemLevel = ITEM_LEVEL_SOURCE_KINDS.has(sourceKind);
  const releaseNoteItemMissingEvidence = sourceKind === 'release_note_item' &&
    (!hasPublishedDate || !hasVersionOrRelease || !hasApiOrComponent || !hasBehaviorChange);
  const datedItemMissingEvidence = itemLevel &&
    sourceKind !== 'release_note_item' &&
    (!hasPublishedDate || !hasApiOrComponent || !hasBehaviorChange);
  const officialDatedNativeTooling = toolingEvidence.eligible && hasPublishedDate && hasApiOrComponent && hasBehaviorChange;
  const parserItemMissingCoreEvidence = !officialDatedNativeTooling &&
    (releaseNoteItemMissingEvidence || datedItemMissingEvidence);
  const referenceIndex = sourceRole === 'reference_index' || sourceRole === 'official_documentation_reference';
  const sourceGapRisk = referenceIndex || fallbackIneligible || parserItemMissingCoreEvidence || evidenceScore < 6;
  const mainEligible = !referenceIndex && !candidateOnly && !sourceGapRisk && evidenceScore >= 6 && score >= 30;

  return {
    source_kind: sourceKind,
    source_role: sourceRole,
    version_or_release: versionOrRelease,
    api_or_component: apiOrComponent,
    behavior_change: behaviorChange,
    has_published_date: hasPublishedDate,
    has_version_or_release: hasVersionOrRelease,
    has_api_or_component: hasApiOrComponent,
    has_behavior_change: hasBehaviorChange,
    source_gap_risk: sourceGapRisk,
    main_eligible: mainEligible,
    briefing_only: sourceGapRisk && !mainEligible,
    reference_only: referenceIndex || fallbackIneligible || (sourceGapRisk && evidenceScore < 4),
    evidence_score: evidenceScore,
    source_hint_api_or_component: source.category,
    native_android_tooling: toolingEvidence
  };
}

function sourceExtractionSections(raw) {
  return [
    ...(Array.isArray(raw?.source_extraction?.release?.sections) ? raw.source_extraction.release.sections : []),
    ...(Array.isArray(raw?.source_extraction?.minor_line_context?.sections) ? raw.source_extraction.minor_line_context.sections : [])
  ];
}

function sourceExtractionBullet(raw) {
  for (const section of sourceExtractionSections(raw)) {
    for (const item of Array.isArray(section?.items) ? section.items : []) {
      const value = String(item?.text || item?.source_text || '').trim();
      if (value) return value;
    }
  }
  return '';
}

function sourceExtractionBackfill(raw) {
  const extraction = raw?.source_extraction || {};
  const release = extraction.release || {};
  const bullet = sourceExtractionBullet(raw);
  return {
    ...raw,
    publishedAt: String(release.date || raw.publishedAt || raw.published_date || '').trim(),
    version_or_release: String(release.version || raw.version_or_release || '').trim(),
    api_or_component: String(release.component || raw.api_or_component || '').trim(),
    behavior_change: String(bullet || raw.behavior_change || '').trim(),
    summary: String(bullet || raw.summary || '').trim(),
    relevanceBucketHint: raw.relevanceBucketHint,
    relevance_bucket_hint: raw.relevance_bucket_hint
  };
}

// 여기 들어오는 값은 파서나 소스별 수집기가 이미 entity를 푼 텍스트다. 남은 일은 그 해제로
// 리터럴이 된 마크업을 걷어내는 것뿐이라 stripMarkup만 건다(#975).
function rawItemText(input) {
  const raw = sourceExtractionBackfill(input);
  const strippedSummary = stripMarkup(raw.summary);
  return {
    raw,
    title: stripMarkup(raw.title),
    strippedSummary,
    summary: strippedSummary.slice(0, CANDIDATE_TEXT_MAX_LENGTH)
  };
}

// 파서 항목 하나의 근거 판정. seed 레인도 목록 수집과 같은 입력 정규화(backfill·마크업 제거·길이
// 상한)를 거쳐 같은 점수를 받도록 normalizeCandidate와 같은 경로를 쓴다.
function rawItemEvidenceMetadata(input, { score = 0, candidateOnly = false } = {}) {
  const { raw, title, summary } = rawItemText(input);
  return evidenceMetadata(raw, raw.source || {}, title, summary, score, candidateOnly);
}

module.exports = {
  SEED_PAGE_SOURCE_KIND,
  stripMarkup,
  feedFor,
  sourceFeed,
  normalizeCollectionModeHint,
  hasExtractedWorkflowBehavior,
  componentFromText,
  inferFallbackSourceKind,
  fallbackCandidateCollectionMode,
  hasConcreteReleaseEvidence,
  selectionExclusionReason,
  classifySelection,
  evidenceMetadata,
  rawItemText,
  rawItemEvidenceMetadata
};
