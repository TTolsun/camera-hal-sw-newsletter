// Gerrit(android-review.googlesource.com, chromium-review.googlesource.com)는 카메라 스택의
// 변경 제안과 리뷰를 REST API(/changes/?q=...)로 공개한다. 릴리스 소스 드롭이 "공개된 확정 변경"을
// 몇 달에 한 번 통째로 보여 준다면, Gerrit은 그보다 앞선 제안·리뷰 단계를 날짜와 상태가 붙은 채로
// 보여 준다. 둘은 대체가 아니라 proposal -> landed 관계이므로 함께 본다(#1033).
//
// 이 리졸버가 반드시 지켜야 하는 계약 세 가지.
//
// 1. 날짜는 상태가 정한다. MERGED는 submitted, NEW는 created를 쓰고 updated는 절대 쓰지 않는다.
//    updated는 댓글 한 줄에도 갱신되므로, 그걸 기사 날짜로 쓰면 2024년 변경이 매주 "이번 주 소식"으로
//    되살아나고 patchset 갱신마다 같은 변경이 다시 기사가 된다. created/submitted를 쓰면 같은 변경은
//    수집 창(기본 35일) 안에서 한 번만 후보가 되고 그 뒤로는 창 밖으로 빠져 다시 돌아오지 않는다.
//
// 2. 변경 페이지 본문은 받아올 수 없다. Gerrit UI는 PolyGerrit(클라이언트 렌더링)이라 change URL을
//    그대로 받으면 "To use PolyGerrit, please enable JavaScript"라는 97자만 온다(2026-09-02 실측).
//    그래서 후보 요약은 REST 응답에서 읽은 사실만으로 스스로 완결돼야 한다 — 요약을 템플릿 문구로
//    채우고 본문 확인을 뒤 단계에 미루면, 근거 없는 기사가 그대로 발행까지 간다.
//
// 3. Camera 경로를 건드렸다는 사실만으로는 카메라 뉴스가 아니다. 2026-09-02 실측한
//    chromium-review 8269206("platform2: Remove ENABLE_IPCZ_ON_CHROMEOS guards")은 23개 파일 중
//    camera/ 아래가 4개뿐인 트리 전역 리팩터링이었다. 그래서 실질 변경 파일의 절반 이상이 카메라
//    경로일 때만 후보로 삼는다.
//
// 2026-09-02 실측 신호량: AOSP 세 저장소의 camera 변경은 90~180일 동안 MERGED 0건이고 창 안 NEW가
// 3건이며, 그 3건 모두 Code-Review 표가 하나도 없다. 즉 지금 이 소스가 만드는 후보는 대부분
// watchlist다. 그것이 정답이다 - 리뷰가 붙지 않은 제안을 main 기사로 올리지 않는 것이 이 소스의 목적이다.

const { parseGoogleJson } = require('./google-json');
const { CANDIDATE_TEXT_MAX_LENGTH } = require('../common/summary-truncation');

const DAY_MS = 24 * 60 * 60 * 1000;
// 수집 창을 못 받았을 때의 기본값(runtime-config의 lookbackDays 기본과 같다).
const DEFAULT_LOOKBACK_DAYS = 35;

// 목록 응답은 옵션 없이 128KB / 1.1초다(2026-09-02 실측). 상세는 변경 하나당 24~55KB이므로 창 안
// 후보에만 건다. 창 안 후보가 이 상한을 넘으면 최신 쪽부터 읽고 잘렸다고 알린다.
const MAX_DETAIL_FETCHES = 12;
const DETAIL_FETCH_TIMEOUT_MS = 8000;

// 등록부 목록 URL이 한 번에 받아야 하는 최소 변경 수. 2026-09-02 실측에서 n=100이 AOSP 약 24개월,
// ChromeOS 약 22개월을 덮어 35일 창을 크게 넘겼다. 등록부의 n을 이보다 낮추면 목록 한 페이지가
// 수집 창을 못 덮는 쪽으로 되돌아가므로 gerrit-camera-changes.test.js가 이 값을 잠근다.
const MIN_LIST_PAGE_SIZE = 100;

// 첫 페이지가 수집 창을 다 못 덮으면 _more_changes를 따라 다음 페이지(S=offset)를 읽는다.
// 2026-11-09 실측에서 AndroidX camera 목록(n=100)은 첫 페이지가 10-23까지만 덮었고(35일 창 시작은
// 10-05), 300건이면 08-31까지 내려갔다. 5페이지(500건)는 그 소스가 창을 덮는 데 필요한 양의
// 두 배가 넘는다. 상한에 걸리면 조용히 멈추지 않고 절단으로 알린다.
const MAX_LIST_PAGES = 5;
const LIST_PAGE_FETCH_TIMEOUT_MS = 8000;

// 요약에 나열할 파일 수 상한. 나머지는 건수로만 말한다(요약이 500자에서 잘리면 뒤 문장이 통째로 사라진다).
const MAX_SUMMARY_FILES = 4;

