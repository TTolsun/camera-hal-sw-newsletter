'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const {
  buildDeviceWorkarounds,
  windowsCover
} = require('../../../render/device-workarounds');
const { buildHtml, buildMarkdown } = require('../../../render/newsletter-renderer');
const { applyTranslation, sectionKey, translationSourceHash } = require('../../../render/apply-translation');
const { buildWeeklyNewsletterPage } = require('../../../render/weekly-newsletter-page');
const { writeWeeklyNewsletterArtifacts } = require('../../../render/weekly-newsletter-output');

// 주간 페이지의 기기 우회 표(#1387) 계약: 코드가 직접 적은 기기만 공개하고, 4주를 다 조회했을 때만
// 4주 요약을 싣고, 장부가 없거나 깨져도 발행은 그대로 진행된다.

// 2026-06-04 실행의 대상 주는 2026-W22(05-25~05-31)다.
const RUN_DATE = '2026-06-04';
const WEEK = { coverageStartDate: '2026-05-25', coverageEndDate: '2026-05-31' };
const FOUR_WEEKS = [{ start_date: '2026-05-04', end_date: '2026-05-31' }];

function entry(changeNumber, submittedDate, devices, overrides = {}) {
  return {
    change_number: changeNumber,
    url: `https://android-review.googlesource.com/c/platform/frameworks/support/+/${changeNumber}`,
    submitted_date: submittedDate,
    subject: `change ${changeNumber}`,
    quirk_classes: [{ name: 'ZslDisablerQuirk', change: 'modified' }],
    devices,
    no_device: devices.length === 0,
    exynos: false,
    exynos_evidence: [],
    ...overrides
  };
}

const code = identifier => ({ identifier, source: 'diff_code' });
const message = identifier => ({ identifier, source: 'commit_message' });

function tempRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'device-workarounds-'));
}

function section(url) {
  return {
    category: 'Android Camera',
    headline: 'CameraX 1.7.0',
    what_changed: 'CameraX 1.7.0 변경 사항입니다.',
    evidence_summary: 'Android Developers 릴리스 노트를 출처로 사용합니다.',
    confirmed_facts: ['릴리스 노트가 존재합니다.', '날짜가 있습니다.'],
    specificity_checks: ['version=1.7.0'],
    source_verification_notes: ['공식 URL'],
    camera_hal_checks: ['stream 확인', 'metadata 확인'],
    action_items: ['ITS smoke', '호환성 확인'],
    score: 1,
    source_candidate_url: url,
    article_sections: {
      verified_facts: ['릴리스 노트가 존재합니다.'],
      background_context: 'CameraX는 Android 카메라 애플리케이션 계층의 일부입니다.',
      hal_driver_impact: 'Camera HAL 팀 확인',
      action_items: ['ITS smoke'],
      team_share_points: 'Camera 팀 검토'
    },
    public_article: {
      headline: 'CameraX 1.7.0',
      lead: 'CameraX 1.7.0은 호환성 확인 신호를 제공합니다.',
      body_paragraphs: ['공식 근거입니다.', '검증 범위로 제한합니다.'],
      camera_hal_takeaway: '검증 트리거로 다룹니다.',
      reader_checkpoints: ['ITS smoke', '호환성 확인'],
      source_links: [{ title: 'Android', url, source_role: 'primary' }]
    },
    sources: [{ title: 'Android', url }]
  };
}

function editorDraft(extra = {}) {
  return { date: RUN_DATE, title: 'Daily', summary: '요약', briefing: ['하나'], sections: [section('https://example.com/a')],
    action_items: ['a'], references: [], ...extra };
}

function writeLedger(root, text) {
  fs.mkdirSync(path.join(root, 'state'), { recursive: true });
  fs.writeFileSync(path.join(root, 'state', 'quirk-ledger.json'), text, 'utf8');
}

function readIssue(root) {
  return JSON.parse(fs.readFileSync(path.join(root, 'articles', 'newsletters', '2026-W23', 'issue.json'), 'utf8'));
}

test('표에는 쿼크 코드가 직접 적은 기기만 싣고, 그런 기기가 없는 항목은 뺀다', () => {
  const block = buildDeviceWorkarounds({ entries: [
    entry(1, '2026-05-26', [code('SM-F971'), message('SM-F971U1'), message('SM-F936'), code('SM-F971')]),
    entry(2, '2026-05-27', [message('SM-F966U')]),
    entry(3, '2026-05-28', []),
    entry(4, '2026-05-29', [code('PHT110')], { exynos: true, exynos_evidence: ['s5e9945'] })
  ] }, WEEK);
  assert.deepEqual(block.rows.map(row => [row.change_number, row.devices]), [[1, ['SM-F971']], [4, ['PHT110']]]);
  // 제조사·Exynos 표시는 판정 근거가 약해 공개 데이터에 싣지 않는다.
  assert.deepEqual(Object.keys(block.rows[1]).sort(), ['change_number', 'devices', 'quirk_classes', 'subject', 'submitted_date', 'url']);
});

