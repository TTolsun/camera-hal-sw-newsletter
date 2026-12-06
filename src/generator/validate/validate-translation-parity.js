'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { buildHtml } = require('../render/newsletter-renderer');
const { validateEnglishEntry } = require('./english-locale');

function externalLinks(html) {
  return [...new Set(Array.from(html.matchAll(/href="(https?:[^"\s]+)"/g), match => match[1])
    .filter(url => !url.startsWith('https://ttolsun.github.io/camera-hal-sw-newsletter/')))].sort();
}

function orderedSourceGroups(html) {
  return Array.from(html.matchAll(/<(?:div|ul)\s+class="(source-list|reference-articles-list)"[^>]*>([\s\S]*?)<\/ul>/gi),
    match => [match[1], ...Array.from(match[2].matchAll(/href="(https?:[^"\s]+)"/g), link => link[1])]);
}

function validateTranslationParity(root) {
  const index = JSON.parse(fs.readFileSync(path.join(root, 'articles/data/newsletters-weekly.json'), 'utf8'));
  const errors = [];
  const untranslated = [];
  for (const entry of index) {
    if (!Object.hasOwn(entry, 'en')) { untranslated.push(entry.weeklyKey); continue; }
    const problems = validateEnglishEntry(entry, root, { structure: false });
    errors.push(...problems);
    if (problems.length) continue;
    const issue = JSON.parse(fs.readFileSync(path.join(root, 'articles/newsletters', entry.weeklyKey, 'issue.json'), 'utf8'));
    const english = fs.readFileSync(path.join(root, 'articles', entry.en.html), 'utf8');
    // Historical Korean HTML predates renderer features (e.g. full patch-series links).
    const korean = buildHtml(issue);
    if (JSON.stringify(externalLinks(korean)) !== JSON.stringify(externalLinks(english))) {
      errors.push(`Translation source link mismatch: ${entry.weeklyKey}`);
    } else if (JSON.stringify(orderedSourceGroups(korean)) !== JSON.stringify(orderedSourceGroups(english))) {
      errors.push(`Translation article or reference link mismatch: ${entry.weeklyKey}`);
    }
  }
  return { errors, untranslated };
}

if (require.main === module) {
  const result = validateTranslationParity(process.cwd());
  console.log(`Untranslated issues: ${result.untranslated.join(', ') || '(none)'}`);
  for (const error of result.errors) console.error(error);
  if (result.errors.length) process.exitCode = 1;
  else console.log('Translation parity passed.');
}

module.exports = { externalLinks, orderedSourceGroups, validateTranslationParity };
