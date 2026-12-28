const assert = require('node:assert/strict');
const test = require('node:test');

const {
  MAX_DETAIL_FETCHES,
  MAX_LIST_PAGES,
  MIN_LIST_PAGE_SIZE,
  cameraFileScope,
  effectiveDate,
  hasEligibleState,
  resolveGerritCameraChangeItems,
  resolveGerritChangeUrl,
  reviewSignals,
  subjectIsNoise
} = require('../../../collect/gerrit-camera-changes');
const {
  normalizeCandidate, capPerSource, MAX_CANDIDATES_PER_SOURCE, TRIAGE_POOL_CAP_OVERRIDES
} = require('../../../cli/collect-news-candidates');
const { resolveFollowedSourceItems } = require('../../../collect/followed-source-item-resolvers');
const { DATED_ARTICLE_DIAGNOSTIC_KINDS } = require('../../../collect/dated-article-index-resolver');
const registry = require('../../../data/news-sources.json');

const SOURCE = {
  id: 'aosp-gerrit-camera-changes',
  name: 'AOSP Gerrit (camera changes under review)',
  sourceUrl: 'https://android-review.googlesource.com/changes/?q=x&n=100'
};

// normalizeCandidate는 registry entry 수준의 source 필드를 읽는다.
const REGISTRY_SOURCE = {
  ...SOURCE,
  url: SOURCE.sourceUrl,
  category: 'camera-hal',
  section: 'Android / AOSP / Camera',
  priority: 'high',
  reliability: 'official',
  candidateOnly: false,
  requiresCrossCheck: false,
  requiresCrossCheckDefault: false,
  sourceRole: 'project_mailing_list_source',
  sourceUrlQualityHint: 'project_mailing_list_release',
  mainArticlePolicy: 'conditional',
  evidenceGranularityHint: 'article_with_primary_confirmation',
  keywords: ['AOSP', 'Gerrit', 'Camera HAL']
};

const NOW = new Date('2026-09-02T00:00:00Z');
const LOOKBACK_DAYS = 35;

const GERRIT_PREFIX = ")]}'\n";

function listBody(changes) {
  return `${GERRIT_PREFIX}${JSON.stringify(changes)}`;
}

function detailBody(detail) {
  return `${GERRIT_PREFIX}${JSON.stringify(detail)}`;
}

function listChange(overrides = {}) {
  return {
    _number: 4228183,
    project: 'platform/frameworks/av',
    branch: 'android17-release',
    status: 'NEW',
    subject: 'VirtualCamera: validate blobSizeBytes against buffer size',
    created: '2026-08-13 15:04:14.000000000',
    updated: '2026-08-13 15:05:36.000000000',
    ...overrides
  };
}

function detailFor(change, { files = ['services/camera/virtualcamera/VirtualCameraImagePassthroughHandler.cc'], labels = {}, sha = 'f'.repeat(40), message = '' } = {}) {
  const revisionFiles = { '/COMMIT_MSG': { status: 'A' } };
  for (const file of files) revisionFiles[file] = { lines_inserted: 6 };
  return {
    ...change,
    change_id: change.change_id || 'I0f5906b56ddfb8d23d079cd192c42f925b5c02d3',
    insertions: 6,
    deletions: 1,
    labels,
    current_revision: sha,
    revisions: { [sha]: { commit: message ? { message } : sha, files: revisionFiles } }
  };
}

// 목록 한 건 + 그 상세 한 건을 돌려주는 fetch stub. 요청 URL을 기록해 상세 조회 횟수를 잰다.
// pagesByOffset: 목록 다음 페이지(S=offset) 응답. 없는 offset을 요청하면 실패로 던진다.
function stubFetch(detailsByNumber, pagesByOffset = {}) {
  const requested = [];
  return {
    requested,
    fetchTextImpl: async url => {
      requested.push(url);
      const pageMatch = String(url).match(/[?&]S=(\d+)$/);
      if (pageMatch) {
        const page = pagesByOffset[pageMatch[1]];
        if (!page) throw new Error(`no stub list page at offset ${pageMatch[1]}`);
        return listBody(page);
      }
      const match = String(url).match(/\/changes\/(\d+)\/detail/);
      if (!match) throw new Error(`unexpected url ${url}`);
      const detail = detailsByNumber[match[1]];
      if (!detail) throw new Error(`no stub detail for ${match[1]}`);
      return detailBody(detail);
    }
  };
}

async function resolveOne(change, detailOptions = {}) {
  const detail = detailFor(change, detailOptions);
  const stub = stubFetch({ [String(change._number)]: detail });
  const items = await resolveGerritCameraChangeItems(listBody([change]), SOURCE, {
    fetchTextImpl: stub.fetchTextImpl, now: NOW, lookbackDays: LOOKBACK_DAYS
  });
  return { items, requested: stub.requested };
}

test('AndroidX collection includes camera and HEIF output changes without admitting unrelated modules', async () => {
  const source = registry.sources.find(item => item.id === 'androidx-gerrit-camera-changes');
  assert.ok(source?.enabled);
  assert.equal(source.mainArticlePolicy, 'conditional');
  const query = new URL(source.sourceUrl).searchParams.get('q');
  assert.match(query, /project:platform\/frameworks\/support/);
  assert.match(query, /directory:camera/);
  assert.doesNotMatch(query, /directory:heifwriter/);
  assert.match(query, /status:merged/);
  for (const file of ['camera/camera-camera2-pipe/Session.kt', 'camera/camera-extensions/Callback.java', 'heifwriter/heifwriter/EncoderBase.java']) {
    const itemSource = file.startsWith('heifwriter/')
      ? registry.sources.find(item => item.id === 'androidx-gerrit-heifwriter-changes') : source;
    const change = listChange({ project: 'platform/frameworks/support', status: 'MERGED', subject: 'Fix input handling', submitted: '2026-08-25 00:00:00.000000000' });
    const stub = stubFetch({ [change._number]: detailFor(change, { files: [file] }) });
    const items = await resolveFollowedSourceItems(itemSource, {
      text: listBody([change]),
      fetchTextImpl: stub.fetchTextImpl, now: NOW, lookbackDays: LOOKBACK_DAYS
    });
    assert.equal(items.length, 1, file);
    assert.equal(items[0].publishedAt, '2026-08-25');
    assert.equal(items[0].gerrit_commit_sha, 'f'.repeat(40));
    assert.equal(items[0].gerrit_effective_date_field, 'submitted');
    if (file.startsWith('heifwriter/')) {
      const normalized = normalizeCandidate({ ...items[0], source: { ...itemSource, url: itemSource.sourceUrl, section: 'Android Media / Camera Output' } });
      assert.equal(normalized.relevance_bucket, 'android');
      assert.ok(normalized.multimedia_camera_output_relevance > 0);
    }
  }
  for (const [project, files] of [
    ['platform/frameworks/support', ['compose/ui/Layout.kt']],
    ['other/project', ['heifwriter/Encoder.java']],
    ['platform/frameworks/support', ['heifwriter/Encoder.java', 'compose/A.kt', 'compose/B.kt']],
    ['platform/frameworks/support', ['heifwriter/OWNERS']]
  ]) {
    const { items } = await resolveOne(listChange({ project }), { files });
    assert.equal(items.length, 0, `${project}: ${files}`);
  }
});

