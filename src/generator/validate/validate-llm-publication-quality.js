const fs = require('fs');
const path = require('path');
const { LLM_STAGES, stageRun } = require('../../shared/llm/stage-catalog');
const { withLlmDiagnostics } = require('../../shared/llm/llm-diagnostics');
const {
  callLlmJson,
  getLlmCostCalls,
  getLlmDiagnostics
} = require('../../shared/llm/llm-client');
const { weeklyKeyForDate } = require('../reporter/weekly-newsletter');
const { WEEKLY_LANE, newsletterIndexDateStatus } = require('../publish/public-structure');
const { mergeStageCallsIntoCostReport } = require('../publish/cost-report-writer');
const {
  newsroomDir,
  newsroomRelPath
} = require('../../shared/common/artifact-paths');

const string = { type: 'STRING' };

const issueSchema = {
  type: 'OBJECT',
  properties: {
    field: string,
    severity: string,
    reason: string,
    suggested_fix: string
  },
  required: ['field', 'severity', 'reason']
};

const publicationQualitySchema = {
  type: 'OBJECT',
  properties: {
    date: string,
    overall_pass: { type: 'BOOLEAN' },
    summary: string,
    issues: {
      type: 'ARRAY',
      items: issueSchema
    }
  },
  required: ['date', 'overall_pass', 'summary', 'issues']
};

const ALLOWED_ISSUE_SEVERITIES = new Set(['P1', 'P2', 'P3']);

const root = process.cwd();
const newsletterDatePath = path.join(root, '.tmp', 'newsletter-date.txt');

function fail(message) {
  throw new Error(message);
}

function readTextIfExists(filePath) {
  return fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
}

