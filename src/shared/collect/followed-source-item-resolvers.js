// 일부 공식 소스는 인덱스 페이지(월별/아카이브 링크)만 연결돼 있어 인덱스 파싱만으로는
// dated 증거를 못 만든다(source-gap). 소스별로 최신 상세 페이지를 따라가 dated 후보를 만드는
// followed-source 리졸버를 source.id 기준 레지스트리 테이블로 디스패치한다. 새 리졸버를 추가할 때
// collect 디스패치 코드를 고치지 않고 이 테이블에만 항목을 더하면 된다(OCP).
const { resolveSecurityBulletinCveItems } = require('./security-bulletin-cve');
const { resolveMediatekSecurityBulletinItems } = require('./mediatek-security-bulletin');
const { resolveQualcommSecurityBulletinItems } = require('./qualcomm-security-bulletin');
const { resolveAospSiteUpdateItems } = require('./aosp-site-update-dates');
const { resolveLibcameraReleaseAnnouncementItems } = require('./libcamera-release-announcements');
const { resolveRaspberryPiLibcameraReleaseItems } = require('./raspberrypi-libcamera-releases');
const { resolvePatchworkLibcameraPatchItems } = require('./patchwork-libcamera-patches');
const { resolveAospReleaseCameraChangeItems } = require('./aosp-release-camera-changes');
const { resolveGerritCameraChangeItems } = require('./gerrit-camera-changes');
const { resolveDatedArticleIndexItems } = require('./dated-article-index-resolver');
const { resolveAiCodingReleaseItems } = require('./ai-coding-releases');
const { resolveAndroidDeveloperArticles } = require('./android-developer-articles');