test('CameraX candidates cannot exhaust the separate HeifWriter source cap before triage', async () => {
  const camera = registry.sources.find(source => source.id === 'androidx-gerrit-camera-changes');
  const heif = registry.sources.find(source => source.id === 'androidx-gerrit-heifwriter-changes');
  const heifQuery = new URL(heif.sourceUrl).searchParams.get('q');
  assert.match(heifQuery, /project:platform\/frameworks\/support AND directory:heifwriter AND status:merged/);
  const normalized = [];
  for (const source of [camera, heif]) {
    const count = source === camera ? MAX_CANDIDATES_PER_SOURCE + 1 : 1;
    const changes = Array.from({ length: count }, (_, index) => listChange({
      _number: (source === camera ? 7000 : 8000) + index,
      project: 'platform/frameworks/support', status: 'MERGED', subject: 'Fix input handling',
      submitted: '2026-08-25 00:00:00.000000000'
    }));
    const file = source === camera ? 'camera/Session.kt' : 'heifwriter/Encoder.java';
    const stub = stubFetch(Object.fromEntries(changes.map(change => [change._number, detailFor(change, { files: [file] })])));
    const items = await resolveFollowedSourceItems(source, {
      text: listBody(changes), fetchTextImpl: stub.fetchTextImpl, now: NOW, lookbackDays: LOOKBACK_DAYS
    });
    normalized.push(...items.map(item => normalizeCandidate(item)));
  }
  // Even when every CameraX item ranks ahead of HEIF, the normal eight-item
  // per-source cap must leave HEIF available to the subsequent LLM triage.
  const capped = capPerSource(normalized, MAX_CANDIDATES_PER_SOURCE);
  assert.equal(capped.filter(item => item.source_id === camera.id).length, MAX_CANDIDATES_PER_SOURCE);
  assert.equal(capped.filter(item => item.source_id === heif.id).length, 1);
});

// 2026-11-09 수집: AndroidX camera는 이번 주 카메라 변경만 47건이었고, 우선순위·신뢰도·이번 주 여부가
// 같아 키워드 점수 상위 8건만 판단 풀에 남았다. 3A 무한 대기 수정(4365755) 같은 변경은 키워드 점수가
// 낮아 LLM이 보기도 전에 사라졌다. 판단 풀은 이 소스에 한 주를 덮는 폭을 주고, 다른 소스는 8건 그대로다.
test('the triage pool keeps a full week of AndroidX camera changes while other sources stay at the normal cap', () => {
  const androidx = registry.sources.find(source => source.id === 'androidx-gerrit-camera-changes');
  const weekly = 47;
  const ranked = [
    ...Array.from({ length: weekly }, (_, index) => ({ source_id: androidx.id, url: `https://x/${index}` })),
    ...Array.from({ length: MAX_CANDIDATES_PER_SOURCE + 3 }, (_, index) => ({ source_id: 'lore-linux-media-list', url: `https://l/${index}` }))
  ];
  const pool = capPerSource(ranked, MAX_CANDIDATES_PER_SOURCE, TRIAGE_POOL_CAP_OVERRIDES);
  assert.equal(pool.filter(item => item.source_id === androidx.id).length, weekly, '키워드 순서 꼴찌인 이번 주 변경도 LLM 판단에 들어간다');
  assert.ok(pool.some(item => item.url === `https://x/${weekly - 1}`));
  assert.equal(pool.filter(item => item.source_id === 'lore-linux-media-list').length, MAX_CANDIDATES_PER_SOURCE);
  assert.ok(TRIAGE_POOL_CAP_OVERRIDES.get(androidx.id) <= MIN_LIST_PAGE_SIZE, '상세 조회 상한보다 넓은 풀은 의미가 없다');
});

test('AndroidX reads beyond 100 in list order and reports the five-page detail ceiling', async () => {
  const source = registry.sources.find(item => item.id === 'androidx-gerrit-camera-changes');
  const limit = MIN_LIST_PAGE_SIZE * MAX_LIST_PAGES;
  const changes = Array.from({ length: limit + 1 }, (_, index) => listChange({
    _number: 6000 + index, project: 'platform/frameworks/support', status: 'MERGED',
    submitted: '2026-08-25 00:00:00.000000000'
  }));
  const details = Object.fromEntries(changes.map(change => [change._number, detailFor(change, { files: ['camera/Session.kt'], message: change.subject })]));
  const stub = stubFetch(details);
  const events = [];
  const items = await resolveGerritCameraChangeItems(listBody(Object.values(details)), source, {
    fetchTextImpl: stub.fetchTextImpl, now: NOW, lookbackDays: LOOKBACK_DAYS,
    onDiagnostic: event => events.push(event)
  });
  assert.equal(stub.requested.length, 0);
  assert.equal(items.length, limit);
  assert.ok(items[100].url.endsWith('/6100'));
  assert.ok(items.at(-1).url.endsWith('/' + (6000 + limit - 1)));
  assert.ok(events.some(event => event.detail.includes('newest ' + limit)));
});

test('MERGED uses submitted and NEW uses created as the effective date; updated is never used', () => {
  assert.deepEqual(
    effectiveDate({ status: 'MERGED', created: '2026-07-13 18:33:17.000000000', submitted: '2026-07-15 15:22:15.000000000', updated: '2026-09-01 00:00:00.000000000' }),
    { field: 'submitted', timeMs: Date.parse('2026-07-15T15:22:15Z'), date: '2026-07-15' }
  );
  assert.deepEqual(
    effectiveDate({ status: 'NEW', created: '2026-08-13 15:04:14.000000000', updated: '2026-09-01 00:00:00.000000000' }),
    { field: 'created', timeMs: Date.parse('2026-08-13T15:04:14Z'), date: '2026-08-13' }
  );
  // submitted가 없는 MERGED는 updated로 대신하지 않고 날짜 없음으로 둔다.
  assert.equal(effectiveDate({ status: 'MERGED', created: '2026-07-13 18:33:17.000000000', updated: '2026-09-01 00:00:00.000000000' }), null);
  assert.equal(effectiveDate({ status: 'ABANDONED', updated: '2026-09-01 00:00:00.000000000' }), null);
});

test('a patchset bump does not pull an old change back into the window', async () => {
  // 2026-05-01에 올라온 변경이 오늘 댓글로 updated만 갱신된 상태. updated를 날짜로 쓰면 매주 다시
  // 기사가 되고, created를 쓰면 창 밖이라 후보가 아니다.
  const stale = listChange({ created: '2026-05-01 00:00:00.000000000', updated: '2026-09-01 23:00:00.000000000' });
  const stub = stubFetch({});
  const items = await resolveGerritCameraChangeItems(listBody([stale]), SOURCE, {
    fetchTextImpl: stub.fetchTextImpl, now: NOW, lookbackDays: LOOKBACK_DAYS
  });
  assert.deepEqual(items, []);
  assert.deepEqual(stub.requested, [], '창 밖이면 상세를 아예 조회하지 않는다');
});

test('WIP and ABANDONED changes are not collected; NEW and MERGED are', () => {
  assert.equal(hasEligibleState({ status: 'NEW' }), true);
  assert.equal(hasEligibleState({ status: 'MERGED' }), true);
  assert.equal(hasEligibleState({ status: 'NEW', work_in_progress: true }), false);
  assert.equal(hasEligibleState({ status: 'ABANDONED' }), false);
  assert.equal(hasEligibleState({ status: 'ABANDONED', work_in_progress: true }), false);
  assert.equal(hasEligibleState({ status: 'DRAFT' }), false);
});

test('WIP and ABANDONED changes never reach the detail fetch', async () => {
  const changes = [
    listChange({ _number: 1, status: 'NEW', work_in_progress: true, created: '2026-08-20 00:00:00.000000000', updated: '2026-08-20 00:00:00.000000000' }),
    listChange({ _number: 2, status: 'ABANDONED', created: '2026-08-20 00:00:00.000000000', updated: '2026-08-20 00:00:00.000000000' })
  ];
  const stub = stubFetch({});
  const items = await resolveGerritCameraChangeItems(listBody(changes), SOURCE, {
    fetchTextImpl: stub.fetchTextImpl, now: NOW, lookbackDays: LOOKBACK_DAYS
  });
  assert.deepEqual(items, []);
  assert.deepEqual(stub.requested, []);
});

