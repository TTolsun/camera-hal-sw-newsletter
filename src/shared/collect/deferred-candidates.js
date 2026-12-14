'use strict';

const fs = require('fs');
const path = require('path');
const { readJson } = require('../common/common');
const { writeJsonAtomic } = require('../common/json');
const { ensureArray } = require('../common/value-coercion');
const { resolveCandidateDateEvidence } = require('../common/date-signals');

// coverage 경계 밖([E, U))에서 분리해 다음 실행 carry-forward로 넘기는 목록의 상한. 소스가
// 폭주해도 collect payload가 무한정 커지지 않게 건수와 바이트 양쪽에 상한을 둔다.
const NOT_YET_ELIGIBLE_MAX_COUNT = 60;
const NOT_YET_ELIGIBLE_MAX_BYTES = 262144;

// 정렬도 같은 이유로 raw publishedAt이 아니라 날짜 정본을 읽는다 — 목록 fallback 후보는
// publishedAt이 항상 ''라 Date.parse('')가 두 후보 모두 NaN을 주고, NaN 비교는 항상
// true(NaN !== NaN)라 aTime - bTime이 NaN이 되어 정렬이 입력 순서에 발이 묶인다(안정 정렬이라
// 우연히 크래시는 안 나지만 날짜순 정렬이라는 계약이 조용히 깨진다).
function compareNotYetEligible(a, b) {
  const aTime = Date.parse(resolveCandidateDateEvidence(a).date);
  const bTime = Date.parse(resolveCandidateDateEvidence(b).date);
  if (aTime !== bTime) return aTime - bTime;
  return String(a.url || '').localeCompare(String(b.url || ''));
}

// 정렬(publishedAt 오름차순, 동률 url 사전순) 후 건수(60)·바이트(262144, JSON.stringify 기준)
// 양쪽 상한을 적용한다. 상한을 넘는 쪽만 잘라내므로 committed는 항상 정렬된 전체 목록의 접두어다.
function capNotYetEligible(notYetEligible) {
  const full = [...notYetEligible].sort(compareNotYetEligible);
  let committed = full.slice(0, NOT_YET_ELIGIBLE_MAX_COUNT);
  while (committed.length > 0 && Buffer.byteLength(JSON.stringify(committed), 'utf8') > NOT_YET_ELIGIBLE_MAX_BYTES) {
    committed = committed.slice(0, committed.length - 1);
  }
  return {
    full,
    committed,
    overflow: committed.length < full.length
  };
}

// 진단 파일 경로에 실행 날짜를 넣어 날짜마다 분리한다. 전역 단일 경로였을 때는 같은 워킹트리를
// 공유하는 두 실행(로컬 연속 실행)에서 나중 실행이 앞선 실행의 목록을 덮어썼고, 파일 안에 실행
// identity가 없어 남은 파일이 어느 실행 것인지 구분할 방법도 없었다(issue #1040).
// date는 두 호출 지점 모두 같은 실행의 다른 artifact 경로를 만들 때 쓰는 값과 같다.
function notYetEligibleOverflowRelPath(date) {
  return path.join('.tmp', `not-yet-eligible-full-${date}.json`);
}

// 같은 날짜의 두 단계(stage 1 수집, stage 2 discovery 병합)가 같은 파일에 쓴다. 나중 단계의
// full은 앞 단계 full의 상위 집합이 아니다 — 앞 단계가 상한에서 잘라낸 항목은 committed에
// 없고, 병합 단계의 입력은 그 committed이기 때문이다. 그래서 덮어쓰지 않고 이미 있는 목록과
// 합친다. "silent truncate 금지" 계약이 요구하는 것은 이 파일이 상위 집합이라는 것이다(#1040).
//
// 합치는 것은 진단 파일뿐이고 capResult.committed는 건드리지 않는다. committed는 다음 주
// 수집 풀의 원천이라(carry-forward), 거기에 손대면 다음 호의 후보 구성이 함께 바뀐다.
//
// url이 없는 항목은 중복 판정에서 빼고 전부 남긴다. 이 파일의 목적이 "무엇이 잘렸는지"를
// 남기는 것이라, 식별자가 없다는 이유로 항목을 지우면 고치려던 유실을 그대로 되풀이한다.
function mergeNotYetEligibleOverflow(existing, next) {
  const seen = new Set();
  const merged = [];
  for (const item of [...ensureArray(existing), ...ensureArray(next)]) {
    const key = urlDedupeKey(item?.url);
    if (key) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    merged.push(item);
  }
  return merged.sort(compareNotYetEligible);
}

// 상한을 넘겼을 때만 전체 목록을 .tmp에 남긴다(미커밋 — 다음 실행의 참고용 진단 산출물).
// 정상 경로(상한 안)는 payload.not_yet_eligible 자체가 이미 전체 목록이라 별도 파일이 불필요하다.
//
// 쓰기는 원자적으로 한다. 이 파일은 상한을 넘긴 실행에서 260KB 가까이 나가는데, 이제 다음 단계가
// 그것을 되읽으므로 쓰기 도중 죽어 남은 반쪽 파일이 다음 단계의 JSON.parse를 깨뜨린다. 임시 파일에
// 쓰고 rename하면 그 상태 자체가 생기지 않는다.
function writeNotYetEligibleOverflowIfNeeded(rootDir, date, capResult) {
  if (!capResult.overflow) return;
  const filePath = path.join(rootDir, notYetEligibleOverflowRelPath(date));
  const existing = fs.existsSync(filePath) ? readJson(filePath) : [];
  writeJsonAtomic(filePath, mergeNotYetEligibleOverflow(existing, capResult.full));
}

function urlDedupeKey(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    const year = parsed.searchParams.get('year');
    const month = parsed.searchParams.get('month');
    parsed.search = '';
    if (parsed.origin === 'https://security.samsungmobile.com' && parsed.pathname === '/securityUpdate.smsb' &&
        /^20\d\d$/.test(year) && /^(?:0?[1-9]|1[0-2])$/.test(month)) {
      parsed.search = new URLSearchParams({ month: month.padStart(2, '0'), year }).toString();
    }
    return parsed.toString().replace(/\/(?=#|$)/, '').toLowerCase();
  } catch {
    const [withoutHash, hash = ''] = raw.split('#');
    return `${withoutHash.replace(/\?.*$/, '').replace(/\/$/, '')}${hash ? `#${hash}` : ''}`.toLowerCase();
  }
}

module.exports = {
  NOT_YET_ELIGIBLE_MAX_COUNT,
  NOT_YET_ELIGIBLE_MAX_BYTES,
  capNotYetEligible,
  notYetEligibleOverflowRelPath,
  urlDedupeKey,
  writeNotYetEligibleOverflowIfNeeded
};