// 각 리졸버의 첫 인자가 다르다(security-bulletin은 indexItems, libcamera는 text/indexHtml,
// raspberrypi는 text/atom, patchwork는 text/JSON). 그래서 레지스트리 항목이 공통 컨텍스트
// ({ indexItems, text, source, fetchTextImpl })를 받아 각자에게 맞는 위치 인자로 풀어 넘긴다.
const FOLLOWED_SOURCE_RESOLVERS = [
  {
    id: 'aosp-camera-compatibility',
    requiresFetchClient: true,
    resolve: require('./compatibility-releases').compatibilityReleases
  },
  {
    id: 'android-developers-blog',
    requiresFetchClient: true,
    resolve: ({ indexItems, fetchClient, now, lookbackDays, onDiagnostic }) =>
      resolveAndroidDeveloperArticles(indexItems, { fetchClient, now, lookbackDays, onDiagnostic })
  },
  ...['codex-releases', 'claude-code-changelog', 'android-ndk-releases'].map(id => ({
    id,
    requiresFetchClient: true,
    resolve: ({ text, source, fetchClient, now, lookbackDays, onDiagnostic }) =>
      resolveAiCodingReleaseItems(text, source, { fetchClient, now, lookbackDays, onDiagnostic })
  })),
  {
    id: 'android-security-bulletin',
    resolve: ({ indexItems, source, fetchTextImpl }) =>
      resolveSecurityBulletinCveItems(indexItems, source, { fetchTextImpl })
  },
  {
    id: 'mediatek-security-bulletin',
    resolve: ({ text, source, fetchTextImpl }) =>
      resolveMediatekSecurityBulletinItems(text, source, { fetchTextImpl })
  },
  {
    id: 'qualcomm-security-bulletins',
    // 인덱스 HTML(text)을 받지 않는 유일한 리졸버다. 등록 URL이 Angular SPA 셸이라 서버 HTML에
    // 링크가 0개이고, 월별 문서는 이 사이트의 공개 검색 API로만 해결된다. 그 API는 POST에
    // content-type: text/plain을 요구하고 본문 GET은 referer를 요구하므로 fetchTextImpl이 아니라
    // bounded fetch client가 필요하다.
    requiresFetchClient: true,
    resolve: ({ source, fetchClient, now, lookbackDays }) =>
      resolveQualcommSecurityBulletinItems({ source, fetchClient, now, lookbackDays })
  },
  {
    // 표 파서 결과를 그대로 쓰되 월 정밀도 날짜만 대상 페이지에서 올린다.
    // 표는 "July 2026" 까지만 알고 페이지에는 일 단위 날짜가 있다.
    id: 'aosp-site-updates',
    // 대상 페이지를 최대 12건 따라간다. bounded client 없이 열면 그 12건이 소스당 6MiB 누적
    // 예산 밖으로 새고, collector 의 received_bytes_by_source 도 이 소스를 늘 0바이트로 적는다.
    // 인덱스 fetch 와 같은 client 를 공유해야 카운터가 하나로 유지된다.
    requiresFetchClient: true,
    // 이 인덱스는 사이트 업데이트 누적 기록이라 카메라 행이 늘 남아 있다(실측 5건). 그래서
    // 0건은 조용한 주가 아니라 표 마크업이 바뀌었다는 뜻이고, collector가 그때 사건을 낸다.
    // 창(window)으로 거르는 리졸버들은 이 표식을 달지 않는다 - 월간 게시판이나 릴리스 감시는
    // 아무 일도 없던 주에 0건이 정상이고, 거기에 사건을 붙이면 매주 울려 진짜 신호를 묻는다.
    expectsItemsEveryRun: true,
    resolve: ({ indexItems, text, source, fetchClient, onDiagnostic }) =>
      resolveAospSiteUpdateItems(text, source, { indexItems, fetchClient, onDiagnostic })
  },
  {
    id: 'libcamera-release-announcements',
    resolve: ({ text, source, fetchTextImpl }) =>
      resolveLibcameraReleaseAnnouncementItems(text, source, { fetchTextImpl })
  },
  {
    id: 'raspberrypi-libcamera-releases',
    resolve: ({ text, source }) =>
      resolveRaspberryPiLibcameraReleaseItems(text, source)
  },
  {
    id: 'patchwork-libcamera-patches',
    // 목록 API는 한 응답이 lookback 창을 못 덮는다(#970). 창 경계까지 page를 따라가야 하므로
    // fetch impl과 수집 창을 함께 넘긴다(aosp-release-camera-changes와 같은 배선).
    // onDiagnostic까지 넘기는 이유(#1059): #970이 세운 페이지 상한에 걸려 창을 다 못 읽은 실행이
    // console.warn으로만 남으면 커밋된 산출물에서 "이번 주 신호 없음"과 구분되지 않는다.
    resolve: ({ text, source, fetchTextImpl, now, lookbackDays, onDiagnostic }) =>
      resolvePatchworkLibcameraPatchItems(text, source, { fetchTextImpl, now, lookbackDays, onDiagnostic })
  },
  {
    id: 'aosp-release-camera-changes',
    resolve: ({ text, source, fetchTextImpl, now, lookbackDays }) =>
      resolveAospReleaseCameraChangeItems(text, source, { fetchTextImpl, now, lookbackDays })
  },
  {
    // AOSP와 ChromeOS는 Gerrit 호스트만 다르고 응답 계약이 같다. 감시 대상(프로젝트·경로·상태)은
    // 등록부의 sourceUrl 질의가 정하고, 리졸버는 호스트를 그 URL의 origin에서 파생한다 - 그래서
    // 같은 리졸버를 두 항목이 공유한다.
    id: 'aosp-gerrit-camera-changes',
    resolve: ({ text, source, fetchTextImpl, now, lookbackDays, onDiagnostic }) =>
      resolveGerritCameraChangeItems(text, source, { fetchTextImpl, now, lookbackDays, onDiagnostic })
  },
  {
    id: 'androidx-gerrit-camera-changes',
    resolve: ({ text, source, fetchTextImpl, now, lookbackDays, onDiagnostic }) =>
      resolveGerritCameraChangeItems(text, source, { fetchTextImpl, now, lookbackDays, onDiagnostic })
  },
  {
    id: 'androidx-gerrit-heifwriter-changes',
    resolve: ({ text, source, fetchTextImpl, now, lookbackDays, onDiagnostic }) =>
      resolveGerritCameraChangeItems(text, source, { fetchTextImpl, now, lookbackDays, onDiagnostic })
  },
  {
    id: 'chromeos-gerrit-camera-changes',
    resolve: ({ text, source, fetchTextImpl, now, lookbackDays, onDiagnostic }) =>
      resolveGerritCameraChangeItems(text, source, { fetchTextImpl, now, lookbackDays, onDiagnostic })
  },
  {
    id: 'claude-blog',
    // dated-article 리졸버는 bounded fetch client 없이는 개별 기사를 못 따라가 곧장 빈 배열로
    // 닫힌다(guard). collector가 이 소스에 client를 만들어 넘기는지는 여기 마커 하나로 정한다 —
    // 별도 목록(예: 과거의 collect-news-candidates.js DATED_ARTICLE_SOURCE_IDS)에 소스 id를
    // 또 적어야 했다면, 그 목록에 추가를 빠뜨리는 순간 이 항목은 등록만 되고 client 없이
    // 조용히 0건을 낸다 — 등록과 배선이 한 act가 되도록 이 마커로만 판단한다.
    requiresFetchClient: true,
    // 목록 origin·경로는 여기 적지 않는다. resolver가 source.sourceUrl(registry 정본)에서
    // 파생하므로, registry의 URL만 바꿔도 fetch 대상·parentUrl·기사 URL이 함께 따라간다.
    resolve: ({ text, source, fetchClient, now, lookbackDays, onDiagnostic, onArticleCapCounts }) =>
      resolveDatedArticleIndexItems({
        html: text, source, fetchClient, now, lookbackDays, onDiagnostic, onArticleCapCounts
      })
  },
  {
    id: 'anthropic-news',
    requiresFetchClient: true,
    // 목록 카드가 /news 밖(모델 발표 /claude-opus-5-5, 특집 /features/...)으로도 간다.
    // 같은 origin이면 경로와 무관하게 카드를 받는다 — canonical·날짜 검증은 그대로 적용된다.
    resolve: ({ text, source, fetchClient, now, lookbackDays, onDiagnostic, onArticleCapCounts }) =>
      resolveDatedArticleIndexItems({
        html: text, source, fetchClient, now, lookbackDays, onDiagnostic, onArticleCapCounts,
        offPrefixArticleLinks: true
      })
  }
];