test('이번 대상 주에 공개 항목이 없으면 블록을 만들지 않는다', () => {
  assert.equal(buildDeviceWorkarounds({ entries: [] }, WEEK), null);
  assert.equal(buildDeviceWorkarounds({ entries: [entry(1, '2026-05-24', [code('PHT110')])] }, WEEK), null);
  assert.equal(buildDeviceWorkarounds({ entries: [entry(2, '2026-05-26', [message('SM-F966U')])] }, WEEK), null);
});

test('4주 요약은 장부가 4주를 빠짐없이 조회했을 때만 싣고, 반복 클래스는 변경 단위로 센다', () => {
  const entries = [
    entry(1, '2026-05-05', [code('A1')]),
    entry(2, '2026-05-12', [code('B1')], { quirk_classes: [{ name: 'ZslDisablerQuirk', change: 'modified' }, { name: 'ZslDisablerQuirk', change: 'modified' }] }),
    entry(3, '2026-05-26', [code('C1')], { quirk_classes: [{ name: 'FlashQuirk', change: 'added' }] }),
    entry(4, '2026-05-27', [code('D1')], { quirk_classes: [{ name: 'FlashQuirk', change: 'modified' }] }),
    entry(5, '2026-05-28', [message('E1')], { quirk_classes: [{ name: 'FlashQuirk', change: 'modified' }] }),
    entry(6, '2026-05-03', [code('F1')])
  ];
  const covered = buildDeviceWorkarounds({ entries, queried_windows: FOUR_WEEKS }, WEEK);
  assert.deepEqual(covered.recent, {
    weeks: 4,
    start_date: '2026-05-04',
    end_date: '2026-05-31',
    change_count: 4,
    repeated_quirk_classes: [{ name: 'FlashQuirk', count: 2 }, { name: 'ZslDisablerQuirk', count: 2 }]
  });

  const gap = [{ start_date: '2026-05-04', end_date: '2026-05-10' }, { start_date: '2026-05-18', end_date: '2026-05-31' }];
  assert.equal(buildDeviceWorkarounds({ entries, queried_windows: gap }, WEEK).recent, undefined);
  assert.equal(buildDeviceWorkarounds({ entries }, WEEK).recent, undefined);
});

test('조회 창 판정은 이어 붙은 창과 겹친 창을 받고, 하루라도 빠지면 거부한다', () => {
  const weekly = [
    { start_date: '2026-05-18', end_date: '2026-05-24' },
    { start_date: '2026-05-04', end_date: '2026-05-10' },
    { start_date: '2026-05-11', end_date: '2026-05-17' },
    { start_date: '2026-05-20', end_date: '2026-05-31' }
  ];
  assert.equal(windowsCover(weekly, '2026-05-04', '2026-05-31'), true);
  assert.equal(windowsCover(weekly, '2026-05-03', '2026-05-31'), false);
  assert.equal(windowsCover(weekly.slice(0, 3), '2026-05-04', '2026-05-31'), false);
  assert.equal(windowsCover([], '2026-05-04', '2026-05-31'), false);
});

