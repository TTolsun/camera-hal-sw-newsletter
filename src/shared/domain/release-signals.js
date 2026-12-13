'use strict';

// Evaluate one actual change at a time. Source names, keywords and usage hints
// are not evidence that a release changed test execution.
function workflowChange(line) {
  if (/\b(?:test(?:s| runs?)?|builds?|Gradle|CI)\b/i.test(line) &&
      /\b(?:fail(?:ed|ure|ures|ing)?|exit (?:code|status))\b/i.test(line) &&
      /\b(?:pip(?:e|ed|eline)|detect\w*|mark\w*|report\w*|exit)\b/i.test(line)) return 'test_failure';
  if (/\bresume\b/i.test(line) && /\bworkflows?\b/i.test(line) &&
      /\b(?:failed|stopped|interrupted)\b/i.test(line)) return 'workflow_resume';
  return '';
}

function releaseSignal(item) {
  if ((item.source_kind || item.sourceKind) !== 'release_note_item' || !item.version_or_release) return '';
  const url = String(item.url || '');
  const behavior = String(item.behavior_change || '');
  const tag = item.version_or_release;
  const gki = /^(android\d+)-(\d+)\.(\d+)-\d{4}-\d\d_r1$/.exec(tag);
  if (gki && url.split(/[?#]/)[0] === 'https://source.android.com/docs/core/architecture/kernel/gki-' +
    gki[1] + '-' + gki[2] + '_' + gki[3] + '-release-builds' &&
    behavior.startsWith('Release build ' + tag + ' (' + gki[2] + '.' + gki[3] + '.') &&
    /\) released \d{4}-\d\d-\d\d\.$/.test(behavior)) return 'kernel_release';
  if (/^https:\/\/github\.com\/(?:anthropics\/claude-code|openai\/codex)\/releases\/tag\//.test(url) &&
    url.endsWith('/' + tag)) return workflowChange(behavior);
  return '';
}

module.exports = { workflowChange, releaseSignal };