function followedSourceResolverIds() {
  return FOLLOWED_SOURCE_RESOLVERS.map(entry => entry.id);
}

/**
 * requiresFetchClient: true로 표시된 항목의 id만 돌려준다. collect-news-candidates.js가
 * 소스별 bounded fetch client를 만들지 정할 때 이 함수 하나만 본다 — 별도로 관리하는 두 번째
 * 목록이 없으므로 등록(FOLLOWED_SOURCE_RESOLVERS에 항목 추가)과 배선(client 생성)이 항상
 * 같은 자리에서 일어난다.
 */
function sourceIdsRequiringFetchClient() {
  return FOLLOWED_SOURCE_RESOLVERS.filter(entry => entry.requiresFetchClient === true).map(entry => entry.id);
}

/**
 * expectsItemsEveryRun: true로 표시된 항목의 id만 돌려준다. 그 소스는 인덱스가 누적 기록이라
 * 매 실행 항목이 나오는 것이 정상이므로, 0건이면 collector가 사건을 낸다
 * (`followed_resolver_yielded_nothing`). 등록됐다는 사실만으로 판단하면 안 된다 - 월간 게시판이나
 * 릴리스 감시 리졸버는 조용한 주에 0건이 정상이라 사건이 매주 울리고, 그 소음이 #880이 없앤 것과
 * 같은 방식으로 진짜 파서 고장을 다시 묻는다.
 *
 * requiresFetchClient와 같은 모양으로 둔다 - 표식이 곧 배선이므로 어딘가에 소스 id 목록을 또
 * 적어야 하는 일이 생기지 않는다.
 */
function sourceIdsExpectingItemsEveryRun() {
  return FOLLOWED_SOURCE_RESOLVERS.filter(entry => entry.expectsItemsEveryRun === true).map(entry => entry.id);
}

/**
 * source.id에 맞는 followed-source 리졸버를 찾아 호출하고 그 결과(후보 배열)를 반환한다.
 * 등록된 리졸버가 없으면 빈 배열을 반환한다(기존 `let followedItems = []` 기본값과 동일).
 */
async function resolveFollowedSourceItems(source, { indexItems = [], text = '', fetchTextImpl, fetchClient, now, lookbackDays, onDiagnostic, onArticleCapCounts } = {}) {
  const entry = FOLLOWED_SOURCE_RESOLVERS.find(candidate => candidate.id === source.id);
  if (!entry) return [];
  return entry.resolve({ indexItems, text, source, fetchTextImpl, fetchClient, now, lookbackDays, onDiagnostic, onArticleCapCounts });
}