test('test and DO NOT SUBMIT subjects are dropped', () => {
  assert.equal(subjectIsNoise('Test commit'), true);
  assert.equal(subjectIsNoise('fake subject'), true);
  assert.equal(subjectIsNoise('camera: DO NOT SUBMIT experiment'), true);
  assert.equal(subjectIsNoise('Camera: fix deadlock when session create failed'), false);
  // "test"로 시작할 때만 걸린다 — 카메라 VTS/CTS 변경까지 지우지 않는다.
  assert.equal(subjectIsNoise('Update vts test to support automotive devices'), false);
});

test('OWNERS/TEST_MAPPING/build-only changes are not camera changes', () => {
  assert.equal(cameraFileScope('platform/frameworks/av', ['OWNERS']).isCameraChange, false);
  assert.equal(cameraFileScope('platform/frameworks/av', ['services/camera/OWNERS', 'services/camera/TEST_MAPPING']).isCameraChange, false);
  assert.equal(cameraFileScope('platform/hardware/google/camera', ['Android.bp', 'common/hal/Android.bp']).isCameraChange, false);
});

test('a tree-wide refactor that only grazes camera paths is not a camera change', () => {
  // 실측 사례: chromium-review 8269206은 23개 파일 중 camera/ 아래가 4개였다.
  const files = [
    ...Array.from({ length: 4 }, (_, index) => `camera/common/file${index}.cc`),
    ...Array.from({ length: 19 }, (_, index) => `diagnostics/file${index}.cc`)
  ];
  assert.equal(cameraFileScope('chromiumos/platform2', files).isCameraChange, false);
  // 절반이면 통과한다.
  assert.equal(cameraFileScope('chromiumos/platform2', ['camera/a.cc', 'shared/b.h']).isCameraChange, true);
});

test('a camera repository counts as camera scope even when no path segment says camera', () => {
  const scope = cameraFileScope('platform/hardware/google/camera', ['common/hal/google_camera_hal/camera_device_session.cc']);
  assert.equal(scope.isCameraChange, true);
  assert.equal(scope.camera.length, 1);
});

test('review signals read the label shortcuts and ignore the licensing bot', () => {
  assert.deepEqual(reviewSignals({ 'Open-Source-Licensing': { recommended: { _account_id: 1 } }, 'Code-Review': {} }).positive, false);
  assert.equal(reviewSignals({ 'Code-Review': { approved: { _account_id: 1 } } }).positive, true);
  assert.equal(reviewSignals({ 'Code-Review': { recommended: { _account_id: 1 } } }).positive, true);
  // 검증 label은 긍정 근거가 아니다 - 검증 통과를 말할 뿐 사람이 코드를 봤다는 뜻이 아니다(#1061).
  assert.equal(reviewSignals({ 'Verified': { approved: { _account_id: 1 } } }).positive, false);
  assert.equal(reviewSignals({ 'Presubmit-Verified': { approved: { _account_id: 1 } } }).positive, false);
  // 부정 표가 있으면 다른 label이 긍정이어도 긍정 근거로 보지 않는다.
  assert.equal(reviewSignals({ 'Code-Review': { rejected: { _account_id: 1 } }, 'Verified': { approved: { _account_id: 2 } } }).positive, false);
  assert.equal(reviewSignals({ 'Code-Review': {} }).phrase, 'No approving or recommending Code-Review or verification vote has been cast yet.');
});

test('a failed verification blocks promotion even when a reviewer recommended the change', () => {
  // 리뷰어 +1만 보고 승격하면 presubmit이 깨진 제안이 main 기사가 된다.
  const signals = reviewSignals({
    'Code-Review': { recommended: { _account_id: 1 } },
    'Presubmit-Verified': { rejected: { _account_id: 2 } }
  });
  assert.equal(signals.positive, false);
  assert.equal(signals.negative, true);
  assert.match(signals.phrase, /Presubmit-Verified carries a negative vote/);
});

test('a verification vote without a human review stays watchlist_only', async () => {
  // 검증 label인 Verified 표 하나로 main 자격을 얻으면, 사람이 아무도 보지 않은 제안이 main 기사가
  // 된다(#1061). 이 코드는 표를 던진 주체를 확인하지 않으므로, 사람 리뷰라고 말할 수 있는 것은
  // 사람 리뷰 label인 Code-Review뿐이다.
  const signals = reviewSignals({ 'Verified': { approved: { _account_id: 1 } } });
  assert.equal(signals.positive, false);
  assert.equal(signals.negative, false);
  // 아래 단언은 각각 따로 깨져야 한다. 문구 전문을 통째로 잠그면 나머지가 그 안에 흡수돼
  // 독립적으로는 절대 실패하지 않는 장식이 된다.
  assert.match(signals.phrase, /^Verification only: /);
  assert.match(signals.phrase, /vote on Verified\b/);
  // 표를 던진 주체를 읽지 않으므로 "자동"이라고 쓰지 않는다.
  assert.doesNotMatch(signals.phrase, /Automated|automatic|bot/i);
  // 0점 투표는 축약 필드를 하나도 세우지 않아 "표가 없다"와 구분되지 않는다. 그래서 문구는
  // "표가 없다"가 아니라 "긍정 표가 없다"라고만 말해야 한다.
  assert.match(signals.phrase, /but none on Code-Review\.$/);
  assert.doesNotMatch(signals.phrase, /no Code-Review vote has been cast/);
  // 문구에는 점수를 쓰지 않는다 - approved는 "그 label의 최대값"이라 프로젝트 설정에 달려 있다.
  assert.doesNotMatch(signals.phrase, /[+-]\d/);

  // 판정이 문구에서 그치지 않고 후보 강등까지 간다.
  const { items } = await resolveOne(
    listChange({ created: '2026-08-13 15:04:14.000000000', updated: '2026-08-13 15:05:36.000000000' }),
    { labels: { 'Verified': { approved: { _account_id: 1 } } } }
  );
  assert.equal(items.length, 1);
  assert.equal(items[0].mainArticlePolicy, 'watchlist_only');

  const candidate = normalizeCandidate({ ...items[0], source: REGISTRY_SOURCE });
  assert.equal(candidate.main_article_source_allowed, false);
  assert.equal(candidate.source_quality_status, 'blocked');
});

test('an unreviewed NEW change is collected but blocked from main articles', async () => {
  const { items } = await resolveOne(listChange({ created: '2026-08-13 15:04:14.000000000', updated: '2026-08-13 15:05:36.000000000' }));
  assert.equal(items.length, 1);
  assert.equal(items[0].mainArticlePolicy, 'watchlist_only');

  const candidate = normalizeCandidate({ ...items[0], source: REGISTRY_SOURCE });
  assert.equal(candidate.main_article_source_allowed, false);
  assert.equal(candidate.source_quality_status, 'blocked');
  // 승급 불가는 blocker가 비어 있다는 우연이 아니라 값으로 읽혀야 한다(#1056). 이 blocker는
  // mailing-list 강한-근거 승급의 UPGRADEABLE_BLOCKERS에 없어서 승급을 막는다.
  assert.deepEqual(candidate.main_article_source_blockers, ['policy_locked_out_of_main']);
  assert.match(candidate.main_article_source_allowed_reason, /watchlist/i);
});