test('렌더러는 한국어·영문 모두 표·요약·범위 문구를 그리고, 외부 제목은 이스케이프한다', () => {
  const block = buildDeviceWorkarounds({ entries: [
    entry(1, '2026-05-26', [code('SM-F971')], { subject: 'Fix <script>|pipe', quirk_classes: [{ name: 'FlashQuirk', change: 'added' }] })
  ], queried_windows: FOUR_WEEKS }, WEEK);
  const issue = { title: 'W22', summary: '요약', briefing: [], sections: [], references: [], device_workarounds: block };

  const markdown = buildMarkdown(issue);
  assert.match(markdown, /## 이번 주 기기 우회/);
  assert.match(markdown, /\| SM-F971 \| FlashQuirk \(신규\) \| \[Fix <script>\\\|pipe\]\(<https:\/\/android-review/);
  assert.match(markdown, /최근 4주\(05\.04~05\.31\) 동안 코드가 기기를 직접 지목한 우회 변경은 1건입니다\. 두 번 이상 나온 우회 클래스는 없습니다\./);
  assert.match(markdown, /실제로 영향받는지는 판정하지 않았습니다/);

  const html = buildHtml(issue);
  assert.match(html, /<section class="section issue-device-workarounds"/);
  // 좁은 화면에서 표가 가로로 스크롤되므로, 감싼 상자는 이름 있는 키보드 탭 정거장이어야 한다.
  assert.match(html, /<div class="device-workarounds-table-wrap" tabindex="0" role="region" aria-labelledby="issue-device-workarounds-title">/);
  assert.match(html, /Fix &lt;script&gt;\|pipe/);
  assert.doesNotMatch(html, /<script>\|pipe/);

  const english = buildHtml(issue, { locale: 'en' });
  assert.match(english, /Device workarounds this week/);
  assert.match(english, /FlashQuirk \(new\)/);
  assert.match(english, /over the last 4 weeks \(05\.04–05\.31\): 1\. No quirk class appeared more than once\./);
  assert.doesNotMatch(english, /이번 주 기기 우회|영향받는지/);
});

test('블록이 없거나 계약 버전이 다르면 아무것도 그리지 않는다', () => {
  const base = { title: 'W22', summary: '요약', briefing: [], sections: [], references: [] };
  const good = buildDeviceWorkarounds({ entries: [entry(1, '2026-05-26', [code('SM-F971')])], queried_windows: FOUR_WEEKS }, WEEK);
  const broken = [
    { schema_version: 2, rows: [{}] },
    { schema_version: 1, rows: [] },
    // 행 하나라도 모양이 어긋나면(예외로 페이지 전체가 깨지는 대신) 블록 전체를 그리지 않는다.
    { ...good, rows: [...good.rows, {}] },
    { ...good, rows: [{ ...good.rows[0], devices: [] }] },
    { ...good, rows: [{ ...good.rows[0], quirk_classes: undefined }] },
    { ...good, recent: { ...good.recent, repeated_quirk_classes: undefined } }
  ];
  for (const issue of [base, ...broken.map(block => ({ ...base, device_workarounds: block }))]) {
    assert.doesNotMatch(buildHtml(issue), /issue-device-workarounds/);
    assert.doesNotMatch(buildMarkdown(issue), /기기 우회/);
  }
});

test('주간 출력은 장부 state로 표를 싣고, issue.json만으로 같은 페이지를 다시 그린다', async () => {
  const root = tempRoot();
  writeLedger(root, JSON.stringify({ entries: [entry(1, '2026-05-26', [code('SM-F971')])], queried_windows: FOUR_WEEKS }));
  // editor draft가 같은 키를 들고 와도 장부에서 다시 만든 값이 이긴다.
  await writeWeeklyNewsletterArtifacts({ root, date: RUN_DATE, editor: editorDraft({ device_workarounds: { schema_version: 1, rows: [{ devices: ['FAKE'] }] } }) });

  const issue = readIssue(root);
  assert.deepEqual(issue.device_workarounds.rows.map(row => row.devices), [['SM-F971']]);
  assert.equal(issue.device_workarounds.coverage_end_date, '2026-05-31');
  const html = fs.readFileSync(path.join(root, 'articles', 'newsletters', '2026-W23', 'index.html'), 'utf8');
  assert.match(html, /issue-device-workarounds/);
  assert.equal(buildWeeklyNewsletterPage(issue, { weeklyKey: '2026-W23', preservePublishedProse: true }).html, html);
});

test('장부가 없거나 깨졌거나 이번 주 공개 항목이 없어도 주간호는 표 없이 발행된다', async () => {
  const cases = {
    missing: null,
    broken: '{not json',
    empty: JSON.stringify({ entries: [] }),
    commitMessageOnly: JSON.stringify({ entries: [entry(2, '2026-05-26', [message('SM-F966U')])] })
  };
  for (const [name, text] of Object.entries(cases)) {
    const root = tempRoot();
    if (text !== null) writeLedger(root, text);
    const result = await writeWeeklyNewsletterArtifacts({ root, date: RUN_DATE, editor: editorDraft({ device_workarounds: { schema_version: 1, rows: [{}] } }) });
    assert.equal(result.weeklyKey, '2026-W23', name);
    assert.equal(Object.hasOwn(readIssue(root), 'device_workarounds'), false, name);
    assert.doesNotMatch(fs.readFileSync(path.join(root, 'articles', 'newsletters', '2026-W23', 'index.html'), 'utf8'), /issue-device-workarounds/, name);
  }
});

test('영문 번역 overlay를 적용해도 표 데이터는 그대로 남아 영문 페이지에 그려진다', () => {
  const block = buildDeviceWorkarounds({ entries: [entry(1, '2026-05-26', [code('SM-F971')])] }, WEEK);
  const page = buildWeeklyNewsletterPage(editorDraft({ device_workarounds: block }), { date: RUN_DATE });
  const sourceText = `${JSON.stringify(page.issue, null, 2)}\n`;
  const overlay = { schemaVersion: 1, weekly_key: page.issue.weekly_key, source_hash: translationSourceHash(sourceText),
    title: 'Weekly', summary: 'Summary.', watch_points: [], reference_articles: [],
    sections: page.issue.sections.map(article => ({ id: sectionKey(article), headline: 'CameraX 1.7.0',
      lead: 'A compatibility signal.', body_markdown: 'Public evidence.', why_it_matters: 'Review compatibility.' })) };
  const english = applyTranslation(page.issue, overlay, { sourceText });
  assert.deepEqual(english.device_workarounds, block);
  assert.match(buildHtml(english, { locale: 'en' }), /<td>SM-F971<\/td><td>ZslDisablerQuirk<\/td>/);
});