// Gerrit 타임스탬프는 "2026-08-13 15:04:14.000000000" 형태의 UTC다(타임존 표기가 없다).
const GERRIT_TIMESTAMP_PATTERN = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})/;
const { cameraChangeLayers } = require('../domain/camera-change-layer');
const CAMERA_PATH_PATTERN = /(^|\/)camera/i;

// diff 목록에만 나오는 가짜 경로. 변경 파일 수에 넣으면 OWNERS 한 줄짜리 변경이 "파일 2개"가 된다.
const COMMIT_MESSAGE_PATH = '/COMMIT_MSG';

// 그 자체로는 Camera HAL 동작을 바꾸지 않는 파일들. 이것만 바뀐 변경은 후보가 아니다.
const NON_SUBSTANTIVE_BASENAMES = new Set([
  'OWNERS',
  'TEST_MAPPING',
  'METADATA',
  'PREUPLOAD.cfg',
  '.clang-format',
  'CMakeLists.txt',
  'BUILD.gn'
]);
const NON_SUBSTANTIVE_EXTENSION_PATTERN = /\.(bp|mk|gni|gyp|ebuild)$/i;

// 제목만으로 걸러지는 시험용 변경. 2026-09-02 실측으로 확인된 것만 담는다
// (hardware/interfaces 4058016 "fake subject", frameworks/av 4259503 "Test commit").
const NOISE_SUBJECT_PATTERNS = [
  /\bDO NOT SUBMIT\b/i,
  /^\s*(?:test|fake)\b/i
];

// 리뷰 표는 Gerrit이 계산해 주는 approved/recommended/rejected/disliked 축약 필드로만 읽는다 -
// all[] 원표에는 봇의 0점 투표가 섞여 있어(실측: Code-Review.all에 Lint 봇의 value 0) 직접 세면
// "리뷰가 붙었다"를 잘못 판정한다.
//
// 긍정 근거로 인정하는 것은 사람 리뷰 label인 Code-Review 하나뿐이다. 이 코드는 표를 던진 주체를
// 확인하지 않으므로, label 이름이 사람 리뷰를 뜻하는 것만 사람 리뷰라고 말할 수 있다.
// Open-Source-Licensing을 근거에서 뺀 것과 같은 이유다 - 외부 기여마다 자동으로 +1이 붙는 라이선스
// 봇 label이다(실측: 창 안 NEW 3건 전부 이 label만 +1).
const HUMAN_REVIEW_LABEL = 'Code-Review';

// 이름이 사람 리뷰를 뜻하지 않는 검증 label. 검증 통과 여부를 말할 뿐 사람이 코드를 봤다는 뜻은
// 아니므로 긍정 근거로 세지 않는다. 부정 표는 아래에서 함께 본다.
const VERIFICATION_LABELS = ['Verified', 'Presubmit-Verified'];

// 부정 표를 보는 label. 검증 label의 rejected는 "이 변경은 빌드·검증을 통과하지 못했다"는 뜻이라,
// 그걸 무시하면 리뷰어 +1 하나로 빌드가 깨진 제안이 main 기사가 된다.
const BLOCKING_VOTE_LABELS = [HUMAN_REVIEW_LABEL, ...VERIFICATION_LABELS];

function noop() {}

function parseGerritChangeList(text) {
  const parsed = parseGoogleJson(text);
  return Array.isArray(parsed) ? parsed : null;
}

function parseGerritDetail(text) {
  const parsed = parseGoogleJson(text);
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
}

function gerritTimeMs(value) {
  const match = String(value || '').match(GERRIT_TIMESTAMP_PATTERN);
  if (!match) return NaN;
  return Date.parse(`${match[1]}T${match[2]}Z`);
}

/**
 * 후보 날짜와 그 날짜가 어느 필드에서 왔는지 돌려준다.
 * MERGED는 submitted, NEW는 created다. 해당 필드가 없으면 날짜를 다른 필드로 대신하지 않고 버린다 -
 * updated로 대신하는 순간 위 계약 1이 깨진다.
 */
function effectiveDate(change) {
  const status = String((change && change.status) || '').toUpperCase();
  const field = status === 'MERGED' ? 'submitted' : status === 'NEW' ? 'created' : '';
  if (!field) return null;
  const timeMs = gerritTimeMs(change[field]);
  if (!Number.isFinite(timeMs)) return null;
  return { field, timeMs, date: new Date(timeMs).toISOString().slice(0, 10) };
}

// WIP와 ABANDONED는 기사 후보에서 제외한다(#1033). 상태 전환 자체는 Gerrit에 남으므로 과거 기사를
// 사후에 고쳐 쓸 필요가 없다 - 여기서는 "지금 기사로 낼 수 있는가"만 본다.
function hasEligibleState(change) {
  if (!change || change.work_in_progress === true) return false;
  // A merge date does not date the changes from its second parent.
  if (currentRevision(change)?.info?.commit?.parents?.length > 1) return false;
  const status = String(change.status || '').toUpperCase();
  return status === 'MERGED' || status === 'NEW';
}

function subjectIsNoise(subject) {
  const text = String(subject || '');
  return NOISE_SUBJECT_PATTERNS.some(pattern => pattern.test(text));
}

function basename(filePath) {
  const parts = String(filePath || '').split('/');
  return parts[parts.length - 1] || '';
}