test('a merged change is main-article eligible and carries its Change-Id and commit SHA', async () => {
  const merged = listChange({
    _number: 8083988,
    project: 'chromiumos/platform2',
    branch: 'main',
    status: 'MERGED',
    subject: 'camera: Reference-count buffer IDs to prevent UAF',
    created: '2026-08-13 18:33:17.000000000',
    submitted: '2026-08-15 15:22:15.000000000',
    updated: '2026-08-15 15:22:15.000000000',
    change_id: 'I368f45098e25d465af809e880d0a4b943c690a3a'
  });
  const { items } = await resolveOne(merged, {
    files: ['camera/hal_adapter/camera_device_adapter.cc', 'camera/hal_adapter/camera_device_adapter.h'],
    labels: { 'Code-Review': { approved: { _account_id: 1 } }, 'Verified': { approved: { _account_id: 2 } } },
    sha: 'a'.repeat(40)
  });
  assert.equal(items.length, 1);
  assert.equal(items[0].mainArticlePolicy, undefined, '병합된 변경은 후보 수준 강등을 붙이지 않는다');
  assert.equal(items[0].publishedAt, '2026-08-15');
  assert.equal(items[0].gerrit_change_id, 'I368f45098e25d465af809e880d0a4b943c690a3a');
  assert.equal(items[0].gerrit_commit_sha, 'a'.repeat(40));
  assert.equal(items[0].url, 'https://android-review.googlesource.com/c/chromiumos/platform2/+/8083988');

  const candidate = normalizeCandidate({ ...items[0], source: { ...REGISTRY_SOURCE, category: 'linux-camera', section: 'Linux Camera / Driver' } });
  assert.equal(candidate.main_article_source_allowed, true);
  assert.equal(candidate.gerrit_change_id, 'I368f45098e25d465af809e880d0a4b943c690a3a');
  assert.equal(candidate.gerrit_commit_sha, 'a'.repeat(40));
});

test('the summary states the facts the client-rendered change page cannot supply', async () => {
  const { items } = await resolveOne(listChange({ created: '2026-08-13 15:04:14.000000000', updated: '2026-08-13 15:05:36.000000000' }));
  const summary = items[0].summary;
  assert.match(summary, /Gerrit change 4228183 on platform\/frameworks\/av \(branch android17-release\)/);
  assert.match(summary, /proposed and not merged \(status NEW, created 2026-08-13\)/);
  // 파일 경로는 저장소 경로를 붙여 트리 전체 경로로 적는다.
  assert.match(summary, /platform\/frameworks\/av\/services\/camera\/virtualcamera\//);
  assert.match(summary, /No approving or recommending Code-Review or verification vote has been cast yet/);
  assert.match(summary, /Change-Id I0f5906b56ddfb8d23d079cd192c42f925b5c02d3/);
});

test('an AOSP camera change lands in the direct AOSP bucket and a ChromeOS one in the driver bucket', async () => {
  const { items: aospItems } = await resolveOne(listChange({ created: '2026-08-13 15:04:14.000000000', updated: '2026-08-13 15:05:36.000000000' }));
  const aosp = normalizeCandidate({ ...aospItems[0], source: REGISTRY_SOURCE });
  assert.equal(aosp.relevance_bucket, 'direct_aosp_camera');

  const { items: crosItems } = await resolveOne(listChange({
    _number: 8137322,
    project: 'chromiumos/platform2',
    branch: 'main',
    status: 'MERGED',
    subject: 'cros-camera-libs: Make libchrome dependency optional',
    submitted: '2026-08-20 00:00:00.000000000',
    updated: '2026-08-20 00:00:00.000000000'
  }), {
    files: ['camera/include/cros-camera/cros_camera_hal.h'],
    labels: { 'Code-Review': { approved: { _account_id: 1 } } }
  });
  const cros = normalizeCandidate({ ...crosItems[0], source: { ...REGISTRY_SOURCE, category: 'linux-camera', section: 'Linux Camera / Driver' } });
  assert.equal(cros.relevance_bucket, 'camera_driver_image_pipeline');
});

test('detail fetches are bounded and the truncation is reported', async () => {
  const changes = [];
  const details = {};
  for (let index = 0; index < MAX_DETAIL_FETCHES + 3; index += 1) {
    const change = listChange({
      _number: 5000 + index,
      created: '2026-08-20 00:00:00.000000000',
      updated: '2026-08-20 00:00:00.000000000'
    });
    changes.push(change);
    details[String(change._number)] = detailFor(change);
  }
  const stub = stubFetch(details);
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = message => warnings.push(String(message));
  try {
    await resolveGerritCameraChangeItems(listBody(changes), SOURCE, {
      fetchTextImpl: stub.fetchTextImpl, now: NOW, lookbackDays: LOOKBACK_DAYS
    });
  } finally {
    console.warn = originalWarn;
  }
  assert.equal(stub.requested.length, MAX_DETAIL_FETCHES);
  assert.ok(warnings.some(message => message.includes('the remainder is not collected this run')));
});

test('a list page that does not reach the window boundary is reported, not silently accepted', async () => {
  // 모든 항목의 updated가 창 안이면 이 페이지 뒤에 더 있을 수 있다는 뜻이다.
  // _more_changes가 없으면 Gerrit이 질의 결과를 다 준 것이라 절단이 아니다. 다음 페이지도 못 읽는 경우다.
  const changes = [listChange({ created: '2026-08-30 00:00:00.000000000', updated: '2026-08-31 00:00:00.000000000', _more_changes: true })];
  const stub = stubFetch({ '4228183': detailFor(changes[0]) });
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = message => warnings.push(String(message));
  try {
    await resolveGerritCameraChangeItems(listBody(changes), SOURCE, {
      fetchTextImpl: stub.fetchTextImpl, now: NOW, lookbackDays: LOOKBACK_DAYS
    });
  } finally {
    console.warn = originalWarn;
  }
  assert.ok(warnings.some(message => message.includes('does not reach back to the')));
});

function mergedSupportChange(number, day, extra = {}) {
  const stamp = `2026-08-${String(day).padStart(2, '0')} 00:00:00.000000000`;
  return listChange({ _number: number, project: 'platform/frameworks/support', status: 'MERGED', submitted: stamp, updated: stamp, ...extra });
}

test('a first page short of the window follows _more_changes until the window start', async () => {
  // 2026-11-09 실측: AndroidX camera 첫 페이지(n=100)는 창 시작 10-05보다 늦은 10-23까지만 덮었다.
  const firstPage = [mergedSupportChange(9001, 31), mergedSupportChange(9002, 30, { _more_changes: true })];
  // 페이지 사이에 새 병합이 생겨 offset이 밀리면 이미 받은 변경이 다시 온다.
  const secondPage = [mergedSupportChange(9002, 30), mergedSupportChange(9003, 20),
    mergedSupportChange(9004, 1, { submitted: '2026-07-01 00:00:00.000000000', updated: '2026-07-01 00:00:00.000000000' })];
  const details = Object.fromEntries([...firstPage, ...secondPage].map(change => [change._number, detailFor(change, { files: ['camera/Session.kt'] })]));
  const stub = stubFetch(details, { 2: secondPage });
  const events = [];
  const items = await resolveGerritCameraChangeItems(listBody(firstPage), SOURCE, {
    fetchTextImpl: stub.fetchTextImpl, now: NOW, lookbackDays: LOOKBACK_DAYS, onDiagnostic: event => events.push(event)
  });
  assert.deepEqual(stub.requested.filter(url => /[?&]S=/.test(url)), [`${SOURCE.sourceUrl}&S=2`]);
  assert.deepEqual(items.map(item => item.url.split('/+/')[1]), ['9001', '9002', '9003'], '2쪽의 창 안 변경까지 읽고 중복은 한 번만 낸다');
  assert.deepEqual(events, [], '창 시작까지 읽었으면 절단이 아니다');
});

test('a page whose oldest updated equals the window start, or carries no updated, keeps paging', async () => {
  const cutoff = new Date(NOW.getTime() - LOOKBACK_DAYS * 24 * 60 * 60 * 1000).toISOString().replace('T', ' ').replace('Z', '000000');
  const onBoundary = [mergedSupportChange(9301, 31), mergedSupportChange(9302, 1, { submitted: cutoff, updated: cutoff, _more_changes: true })];
  const tied = [mergedSupportChange(9303, 1, { submitted: cutoff, updated: cutoff }), mergedSupportChange(9304, 1, { submitted: '2026-07-01 00:00:00.000000000', updated: '2026-07-01 00:00:00.000000000' })];
  const undated = [mergedSupportChange(9305, 31, { updated: undefined, _more_changes: true })];
  const all = [...onBoundary, ...tied, ...undated];
  const details = Object.fromEntries(all.map(change => [change._number, detailFor(change, { files: ['camera/Session.kt'] })]));

  const boundaryStub = stubFetch(details, { 2: tied });
  const boundaryItems = await resolveGerritCameraChangeItems(listBody(onBoundary), SOURCE, {
    fetchTextImpl: boundaryStub.fetchTextImpl, now: NOW, lookbackDays: LOOKBACK_DAYS
  });
  assert.ok(boundaryItems.some(item => item.url.endsWith('/9303')), '창 시작과 같은 시각의 변경이 다음 페이지에 있어도 읽는다');

  const undatedStub = stubFetch(details, {});
  const events = [];
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    await resolveGerritCameraChangeItems(listBody(undated), SOURCE, {
      fetchTextImpl: undatedStub.fetchTextImpl, now: NOW, lookbackDays: LOOKBACK_DAYS, onDiagnostic: event => events.push(event)
    });
  } finally {
    console.warn = originalWarn;
  }
  assert.deepEqual(undatedStub.requested.filter(url => /[?&]S=/.test(url)), [`${SOURCE.sourceUrl}&S=1`]);
  assert.equal(events.length, 1, 'updated가 없어 경계를 못 판단한 채 멈추면 절단으로 알린다');
});

