const { publicationComparisonSummary } = require('./publication-comparison-summary');
const { DEBUG_HEAVY, REVIEW_REQUIRED_COMPACT } = require('./review-artifact-inventory');
const { ensureArray, isTrue, isFalse } = require('../../shared/common/value-coercion');
const fs = require('fs');
const path = require('path');
const { weeklyKeyForDate } = require('../reporter/weekly-newsletter');
const { WEEKLY_LANE, newsletterIndexDateStatus } = require('./public-structure');

const {
  readJson
} = require('../../shared/common/common');
const {
  qualityGatePolicy
} = require('../../shared/common/newsletter-policy');
const {
  newsroomRelPath,
  seedEvidencePackRelPath
} = require('../../shared/common/artifact-paths');
const {
  strictTargetDates,
  strictWeeklyKeys
} = require('../reporter/validation-targets');
const {
  buildNewsletterQualityReport
} = require('../quality/newsletter-quality');

function usage() {
  return [
    'Usage: node src/generator/publish/annotate-publication-quality.js [--date YYYY-MM-DD] [--all] [--latest]',
    '',
    'Reports publication quality and fact-check issues as GitHub Actions annotations.',
    'Quality issues do not fail the command; invalid CLI/system inputs do.',
    '',
    'Target policy:',
    '- --date YYYY-MM-DD inspects only that public issue.',
    '- --all inspects every historical public issue.',
    '- Changed public issue dates inspect matching public issue dates, even when --latest is present.',
    '- --latest permits fallback to the latest public issue only when no changed public issue date is detected.',
    '- Current executions require their matching weekly entry; date archives remain historical fallback only.',
    '- Changed weekly artifacts select their execution reports; --latest selects the newest public weekly run.',
    '- With no explicit target and no changed public issue date, the command fails instead of silently falling back.'
  ].join('\n');
}