function isSubstantiveFile(filePath) {
  if (filePath === COMMIT_MESSAGE_PATH) return false;
  const name = basename(filePath);
  if (!name) return false;
  if (NON_SUBSTANTIVE_BASENAMES.has(name)) return false;
  return !NON_SUBSTANTIVE_EXTENSION_PATTERN.test(name);
}

/**
 * 저장소 자체가 카메라 저장소면(platform/hardware/google/camera) 그 안의 모든 파일이 카메라 경로다.
 * 그 저장소의 실제 경로에는 camera 세그먼트가 없어서(common/hal/...), 파일 경로만 보면 이 저장소는
 * 통째로 후보에서 사라진다.
 */
function isCameraScopedFile(project, filePath) {
  // AndroidX camera output encoding lives outside camera/. Keep this exception
  // repository-specific; a similarly named directory elsewhere is not evidence.
  if (project === 'platform/frameworks/support' && /^heifwriter\//.test(filePath)) return true;
  return CAMERA_PATH_PATTERN.test(String(project || '')) || CAMERA_PATH_PATTERN.test(String(filePath || ''));
}

function currentRevision(detail) {
  const revisions = detail && detail.revisions;
  if (!revisions || typeof revisions !== 'object') return null;
  const key = detail.current_revision && revisions[detail.current_revision]
    ? detail.current_revision
    : Object.keys(revisions)[0];
  if (!key) return null;
  return { sha: key, info: revisions[key] || {} };
}

/**
 * 카메라 변경으로 볼 수 있는지 파일 목록으로 판정한다.
 * - 실질 파일이 하나도 없으면(OWNERS/TEST_MAPPING/빌드 파일만) 후보가 아니다.
 * - 실질 파일의 절반 미만이 카메라 경로면 카메라를 스쳐 간 공통 리팩터링이다.
 */
function cameraFileScope(project, filePaths) {
  const substantive = filePaths.filter(isSubstantiveFile);
  const camera = substantive.filter(filePath => isCameraScopedFile(project, filePath));
  const cameraMajority = camera.length > 0 && camera.length * 2 >= substantive.length;
  return { substantive, camera, isCameraChange: substantive.length > 0 && cameraMajority };
}

function hasNegativeVote(label) {
  return Boolean(label) && (label.rejected != null || label.disliked != null);
}

function hasPositiveVote(label) {
  return Boolean(label) && (label.approved != null || label.recommended != null);
}

/**
 * 리뷰 근거를 label의 approved/recommended/rejected/disliked 축약 필드로만 읽는다.
 * 문구에는 점수를 쓰지 않는다 - approved는 "그 label의 최대값"이라는 뜻이고 최대값은 프로젝트 설정에
 * 달려 있어서, +2라고 적으면 코드가 확인하지 않은 값을 후보가 주장하게 된다.
 *
 * 같은 이유로 문구는 "표가 없다"고 쓰지 않고 "긍정 표가 없다"고 쓴다. 0점 투표는 이 네 축약 필드를
 * 하나도 세우지 않아서(위 all[] 주석의 Lint 봇 실측이 그 경우다), 코드는 "표가 아예 없다"와
 * "0점 표가 있다"를 구분하지 못한다.
 *
 * positive는 사람 리뷰가 붙었을 때만 참이다. buildCandidate가 이 값으로 NEW 변경의 main 자격을
 * 정하므로, 검증 label의 표를 여기에 세면 사람이 아무도 보지 않은 제안이 main 기사가 된다(#1061).
 */
function reviewSignals(labels = {}) {
  const votes = labels || {};
  const negativeLabels = BLOCKING_VOTE_LABELS.filter(name => hasNegativeVote(votes[name]));
  const verifiedLabels = VERIFICATION_LABELS.filter(name => hasPositiveVote(votes[name]));
  const negative = negativeLabels.length > 0;
  const positive = !negative && hasPositiveVote(votes[HUMAN_REVIEW_LABEL]);
  let phrase;
  if (negative) {
    phrase = `Not reviewed clean: ${negativeLabels.join(', ')} carries a negative vote.`;
  } else if (positive) {
    phrase = `Reviewed: ${HUMAN_REVIEW_LABEL} carries an approving or recommending vote.`;
  } else if (verifiedLabels.length > 0) {
    phrase = `Verification only: approving or recommending vote on ${verifiedLabels.join(', ')}, but none on ${HUMAN_REVIEW_LABEL}.`;
  } else {
    phrase = 'No approving or recommending Code-Review or verification vote has been cast yet.';
  }
  return { positive, negative, phrase };
}

function gerritOrigin(source) {
  try {
    return new URL(String(source.sourceUrl || source.url || '')).origin;
  } catch {
    return '';
  }
}

function changeUrl(origin, project, changeNumber) {
  return `${origin}/c/${project}/+/${changeNumber}`;
}

function detailUrl(origin, changeNumber) {
  return `${origin}/changes/${changeNumber}/detail?o=CURRENT_REVISION&o=CURRENT_FILES&o=CURRENT_COMMIT`;
}

// 파일 경로는 저장소 경로를 붙여 트리 전체 경로로 적는다. Gerrit이 주는 경로는 저장소 기준이라
// 그것만으로는 어느 트리인지 알 수 없다 - platform/hardware/interfaces의 `camera/device/...`와
// chromiumos/platform2의 `camera/hal_adapter/...`가 같은 모양이 된다. 전체 경로여야 사실 확인이
// 가능하고, 카메라 스코프 분류기도 AOSP 트리와 그 밖을 가를 수 있다.
function repositoryPaths(project, files) {
  return files.map(filePath => `${project}/${filePath}`);
}

function fileListPhrase(files) {
  const shown = files.slice(0, MAX_SUMMARY_FILES);
  const rest = files.length - shown.length;
  return rest > 0 ? `${shown.join(', ')} and ${rest} more file(s)` : shown.join(', ');
}

function changeSubject(detail) {
  return String((detail && detail.subject) || '').replace(/\s+/g, ' ').trim();
}

/**
 * api_or_component에 쓸 컴포넌트 라벨. 파일 목록을 이어 붙이지 않는다 - 저장소 경로를 붙인 파일
 * 네 개면 300자가 넘어, 파이프라인의 다른 컴포넌트 라벨(componentFromText의 상한 48자)과 자릿수가
 * 달라지고 기사 캡슐과 reporter prompt에 경로 덩어리가 실린다. 첫 카메라 파일이 있는 디렉터리가
 * 그 변경의 컴포넌트다. 파일 전체 목록은 요약이 문장으로 말한다.
 */
function cameraComponentLabel(project, cameraFiles) {
  const first = String(cameraFiles[0] || '');
  const directory = first.includes('/') ? first.slice(0, first.lastIndexOf('/')) : '';
  return directory ? `${project}/${directory}` : project;
}

/**
 * 후보의 behavior_change. 제목을 그대로 쓰지 않는다 - Gerrit 제목은 "VirtualCamera: prevent integer
 * underflow in outBufferSize"처럼 무엇이 바뀌는지 동사로 말하지 않는 경우가 많아, 근거 채점이
 * "동작 변경 서술 없음"으로 읽고 후보를 source_gap_risk로 떨어뜨린다(실측). 대신 REST 응답에서 읽은
 * 사실(상태, 카메라 파일 수, 삽입·삭제 줄 수, 제목)을 그대로 문장으로 쓴다. 후보를 통과시키려고
 * 없는 사실을 쓰는 게 아니라, 이미 가진 사실을 문장으로 옮기는 것이다 - OWNERS/빌드 전용 변경은
 * 여기 오기 전에 걸러져 있어 "카메라 소스 파일 N개를 바꾼다"는 서술이 항상 참이다.
 */
function behaviorChange(detail, scope) {
  const counts = `+${Number(detail.insertions) || 0}/-${Number(detail.deletions) || 0}`;
  const lead = detail.status === 'MERGED'
    ? 'Merged change updates'
    : 'Proposed change would update';
  const sentence = `${lead} ${scope.camera.length} camera source file(s) in ${detail.project} ${counts}: ${changeSubject(detail)}.`;
  const body = commitMessageBody(currentRevision(detail)?.info?.commit?.message);
  const room = CANDIDATE_TEXT_MAX_LENGTH - sentence.length - ' Commit message: '.length;
  const excerpt = wholeSentencesWithin(body, room);
  // 작성자가 쓴 서술임을 표지로 남긴다. 미병합 제안의 본문은 리뷰 전 주장이다.
  return excerpt ? `${sentence} Commit message: ${excerpt}` : sentence;
}

/**
 * commit message에서 제목 줄, 맨 끝 trailer 문단(Change-Id:, Bug:, Test: 등과 그 이어지는 줄),
 * cherry-pick 표시를 뺀 본문.
 * 제목만으로는 무엇이 왜 바뀌는지 알 수 없는 변경이 많다. 예: "Fix native thread leak when releasing
 * an unstarted video encoder"에는 카메라 용어가 없어 범위 분류기가 일반 기술 후보로 떨어뜨렸지만,
 * 본문은 VideoCapture·Recorder 경로라고 말한다(2026-10-26 실측). 본문도 같은 REST 응답의 공식 텍스트다.
 *
 * trailer는 git 규칙대로 마지막 문단 전체가 `Key: value`일 때만 뺀다. 본문 중간의 "Note: ..."는
 * 한정 조건이라 지우면 주장만 남는다. 수집 단계가 공백을 하나로 접으므로 문단·목록 경계는 마침표로
 * 남긴다. 경계가 없으면 범위 분류기의 근접 패턴이 다른 문단의 단어를 이어 붙여 읽는다(#1233).
 */
function commitMessageBody(message) {
  const lines = String(message || '').replace(/\r\n?/g, '\n').split('\n').slice(1)
    .filter(line => !/^\(cherry picked from commit [0-9a-f]+\)$/.test(line.trim()));
  const paragraphs = lines.join('\n').split(/\n\s*\n/).map(paragraph => paragraph.trim()).filter(Boolean);
  const last = paragraphs[paragraphs.length - 1] || '';
  const isTrailer = line => /^[A-Za-z][\w-]*: \S/.test(line) || /^\s/.test(line);
  if (last && /^[A-Za-z][\w-]*: \S/.test(last) && last.split('\n').every(isTrailer)) paragraphs.pop();
  return paragraphs
    .flatMap(paragraph => paragraph.split(/\n(?=\s*[-*] )/))
    .map(segment => segment.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .map(segment => (/[.!?:;]$/.test(segment) ? segment : `${segment}.`))
    .join(' ');
}

// 문장 중간에서 자르면 조건절이 떨어져 뜻이 뒤집힐 수 있다. 상한 안의 마지막 문장 경계에서 자르고,
// 경계가 없으면 본문을 싣지 않는다.
function wholeSentencesWithin(text, limit) {
  if (!text || limit <= 0) return '';
  if (text.length <= limit) return text;
  const head = text.slice(0, limit + 1);
  const end = Math.max(...['. ', '! ', '? '].map(mark => head.lastIndexOf(mark)));
  return end > 0 ? text.slice(0, end + 1) : '';
}

/**
 * 요약의 문장 순서가 계약이다. normalizeCandidate가 summary를 500자에서 자르므로, 잘릴 수 있는
 * 것은 맨 뒤에 와야 한다. 예전에는 파일 목록이 가운데 있고 Change-Id·리비전이 뒤에 있었는데,
 * 저장소 경로를 붙이면서 2개 파일짜리 변경도 521자가 되어 리비전 SHA가 통째로 잘렸다(실측).
 * 그래서 정체성(Change-Id, 리비전)과 상태·리뷰 판정을 앞에 두고, 길이가 변하는 파일 목록만
 * 뒤에 남긴다. 잘리더라도 잃는 것은 파일 이름 몇 개뿐이다.
 */
function buildSummary(detail, scope, review, dateInfo, revisionSha) {
  const statusPhrase = detail.status === 'MERGED'
    ? `merged (submitted ${dateInfo.date})`
    : `proposed and not merged (status NEW, created ${dateInfo.date})`;
  const counts = `+${Number(detail.insertions) || 0}/-${Number(detail.deletions) || 0}`;
  return `Gerrit change ${detail._number} on ${detail.project} (branch ${detail.branch}) is ${statusPhrase}. `
    + `Change-Id ${detail.change_id}; current revision ${String(revisionSha).slice(0, 12)}. ${review.phrase} `
    + `It changes ${scope.substantive.length} file(s) ${counts}, of which ${scope.camera.length} are camera paths: `
    + `${fileListPhrase(repositoryPaths(detail.project, scope.camera))}.`;
}

/**
 * 후보 하나를 만든다.
 *
 * MERGED이거나 사람 리뷰(Code-Review)가 붙은 NEW는 등록부의 소스 정책(conditional)을 그대로 따른다.
 * 그 밖의 NEW는 검증 label 표만 있는 것까지 포함해 mainArticlePolicy를 watchlist_only로 내린다. 이 값은
 * source-quality-classifier가 소스 정책보다 우선해 읽으므로, 그 후보는 policy_locked_out_of_main
 * blocker를 달고 blocked가 되고 briefing 재료로만 남는다. mailing-list 강한-근거 승급이 걸리지 않는
 * 이유는 blocker가 비어 있어서가 아니라 그 값이 승급이 대신할 수 있는 blocker 목록
 * (UPGRADEABLE_BLOCKERS)에 없기 때문이다. 승급 불가를 우연이 아니라 값으로 읽는다 (#1056).
 */
function buildCandidate(source, origin, detail, scope, review, dateInfo, revisionSha) {
  const mainEligible = detail.status === 'MERGED' || review.positive;
  const subject = changeSubject(detail);
  const candidate = {
    source,
    title: `${subject} - ${detail.project}`,
    url: changeUrl(origin, detail.project, detail._number),
    publishedAt: dateInfo.date,
    summary: buildSummary(detail, scope, review, dateInfo, revisionSha),
    sourceKind: 'rss_item',
    collectionMode: 'rss-item',
    parentUrl: source.sourceUrl || source.url,
    parentTitle: source.name,
    api_or_component: cameraComponentLabel(detail.project, scope.camera),
    behavior_change: behaviorChange(detail, scope),
    gerrit_commit_body: wholeSentencesWithin(commitMessageBody(currentRevision(detail)?.info?.commit?.message), 2200),
    gerrit_change_id: String(detail.change_id || ''),
    camera_change_layers: cameraChangeLayers(detail.project, scope.camera),
    gerrit_change_number: Number(detail._number) || null,
    gerrit_change_status: String(detail.status || ''),
    gerrit_commit_sha: String(revisionSha || ''),
    gerrit_effective_date_field: dateInfo.field
  };
  if (!mainEligible) candidate.mainArticlePolicy = 'watchlist_only';
  return candidate;
}

// Use the same options on every page without changing the canonical parent URL.
function gerritListTarget(source, url) {
  if (source.id !== 'androidx-gerrit-camera-changes') return url;
  return url + '&o=CURRENT_REVISION&o=CURRENT_FILES&o=CURRENT_COMMIT&o=LABELS';
}

function listPageUrl(listUrl, offset) {
  return `${listUrl}${listUrl.includes('?') ? '&' : '?'}S=${offset}`;
}

// 목록은 updated 내림차순이다. 읽은 목록에 창 시작보다 엄격히 이른 updated가 있으면 창을 다 읽은
// 것이다(effective date는 updated보다 이르거나 같으므로 updated로 경계를 판단할 수 있다). updated가
// 창 시작과 같은 변경은 창 안일 수 있고, 읽을 수 있는 updated가 하나도 없으면 경계를 판단할 수
// 없으므로 둘 다 "아직 못 닿음"으로 보고 다음 페이지를 읽는다. 그 전에
// Gerrit이 마지막 항목에 _more_changes를 붙이지 않았다면 질의 결과 전체를 이미 받은 것이다.
// 페이지 사이에 새 변경이 병합되면 offset이 밀려 같은 변경이 두 번 올 수 있어 _number로 거른다.
async function readListThroughWindow(firstPage, listUrl, fetchTextImpl, cutoffMs) {
  const changes = [];
  const seen = new Set();
  let received = 0;
  let pages = 0;
  let moreAfterLastPage = false;
  const add = page => {
    received += page.length;
    pages += 1;
    const lastOfPage = page[page.length - 1];
    moreAfterLastPage = Boolean(lastOfPage && lastOfPage._more_changes === true);
    for (const change of page) {
      const key = change && change._number;
      if (seen.has(key)) continue;
      seen.add(key);
      changes.push(change);
    }
  };
  const reachesWindowStart = () => {
    return changes.some(change => gerritTimeMs(change && change.updated) < cutoffMs);
  };
  const done = (reachedWindowStart, stopReason = '') => ({ changes, pages, reachedWindowStart, stopReason });

  add(firstPage);
  for (;;) {
    if (reachesWindowStart()) return done(true);
    if (!moreAfterLastPage) return done(true);
    if (pages >= MAX_LIST_PAGES) return done(false, `stopped at the ${MAX_LIST_PAGES}-page cap`);
    const url = listPageUrl(listUrl, received);
    let page;
    try {
      page = parseGerritChangeList(await fetchTextImpl(url, LIST_PAGE_FETCH_TIMEOUT_MS));
    } catch (error) {
      return done(false, `next page ${url} fetch failed: ${error.message}`);
    }
    if (!page || page.length === 0) return done(false, `next page ${url} returned no change array`);
    add(page);
  }
}

/**
 * Gerrit /changes 목록 JSON을 받아 카메라 변경 후보를 반환한다.
 *
 * AndroidX camera는 목록에서 현재 리비전과 파일을 함께 읽는다. 다른 목록은 별도로 상세를 요청한다.
 * 첫 페이지가 수집 창을 다 못 덮으면 _more_changes를 따라 MAX_LIST_PAGES까지 이어 읽는다. 그다음
 * 상태와 수집 창으로 좁힌 뒤, 남은 변경에만 상세를 건다. 그래도 창을 다 못 덮으면 조용히 넘기지
 * 않고 알린다(그 상태는 "이번 주 신호 없음"과 산출물에서 똑같이 보인다).
 */
async function resolveGerritCameraChangeItems(text = '', source = {}, options = {}) {
  const firstPage = parseGerritChangeList(text);
  if (!firstPage) {
    console.warn('gerrit-camera-changes: source index did not return a Gerrit change array; skipping.');
    return [];
  }
  const fetchTextImpl = options.fetchTextImpl;
  if (typeof fetchTextImpl !== 'function') return [];
  const origin = gerritOrigin(source);
  if (!origin) {
    console.warn('gerrit-camera-changes: source has no parseable sourceUrl origin; skipping.');
    return [];
  }

  const now = options.now instanceof Date ? options.now : new Date();
  const lookbackDays = Number.isFinite(options.lookbackDays) && options.lookbackDays > 0
    ? options.lookbackDays
    : DEFAULT_LOOKBACK_DAYS;
  const cutoffMs = now.getTime() - lookbackDays * DAY_MS;

  // 절단 사실을 console.warn과 진단 이벤트 두 곳에 낸다(#1059). Actions 로그는 커밋되지 않으므로
  // warn만으로는 "창을 다 못 읽었다"와 "이번 주 신호 없음"이 커밋된 산출물에서 같은 모양이 된다.
  // 이 이벤트는 dated_article_collection.events[]에 실려 후보 산출물까지 간다. source_id를 싣는
  // 이유는 이 소스가 fetchClient를 쓰지 않아 리포트의 소스별 표에 행이 생기지 않기 때문이다.
  const emit = typeof options.onDiagnostic === 'function' ? options.onDiagnostic : noop;
  const listUrl = String(source.sourceUrl || source.url || '');
  const announceTruncation = (detail) => emit({
    kind: 'collection_window_truncated',
    url: listUrl,
    receivedBytes: 0,
    limitedBy: '',
    source_id: String(source.id || ''),
    lookback_days: lookbackDays,
    detail
  });

  const list = await readListThroughWindow(firstPage, gerritListTarget(source, listUrl), fetchTextImpl, cutoffMs);
  if (!list.reachedWindowStart) {
    const what = `the ${list.changes.length}-change list (${list.pages} page(s)) does not reach back to the `
      + `${lookbackDays}-day window (${list.stopReason})`;
    console.warn(`gerrit-camera-changes: ${what}; the collected changes are a lower bound, not the whole window.`);
    announceTruncation(`${what}; the collected changes are a lower bound, not the whole window`);
  }
  const changes = list.changes;

  const collectable = changes
    .filter(change => hasEligibleState(change))
    .filter(change => !subjectIsNoise(change.subject));

  // 기사로 낼 수 있는 상태인데 날짜 필드가 없으면 그 변경은 여기서 사라진다. 조용히 버리면
  // "이번 주 카메라 신호 없음"과 산출물에서 같은 모양이 되므로(이 리졸버의 다른 포기 경로는 전부
  // 알린다) 소리를 낸다. MERGED인데 submitted가 없는 오래된 변경에서 실제로 일어난다.
  for (const change of collectable.filter(change => effectiveDate(change) === null)) {
    console.warn(`gerrit-camera-changes: change ${change._number} is ${change.status} but carries no usable `
      + `${change.status === 'MERGED' ? 'submitted' : 'created'} timestamp; skipping it rather than dating it from updated.`);
  }

  const inWindow = collectable
    .map(change => ({ change, dateInfo: effectiveDate(change) }))
    .filter(entry => entry.dateInfo !== null)
    .filter(entry => entry.dateInfo.timeMs >= cutoffMs && entry.dateInfo.timeMs <= now.getTime())
    .sort((left, right) => right.dateInfo.timeMs - left.dateInfo.timeMs);

  const androidX = source.id === 'androidx-gerrit-camera-changes';
  const maxDetails = androidX ? MIN_LIST_PAGE_SIZE * MAX_LIST_PAGES : MAX_DETAIL_FETCHES;
  const targets = inWindow.slice(0, maxDetails);
  if (inWindow.length > targets.length) {
    console.warn(`gerrit-camera-changes: ${inWindow.length} change(s) are inside the ${lookbackDays}-day window but only `
      + `the newest ${maxDetails} are read; the remainder is not collected this run.`);
    announceTruncation(`${inWindow.length} change(s) are inside the ${lookbackDays}-day window but only the newest `
      + `${maxDetails} are read; the remainder is not collected this run`);
  }

  const candidates = [];
  let fallbackReads = 0;
  let missing = 0;
  let limited = false;
  for (const { change } of targets) {
    const inline = androidX && change.revisions?.[change.current_revision];
    let detail = change;
    if (!inline?.files || !inline.commit?.message) {
      // An incomplete list must not turn into hundreds of individual requests.
      if (limited || fallbackReads >= MAX_DETAIL_FETCHES) {
        missing++;
        continue;
      }
      const url = detailUrl(origin, change._number);
      fallbackReads++;
      try {
        detail = parseGerritDetail(await fetchTextImpl(url, DETAIL_FETCH_TIMEOUT_MS));
      } catch (error) {
        if (error.status === 429) limited = true;
        console.warn(`gerrit-camera-changes: ${url} fetch failed (${error.message}); skipping change ${change._number}.`);
        missing++;
        continue;
      }
      if (!detail || detail._number !== change._number || detail.project !== change.project) {
        console.warn(`gerrit-camera-changes: ${url} did not return matching Gerrit JSON; skipping change ${change._number}.`);
        missing++;
        continue;
      }
    }
    // 개별 조회한 경우 상태와 날짜는 상세 응답에서 다시 읽는다. 목록은 스냅숏이고 상세는 그보다 나중이라, 그 사이에
    // 변경이 병합되거나 WIP로 바뀔 수 있다. 목록의 값을 그대로 쓰면 병합된 변경의 요약이 created
    // 날짜를 "submitted"라고 말하고(날짜 필드는 created인 채로) main 승격까지 열린다.
    const detailDate = effectiveDate(detail);
    if (currentRevision(detail)?.info?.commit?.parents?.length > 1) continue;
    if (!hasEligibleState(detail) || !detailDate) {
      console.warn(`gerrit-camera-changes: change ${change._number} moved from ${change.status} to `
        + `${detail.status}${detail.work_in_progress === true ? '/WIP' : ''} between the list and detail reads; skipping.`);
      continue;
    }
    const revision = currentRevision(detail);
    if (!revision || !revision.info.files) {
      console.warn(`gerrit-camera-changes: change ${change._number} detail carries no current revision file list; skipping.`);
      continue;
    }
    const scope = cameraFileScope(detail.project, Object.keys(revision.info.files));
    if (!scope.isCameraChange) continue;
    candidates.push(buildCandidate(
      source, origin, detail, scope, reviewSignals(detail.labels), detailDate, revision.sha
    ));
  }
  if (androidX && missing) {
    announceTruncation(`${missing} change(s) missing details after ${fallbackReads} individual reads` +
      (limited ? ' (HTTP 429)' : ''));
  }
  return candidates;
}

const GERRIT_HOSTS = new Set(['android-review.googlesource.com', 'chromium-review.googlesource.com']);

function isGerritUrl(value) {
  try {
    return GERRIT_HOSTS.has(new URL(String(value || '')).hostname);
  } catch {
    return false;
  }
}

// UI에서 복사한 패치셋·파일 주소(/+/<번호>/<패치셋>/<경로>)도 같은 변경으로 읽는다. 후보는 항상 현재
// 리비전 기준이다.
function parseGerritChangeUrl(value) {
  try {
    const url = new URL(String(value || ''));
    const match = /^\/c\/(.+?)\/\+\/([1-9]\d*)(?:\/[1-9]\d*(?:\/.*)?)?\/?$/.exec(url.pathname);
    if (url.protocol !== 'https:' || !GERRIT_HOSTS.has(url.hostname) || !match) return null;
    return { origin: url.origin, project: decodeURIComponent(match[1]), number: match[2] };
  } catch {
    return null;
  }
}

// 개별 변경에 맞는 등록부 소스를 고른다. 같은 저장소를 보는 소스가 여럿이면(AndroidX camera·heifwriter)
// 변경 파일이 그 소스 query의 directory: 경로 안에 있는 쪽을 쓴다. 맞는 소스가 없으면 출처 정책을
// 확인할 수 없으므로 후보를 만들지 않는다.
function registrySourceForChange(sources, origin, project, cameraFiles) {
  const matching = (Array.isArray(sources) ? sources : []).filter(source => {
    if (source.enabled === false || gerritOrigin(source) !== origin) return false;
    const query = decodeURIComponent(String(source.sourceUrl || ''));
    return query.split(/[\s()&=?]+/).includes(`project:${project}`);
  });
  const directoryMatch = matching.find(source => {
    const directories = [...decodeURIComponent(String(source.sourceUrl)).matchAll(/directory:([\w.-]+)/g)].map(match => match[1]);
    return cameraFiles.some(filePath => String(filePath).split('/').some(segment => directories.includes(segment)));
  });
  return directoryMatch || matching[0] || null;
}

/**
 * 변경 URL 하나를 REST 상세로 읽어 후보 하나를 만든다(편집자가 지정한 seed URL용).
 * Gerrit 변경 페이지는 클라이언트 렌더링이라 HTML에서 제목·날짜·본문을 얻을 수 없다(위 계약 2).
 * 날짜·상태·카메라 범위·리뷰 판정은 목록 수집과 같은 함수로 정한다. 편집자가 고른 변경이므로
 * 수집 창과 제목 noise 필터는 적용하지 않는다(오래된 변경은 select의 freshness 판정이 거른다).
 * 후보를 만들 수 없으면 그 이유를 돌려준다. fetch 오류는 호출자가 차단·실패를 가르도록 그대로 던진다.
 */
async function resolveGerritChangeUrl(url, sources = [], { fetchTextImpl } = {}) {
  const unresolved = reason => ({ candidate: null, reason });
  const target = parseGerritChangeUrl(url);
  if (!target) return unresolved('unsupported_gerrit_change_url');
  const detail = parseGerritDetail(await fetchTextImpl(detailUrl(target.origin, target.number), DETAIL_FETCH_TIMEOUT_MS));
  if (!detail) return unresolved('gerrit_detail_unparseable');
  if (String(detail._number) !== target.number || detail.project !== target.project) {
    return unresolved('gerrit_change_identity_mismatch');
  }
  const dateInfo = effectiveDate(detail);
  if (!hasEligibleState(detail) || !dateInfo) return unresolved('gerrit_change_not_eligible');
  const revision = currentRevision(detail);
  if (!revision || !revision.info.files) return unresolved('gerrit_change_has_no_file_list');
  const scope = cameraFileScope(detail.project, Object.keys(revision.info.files));
  if (!scope.isCameraChange) return unresolved('gerrit_change_not_camera_scoped');
  const source = registrySourceForChange(sources, target.origin, detail.project, scope.camera);
  if (!source) return unresolved('gerrit_change_has_no_registry_source');
  const candidate = buildCandidate(source, target.origin, detail, scope, reviewSignals(detail.labels), dateInfo, revision.sha);
  // 병합된 변경만 수집하는 소스(status:merged)는 미병합 제안을 보증하지 않는다. 목록 수집이라면
  // 들어오지 않았을 변경이므로 main으로 올리지 않는다.
  if (detail.status !== 'MERGED' && /\bstatus:merged\b/.test(decodeURIComponent(String(source.sourceUrl)))) {
    candidate.mainArticlePolicy = 'watchlist_only';
  }
  return { candidate, reason: '' };
}

module.exports = {
  gerritListTarget,
  MAX_DETAIL_FETCHES,
  MAX_LIST_PAGES,
  MIN_LIST_PAGE_SIZE,
  cameraFileScope,
  effectiveDate,
  gerritTimeMs,
  hasEligibleState,
  isGerritUrl,
  parseGerritChangeUrl,
  resolveGerritCameraChangeItems,
  resolveGerritChangeUrl,
  reviewSignals,
  subjectIsNoise
};
