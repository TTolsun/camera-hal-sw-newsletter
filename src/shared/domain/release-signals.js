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
  if (/^https:\/\/www\.anthropic\.com\//.test(item.url) &&
      /^(?:(?:Introducing|Announcing)\s+)?Claude\s+\w+\s+\d/i.test(item.title) &&
      /\b(?:introducing|announcing|launching|releasing)\b/i.test(item.title + ' ' + item.summary)) {
    const workflow = item.source_extraction?.workflow?.sections || [];
    const evidence = [item.summary, ...workflow.flatMap(section => (section.items || []).map(row => row.text))];
    if (evidence.some(line => /\b(?:coding|code review|debugging|agentic|developer tools|monorepo|compilers?)\b/i.test(line))) return 'model_release';
  }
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
    url.endsWith('/' + tag)) {
    if (/\b(?:added|introduced|released)\s+(?:Claude\s+\w+\s+\d|GPT-\d)/i.test(behavior) &&
        /\b(?:default \w+ model|model IDs?|coding agent)\b/i.test(behavior)) return 'model_release';
    return workflowChange(behavior);
  }
  return '';
}

function claudeModels(text, addedOnly = false) {
  const pattern = addedOnly ? /\bAdded Claude ((?:Opus|Sonnet|Haiku) \d+\.\d+)(?![\w-]|\.\d)/gi
    : /\b((?:Opus|Sonnet|Haiku) \d+\.\d+)(?![\w-]|\.\d)/gi;
  return [...String(text).matchAll(pattern)].map(match => match[1].toLowerCase());
}

module.exports = { workflowChange, releaseSignal, claudeModels };