test('a list without _more_changes is complete even when every change is inside the window', async () => {
  const changes = [mergedSupportChange(9101, 31)];
  const stub = stubFetch({ 9101: detailFor(changes[0], { files: ['camera/Session.kt'] }) });
  const events = [];
  const items = await resolveGerritCameraChangeItems(listBody(changes), SOURCE, {
    fetchTextImpl: stub.fetchTextImpl, now: NOW, lookbackDays: LOOKBACK_DAYS, onDiagnostic: event => events.push(event)
  });
  assert.equal(items.length, 1);
  assert.equal(stub.requested.filter(url => /[?&]S=/.test(url)).length, 0);
  assert.deepEqual(events, []);
});

test('list paging stops at MAX_LIST_PAGES and reports the window as truncated', async () => {
  const pageOf = offset => [mergedSupportChange(9200 + offset, 31, { _more_changes: true })];
  const pages = Object.fromEntries(Array.from({ length: MAX_LIST_PAGES + 2 }, (_, offset) => [offset, pageOf(offset)]));
  const details = Object.fromEntries(Object.values(pages).flat().map(change => [change._number, detailFor(change, { files: ['camera/Session.kt'] })]));
  const stub = stubFetch(details, pages);
  const events = [];
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    await resolveGerritCameraChangeItems(listBody(pages[0]), SOURCE, {
      fetchTextImpl: stub.fetchTextImpl, now: NOW, lookbackDays: LOOKBACK_DAYS, onDiagnostic: event => events.push(event)
    });
  } finally {
    console.warn = originalWarn;
  }
  // 상한을 이 테스트가 따로 잠근다. 상한이 1로 줄면 위 기대값이 함께 줄어 조기 절단을 못 잡는다.
  assert.equal(MAX_LIST_PAGES, 5);
  assert.equal(stub.requested.filter(url => /[?&]S=/.test(url)).length, 4);
  assert.equal(events.length, 1);
  assert.equal(events[0].kind, 'collection_window_truncated');
  assert.match(events[0].detail, new RegExp(`does not reach back to the .*${MAX_LIST_PAGES}-page cap`));
});

test('a detail fetch failure skips only that change', async () => {
  const good = listChange({ _number: 1, created: '2026-08-20 00:00:00.000000000', updated: '2026-08-20 00:00:00.000000000' });
  const bad = listChange({ _number: 2, created: '2026-08-21 00:00:00.000000000', updated: '2026-08-21 00:00:00.000000000' });
  const details = { '1': detailFor(good) };
  const stub = stubFetch(details);
  const originalWarn = console.warn;
  console.warn = () => {};
  let items;
  try {
    items = await resolveGerritCameraChangeItems(listBody([bad, good]), SOURCE, {
      fetchTextImpl: stub.fetchTextImpl, now: NOW, lookbackDays: LOOKBACK_DAYS
    });
  } finally {
    console.warn = originalWarn;
  }
  assert.equal(items.length, 1);
  assert.equal(items[0].gerrit_change_number, 1);
});

test('a non-Gerrit body yields no candidates instead of throwing', async () => {
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    assert.deepEqual(await resolveGerritCameraChangeItems('<html>nope</html>', SOURCE, { fetchTextImpl: async () => '' }), []);
  } finally {
    console.warn = originalWarn;
  }
});

// 목록 한 페이지가 수집 창을 덮는다는 전제는 등록부 URL의 n에 달려 있다. 등록부만 낮추면 코드는
// 그대로인 채 창의 일부만 보게 되므로 둘을 한 쌍으로 잠근다(patchwork의 per_page x MAX_PATCH_PAGES와 같은 이유).
test('all Gerrit registry entries ask for at least the measured list page size', () => {
  const gerritSources = registry.sources.filter(source => /-gerrit-(camera|heifwriter)-changes$/.test(source.id));
  assert.equal(gerritSources.length, 4);
  for (const source of gerritSources) {
    const pageSize = Number(new URL(source.sourceUrl).searchParams.get('n'));
    assert.ok(pageSize >= MIN_LIST_PAGE_SIZE, `${source.id} must request at least ${MIN_LIST_PAGE_SIZE} changes per page`);
    assert.equal(source.mainArticlePolicy, 'conditional');
    // 아래 세 값은 watchlist_only 후보에 upgradeable blocker를 만드는 입력이다. candidateOnly를
    // true로 두거나 requiresCrossCheck와 requiresCrossCheckDefault를 함께 true로 두면 그렇게 된다
    // (분류기가 requiresCrossCheckDefault를 먼저 읽으므로 requiresCrossCheck 단독으로는 바뀌지 않는다).
    // 승급 자체는 #1056의 policy_locked_out_of_main blocker가 막지만, 등록부 값은 그 방어선과
    // 무관하게 보수적인 상태로 잠가 둔다.
    assert.equal(source.candidateOnly, false);
    assert.equal(source.requiresCrossCheck, false);
    assert.equal(source.requiresCrossCheckDefault, false);
  }
});

test('the Change-Id and revision survive normalizeCandidate 500-character summary cap', () => {
  // 요약이 잘리는 것 자체는 막을 수 없다(저장소 경로 + 파일 이름은 길다). 잘려도 정체성 문장이
  // 남도록 문장 순서를 계약으로 잠근다. 순서를 되돌리면 이 단언이 깨진다.
  const cameraFiles = [
    'services/camera/virtualcamera/VirtualCameraImagePassthroughHandler.cc',
    'services/camera/virtualcamera/VirtualCameraImageTransformingHandler.cc',
    'services/camera/libcameraservice/common/CameraProviderManager.cpp',
    'services/camera/libcameraservice/device3/Camera3OutputUtils.cpp'
  ];
  const detail = detailFor(listChange({ created: '2026-08-13 15:04:14.000000000', updated: '2026-08-13 15:05:36.000000000' }), { files: cameraFiles });
  const scope = cameraFileScope(detail.project, [...cameraFiles, '/COMMIT_MSG']);
  assert.equal(scope.camera.length, 4);

  return resolveOne(listChange({ created: '2026-08-13 15:04:14.000000000', updated: '2026-08-13 15:05:36.000000000' }), { files: cameraFiles })
    .then(({ items }) => {
      const candidate = normalizeCandidate({ ...items[0], source: REGISTRY_SOURCE });
      assert.ok(candidate.summary.length <= 500);
      assert.match(candidate.summary, /Change-Id I0f5906b56ddfb8d23d079cd192c42f925b5c02d3/);
      assert.match(candidate.summary, /current revision [0-9a-f]{12}\./);
      assert.match(candidate.summary, /No approving or recommending Code-Review or verification vote has been cast yet/);
    });
});