function toNumber(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function countFromArrayOrValue(arrayValue, countValue) {
  const count = toNumber(countValue);
  if (count !== null) return count;
  return ensureArray(arrayValue).length;
}

function parseArgs(argv = process.argv.slice(2)) {
  const options = {
    dates: [],
    all: false,
    latest: false
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--date') {
      const value = argv[index + 1];
      if (!value || value.startsWith('--')) {
        throw new Error('--date requires a YYYY-MM-DD value');
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        throw new Error(`Invalid --date value: ${value}`);
      }
      options.dates.push(value);
      index += 1;
    } else if (arg === '--all') {
      options.all = true;
    } else if (arg === '--latest') {
      options.latest = true;
    } else if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (options.all && options.dates.length > 0) {
    throw new Error('--all cannot be combined with --date');
  }
  if (options.latest && options.dates.length > 0) {
    throw new Error('--latest cannot be combined with --date');
  }
  if (options.latest && options.all) {
    throw new Error('--latest cannot be combined with --all');
  }

  return options;
}

function readJsonOptional(root, relPath) {
  const filePath = path.join(root, relPath);
  if (!fs.existsSync(filePath)) {
    return {
      exists: false,
      value: null,
      relPath
    };
  }
  try {
    return {
      exists: true,
      value: readJson(filePath),
      relPath
    };
  } catch (error) {
    throw new Error(`Invalid JSON in ${relPath}: ${error.message}`);
  }
}

function readNewsletterItems(root, relPath = 'articles/data/newsletters.json') {
  const filePath = path.join(root, relPath);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing required file: ${relPath}`);
  }
  let items;
  try {
    items = readJson(filePath);
  } catch (error) {
    throw new Error(`Invalid JSON in ${relPath}: ${error.message}`);
  }
  if (!Array.isArray(items)) {
    throw new Error(relPath + ' must contain an array');
  }
  return items;
}

function latestPublicIssue(items) {
  return [...items]
    .filter(item => /^\d{4}-\d{2}-\d{2}$/.test(String(item?.date || '')))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .slice(0, 1);
}

// Targets carry the actual newsroom run date; weekly index.date is only the week start.
function weeklyTarget(root, entry, runDate, historicalItems = []) {
  const key = entry.weeklyKey;
  const index = newsletterIndexDateStatus(root, key, WEEKLY_LANE);
  if (index.error || !index.pathsMatch) throw new Error('Invalid weekly annotation target ' + key + ': ' + (index.error?.message || index.pathErrors.join('; ')));
  const issuePath = 'articles/newsletters/' + key + '/issue.json';
  const issue = readJsonOptional(root, issuePath).value;
  if (!issue || issue.weekly_key !== key) throw new Error('Missing or mismatched ' + issuePath);
  if (!runDate) {
    // A later public run in the same accumulated issue may leave its original anchor unchanged.
    const base = path.join(root, 'articles/content/newsroom');
    const dates = fs.existsSync(base) ? fs.readdirSync(base).filter(date => /^\d{4}-\d{2}-\d{2}$/.test(date) && weeklyKeyForDate(date) === key) : [];
    const publicRuns = dates.filter(date => {
      const status = readJsonOptional(root, 'articles/content/newsroom/' + date + '/generation-status.json').value;
      return status?.public_output_expected === true &&
        !isTrue(status.diagnostics_only) &&
        !String(status.public_state || '').startsWith('DIAGNOSTICS_ONLY') &&
        status.weekly_output_status !== 'failed' &&
        !isFalse(status.public_newsletter_ready) &&
        !isFalse(status.effective_homepage_visible) &&
        [status.public_newsletter_ready, status.final_publish_ready, status.review_publication_ready].some(isTrue);
    }).sort().reverse();
    // Converted pre-weekly issues have no generation anchor. Their preserved date index
    // records actual published runs; never fabricate a run date from the weekly start date.
    const historicalDates = historicalItems.map(item => item?.date)
      .filter(date => /^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) && weeklyKeyForDate(date) === key)
      .sort().reverse();
    runDate = publicRuns[0] || issue.generation_anchor_date || historicalDates[0];
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(runDate || '')) || weeklyKeyForDate(runDate) !== key) {
    throw new Error('Missing or mismatched execution date for weekly annotation target ' + key);
  }
  return { ...entry, date: runDate, publication_week_key: key };
}

function resolveTargetItems(root, options = {}) {
  const datedPath = 'articles/data/newsletters.json';
  const weeklyPath = 'articles/data/newsletters-weekly.json';
  const dated = fs.existsSync(path.join(root, datedPath)) ? readNewsletterItems(root, datedPath) : [];
  const weekly = fs.existsSync(path.join(root, weeklyPath)) ? readNewsletterItems(root, weeklyPath) : [];
  if (!fs.existsSync(path.join(root, datedPath)) && !fs.existsSync(path.join(root, weeklyPath))) {
    throw new Error('Missing required file: ' + weeklyPath);
  }
  const markerPath = path.join(root, '.tmp/newsletter-date.txt');
  const marker = fs.existsSync(markerPath) ? fs.readFileSync(markerPath, 'utf8').trim() : '';
  if (marker && !/^\d{4}-\d{2}-\d{2}$/.test(marker)) throw new Error('Invalid .tmp/newsletter-date.txt');
  const forDate = date => {
    const entry = weekly.find(item => item?.weeklyKey === weeklyKeyForDate(date));
    if (entry) return weeklyTarget(root, entry, date);
    // Only explicit historical targets without a matching current-run marker can use date archives.
    return marker === date ? null : dated.find(item => item?.date === date);
  };
  if (options.all) {
    const targets = [...dated, ...weekly.map(entry => weeklyTarget(root, entry, undefined, dated))];
    return targets.filter((item, index) => targets.findIndex(other => other.date === item.date) === index);
  }
  const changedWeeks = options.weeklyKeys instanceof Set ? options.weeklyKeys
    : options.targetDates instanceof Set ? new Set() : strictWeeklyKeys({ root });
  const targetWeek = key => {
    const entry = weekly.find(item => item?.weeklyKey === key);
    if (!entry) throw new Error('Missing weekly annotation entry: ' + key);
    return weeklyTarget(root, entry, undefined, dated);
  };
  const explicitDates = new Set(options.dates || []);
  const targetDates = explicitDates.size ? explicitDates : options.targetDates instanceof Set
    ? options.targetDates : strictTargetDates({ root });
  if (targetDates.size > 0) {
    const selected = [...targetDates].map(forDate);
    const missing = [...targetDates].filter((date, index) => !selected[index]);
    if (missing.length) {
      // Keep the historical CLI diagnostic while identifying the weekly replacement contract.
      throw new Error('No articles/data/newsletters.json entry found for ' + (explicitDates.size ? 'target date: ' : 'detected target date(s): ') + missing.join(', ') + '; matching weekly entry is also required for a current execution');
    }
    if (!explicitDates.size) {
      for (const key of changedWeeks) {
        if (!selected.some(item => item.publication_week_key === key)) selected.push(targetWeek(key));
      }
    }
    return selected;
  }
  if (changedWeeks.size) return [...changedWeeks].map(targetWeek);
  if (options.latest) {
    const latestWeekly = [...weekly].sort((a, b) => String(b.weeklyKey).localeCompare(String(a.weeklyKey)))[0];
    const latestDated = latestPublicIssue(dated)[0];
    if (latestWeekly && (!latestDated || String(latestWeekly.weeklyKey) >= weeklyKeyForDate(latestDated.date))) return [weeklyTarget(root, latestWeekly, undefined, dated)];
    return latestDated ? [latestDated] : [];
  }
  throw new Error('No target public issue date detected. Pass --date YYYY-MM-DD, --all, or --latest.');
}

function addAnnotation(annotations, level, file, title, message) {
  annotations.push({
    level,
    file,
    title,
    message
  });
}

function firstText(items, keys) {
  for (const item of ensureArray(items)) {
    if (typeof item === 'string' && item.trim()) return item.trim();
    for (const key of keys) {
      if (item?.[key]) return String(item[key]).trim();
    }
  }
  return '';
}

function summarizeSample(items, keys) {
  const first = firstText(items, keys);
  return first ? ` Sample: ${first}` : '';
}

// A clean checkout omits debug drafts. Require a retention record for this date and path.
function hasRetainedDraft(root, date, draftPath) {
  const manifest = readJsonOptional(root, newsroomRelPath(date, 'artifact-manifest.json')).value;
  if (manifest?.date !== date || typeof manifest.retention_location !== 'string' ||
      !manifest.retention_location.trim()) return false;
  const committed = ensureArray(manifest.committed_artifacts);
  const reports = ['quality-report.json', 'fact-check-report.json'];
  if (!reports.every(name => committed.some(item =>
    item?.path === newsroomRelPath(date, name) && item.retention_grade === REVIEW_REQUIRED_COMPACT))) return false;
  const drafts = ensureArray(manifest.retained_heavy_artifacts).filter(item => item?.path === draftPath);
  const [draft] = drafts;
  return drafts.length === 1 && draft.retention_grade === DEBUG_HEAVY &&
    draft.retention_location === manifest.retention_location &&
    Number.isSafeInteger(draft.size) && draft.size > 0 &&
    typeof draft.sha256 === 'string' && /^[a-f0-9]{64}$/i.test(draft.sha256) &&
    !committed.some(item => item?.path === draftPath);
}

function maybeAnnotateQuality({
  root,
  annotations,
  date,
  quality,
  editor,
  reporter,
  factCheck,
  shortlist,
  staleClaim,
  seedEvidencePack,
  strictClaimValidation = false
}) {
  const relPath = newsroomRelPath(date, 'quality-report.json');
  if (!quality.exists) {
    addAnnotation(
      annotations,
      'error',
      relPath,
      'Missing quality report',
      `Newsletter ${date} has public artifacts but no quality-report.json.`
    );
    return;
  }

  const report = quality.value || {};
  const threshold = toNumber(report.threshold) ?? qualityGatePolicy.threshold;
  const score = toNumber(report.score);

  if (score === null) {
    addAnnotation(
      annotations,
      'error',
      relPath,
      'Invalid quality score',
      `Newsletter ${date} quality report has invalid score.`
    );
  } else if (score < threshold) {
    addAnnotation(
      annotations,
      'warning',
      relPath,
      'Quality score below threshold',
      `Newsletter ${date} quality score ${score}/${threshold} is below threshold.`
    );
  }

  if (threshold < qualityGatePolicy.threshold) {
    addAnnotation(
      annotations,
      'error',
      relPath,
      'Quality threshold below policy',
      `Newsletter ${date} quality threshold ${threshold} is below current policy threshold ${qualityGatePolicy.threshold}.`
    );
  }

  if (report.status !== 'PASS') {
    addAnnotation(
      annotations,
      'error',
      relPath,
      'Quality status not PASS',
      `Newsletter ${date} quality status is ${report.status || 'UNKNOWN'}.`
    );
  }

  if (!Array.isArray(report.deductions)) {
    addAnnotation(
      annotations,
      'error',
      relPath,
      'Invalid quality deductions',
      `Newsletter ${date} quality report must include deductions array.`
    );
  }

  if (editor.exists && factCheck.exists) {
    const recomputed = buildNewsletterQualityReport(date, editor.value, reporter.value || {}, factCheck.value, {
      threshold,
      shortlistReport: shortlist.value || null,
      staleClaimReport: staleClaim.value || null,
      strictClaimValidation,
      seedEvidencePack: seedEvidencePack?.value || null
    });
    if (recomputed.score !== score || recomputed.status !== report.status) {
      addAnnotation(
        annotations,
        'error',
        relPath,
        'Stale quality report',
        `Newsletter ${date} quality report is stale. Expected ${recomputed.score}/${threshold} ${recomputed.status}, found ${score}/${threshold} ${report.status || 'UNKNOWN'}.`
      );
    }
  } else if (factCheck.exists && hasRetainedDraft(root, date, editor.relPath)) {
    addAnnotation(
      annotations,
      'notice',
      relPath,
      'Quality report checked without recomputation',
      `Newsletter ${date}: editor-draft.json is recorded as debug_heavy outside Git. Checked the committed reports without recomputing the score.`
    );
  } else {
    const missing = [editor, factCheck].filter(input => !input.exists).map(input => path.basename(input.relPath));
    addAnnotation(
      annotations,
      'warning',
      relPath,
      'Quality recompute skipped',
      `Newsletter ${date} quality report could not be recomputed. Missing inputs: ${missing.join(', ')}.`
    );
  }
}

function maybeAnnotateFactCheck({ annotations, date, factCheck }) {
  const relPath = newsroomRelPath(date, 'fact-check-report.json');
  if (!factCheck.exists) {
    addAnnotation(
      annotations,
      'error',
      relPath,
      'Missing fact-check report',
      `Newsletter ${date} has public artifacts but no fact-check-report.json.`
    );
    return;
  }

  const report = factCheck.value || {};
  const mustFixCount = ensureArray(report.must_fix).length;
  const sourceGapCount = countFromArrayOrValue(report.source_gaps, report.source_gap_count);

  if (report.status !== 'PASS') {
    addAnnotation(
      annotations,
      'error',
      relPath,
      'Fact-check status not PASS',
      `Newsletter ${date} fact-check status is ${report.status || 'UNKNOWN'}.`
    );
  }
  if (mustFixCount > 0) {
    addAnnotation(
      annotations,
      'error',
      relPath,
      'Fact-check must_fix items remain',
      `Newsletter ${date} has ${mustFixCount} must_fix item(s).${summarizeSample(report.must_fix, ['issue', 'claim', 'headline', 'reason'])}`
    );
  }
  if (sourceGapCount > 0) {
    addAnnotation(
      annotations,
      'error',
      relPath,
      'Fact-check source gaps remain',
      `Newsletter ${date} has ${sourceGapCount} source gap(s).${summarizeSample(report.source_gaps, ['issue', 'claim', 'headline', 'reason'])}`
    );
  }
}

function maybeAnnotateStatus({ annotations, date, generationStatus, shortlist, staleClaim }) {
  const statusRelPath = newsroomRelPath(date, 'generation-status.json');
  const status = generationStatus.value || {};
  const shortlistValue = shortlist.value || {};
  const staleValue = staleClaim.value || {};

  if (!generationStatus.exists) {
    addAnnotation(
      annotations,
      'error',
      statusRelPath,
      'Missing generation status',
      `Newsletter ${date} has public artifacts but no generation-status.json.`
    );
  } else {
    if (status.final_publish_ready !== true) {
      addAnnotation(
        annotations,
        'error',
        statusRelPath,
        'AI publish readiness is false',
        `Newsletter ${date} final_publish_ready is ${String(status.final_publish_ready)}. Editor merge is required for publication approval.`
      );
    }
    if (status.publish_gate_passed !== true) {
      addAnnotation(
        annotations,
        'error',
        statusRelPath,
        'Publish gate not passed',
        `Newsletter ${date} publish_gate_passed is ${String(status.publish_gate_passed)}.`
      );
    }
  }

  if (shortlist.exists && shortlistValue.publish_gate_passed !== true) {
    addAnnotation(
      annotations,
      'error',
      shortlist.relPath,
      'Selection publish gate not passed',
      `Newsletter ${date} shortlist publish_gate_passed is ${String(shortlistValue.publish_gate_passed)}.`
    );
  }

  const staleStatus = staleValue.status || status.stale_claim_status;
  const staleHardFailureCount = staleClaim.exists
    ? ensureArray(staleValue.hard_failures).length
    : countFromArrayOrValue(null, status.stale_claim_hard_failure_count);
  if (staleStatus === 'NEEDS_FIX') {
    addAnnotation(
      annotations,
      'error',
      staleClaim.exists ? staleClaim.relPath : statusRelPath,
      'Stale claim status needs fix',
      `Newsletter ${date} stale claim status is NEEDS_FIX.`
    );
  }
  if (staleHardFailureCount > 0) {
    addAnnotation(
      annotations,
      'error',
      staleClaim.exists ? staleClaim.relPath : statusRelPath,
      'Stale claim hard failures remain',
      `Newsletter ${date} has ${staleHardFailureCount} stale-claim hard failure(s).`
    );
  }
}

function collectPublicationQualityAnnotations(options = {}) {
  const root = options.root || process.cwd();
  const parsedOptions = options.parsedOptions || parseArgs(options.argv || []);
  const annotations = [];
  const items = resolveTargetItems(root, parsedOptions);
  const strictDates = strictTargetDates({ root });

  for (const item of items) {
    const date = item.date;
    const relBase = `articles/content/newsroom/${date}`;
    const quality = readJsonOptional(root, `${relBase}/quality-report.json`);
    const factCheck = readJsonOptional(root, `${relBase}/fact-check-report.json`);
    const editor = readJsonOptional(root, `${relBase}/editor-draft.json`);
    const reporter = readJsonOptional(root, `${relBase}/reporter-candidates.json`);
    const generationStatus = readJsonOptional(root, `${relBase}/generation-status.json`);
    const shortlist = readJsonOptional(root, `${relBase}/shortlisted-candidates.json`);
    const staleClaim = readJsonOptional(root, `${relBase}/stale-claim-report.json`);
    const seedEvidencePack = readJsonOptional(root, seedEvidencePackRelPath(date));

    if (item.publication_week_key && quality.value) {
      const comparison = publicationComparisonSummary(root, date, quality.value);
      if (comparison) addAnnotation(annotations, 'notice', 'articles/newsletters/' + item.publication_week_key +
        '/issue.json', 'Publication review coverage', comparison);
    }
    maybeAnnotateQuality({
      root,
      annotations,
      date,
      quality,
      editor,
      reporter,
      factCheck,
      shortlist,
      staleClaim,
      seedEvidencePack,
      strictClaimValidation: strictDates.has(date) || process.env.REQUIRE_NEWSLETTER_QUALITY === '1'
    });
    maybeAnnotateFactCheck({
      annotations,
      date,
      factCheck
    });
    maybeAnnotateStatus({
      annotations,
      date,
      generationStatus,
      shortlist,
      staleClaim
    });
  }

  return {
    targetDates: items.map(item => item.date),
    annotations
  };
}

function escapeAnnotationValue(value, { property = false } = {}) {
  let escaped = String(value ?? '')
    .replace(/%/g, '%25')
    .replace(/\r/g, '%0D')
    .replace(/\n/g, '%0A');
  if (property) {
    escaped = escaped
      .replace(/:/g, '%3A')
      .replace(/,/g, '%2C');
  }
  return escaped;
}

function renderAnnotationCommand(annotation) {
  const properties = [
    annotation.file ? `file=${escapeAnnotationValue(annotation.file, { property: true })}` : '',
    annotation.title ? `title=${escapeAnnotationValue(annotation.title, { property: true })}` : ''
  ].filter(Boolean).join(',');
  return `::${annotation.level} ${properties}::${escapeAnnotationValue(annotation.message)}`;
}

function main(argv = process.argv.slice(2), { root = process.cwd(), stdout = process.stdout, stderr = process.stderr } = {}) {
  try {
    const parsedOptions = parseArgs(argv);
    if (parsedOptions.help) {
      stdout.write(`${usage()}\n`);
      return 0;
    }

    const result = collectPublicationQualityAnnotations({ root, parsedOptions });
    for (const annotation of result.annotations) {
      stdout.write(`${renderAnnotationCommand(annotation)}\n`);
    }
    stdout.write(`Publication quality annotation completed for ${result.targetDates.length} newsletter issue(s); annotations=${result.annotations.length}.\n`);
    return 0;
  } catch (error) {
    stderr.write(`Publication quality annotation failed: ${error.message}\n`);
    return 1;
  }
}

if (require.main === module) {
  process.exit(main());
}

module.exports = {
  collectPublicationQualityAnnotations,
  escapeAnnotationValue,
  main,
  parseArgs,
  renderAnnotationCommand,
  latestPublicIssue,
  resolveTargetItems
};