function readJsonIfExists(filePath) {
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function writeJson(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function writeText(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, value, 'utf8');
}

function normalizeDate(value) {
  const date = String(value || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '';
}

function targetDate() {
  if (fs.existsSync(newsletterDatePath)) {
    const date = normalizeDate(fs.readFileSync(newsletterDatePath, 'utf8'));
    if (!date) fail('.tmp/newsletter-date.txt must contain YYYY-MM-DD.');
    return date;
  }
  if (process.env.REQUIRE_NEWSLETTER_DATE_FILE === '1') {
    fail('Missing .tmp/newsletter-date.txt for post-generation LLM validation.');
  }
  return normalizeDate(process.env.NEWSLETTER_DATE);
}

function htmlText(value) {
  return String(value || '')
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function promptFor(date, artifacts) {
  return [
    'Post-generation public newsletter quality judge input JSON:',
    JSON.stringify({
      date,
      execution_date: date,
      publication_week_key: artifacts.weeklyKey,
      coverage_week_key: artifacts.coverageWeekKey,
      instruction: [
        'Return date equal to execution_date. The publication week and coverage week are separate identities.',
        'Judge the final rendered public newsletter artifacts, not intermediate editor drafts.',
        'Do not fail solely because final_publish_ready=false, review_publication_ready=true, or publication_mode=fallback_public.',
        'For fallback_public / review_only_public output, pass when the public issue is clearly disclosed, source-linked, coherent, and does not overstate Camera HAL impact.',
        'Return P1 or P2 only for issues that should block creating the review PR. Use P3 for non-blocking polish.'
      ],
      newsletter_entry: artifacts.entry,
      generation_status: artifacts.statusSummary,
      markdown: String(artifacts.markdown || ''),
      html_text: htmlText(artifacts.html)
    }, null, 2)
  ].join('\n');
}

function systemInstruction() {
  return [
    'You are the post-generation quality judge for the Camera HAL / SW newsletter.',
    'Evaluate only the final public Markdown/HTML artifacts.',
    'Focus on public readability, source disclosure, overclaim risk, fallback/review-only disclosure, and whether the issue is safe to send to editor review.',
    'Do not rewrite the article. Return JSON only.'
  ].join('\n');
}

function normalizeSeverity(value) {
  const severity = String(value || '').trim().toUpperCase();
  return severity || 'P2';
}

function normalizeReport(raw = {}, date) {
  return {
    schemaVersion: 1,
    date,
    overall_pass: raw.overall_pass === true,
    summary: String(raw.summary || '').trim(),
    issues: Array.isArray(raw.issues)
      ? raw.issues.map(issue => ({
        field: String(issue?.field || 'public_artifacts').trim(),
        severity: normalizeSeverity(issue?.severity),
        reason: String(issue?.reason || '').trim(),
        suggested_fix: String(issue?.suggested_fix || '').trim()
      })).filter(issue => issue.reason)
      : [],
    llm_diagnostics: getLlmDiagnostics()
  };
}

function blockingIssues(report) {
  return report.issues.filter(issue => {
    const severity = normalizeSeverity(issue.severity);
    return severity === 'P1' || severity === 'P2' || !ALLOWED_ISSUE_SEVERITIES.has(severity);
  });
}

function renderMarkdown(report) {
  const lines = [
    `# LLM Publication Quality Report - ${report.date}`,
    '',
    `- overall_pass: ${String(report.overall_pass)}`,
    `- blocking_issue_count: ${blockingIssues(report).length}`,
    `- summary: ${report.summary || 'n/a'}`,
    '',
    '## Issues',
    ''
  ];
  if (report.issues.length === 0) {
    lines.push('- none');
  } else {
    for (const issue of report.issues) {
      lines.push(`- ${issue.severity} ${issue.field}: ${issue.reason}${issue.suggested_fix ? ` Suggested fix: ${issue.suggested_fix}` : ''}`);
    }
  }
  return `${lines.join('\n')}\n`;
}

// judge는 generate와 다른 프로세스라 generate의 cost report에 호출이 실리지 않는다(#1203).
// 비용 기록은 warning-only 회계이므로, 기록 실패가 judge 판정(통과·실패)을 바꾸지 않게 경고로만 남긴다.
function recordJudgeCost(date) {
  const calls = getLlmCostCalls();
  if (calls.length === 0) return;
  try {
    mergeStageCallsIntoCostReport({
      date,
      stageId: LLM_STAGES.POST_GENERATION_QUALITY_JUDGE.id,
      calls,
      rootDir: root
    });
  } catch (error) {
    console.warn(`[cost] Failed to add post-generation judge calls to the cost report: ${error.message}`);
  }
}

function validateLlmPublicationQuality(options = {}) {
  return withLlmDiagnostics(() => runJudge(options));
}

async function runJudge(options) {
  const date = options.date || targetDate();
  if (!date) {
    console.log('No post-generation newsletter date selected; skipped LLM publication quality validation.');
    return null;
  }

  const weeklyKey = weeklyKeyForDate(date);
  const index = newsletterIndexDateStatus(root, weeklyKey, WEEKLY_LANE);
  if (index.error || !index.exists || !index.hasDate || !index.pathsMatch) {
    fail('Invalid public weekly index for ' + weeklyKey + ': ' + (index.error?.message || index.pathErrors.join('; ') || 'missing newsletters-weekly.json'));
  }
  const markdownPath = path.join(root, 'articles', 'newsletters', weeklyKey, 'newsletter.md');
  const htmlPath = path.join(root, 'articles', 'newsletters', weeklyKey, 'index.html');
  const issue = readJsonIfExists(path.join(root, 'articles', 'newsletters', weeklyKey, 'issue.json'));
  if (!issue || issue.weekly_key !== weeklyKey) fail('Missing or mismatched public weekly issue.json for ' + weeklyKey);
  const statusPath = path.join(newsroomDir(root, date), 'generation-status.json');
  const markdown = readTextIfExists(markdownPath);
  const html = readTextIfExists(htmlPath);
  if (!markdown.trim()) fail(`Missing public Markdown artifact: newsletters/${weeklyKey}/newsletter.md`);
  if (!html.trim()) fail(`Missing public HTML artifact: newsletters/${weeklyKey}/index.html`);

  const status = readJsonIfExists(statusPath) || {};
  const statusSummary = {
    status: status.status || '',
    final_publish_ready: status.final_publish_ready ?? null,
    review_publication_ready: status.review_publication_ready ?? null,
    public_state: status.public_state || '',
    run_mode: status.run_mode || '',
    publication_mode: status.publication_mode || '',
    fallback_only: status.fallback_only ?? null,
    fallback_public_ready: status.fallback_public_ready ?? null,
    homepage_badge: status.homepage_badge || ''
  };
  let raw;
  try {
    raw = await callLlmJson(
      stageRun(LLM_STAGES.POST_GENERATION_QUALITY_JUDGE),
      systemInstruction(),
      promptFor(date, {
        markdown,
        html,
        entry: index.entry,
        weeklyKey,
        coverageWeekKey: issue.coverage_week_key || null,
        statusSummary
      }),
      publicationQualitySchema,
      options.provider ? { provider: options.provider } : {}
    );
  } finally {
    // 판정 결과와 무관하게, 나간 judge 호출을 generate cost report에 합친다(#1203).
    recordJudgeCost(date);
  }
  const report = {
    ...normalizeReport(raw, date),
    publication_week_key: weeklyKey,
    coverage_week_key: issue.coverage_week_key || null
  };
  const reportPath = path.join(newsroomDir(root, date), 'llm-publication-quality-report.json');
  const markdownReportPath = path.join(newsroomDir(root, date), 'llm-publication-quality-report.md');
  writeJson(reportPath, report);
  writeText(markdownReportPath, renderMarkdown(report));

  const blockers = blockingIssues(report);
  if (report.overall_pass !== true || blockers.length > 0) {
    const details = blockers.map(issue => `${issue.severity} ${issue.field}: ${issue.reason}`).join('\n');
    fail(`LLM publication quality validation failed for ${date}.${details ? `\n${details}` : ''}`);
  }

  console.log(`LLM publication quality validation passed for ${date}.`);
  console.log(`Wrote ${newsroomRelPath(date, 'llm-publication-quality-report.json')}`);
  return report;
}

if (require.main === module) {
  validateLlmPublicationQuality().catch(error => {
    console.error(error.message);
    process.exit(1);
  });
}

module.exports = {
  blockingIssues,
  normalizeReport,
  promptFor,
  validateLlmPublicationQuality
};