test('the longest review phrase also survives the 500-character summary cap', () => {
  // 위 테스트가 먹이는 무투표 분기는 네 문구 중 가장 길지 않다. 검증 label 두 개를 조인하는
  // 분기가 최장이므로 길이 계약은 그쪽으로 잰다. 짧은 분기만 재면 문구가 길어져도 통과한다.
  const cameraFiles = [
    'services/camera/virtualcamera/VirtualCameraImagePassthroughHandler.cc',
    'services/camera/virtualcamera/VirtualCameraImageTransformingHandler.cc',
    'services/camera/libcameraservice/common/CameraProviderManager.cpp',
    'services/camera/libcameraservice/device3/Camera3OutputUtils.cpp'
  ];
  const labels = {
    'Verified': { approved: { _account_id: 1 } },
    'Presubmit-Verified': { approved: { _account_id: 2 } }
  };
  const change = listChange({
    project: 'platform/hardware/google/camera',
    branch: 'android17-mainline-release',
    created: '2026-08-13 15:04:14.000000000',
    updated: '2026-08-13 15:05:36.000000000'
  });

  return resolveOne(change, { files: cameraFiles, labels })
    .then(({ items }) => {
      const candidate = normalizeCandidate({ ...items[0], source: REGISTRY_SOURCE });
      assert.ok(candidate.summary.length <= 500);
      assert.match(candidate.summary, /Change-Id I0f5906b56ddfb8d23d079cd192c42f925b5c02d3/);
      assert.match(candidate.summary, /current revision [0-9a-f]{12}\./);
      // 두 label을 조인한 최장 문구가 통째로 살아남는다.
      assert.match(candidate.summary, /Verification only: approving or recommending vote on Verified, Presubmit-Verified, but none on Code-Review\./);
    });
});

test('the component label is a directory, not a joined list of full file paths', async () => {
  const { items } = await resolveOne(listChange({ created: '2026-08-13 15:04:14.000000000', updated: '2026-08-13 15:05:36.000000000' }));
  assert.equal(
    items[0].api_or_component,
    'platform/frameworks/av/services/camera/virtualcamera'
  );
});

test('a change that merges between the list and detail reads is skipped, not dated from created', async () => {
  // 목록은 스냅숏이라 상세를 읽을 때는 이미 병합돼 있을 수 있다. 목록의 created를 그대로 쓰면
  // 요약이 그 날짜를 "submitted"라고 말하고 main 승격까지 열린다.
  const listed = listChange({ created: '2026-08-13 15:04:14.000000000', updated: '2026-08-13 15:05:36.000000000' });
  const merged = detailFor({ ...listed, status: 'MERGED' });
  delete merged.submitted;
  const stub = stubFetch({ '4228183': merged });
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = message => warnings.push(String(message));
  let items;
  try {
    items = await resolveGerritCameraChangeItems(listBody([listed]), SOURCE, {
      fetchTextImpl: stub.fetchTextImpl, now: NOW, lookbackDays: LOOKBACK_DAYS
    });
  } finally {
    console.warn = originalWarn;
  }
  assert.deepEqual(items, []);
  assert.ok(warnings.some(message => message.includes('moved from NEW to MERGED between the list and detail reads')));
});

test('a change merged before the detail read is dated from submitted, not created', async () => {
  const listed = listChange({ created: '2026-08-13 15:04:14.000000000', updated: '2026-08-13 15:05:36.000000000' });
  const merged = detailFor({ ...listed, status: 'MERGED', submitted: '2026-08-25 09:00:00.000000000' }, {
    labels: { 'Code-Review': { approved: { _account_id: 1 } } }
  });
  const stub = stubFetch({ '4228183': merged });
  const items = await resolveGerritCameraChangeItems(listBody([listed]), SOURCE, {
    fetchTextImpl: stub.fetchTextImpl, now: NOW, lookbackDays: LOOKBACK_DAYS
  });
  assert.equal(items.length, 1);
  assert.equal(items[0].publishedAt, '2026-08-25');
  assert.equal(items[0].gerrit_effective_date_field, 'submitted');
  assert.equal(items[0].gerrit_change_status, 'MERGED');
  assert.equal(items[0].mainArticlePolicy, undefined);
});

test('a change that goes WIP between the list and detail reads is dropped', async () => {
  const listed = listChange({ created: '2026-08-13 15:04:14.000000000', updated: '2026-08-13 15:05:36.000000000' });
  const stub = stubFetch({ '4228183': detailFor({ ...listed, work_in_progress: true }) });
  const originalWarn = console.warn;
  console.warn = () => {};
  let items;
  try {
    items = await resolveGerritCameraChangeItems(listBody([listed]), SOURCE, {
      fetchTextImpl: stub.fetchTextImpl, now: NOW, lookbackDays: LOOKBACK_DAYS
    });
  } finally {
    console.warn = originalWarn;
  }
  assert.deepEqual(items, []);
});

test('a MERGED change with no submitted timestamp is reported, not silently dropped', async () => {
  const merged = listChange({ status: 'MERGED', updated: '2026-08-25 00:00:00.000000000' });
  delete merged.created;
  const stub = stubFetch({});
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = message => warnings.push(String(message));
  try {
    await resolveGerritCameraChangeItems(listBody([merged]), SOURCE, {
      fetchTextImpl: stub.fetchTextImpl, now: NOW, lookbackDays: LOOKBACK_DAYS
    });
  } finally {
    console.warn = originalWarn;
  }
  assert.deepEqual(stub.requested, []);
  assert.ok(warnings.some(message => message.includes('carries no usable submitted timestamp')));
});

// #1059: console.warn은 Actions 로그에만 남고 그 로그는 커밋되지 않는다. 두 절단(목록 페이지가
// 창을 못 덮음 / 상세 조회 상한)이 커밋된 산출물까지 가야 "창을 다 못 읽었다"와 "이번 주 신호
// 없음"이 갈린다.
async function collectTruncationEvents(text, options) {
  const events = [];
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    await resolveGerritCameraChangeItems(text, SOURCE, { ...options, onDiagnostic: event => events.push(event) });
  } finally {
    console.warn = originalWarn;
  }
  return events;
}

