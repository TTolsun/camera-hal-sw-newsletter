'use strict';

// 주간 페이지의 "이번 주 기기 우회" 표 블록(#1387). state/quirk-ledger.json(기기 우회 장부)에서 공개해도 되는
// 항목만 골라 issue.json에 싣는 데이터를 만든다. 문장은 렌더러가 locale별 고정 문구로 조립한다(LLM 없음).
//
// 공개 계약.
// 1. 표에 싣는 기기는 쿼크 코드 diff가 직접 적은 식별자(source=diff_code)뿐이다. 커밋 메시지·주석에서 나온
//    식별자는 "언급된 문자열"일 뿐 영향 판정이 아니므로(예: 주석이 "영향 없음"이라고 적은 기기) 싣지 않는다.
// 2. diff_code 기기가 하나도 없는 항목(no_device 항목 포함)은 표와 요약에서 모두 뺀다.
// 3. 제조사·SoC·Exynos 여부는 싣지 않는다. 장부는 제조사를 추측하지 않고, Exynos 표시는 문장 뜻을 판정하지 않는다.
// 4. 최근 4주 요약은 장부가 그 4주를 빠짐없이 조회했을 때만 싣는다(queried_windows). 조회하지 않은 주를
//    "우회 없음"으로 세면 숫자가 틀린다.
// 5. 이번 대상 주에 공개 항목이 없으면 블록 자체를 싣지 않는다(null). 이 모듈은 발행을 막지 않는다.

const { ensureArray } = require('../../shared/common/value-coercion');

const DEVICE_WORKAROUNDS_SCHEMA_VERSION = 1;
const RECENT_WEEKS = 4;
const DAY_MS = 24 * 60 * 60 * 1000;

function shiftDate(date, days) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

function codeDevices(entry) {
  return [...new Set(ensureArray(entry.devices)
    .filter(device => device && device.source === 'diff_code')
    .map(device => device.identifier))];
}

function publicRow(entry) {
  return {
    change_number: entry.change_number,
    url: entry.url,
    submitted_date: entry.submitted_date,
    subject: entry.subject,
    quirk_classes: ensureArray(entry.quirk_classes).map(quirk => ({ name: quirk.name, change: quirk.change })),
    devices: codeDevices(entry)
  };
}

// [startDate, endDate]의 모든 날이 조회 창 중 하나에 들어가는지 본다.
function windowsCover(windows, startDate, endDate) {
  const sorted = ensureArray(windows)
    .filter(window => window && window.start_date && window.end_date)
    .sort((left, right) => left.start_date.localeCompare(right.start_date));
  let next = startDate;
  for (const window of sorted) {
    if (window.start_date > next) break;
    if (window.end_date >= next) next = shiftDate(window.end_date, 1);
    if (next > endDate) return true;
  }
  return false;
}

// 한 변경 안에서 같은 클래스가 여러 번 나와도 한 번으로 센다.
function repeatedQuirkClasses(rows) {
  const counts = new Map();
  for (const row of rows) {
    for (const name of new Set(row.quirk_classes.map(quirk => quirk.name))) counts.set(name, (counts.get(name) || 0) + 1);
  }
  return [...counts]
    .filter(([, count]) => count >= 2)
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .map(([name, count]) => ({ name, count }));
}

function buildDeviceWorkarounds(ledger, { coverageStartDate, coverageEndDate }) {
  const rows = ensureArray(ledger && ledger.entries).map(publicRow).filter(row => row.devices.length > 0);
  const within = (row, startDate) => row.submitted_date >= startDate && row.submitted_date <= coverageEndDate;
  const weekRows = rows.filter(row => within(row, coverageStartDate));
  if (!weekRows.length) return null;
  const recentStartDate = shiftDate(coverageEndDate, -(RECENT_WEEKS * 7 - 1));
  const block = {
    schema_version: DEVICE_WORKAROUNDS_SCHEMA_VERSION,
    coverage_start_date: coverageStartDate,
    coverage_end_date: coverageEndDate,
    rows: weekRows
  };
  if (windowsCover(ledger.queried_windows, recentStartDate, coverageEndDate)) {
    const recentRows = rows.filter(row => within(row, recentStartDate));
    block.recent = {
      weeks: RECENT_WEEKS,
      start_date: recentStartDate,
      end_date: coverageEndDate,
      change_count: recentRows.length,
      repeated_quirk_classes: repeatedQuirkClasses(recentRows)
    };
  }
  return block;
}

const nonEmptyString = value => typeof value === 'string' && value.length > 0;

function renderableRow(row) {
  return Boolean(row) && Number.isInteger(row.change_number) && nonEmptyString(row.url) &&
    nonEmptyString(row.subject) && nonEmptyString(row.submitted_date) &&
    Array.isArray(row.devices) && row.devices.length > 0 && row.devices.every(nonEmptyString) &&
    Array.isArray(row.quirk_classes) && row.quirk_classes.every(quirk => quirk && nonEmptyString(quirk.name));
}

function renderableRecent(recent) {
  return recent === undefined || (Boolean(recent) && Number.isInteger(recent.weeks) && Number.isInteger(recent.change_count) &&
    nonEmptyString(recent.start_date) && nonEmptyString(recent.end_date) && Array.isArray(recent.repeated_quirk_classes) &&
    recent.repeated_quirk_classes.every(item => item && nonEmptyString(item.name) && Number.isInteger(item.count)));
}

// 렌더러가 issue.json의 블록을 그릴지 정한다. 행이나 요약 하나라도 모양이 어긋나면 블록 전체를 그리지 않는다.
// 렌더링 중 예외가 나면 페이지 전체가 실패하므로, 그리기 전에 여기서 모양을 모두 확인한다(발행은 막지 않는다).
function renderableDeviceWorkarounds(issue) {
  const block = issue && issue.device_workarounds;
  if (!block || block.schema_version !== DEVICE_WORKAROUNDS_SCHEMA_VERSION || !Array.isArray(block.rows) || !block.rows.length) return null;
  if (!block.rows.every(renderableRow) || !renderableRecent(block.recent)) return null;
  return block;
}

module.exports = {
  DEVICE_WORKAROUNDS_SCHEMA_VERSION,
  RECENT_WEEKS,
  buildDeviceWorkarounds,
  renderableDeviceWorkarounds,
  windowsCover
};
