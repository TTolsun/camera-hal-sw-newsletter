'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { comparePublication } = require('../quality/publication-comparison');
const { weeklyKeyForDate } = require('../reporter/weekly-newsletter');

function publicationComparisonSummary(root, date, report) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return '';
  const issueFile = path.join(root, 'articles/newsletters', weeklyKeyForDate(date), 'issue.json');
  const reportFile = path.join(root, 'articles/content/newsroom', date, 'quality-report.json');
  if (!fs.existsSync(issueFile) || (!report && !fs.existsSync(reportFile))) return '';
  const issue = JSON.parse(fs.readFileSync(issueFile, 'utf8'));
  if (issue.generation_anchor_date && issue.generation_anchor_date !== date) return '';
  const rows = comparePublication(issue, report || JSON.parse(fs.readFileSync(reportFile, 'utf8')));
  if (!rows?.length) return '';
  const labels = { changed: '변경', reordered: '순서 변경', added: '추가', removed: '제외', unknown: '비교 불가', unchanged: '유지' };
  const parts = rows.map(row => (row.article ? '공개 ' + row.article : '생성 ' + (row.original || '?')) +
    ' ' + labels[row.state] + (row.fields?.length ? ' (' + row.fields.join(', ') + ')' : ''));
  return '생성본(' + date + ')과 공개본 비교 — ' + parts.join(' · ');
}

module.exports = { publicationComparisonSummary };
