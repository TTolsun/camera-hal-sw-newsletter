'use strict';

// Compare facts inside the same display field, before sending prose to the editor.
// Accept equivalent typography across Korean and English.
function facts(text) {
  const values = new Set();
  const ranges = new Map();
  for (const block of text.split(/\n\s*\n/)) {
    const ids = block.match(/\b(?:CVE|SVE)-\d{4}-\d{4,}\b/g) || [];
    const versions = new Set();
    for (const [, from, to] of block.matchAll(/(?:Android|안드로이드)\s*(\d{1,2})\s*(?:[~–—-]|to|through|부터)\s*(?:Android\s*)?(\d{1,2})(?!\d|\.\d)/gi)) {
      versions.add('Android ' + from + '-' + to);
    }
    for (const id of ids) {
      values.add(id);
      if (versions.size === 1) ranges.set(id, [...versions][0]);
    }
    for (const range of versions) values.add(range);
    // Compare a range as one fact, even when only one endpoint repeats "API".
    // Require 까지 after 에서 so "API 35에서 16:9" stays a level and an aspect ratio.
    const api = /\bAPI\s*(?:levels?\s*|레벨\s*)?(\d{1,3})\b(?:\s*(?:(?:[~–—-]|to\b|through\b|부터)\s*(?:API\s*(?:levels?\s*|레벨\s*)?)?(\d{1,3})\b(?![:.]\d)|에서\s*(?:API\s*)?(\d{1,3})\s*까지))?/gi;
    for (const [, from, end, koreanEnd] of block.matchAll(api)) {
      const to = end || koreanEnd;
      values.add(to ? 'API ' + from + '-' + to : 'API ' + from);
    }
    const normalized = block
      .replace(/(오전|오후)\s*(\d{1,2})시/g, (_, period, h) =>
        (Number(h) % 12 + (period === '오후' ? 12 : 0)) + '시')
      .replace(/(\d{1,2})시\s*(\d{1,2})분(?:과|,)\s*(\d{1,2})분/g, '$1시 $2분과 $1시 $3분')
      .replace(/(\d{1,2})시\s*(\d{1,2})분/g, (_, h, m) => h + ':' + m.padStart(2, '0'))
      .replace(/\(\s*한국\s*(?:시각|시간|표준시)\s*\)/g, ' KST');
    for (const match of normalized.matchAll(/(?<![\d:])(\d{1,3})\s*:\s*(\d{1,3})(?![\d:])/g)) {
      const [, left, right] = match;
      const value = Number(left) + ':' + right;
      values.add(value);
      if (right.length !== 2 || Number(left) > 23 || Number(right) > 59) continue;
      const after = normalized.slice(match.index + match[0].length);
      const before = normalized.slice(0, match.index);
      const zone = after.match(/^(?:\s+on [A-Za-z]+ \d{1,2},?)?\s*(UTC|KST)\b/i)?.[1] ||
        (/한국\s*(?:시각|시간|표준시)[^.\n:]{0,32}$/.test(before) ? 'KST' : '');
      if (zone) values.add(left.padStart(2, '0') + ':' + right + ' ' + zone.toUpperCase());
    }
  }
  return { values, ranges };
}

function factDifferences(source, target) {
  const before = facts(source);
  const after = facts(target);
  const changes = [];
  for (const value of before.values) {
    if (!after.values.has(value)) changes.push('Preserve ' + value + '.');
  }
  for (const value of after.values) {
    if (!before.values.has(value)) changes.push('Remove the unsupported value ' + value + '.');
  }
  for (const [id, range] of before.ranges) {
    if (after.ranges.has(id) && after.ranges.get(id) !== range) changes.push('Keep ' + id + ' paired with ' + range + '.');
  }
  return changes;
}

// A translated short field can retain all identifiers but broaden a rule
// that the Korean body explicitly limits to specific output formats.
function hasMixedProfiles(source) {
  const body = source.body_markdown || '';
  return /JPEG_R/.test(body) && /STANDARD/.test(body) && /HLG10|HLG_10_BIT/.test(body) &&
    /(?:PRIVATE|YCBCR_P010)[^.\n]{0,110}(?:유지|보존)/.test(body);
}

function overgeneralizesProfile(text) {
  return String(text || '').split(/[.!?\n]+/).some(sentence => {
    if (/\b(?:not|never|except|unless|only|incorrectly|wrongly|non[- ]?10[- ]?bit)\b/i.test(sentence)) return false;
    const all = /\b(?:each|every|all)\s+(?:surfaces?|outputs?|streams?)\b/i.exec(sentence);
    if (!all) return false;
    const suffix = sentence.slice(all.index + all[0].length);
    const prefix = sentence.slice(0, all.index);
    return /^(?:'s|’s)?[\w\s']{0,65}\b(?:use[sd]?|to|is|as|be|becomes?)\s+STANDARD\b/i.test(suffix) ||
      /\b(?:apply|set|assign|use|force)\s+STANDARD\s+(?:on|to|for)\s*$/i.test(prefix) ||
      /\b(?:set|map|normalize|convert)\s*$/i.test(prefix) && /^\s+to\s+STANDARD\b/i.test(suffix);
  });
}

module.exports = { factDifferences, hasMixedProfiles, overgeneralizesProfile };