/**
 * 제너릭 parseRss/parseHtmlPage 폴백을 막아야 하는 소스인지 판정한다. 세 부류가 있다.
 *
 * 1. followed-resolver가 등록된 소스. 인덱스 페이지에 직접 후보가 없어 리졸버가 상세를 따라간다.
 *    그 큐레이션 추출이 비었다는 건 "이번 window에 신호 없음"이지, 인덱스 나비링크를 제너릭
 *    스크레이프하라는 뜻이 아니다.
 * 2. 설정상 참고 자료인 소스(`sourceRole=official_documentation_reference` 또는
 *    `mainArticlePolicy=reference_only`). 소비자 쪽은 이미 이 둘을 main article에서 하드
 *    제외한다 — collect-news-candidates.js의 `referenceIndex`가 `main_eligible=false`,
 *    `reference_only=true`로 닫고, source-quality-classifier.js도 `reference_only` blocker를
 *    붙인다. 그런데 생산자 쪽에서는 제너릭 폴백이 이런 소스의 인덱스 페이지 제목을 매주 후보
 *    한 건으로 만들어 낸다. 그 후보는 날짜가 없어 늘 `finalSelectionEligibility=exclude`로
 *    끝나고, 대신 진단(`parser_extraction_failure`, `KEEP_AND_FIX_PARSER`)을 상시로 켜서 진짜
 *    파서 고장 신호를 묻는다. 그래서 생산자를 소비자 계약에 맞춘다(#880).
 * 3. registry가 `suppressGenericCandidateFallback: true`로 표식을 붙인 소스. 참고 자료는 아니지만
 *    지금 이 인덱스 페이지에서 쓸 만한 후보를 뽑지 못한다고 확인된 dated 릴리스 소스다. 이때 역할
 *    표기(`sourceRole`/`mainArticlePolicy`)를 참고 자료로 바꾸면 폴백은 멎지만 소스의 성격을 사실과
 *    다르게 적게 되므로, 표기는 그대로 두고 이 표식으로만 폴백을 끈다(#880).
 *    현재 대상은 `samsung-mobile-security-updates` 하나다. 근거와 재개 조건은 그 registry 항목의
 *    `sourceQualityNotes`에 있고, 실측 출처는 이슈 #880의 2026-09-03 코멘트다. 표식은 영구 판정이
 *    아니다 - 그 노트의 재개 조건이 충족되면 파서를 만들고 이 표식을 뗀다.
 *
 * 여기서 막는 건 폴백뿐이다. 그리고 registry role이 `official_documentation_reference`인 소스는
 * 소스별 파서를 따로 두더라도 그 결과가 후보로 살아나지 않는다 — collect-news-candidates.js의
 * `classifySelection`이 파서 결과와 무관하게 `finalSelectionEligibility='exclude'`,
 * `isArticleCandidate=false`, `hasDatedEvidence=false`로 즉시 닫는다. 그 소스의 파서를 다시
 * 살리려면 registry role도 함께 되돌려야 한다. 이 술어는 `mainArticlePolicy=reference_only`만
 * 가진 소스도 막지만, 그쪽은 classifySelection의 role 분기를 타지 않는다 — 지금 registry의 참고
 * 소스는 전부 두 표시를 다 갖고 있어 해당 소스가 없다. 3번 표식은 registry role을 그대로 두므로
 * classifySelection의 그 role 분기도 타지 않는다 — 나중에 소스별 파서가 생기면 collect 단계에서
 * 그 결과가 후보로 나오고, 이후 판정은 다른 소스와 같은 규칙을 받는다.
 */
function shouldSuppressGenericFallback(source) {
  if (!source) return false;
  if (followedSourceResolverIds().includes(source.id)) return true;
  if (source.suppressGenericCandidateFallback === true) return true;
  return source.sourceRole === 'official_documentation_reference' ||
    source.mainArticlePolicy === 'reference_only';
}

module.exports = {
  FOLLOWED_SOURCE_RESOLVERS,
  followedSourceResolverIds,
  resolveFollowedSourceItems,
  shouldSuppressGenericFallback,
  sourceIdsExpectingItemsEveryRun,
  sourceIdsRequiringFetchClient
};