test('the list page and detail-fetch truncations reach the committed diagnostics (#1059)', async () => {
  const shortOfWindow = [listChange({ created: '2026-08-30 00:00:00.000000000', updated: '2026-08-31 00:00:00.000000000', _more_changes: true })];
  const listEvents = await collectTruncationEvents(listBody(shortOfWindow), {
    fetchTextImpl: stubFetch({ '4228183': detailFor(shortOfWindow[0]) }).fetchTextImpl,
    now: NOW,
    lookbackDays: LOOKBACK_DAYS
  });
  assert.equal(listEvents.length, 1, 'a list page short of the window is announced once');
  assert.equal(listEvents[0].kind, 'collection_window_truncated');
  assert.ok(
    DATED_ARTICLE_DIAGNOSTIC_KINDS.includes(listEvents[0].kind),
    'an unregistered kind is folded into "unknown", so the count would say nothing'
  );
  // 이 소스도 fetchClient를 안 써서 리포트의 소스별 표에 행이 없다.
  assert.equal(listEvents[0].source_id, 'aosp-gerrit-camera-changes');
  assert.equal(listEvents[0].lookback_days, LOOKBACK_DAYS);
  assert.match(listEvents[0].detail, /does not reach back to the/);

  const changes = [];
  const details = {};
  for (let index = 0; index < MAX_DETAIL_FETCHES + 3; index += 1) {
    const change = listChange({
      _number: 5000 + index,
      created: '2026-08-20 00:00:00.000000000',
      updated: '2026-08-20 00:00:00.000000000'
    });
    changes.push(change);
    details[String(change._number)] = detailFor(change);
  }
  // 창 밖 항목을 하나 붙여 목록 페이지가 창을 덮었음을 분명히 한다. 그러지 않으면 같은 fixture가
  // 두 절단을 동시에 참으로 만들어, 이 단언이 어느 쪽을 본 것인지 갈리지 않는다.
  changes.push(listChange({ _number: 4999, created: '2026-01-02 00:00:00.000000000', updated: '2026-01-03 00:00:00.000000000' }));
  const capEvents = await collectTruncationEvents(listBody(changes), {
    fetchTextImpl: stubFetch(details).fetchTextImpl,
    now: NOW,
    lookbackDays: LOOKBACK_DAYS
  });
  assert.equal(capEvents.length, 1, 'the detail-fetch cap is announced once');
  assert.match(capEvents[0].detail, /the remainder is not collected this run/);
});

test('a list page that reaches past the window emits no truncation event (#1059)', async () => {
  // 거짓 양성이 나면 매주 절단이 났다고 말하게 되어, 진짜 절단을 이 이벤트로 못 찾는다.
  const change = listChange({ created: '2026-08-20 00:00:00.000000000', updated: '2026-08-20 00:00:00.000000000' });
  const stale = listChange({ _number: 9, created: '2026-01-02 00:00:00.000000000', updated: '2026-01-03 00:00:00.000000000' });
  const events = await collectTruncationEvents(listBody([change, stale]), {
    fetchTextImpl: stubFetch({ '4228183': detailFor(change) }).fetchTextImpl,
    now: NOW,
    lookbackDays: LOOKBACK_DAYS
  });
  assert.deepEqual(events, [], 'a page whose oldest entry predates the window covered it');
});

// 편집자 seed URL 경로(#2026-10-26 실행): 변경 페이지 HTML 대신 REST 상세로 후보를 만든다.
function seedChange(overrides = {}) {
  return listChange({
    _number: 4381410,
    project: 'platform/frameworks/support',
    branch: 'androidx-main',
    status: 'MERGED',
    subject: 'Keep UseCaseCameraState signals pending on repeating frame failure',
    created: '2026-10-14 10:00:00.000000000',
    submitted: '2026-10-22 04:56:56.000000000',
    updated: '2026-10-22 04:56:56.000000000',
    ...overrides
  });
}

async function resolveSeed(url, change, detailOptions = {}) {
  const stub = stubFetch({ [String(change._number)]: detailFor(change, detailOptions) });
  const result = await resolveGerritChangeUrl(url, registry.sources, { fetchTextImpl: stub.fetchTextImpl });
  return { ...result, requested: stub.requested };
}

test('seed change URL resolves through REST detail with the registry source that covers its files', async () => {
  const url = 'https://android-review.googlesource.com/c/platform/frameworks/support/+/4381410';
  const camera = await resolveSeed(url, seedChange(), {
    files: ['camera/camera-camera2-pipe-integration/src/main/java/androidx/camera/camera2/pipe/integration/impl/UseCaseCameraState.kt']
  });
  assert.equal(camera.reason, '');
  assert.deepEqual(camera.requested, ['https://android-review.googlesource.com/changes/4381410/detail?o=CURRENT_REVISION&o=CURRENT_FILES&o=CURRENT_COMMIT']);
  assert.equal(camera.candidate.source.id, 'androidx-gerrit-camera-changes');
  assert.equal(camera.candidate.url, url);
  assert.equal(camera.candidate.publishedAt, '2026-10-22');
  assert.equal(camera.candidate.gerrit_effective_date_field, 'submitted');
  assert.equal(camera.candidate.mainArticlePolicy, undefined);

  const heif = await resolveSeed(url, seedChange(), { files: ['heifwriter/heifwriter/src/main/java/androidx/heifwriter/HeifEncoder.java'] });
  assert.equal(heif.candidate.source.id, 'androidx-gerrit-heifwriter-changes');
});

test('registered camera changes keep the layer of their changed files through collection', async () => {
  const { normalizeCandidate } = require('../../../cli/collect-news-candidates');
  const cases = [
    ['platform/frameworks/support', 'camera/camera-camera2-pipe/src/main/java/androidx/camera/Foo.kt', 'camerax'],
    ['platform/frameworks/base', 'core/java/android/hardware/camera2/impl/CameraDeviceImpl.java', 'camera2_framework'],
    ['platform/frameworks/av', 'services/camera/libcameraservice/CameraService.cpp', 'camera_service'],
    ['platform/hardware/interfaces', 'camera/device/aidl/android/hardware/camera/device/ICameraDevice.aidl', 'hal_interface'],
    ['platform/hardware/google/camera', 'common/hal/camera_hal/camera_device.cc', 'hal_implementation'],
    ['platform/frameworks/av', 'services/camera/libcameraservice/tests/CameraServiceTest.cpp', 'platform_camera_test']
  ];
  for (const [project, file, layer] of cases) {
    const { candidate } = await resolveSeed(
      `https://android-review.googlesource.com/c/${project}/+/4381410`,
      seedChange({ project }), { files: [file] }
    );
    assert.deepEqual(normalizeCandidate(candidate).camera_change_layers, [layer], file);
  }
});

test('seed change URL keeps the list resolver contracts and reports why no candidate was made', async () => {
  const url = 'https://android-review.googlesource.com/c/platform/frameworks/support/+/4381410';
  assert.equal((await resolveSeed(url, seedChange(), { files: ['compose/ui/ui/src/main/Foo.kt'] })).reason,
    'gerrit_change_not_camera_scoped');
  assert.equal((await resolveSeed(url, seedChange({ project: 'platform/frameworks/av' }))).reason,
    'gerrit_change_identity_mismatch');
  assert.equal((await resolveSeed(url, seedChange({ status: 'ABANDONED' }))).reason, 'gerrit_change_not_eligible');
  const unregistered = 'https://android-review.googlesource.com/c/platform/vendor/example/+/4381410';
  assert.equal((await resolveSeed(unregistered, seedChange({ project: 'platform/vendor/example' }), {
    files: ['core/java/android/hardware/camera2/CameraDevice.java']
  })).reason, 'gerrit_change_has_no_registry_source');
  assert.equal((await resolveSeed('https://example.com/c/platform/frameworks/support/+/4381410', seedChange())).reason,
    'unsupported_gerrit_change_url');

  // 승인 표가 없는 NEW 제안은 목록 수집과 똑같이 watchlist로 내린다.
  const proposal = await resolveSeed(url, seedChange({ status: 'NEW', submitted: undefined }), {
    files: ['camera/camera-core/src/main/java/androidx/camera/core/ImageCapture.java']
  });
  assert.equal(proposal.candidate.publishedAt, '2026-10-14');
  assert.equal(proposal.candidate.mainArticlePolicy, 'watchlist_only');

  // 병합된 변경만 수집하는 AndroidX 소스는 사람 리뷰가 붙은 NEW 제안도 보증하지 않는다.
  const reviewed = await resolveSeed(url, seedChange({ status: 'NEW', submitted: undefined }), {
    files: ['camera/camera-core/src/main/java/androidx/camera/core/ImageCapture.java'],
    labels: { 'Code-Review': { approved: { _account_id: 1 } } }
  });
  assert.equal(reviewed.candidate.mainArticlePolicy, 'watchlist_only');

  const garbled = await resolveGerritChangeUrl(url, registry.sources, { fetchTextImpl: async () => ")]}'\n{trunc" });
  assert.equal(garbled.reason, 'gerrit_detail_unparseable');
  // fetch 오류는 호출자가 차단과 실패를 가를 수 있도록 그대로 전파한다.
  await assert.rejects(
    resolveGerritChangeUrl(url, registry.sources, { fetchTextImpl: async () => { throw new Error('dns_resolved_private_address'); } }),
    /dns_resolved_private_address/
  );
});

