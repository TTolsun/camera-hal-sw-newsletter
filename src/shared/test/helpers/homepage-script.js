'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function homepageScript(locale = 'ko') {
  const root = path.resolve(__dirname, '../../../..');
  const html = fs.readFileSync(path.join(root, locale === 'en' ? 'articles/en/index.html' : 'index.html'), 'utf8');
  const src = (locale === 'en' ? '../' : '') + 'assets/js/newsletter-home.js?v=editorial-v2';
  const tag = '<script src="' + src + '"></script>';
  assert.ok(html.includes(tag));
  const script = html.split(tag)[1].match(/<script>\s*(window\.NewsletterHome\.loadNewsletters\([\s\S]*?)<\/script>/);
  assert.ok(script);
  return fs.readFileSync(path.join(root, 'articles/assets/js/newsletter-home.js'), 'utf8') + '\n' + script[1];
}

module.exports = { homepageScript };
