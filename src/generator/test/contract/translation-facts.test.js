'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { factDifferences, hasMixedProfiles, overgeneralizesProfile } = require('../../translate/translation-facts');

test('timezones, API levels and aspect ratios survive Korean to English notation changes', () => {
  const korean = 'API 35에서 16:9와 4:3을 대조합니다. 9일 15시 12분 UTC, 한국 시각으로는 10일 00시 12분입니다.';
  const english = 'Compare 16:9 with 4:3 on API level 35. At 15:12 UTC on the 9th (00:12 KST on the 10th).';
  assert.deepEqual(factDifferences(korean, english), []);
  for (const changed of [
    english.replace('4:3', '16:9'), english.replace('35', '34'),
    english.replace('15:12 UTC', '15:12 KST').replace('00:12 KST', '00:12 UTC')
  ]) assert.ok(factDifferences(korean, changed).length);
  assert.deepEqual(factDifferences('오후 3시 20분과 22분(한국 시간)', '15:20 and 15:22 KST'), []);
});

test('API ranges preserve both endpoints and cannot become a list of individual levels', () => {
  const source = 'API 31에서 33까지의 확장 세션';
  for (const range of ['API 31 through API 33', 'API levels 31–33', 'API level 31 to 33', 'API 31부터 33까지']) {
    assert.deepEqual(factDifferences(source, range), []);
  }
  for (const changed of ['API 31', 'API 31 and API 32', 'API 31 and API 33', 'API 31–34', 'API 32–33']) {
    assert.ok(factDifferences(source, changed).length, changed);
  }
  assert.deepEqual(factDifferences('API 35에서 16:9', '16:9 on API 35'), []);
});

test('CVE checks detect extra identifiers and swapped Android ranges with the same set of tokens', () => {
  const source = 'CVE-2025-1234는 Android 12~14 대상입니다.\n\nCVE-2025-5678은 Android 12–15 대상입니다.';
  const correct = 'CVE-2025-1234 affects Android 12 through 14.\n\nCVE-2025-5678 affects Android 12–15.';
  assert.deepEqual(factDifferences(source, correct), []);
  assert.match(factDifferences(source, correct + ' CVE-2025-9999').join(' '), /9999/);
  const swapped = correct.replace('through 14', 'through 15').replace('–15', '–14');
  assert.match(factDifferences(source, swapped).join(' '), /1234 paired with Android 12-14/);
});

test('the output rule requires mixed profiles and permits qualified statements', () => {
  assert.equal(hasMixedProfiles({ body_markdown: 'JPEG_R은 STANDARD입니다.' }), false);
  assert.ok(hasMixedProfiles({ body_markdown: 'PRIVATE는 HLG10을 유지합니다. JPEG_R은 STANDARD입니다.' }));
  for (const line of [
    'Check that the profile of each surface is set to STANDARD.',
    "Each surface's dynamicRangeProfile separates to STANDARD.",
    'Set all outputs to STANDARD.', 'Apply STANDARD to every stream.'
  ]) assert.ok(overgeneralizesProfile(line), line);
  for (const line of [
    'Do not apply STANDARD to every stream.',
    'Check each output. JPEG_R should use STANDARD while the preview retains HLG10.',
    'All non-10-bit outputs use STANDARD.',
    'Each surface has its own profile, with STANDARD for JPEG_R.'
  ]) assert.equal(overgeneralizesProfile(line), false, line);
});