test('seed change URL accepts patchset and file addresses copied from the Gerrit UI', async () => {
  const files = { files: ['camera/camera-core/src/main/java/androidx/camera/core/ImageCapture.java'] };
  for (const suffix of ['/', '/3', '/3/camera/camera-core/src/main/java/androidx/camera/core/ImageCapture.java']) {
    const url = `https://android-review.googlesource.com/c/platform/frameworks/support/+/4381410${suffix}`;
    const result = await resolveSeed(url, seedChange(), files);
    assert.equal(result.reason, '', url);
    assert.equal(result.candidate.url, 'https://android-review.googlesource.com/c/platform/frameworks/support/+/4381410');
  }
});

test('seed source matching compares whole project names, not prefixes', async () => {
  // platform/hardware/google는 등록부의 project:platform/hardware/google/camera와 접두사만 같다.
  const url = 'https://android-review.googlesource.com/c/platform/hardware/google/+/4381410';
  const result = await resolveSeed(url, seedChange({ project: 'platform/hardware/google' }), {
    files: ['camera/common/hal/Foo.cc']
  });
  assert.equal(result.reason, 'gerrit_change_has_no_registry_source');
});

// 제목만으로는 카메라 범위가 드러나지 않는 변경이 있다(2026-10-26 실측: 4375770). commit message
// 본문을 behavior_change에 실어 범위 분류기가 같은 공식 텍스트를 보게 한다.
test('commit message body reaches behavior_change without trailers and within the candidate text cap', async () => {
  const { classifyAospCameraStackCandidate } = require('../../../domain/aosp-camera-scope');
  const { CANDIDATE_TEXT_MAX_LENGTH } = require('../../../common/summary-truncation');
  const url = 'https://android-review.googlesource.com/c/platform/frameworks/support/+/4375770';
  const change = seedChange({ _number: 4375770, subject: 'Fix native thread leak when releasing an unstarted video encoder' });
  const files = ['camera/camera-video/src/main/java/androidx/camera/video/internal/compat/quirk/VideoEncoderLeaksThreadOnReleaseWithoutStartQuirk.java'];
  const message = [
    'Fix native thread leak when releasing an unstarted video encoder',
    '',
    'Releasing a MediaCodec video encoder that was configured with a surface',
    'input but never started leaks a native C2NodeImpl thread. Recorder hits',
    'this on every VideoCapture unbind.',
    '',
    'Bug: 123456',
    'Test: ./gradlew camera:camera-video:test',
    'Change-Id: If57302fe131c0771a60083be3a5128f99c1f5f77'
  ].join('\n');

  const bodyOf = async msg => (await resolveSeed(url, change, { files, message: msg })).candidate.behavior_change;

  const withBody = (await resolveSeed(url, change, { files, message })).candidate;
  assert.match(withBody.behavior_change, /: Fix native thread leak when releasing an unstarted video encoder\. Commit message: Releasing a MediaCodec video encoder .* every VideoCapture unbind\.$/);
  assert.doesNotMatch(withBody.behavior_change, /Change-Id|Bug: |Test: /);
  assert.equal(classifyAospCameraStackCandidate(withBody).aosp_camera_stack_bucket, 'direct_aosp_camera');
  assert.equal(await bodyOf(message.replace(/\n/g, '\r\n')), withBody.behavior_change);

  // 제목만 있거나 본문이 없으면 기존 문장 그대로다.
  for (const msg of ['', message.split('\n')[0]]) {
    assert.equal((await bodyOf(msg)).endsWith('unstarted video encoder.'), true);
  }

  // 본문 중간의 "Note:" 같은 한정 조건은 trailer가 아니다. 맨 끝 trailer 문단의 이어지는 줄과
  // cherry-pick 표시는 본문이 아니다(테스트 이름이 Camera2로 분류되면 안 된다).
  const qualified = await bodyOf([
    'Fix native thread leak when releasing an unstarted video encoder',
    '',
    'Releasing an unstarted encoder leaks a thread.',
    'Note: this only applies on API 29 and above',
    '',
    'Bug: 123456',
    'Test: atest',
    '    android.hardware.camera2.cts.Foo',
    '(cherry picked from commit 0123abcd)'
  ].join('\n'));
  assert.match(qualified, /Commit message: Releasing an unstarted encoder leaks a thread\. Note: this only applies on API 29 and above\.$/);
  assert.doesNotMatch(qualified, /camera2\.cts|cherry picked/);

  // 문단·목록 경계는 마침표로 남는다(수집 단계가 줄바꿈을 접어도 근접 패턴이 경계를 넘지 않는다).
  const bullets = await bodyOf('Subject\n\nRework release\n- start the codec first\n- then release it\n\nChange-Id: I1');
  assert.match(bullets, /Commit message: Rework release\. - start the codec first\. - then release it\.$/);

  // 상한을 넘으면 문장 경계에서만 자르고, 경계가 없으면 본문을 싣지 않는다.
  const sentences = Array.from({ length: 40 }, (_, index) => `VideoCapture release step ${index} is done.`).join(' ');
  const long = await bodyOf(`Subject\n\n${sentences}`);
  assert.ok(long.length <= CANDIDATE_TEXT_MAX_LENGTH);
  assert.match(long, /Commit message: VideoCapture release step 0 is done\..* is done\.$/);
  const unbroken = await bodyOf(`Subject\n\n${'x'.repeat(900)}`);
  assert.equal(unbroken.includes('Commit message'), false);
});

test('AndroidX pages carry the revision options and retain inline rows after a limited fallback', async () => {
  const source = registry.sources.find(item => item.id === 'androidx-gerrit-camera-changes');
  const make = n => listChange({
    _number: n, project: 'platform/frameworks/support', status: 'MERGED',
    updated: '2026-08-25 00:00:00.000000000', submitted: '2026-08-25 00:00:00.000000000'
  });
  const full = n => detailFor(make(n), { files: ['camera/Session.kt'], message: 'Fix session setup' });
  const calls = [];
  const events = [];
  const items = await resolveGerritCameraChangeItems(listBody([{ ...full(10), _more_changes: true }]), source, {
    now: NOW, lookbackDays: LOOKBACK_DAYS, onDiagnostic: event => events.push(event),
    fetchTextImpl: async url => {
      calls.push(url);
      if (new URL(url).searchParams.get('S') === '1') return listBody([make(11), make(12), full(13)]);
      throw Object.assign(new Error('rate limited'), { status: 429 });
    }
  });
  assert.deepEqual(new URL(calls[0]).searchParams.getAll('o'), ['CURRENT_REVISION', 'CURRENT_FILES', 'CURRENT_COMMIT', 'LABELS']);
  assert.equal(calls.length, 2);
  assert.deepEqual(items.map(item => item.gerrit_change_number), [10, 13]);
  assert.match(events[0].detail, /2 change.*HTTP 429/);
});
