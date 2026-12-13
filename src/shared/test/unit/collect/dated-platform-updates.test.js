const test = require('node:test');
const assert = require('node:assert/strict');
const { parseSourceSpecificItems } = require('../../../collect/source-item-parsers');
const { hasEligibleState } = require('../../../collect/gerrit-camera-changes');
const { normalizeCandidate, urlDedupeKey } = require('../../../cli/collect-news-candidates');
const registry = require('../../../data/news-sources.json');

function source(id) {
  const s = registry.sources.find(item => item.id === id);
  return { ...s, url: s.sourceUrl, section: registry.sectionMap[s.category] };
}
const samsung = source('samsung-mobile-security-updates');
test('distinct Samsung monthly bulletins do not collapse into one watch page', () => {
  const key = q => urlDedupeKey(samsung.url + '?' + q);
  assert.equal(key('month=4&year=2026'), key('year=2026&month=04&utm_source=reader'));
  assert.notEqual(key('month=4&year=2026'), key('month=5&year=2026'));
});
const panel = '<div class="acc_title">SMR-APR-2025</div><div class="acc_sub">';
const item = '<div><strong>SVE-2025-1000(CVE-2025-12345)</strong><br>Affected versions: Android 15<br>' +
  'Improper validation in CameraXService prior to SMR Apr-2025 Release 1. The patch adds proper validation.</div>';
const date = '<tr><td>1.0</td><td>Apr 8, 2025</td><td>Bulletin published</td></tr>';

test('SMR binds the precise publication row and preserves distinct image component versions', () => {
  const rows = parseSourceSpecificItems(panel + item + item.replace('CameraXService', 'SetupWizard') +
    item.replace('CameraXService', 'libheif.so').replace('Android 15', 'Android 14').replace('12345', '99999') + date, samsung);
  assert.equal(rows.length, 1);
  const c = normalizeCandidate(rows[0]);
  assert.equal(c.publishedAt, '2025-04-08');
  assert.match(c.url, /month=04&year=2025/);
  assert.match(c.summary, /CVE-2025-99999.*Android 14/);
  assert.doesNotMatch(c.summary, /SetupWizard/);
  assert.equal(c.relevance_bucket, 'android');
  assert.equal(c.source_gap_risk, false);
});

test('a missing, invalid or neighbouring publication date never promotes a camera SVE', () => {
  for (const suffix of ['', date.replace('Apr 8', 'Apr 31'), date.replace('Apr 8', 'May 1'),
    panel.replace('APR', 'MAY') + date.replace('Apr', 'May')]) {
    const issues = [];
    assert.deepEqual(parseSourceSpecificItems(panel + item + suffix, samsung, k => issues.push(k)), []);
    assert.ok(issues.includes('date_unresolved'));
  }
  assert.deepEqual(parseSourceSpecificItems(panel + item.replace('CameraXService', 'SetupWizard') + date, samsung), []);
});

test('GKI binds the release table to its own branch, excluding debug and respin rows', () => {
  const head = '<h3 id="may">May</h3>Branch: android16-6.12-2025-05 Version: 6.12.12';
  const row = '<tr><td>2025-05-09</td><td><a href="https://android.googlesource.com/kernel/common/+/refs/tags/android16-6.12-2025-05_r1">tag</a></td></tr>';
  const s = source('gki-android16-6-12');
  const rows = parseSourceSpecificItems(head + '<h4>Release build</h4>' + row + row.replace('_r1', '_r2') + '<h4>Debug build</h4>' + row, s);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].publishedAt, '2025-05-09');
  assert.equal(normalizeCandidate(rows[0]).main_eligible, false);
  assert.deepEqual(parseSourceSpecificItems(head + '<h4>Debug build</h4>' + row, s), []);
});

test('a multi-parent merge cannot redate an earlier feature', () => {
  const detail = { status: 'MERGED', revisions: { rev: { commit: { parents: [{}, {}] } } } };
  assert.equal(hasEligibleState(detail), false);
  detail.revisions.rev.commit.parents.pop();
  assert.equal(hasEligibleState(detail), true);
});
