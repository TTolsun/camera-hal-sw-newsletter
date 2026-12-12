const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const {
  STATUS_FAILED_REPAIR_REVIEWABLE,
  assertEditorRetryOutputContract,
  availableCompletionCandidates,
  buildEditorRetryContract,
  mergeLockedSections,
  recordLastKnownValidEditor,
  validateReporter,
  validateTargetedRepairResult,
  writeReviewableRepairFailureArtifacts
} = require('../../publish/gemini-newsroom-newsletter');
const {
  buildSectionRepairPlan,
  sectionsMatchingRepairPlan,
  sectionsOutsideRepairPlan,
  completionRefillTargetCount
} = require('../../publish/orchestrator-repair-plan');
const {
  hardBlockedGroupsForDroppedSections
} = require('../../quality/newsletter-quality');
const {
  EditorSemanticValidationError
} = require('../../editor/editor-output-contract');
const {
  reserveReporterCandidate: reporterCandidate,
  retrySection: section
} = require('../../../shared/test/helpers/newsroom-builders');

const DATE = '2026-05-08';

test('a partial draft requests only missing selected sources and preserves holds, blocks and existing prose', async () => {
  const { completeMissingSelectedGroups } = require('../../publish/orchestrator-completion');
  const candidates = ['written', 'omitted', 'held', 'blocked'].map(name => ({
    url: `https://example.com/${name}`, article_group_key: name,
    final_selected: true, hasDatedEvidence: true, source_gap_risk: name === 'blocked'
  }));
  const existing = section('Existing', candidates[0].url);
  const draft = { sections: [existing], explicitly_demoted_groups: [
    { article_group_key: 'held', reason_code: 'explicit_editor_hold', demotion_reason: 'Awaiting verification' }
  ] };
  const reporter = { candidates };
  const omitted = section('Omitted', candidates[1].url);
  const complete = await completeMissingSelectedGroups(draft, reporter, 'DEEP', candidates, async targets => {
    assert.deepEqual(targets, [candidates[1]]);
    return { sections: [omitted] };
  });
  assert.deepEqual(complete.sections, [existing, omitted]);
  assert.deepEqual(draft.sections, [existing]);
  assert.equal(complete.explicitly_demoted_groups, draft.explicitly_demoted_groups);
  assert.equal(await completeMissingSelectedGroups(draft, reporter, 'DEEP', candidates,
    async () => ({ sections: [existing] })), draft);
  for (const mode of ['QUIET', 'CONTEXT']) {
    assert.equal(await completeMissingSelectedGroups(draft, reporter, mode, candidates,
      () => assert.fail('unexpected completion')), draft);
  }
});

test('prose-only repair preserves explicit group declarations for the unchanged coverage gate', () => {
  const { validateTargetedRepairResult: validate } = require('../../publish/orchestrator-targeted-repair');
  const baseIssue = { explicitly_demoted_groups: [{ article_group_key: 'article:held', reason_code: 'explicit_editor_hold', demotion_reason: 'Held for review' }],
    hard_blocked_groups: [{ article_group_key: 'article:blocked', reason_code: 'source_gap', reason: 'Missing evidence' }] };
  let checked = false;
  validate({ date: DATE, baseIssue, validateEditor: value => {
    assert.deepEqual(value.explicitly_demoted_groups, baseIssue.explicitly_demoted_groups);
    assert.deepEqual(value.hard_blocked_groups, baseIssue.hard_blocked_groups);
    assert.notEqual(value.explicitly_demoted_groups, baseIssue.explicitly_demoted_groups);
    checked = true;
  } });
  assert.equal(checked, true);
  assert.throws(() => validate({ date: DATE, baseIssue, validateEditor: () => { throw new Error('Invalid coverage'); } }), /Invalid coverage/);
});

test('semantic briefing rejection gets bounded source-preserving repair even without deductions', () => {
  const failed = section('Callback change', 'https://example.com/callback');
  const passed = section('Other change', 'https://example.com/other');
  const verdict = { section_index: 0, publishable: false, reason: 'Public body omits early-close condition and next-session observation' };
  const fact = { article_quality: [verdict, { section_index: 1, publishable: true }] };
  const plan = buildSectionRepairPlan({ sections: [failed, passed] }, { deductions: [] }, fact, [], { maxSectionRepairs: 1 });
  assert.equal(plan.length, 1);
  assert.equal(plan[0].action, 'repair-section');
  assert.deepEqual(plan[0].article_quality_feedback, verdict);
  assert.equal(buildSectionRepairPlan({ sections: [failed] }, { deductions: [] }, fact, [], { maxSectionRepairs: 0 }).length, 0);
  const blocked = buildSectionRepairPlan({ sections: [failed] }, { deductions: [] },
    { ...fact, source_gaps: ['Callback change has no dated evidence.'], source_gap_count: 1 }, []);
  assert.equal(blocked[0].action, 'replace-or-demote');
  assert.equal(blocked[0].allow_rewrite, false);
});

test('bounded repair prioritizes rejected prose over an accepted article with a fallback image', () => {
  const passed = section('Accepted change', 'https://example.com/accepted');
  const failed = section('Missing public checks', 'https://example.com/failed');
  const quality = { deductions: [{ category: 'image-fallback', reason: 'Local fallback visual',
    location: passed.headline, points: 1, blocking: false }] };
  const fact = { article_quality: [{ section_index: 0, publishable: true },
    { section_index: 1, publishable: false, reason: 'Public verification missing' }] };
  const plan = buildSectionRepairPlan({ sections: [passed, failed] }, quality, fact, [], { maxSectionRepairs: 1 });
  assert.equal(plan.length, 1);
  assert.equal(plan[0].headline, failed.headline);
  assert.equal(plan[0].publication_blocked, true);
  assert.equal(plan[0].action, 'repair-section');
  assert.equal(buildSectionRepairPlan({ sections: [passed, failed] }, quality, fact, [], { maxSectionRepairs: 0 }).length, 0);
});

function tempRoot() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'targeted-retry-'));
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function policySection(headline, url, bucket = 'direct_aosp_camera', overrides = {}) {
  const primaryBuckets = new Set([
    'direct_aosp_camera',
    'camera_driver_image_pipeline',
    'android'
  ]);
  return {
    ...section(headline, url),
    relevance_bucket: bucket,
    counts_as_primary_camera_topic: primaryBuckets.has(bucket),
    source_candidate_hash: overrides.source_candidate_hash || `${headline.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-hash`,
    ...overrides
  };
}

function editorWithSections(sections) {
  return {
    date: DATE,
    title: `Camera HAL / SW Newsletter - ${DATE}`,
    summary: 'Summary',
    briefing: ['one', 'two', 'three'],
    sections,
    action_items: [],
    references: []
  };
}

test('targeted retry keeps passed sections unchanged and regenerates failed sections only', () => {
  const passed = section('CameraX compatibility release', 'https://example.com/camerax');
  const failed = section('Weak HAL perspective article', 'https://example.com/weak');
  const replacement = section('Repaired HAL perspective article', 'https://example.com/repaired');
  const editor = { sections: [passed, failed] };
  const qualityReport = {
    deductions: [{
      category: 'hal-depth',
      points: 4,
      reason: 'Article lacks concrete Camera HAL engineering depth.',
      location: failed.headline
    }]
  };

  const repairPlan = buildSectionRepairPlan(editor, qualityReport, {}, []);
  const failedSections = sectionsMatchingRepairPlan(editor.sections, repairPlan);
  const lockedSections = sectionsOutsideRepairPlan(editor.sections, repairPlan);
  const merged = mergeLockedSections(lockedSections, [replacement]);

  assert.deepEqual(failedSections.map(item => item.headline), [failed.headline]);
  assert.equal(repairPlan[0].action, 'replace-section');
  assert.equal(repairPlan[0].failure_type, 'weak-hal-relevance');
  assert.equal(repairPlan[0].allow_rewrite, false);
  assert.deepEqual(lockedSections, [passed]);
  assert.deepEqual(merged.sections, [passed, replacement]);
  assert.equal(merged.sections[0], passed);
});

test('targeted retry repairs missing actionability with the same source', () => {
  const failed = section('Missing actionability article', 'https://example.com/action');
  const editor = { sections: [failed] };
  const qualityReport = {
    deductions: [{
      category: 'actionability',
      points: 4,
      reason: 'Article action item is not concrete enough for a HAL engineering team.',
      location: failed.headline
    }]
  };

  const repairPlan = buildSectionRepairPlan(editor, qualityReport, {}, []);

  assert.equal(repairPlan.length, 1);
  assert.equal(repairPlan[0].action, 'repair-section');
  assert.equal(repairPlan[0].failure_type, 'missing-actionability');
  assert.equal(repairPlan[0].allow_rewrite, true);
});

test('article-gate FAIL that the gate itself marked repair-section stays repair-section (does not demote the sole article)', () => {
  // 재현(PR #793): 렌더 기사가 1개뿐인 run에서 fact-check must_fix가 그 유일 기사를 언급하면
  // article gate는 status=FAIL, 그러나 repair_action='repair-section'(same-source 보존 수정 대상,
  // 예: actionability_level 필드 불일치)으로 판정한다. repair plan이 이를 structural
  // replace-or-demote로 승격하면 유일 기사가 결정론 demote로 0개가 되어
  // "Editor output must contain 1-5 sections; got 0."로 발행이 통째로 막힌다. 게이트의 보존 판정을 존중해야 한다.
  const failed = section('Qualcomm JPEG encoder dt-bindings article', 'https://lore.kernel.org/linux-media/example/');
  const editor = { sections: [failed] };
  const qualityReport = {
    deductions: [],
    article_results: [{
      headline: failed.headline,
      status: 'FAIL',
      repair_action: 'repair-section',
      sources: failed.sources
    }]
  };

  const repairPlan = buildSectionRepairPlan(editor, qualityReport, {}, []);

  assert.equal(repairPlan.length, 1);
  assert.equal(repairPlan[0].action, 'repair-section');
  assert.equal(repairPlan[0].failure_type, 'article-gate-fail-repairable');
  assert.equal(repairPlan[0].allow_rewrite, true);
  // 보존 경로이므로 유일 기사가 structural demote 대상에서 빠진다(keptSections가 비지 않는다).
  const structuralPlan = repairPlan.filter(item => item.action !== 'repair-section');
  assert.deepEqual(sectionsOutsideRepairPlan(editor.sections, structuralPlan), [failed]);
});

test('article-gate FAIL that the gate marked replace-or-demote still demotes (source binding failure)', () => {
  // 회귀 가드: source-gap/binding 실패로 게이트가 repair_action='replace-or-demote'를 준 FAIL은
  // 그대로 structural로 남아야 한다(보존 승격 금지).
  const failed = section('Source binding failure article', 'https://example.com/binding');
  const editor = { sections: [failed] };
  const qualityReport = {
    deductions: [],
    article_results: [{
      headline: failed.headline,
      status: 'FAIL',
      repair_action: 'replace-or-demote',
      sources: failed.sources
    }]
  };

  const repairPlan = buildSectionRepairPlan(editor, qualityReport, {}, []);

  assert.equal(repairPlan.length, 1);
  assert.equal(repairPlan[0].action, 'replace-or-demote');
  assert.equal(repairPlan[0].failure_type, 'article-gate-fail');
  assert.equal(repairPlan[0].allow_rewrite, false);
});

test('targeted retry demotes or replaces source gaps instead of rewriting them', () => {
  const failed = section('Source gap article', 'https://example.com/gap');
  const editor = { sections: [failed] };
  const factCheck = {
    source_gaps: ['Source gap article has a source gap and no dated release evidence.'],
    source_gap_count: 1
  };

  const repairPlan = buildSectionRepairPlan(editor, { deductions: [] }, factCheck, []);

  assert.equal(repairPlan.length, 1);
  assert.equal(repairPlan[0].action, 'replace-or-demote');
  assert.equal(repairPlan[0].failure_type, 'source-gap');
  assert.equal(repairPlan[0].allow_rewrite, false);
});

test('targeted retry demotes or replaces claim evidence integrity failures', () => {
  const failed = section('Claim evidence integrity article', 'https://example.com/claim-integrity');
  const editor = { sections: [failed] };
  const qualityReport = {
    deductions: [{
      category: 'claim-evidence',
      points: 8,
      reason: 'Fact claim is missing item-level evidence_ids.',
      reason_code: 'missing_fact_evidence_ids',
      location: failed.headline
    }]
  };

  const repairPlan = buildSectionRepairPlan(editor, qualityReport, {}, []);

  assert.equal(repairPlan.length, 1);
  assert.equal(repairPlan[0].action, 'replace-or-demote');
  assert.equal(repairPlan[0].failure_type, 'missing_fact_evidence_ids');
  assert.equal(repairPlan[0].allow_rewrite, false);
});

test('targeted retry allows claim wording and impact classification repair only', () => {
  const cases = [
    'direct_hal_claim_without_direct_evidence',
    'do_not_overstate_violation',
    'invalid_impact_level',
    'do_not_claim_violation'
  ];

  for (const reasonCode of cases) {
    const failed = section(`Claim wording ${reasonCode}`, `https://example.com/${reasonCode}`);
    const editor = { sections: [failed] };
    const qualityReport = {
      deductions: [{
        category: 'claim-overclaim',
        points: 8,
        reason: `Claim issue: ${reasonCode}.`,
        reason_code: reasonCode,
        location: failed.headline
      }]
    };

    const repairPlan = buildSectionRepairPlan(editor, qualityReport, {}, []);

    assert.equal(repairPlan.length, 1, reasonCode);
    assert.equal(repairPlan[0].action, 'repair-section', reasonCode);
    assert.equal(repairPlan[0].failure_type, reasonCode);
    assert.equal(repairPlan[0].allow_rewrite, true, reasonCode);
    if (reasonCode === 'do_not_claim_violation') {
      assert.match(repairPlan[0].policy_reason, /without changing evidence ids or source URLs/);
    }
  }
});

test('targeted retry keeps claim integrity failures ahead of repairable claim wording issues', () => {
  const failed = section('Mixed claim issue article', 'https://example.com/mixed-claim');
  const editor = { sections: [failed] };
  const qualityReport = {
    deductions: [
      {
        category: 'claim-overclaim',
        points: 8,
        reason: 'Claim overstates a HAL impact.',
        reason_code: 'do_not_overstate_violation',
        location: failed.headline
      },
      {
        category: 'claim-source-binding',
        points: 8,
        reason: 'Claim references unresolved evidence_id.',
        reason_code: 'unknown_evidence_id',
        location: failed.headline
      }
    ]
  };

  const repairPlan = buildSectionRepairPlan(editor, qualityReport, {}, []);

  assert.equal(repairPlan.length, 1);
  assert.equal(repairPlan[0].action, 'replace-or-demote');
  assert.equal(repairPlan[0].failure_type, 'unknown_evidence_id');
  assert.equal(repairPlan[0].allow_rewrite, false);
});

test('targeted retry demotes or replaces structured scope failures', () => {
  const failed = section('Generic watchlist article with camera wording', 'https://example.com/generic');
  const editor = { sections: [failed] };
  const qualityReport = {
    deductions: [{
      category: 'scope-relevance',
      points: 8,
      reason: 'Main article lacks article-level AOSP Camera, camera driver/image pipeline, SoC platform, or native tooling relevance.',
      location: failed.headline
    }],
    article_results: [{
      headline: failed.headline,
      status: 'DEMOTE',
      repair_action: 'demote-or-replace',
      sources: failed.sources
    }]
  };

  const repairPlan = buildSectionRepairPlan(editor, qualityReport, {}, []);

  assert.equal(repairPlan.length, 1);
  assert.equal(repairPlan[0].action, 'replace-or-demote');
  assert.equal(repairPlan[0].failure_type, 'scope-demotion');
  assert.equal(repairPlan[0].allow_rewrite, false);
});

test('targeted retry consumes article result demotion even without deductions', () => {
  const failed = section('Scope demoted article result only', 'https://example.com/result-only');
  const editor = { sections: [failed] };
  const qualityReport = {
    deductions: [],
    article_results: [{
      headline: failed.headline,
      status: 'DEMOTE',
      repair_action: 'demote-or-replace',
      sources: failed.sources
    }]
  };

  const repairPlan = buildSectionRepairPlan(editor, qualityReport, {}, []);

  assert.equal(repairPlan.length, 1);
  assert.equal(repairPlan[0].action, 'replace-or-demote');
  assert.equal(repairPlan[0].failure_type, 'scope-demotion');
  assert.equal(repairPlan[0].allow_rewrite, false);
});

test('targeted retry limits section repair count and prioritizes source gaps', () => {
  const gap = section('Source gap article', 'https://example.com/gap');
  const action = section('Actionability article', 'https://example.com/action');
  const editor = { sections: [action, gap] };
  const qualityReport = {
    deductions: [{
      category: 'actionability',
      points: 4,
      reason: 'Article action item is not concrete enough for a HAL engineering team.',
      location: action.headline
    }]
  };
  const factCheck = {
    source_gaps: ['Source gap article has a source gap and no dated release evidence.'],
    source_gap_count: 1
  };

  const repairPlan = buildSectionRepairPlan(editor, qualityReport, factCheck, [], { maxSectionRepairs: 1 });

  assert.equal(repairPlan.length, 1);
  assert.equal(repairPlan[0].headline, gap.headline);
  assert.equal(repairPlan[0].action, 'replace-or-demote');
});

test('targeted retry rejects regenerated sections that duplicate locked URLs', () => {
  const locked = section('CameraX compatibility release', 'https://example.com/camerax');
  const duplicate = section('Duplicate CameraX release', 'https://example.com/camerax');

  const merged = mergeLockedSections([locked], [duplicate]);

  assert.deepEqual(merged.sections, [locked]);
  assert.equal(merged.rejected.length, 1);
  assert.equal(merged.rejected[0].reason, 'duplicate_locked_url');
});

test('completion pool uses reserve candidates and records duplicate/source-gap rejections', () => {
  const locked = section('CameraX locked article', 'https://example.com/locked');
  const demoted = section('Android 17 Beta 4 unsupported claim', 'https://example.com/demoted');
  const rejections = [];
  const reporter = {
    candidates: [
      reporterCandidate({
        title: 'CameraX locked article duplicate',
        url: 'https://example.com/locked',
        final_selected: true,
        selected_for_editor: true
      }),
      reporterCandidate({
        title: 'Android 17 Beta 4 unsupported claim',
        url: 'https://example.com/demoted',
        final_selected: true,
        selected_for_editor: true
      }),
      reporterCandidate({
        title: 'Rolling source gap candidate',
        url: 'https://example.com/gap',
        source_gap_risk: true
      }),
      reporterCandidate({
        title: 'Snapdragon ISP thermal performance update',
        url: 'https://example.com/soc',
        relevance_bucket: 'soc_platform_signal',
        editorial_priority: 4,
        deterministic_score: 70
      })
    ]
  };

  const available = availableCompletionCandidates(reporter, [locked], [demoted], rejections, {
    allowReserve: true
  });

  assert.deepEqual(available.map(candidate => candidate.url), ['https://example.com/soc']);
  assert.ok(rejections.some(item => item.reason === 'duplicate_locked_url'));
  assert.ok(rejections.some(item => item.reason === 'duplicate_demoted_url'));
  assert.ok(rejections.some(item => item.reason === 'source_gap_candidate'));
});

test('completion pool keeps reserve candidates closed until replacement is allowed', () => {
  const rejections = [];
  const reporter = {
    candidates: [
      reporterCandidate({
        title: 'Primary CameraX update',
        url: 'https://example.com/primary',
        final_selected: true,
        selected_for_editor: true,
        reserve_candidate: false,
        deterministic_score: 80
      }),
      reporterCandidate({
        title: 'Reserve SoC thermal update',
        url: 'https://example.com/reserve-soc',
        relevance_bucket: 'soc_platform_signal',
        editorial_priority: 4,
        deterministic_score: 70
      })
    ]
  };

  const available = availableCompletionCandidates(reporter, [], [], rejections);

  assert.deepEqual(available.map(candidate => candidate.url), ['https://example.com/primary']);
  assert.equal(rejections.length, 0);
});

test('reporter merge uses candidate id first and preserves deterministic fields', () => {
  const deterministic = [
    reporterCandidate({
      candidate_id: 'candidate-a',
      title: 'Deterministic CameraX update',
      url: 'https://example.com/camera',
      summary: 'Deterministic summary stays.',
      source_quality_status: 'allowed',
      imageCandidates: [{
        url: 'https://example.com/image.png',
        sourceUrl: 'https://example.com/camera',
        articleUrl: 'https://example.com/camera',
        sourceKind: 'article',
        licenseStatus: 'unknown',
        attribution: 'Example',
        validationStatus: 'ok'
      }],
      final_selected: true,
      selected_for_editor: true,
      version_or_release: 'base-version',
      evidence_notes: ['base note']
    }),
    reporterCandidate({
      candidate_id: 'candidate-b',
      title: 'URL fallback update',
      url: 'https://example.com/fallback',
      version_or_release: 'base-fallback'
    }),
    reporterCandidate({
      candidate_id: 'candidate-c',
      title: 'Duplicate URL one',
      url: 'https://example.com/duplicate',
      version_or_release: 'duplicate-one-base'
    }),
    reporterCandidate({
      candidate_id: 'candidate-d',
      title: 'Duplicate URL two',
      url: 'https://example.com/duplicate'
    })
  ];

  const reporter = validateReporter({
    date: DATE,
    candidates: [
      {
        candidate_id: 'candidate-a',
        title: 'LLM rewritten title ignored',
        source: 'LLM Source',
        url: 'https://example.com/rewritten',
        summary: 'LLM summary must not win.',
        version_or_release: 'llm-version',
        api_or_component: 'CameraX',
        behavior_change: 'LLM evidence-backed behavior.',
        evidence_notes: ['llm note'],
        cross_check_status: 'official-source',
        relevance_reason: 'LLM relevance note.',
        impact_areas: ['preview'],
        do_not_overstate: ['Do not claim HAL runtime change.']
      },
      {
        candidate_id: 'missing-id',
        title: 'URL fallback update',
        source: 'Example Source',
        url: 'https://example.com/fallback/',
        version_or_release: 'url-fallback-version',
        api_or_component: 'Camera2',
        behavior_change: 'URL fallback evidence.',
        evidence_notes: ['fallback note'],
        cross_check_status: 'cross-checked',
        relevance_reason: 'URL fallback relevance.',
        impact_areas: ['capture'],
        do_not_overstate: []
      },
      {
        candidate_id: 'candidate-a',
        title: 'Duplicate output should skip',
        source: 'Example Source',
        url: 'https://example.com/camera',
        version_or_release: 'duplicate-version',
        api_or_component: '',
        behavior_change: '',
        evidence_notes: [],
        cross_check_status: 'needs-cross-check',
        relevance_reason: '',
        impact_areas: [],
        do_not_overstate: []
      },
      {
        candidate_id: 'missing-duplicate-url',
        title: 'Ambiguous duplicate URL',
        source: 'Example Source',
        url: 'https://example.com/duplicate',
        version_or_release: 'ambiguous-version',
        api_or_component: '',
        behavior_change: '',
        evidence_notes: [],
        cross_check_status: 'needs-cross-check',
        relevance_reason: '',
        impact_areas: [],
        do_not_overstate: []
      },
      {
        candidate_id: 'ghost',
        title: 'Unmatched ghost candidate',
        source: 'Example Source',
        url: 'https://example.com/ghost',
        version_or_release: 'ghost-version',
        api_or_component: '',
        behavior_change: '',
        evidence_notes: [],
        cross_check_status: 'needs-cross-check',
        relevance_reason: '',
        impact_areas: [],
        do_not_overstate: []
      }
    ]
  }, DATE, deterministic);

  const byId = new Map(reporter.candidates.map(candidate => [candidate.candidate_id, candidate]));
  assert.equal(reporter.candidates.length, deterministic.length);
  assert.equal(byId.get('candidate-a').title, 'Deterministic CameraX update');
  assert.equal(byId.get('candidate-a').url, 'https://example.com/camera');
  assert.equal(byId.get('candidate-a').summary, 'Deterministic summary stays.');
  assert.equal(byId.get('candidate-a').source_quality_status, 'allowed');
  assert.deepEqual(byId.get('candidate-a').imageCandidates.map(image => image.url), ['https://example.com/image.png']);
  assert.equal(byId.get('candidate-a').final_selected, true);
  assert.equal(byId.get('candidate-a').version_or_release, 'llm-version');
  assert.deepEqual(byId.get('candidate-a').evidence_notes, ['base note', 'llm note']);
  assert.equal(byId.get('candidate-b').version_or_release, 'url-fallback-version');
  assert.equal(byId.get('candidate-c').version_or_release, 'duplicate-one-base');
  assert.deepEqual(
    reporter.reporter_merge_warnings.map(warning => warning.reason),
    ['duplicate_output_candidate_id', 'duplicate_input_url', 'unmatched_reporter_candidate']
  );
});

test('reporter selection fields separate evidence eligibility from final selection', () => {
  const reporter = validateReporter({
    date: DATE,
    candidates: [{
      candidate_id: 'candidate-evidence-only',
      title: 'Evidence eligible but not final selected',
      source: 'Example Source',
      url: 'https://example.com/evidence-only',
      version_or_release: '1.0',
      api_or_component: 'Camera HAL',
      behavior_change: 'Evidence backed behavior.',
      evidence_notes: ['source-backed evidence'],
      cross_check_status: 'official-source',
      relevance_reason: 'Camera HAL scope.',
      impact_areas: ['metadata'],
      do_not_overstate: []
    }]
  }, DATE, [reporterCandidate({
    candidate_id: 'candidate-evidence-only',
    title: 'Evidence eligible but not final selected',
    url: 'https://example.com/evidence-only',
    final_selected: false,
    primary_selected: false,
    selected_for_editor: false,
    reserve_candidate: false
  })]);

  const candidate = reporter.candidates[0];
  assert.equal(candidate.evidence_eligible, true);
  assert.equal(candidate.reporter_selected, true);
  assert.equal(candidate.selected, true);
  assert.equal(candidate.selected_for_editor, false);
  assert.equal(candidate.primary_selected, false);
  assert.equal(candidate.reserve_candidate, false);
  assert.equal(candidate.final_selected, false);
});

test('targeted repair rejects output that shrinks 3 sections to 2', () => {
  const before = [
    policySection('CameraX release', 'https://example.com/camerax'),
    policySection('Driver pipeline update', 'https://example.com/driver', 'camera_driver_image_pipeline'),
    policySection('Android platform camera update', 'https://example.com/platform', 'android')
  ];
  const after = before.slice(0, 2);

  assert.throws(
    () => validateTargetedRepairResult({
      beforeSections: before,
      repairSections: [],
      afterSections: after,
      lockedSections: after,
      mode: 'targeted-repair',
      allowCountChange: false,
      date: DATE
    }),
    error => {
      assert.ok(error instanceof EditorSemanticValidationError);
      assert.equal(error.details.reason, 'section_count_drift');
      assert.equal(error.details.expectedCount, 3);
      assert.equal(error.details.actualCount, 2);
      return true;
    }
  );
});

test('targeted repair rejects locked section source URL drift', () => {
  const locked = policySection('CameraX release', 'https://example.com/camerax', 'direct_aosp_camera', {
    source_candidate_hash: 'locked-hash'
  });
  const drifted = policySection('CameraX release', 'https://example.com/changed', 'direct_aosp_camera', {
    source_candidate_hash: 'changed-hash'
  });
  const other = policySection('Driver pipeline update', 'https://example.com/driver', 'camera_driver_image_pipeline');
  const before = [locked, other, policySection('Android platform update', 'https://example.com/platform', 'android')];

  assert.throws(
    () => validateTargetedRepairResult({
      beforeSections: before,
      repairSections: [drifted],
      afterSections: [locked, other, drifted],
      lockedSections: [locked, other],
      mode: 'targeted-repair',
      allowCountChange: false,
      date: DATE
    }),
    error => {
      assert.ok(error instanceof EditorSemanticValidationError);
      assert.equal(error.details.reason, 'locked_section_source_drift');
      assert.equal(error.details.expected.source_candidate_hash, 'locked-hash');
      assert.equal(error.details.actual.source_candidate_hash, 'changed-hash');
      return true;
    }
  );
});

test('targeted repair allows metadata repair when article identity stays fixed', () => {
  const a = policySection('CameraX release', 'https://example.com/a');
  const b = policySection('Driver pipeline update', 'https://example.com/b', 'camera_driver_image_pipeline');
  const c = policySection('Android platform update', 'https://example.com/c', 'android');
  const repairedB = policySection('Driver pipeline update', 'https://example.com/b', 'camera_driver_image_pipeline', {
    source_candidate_hash: b.source_candidate_hash,
    effective_actionability_level: 'concrete_check',
    hal_signal_capsule: {
      ...b.hal_signal_capsule,
      do_not_overstate: ['Do not overstate direct HAL behavior.']
    }
  });

  assert.equal(validateTargetedRepairResult({
    beforeSections: [a, b, c],
    repairSections: [repairedB],
    afterSections: [a, repairedB, c],
    lockedSections: [a, c],
    mode: 'targeted-repair',
    allowCountChange: false,
    date: DATE
  }), true);
});

function storyPolicySection(headline, url, bucket = 'direct_aosp_camera') {
  const built = policySection(headline, url, bucket);
  built.public_article = {
    ...built.public_article,
    story_contract_version: 1,
    source_subtitle: 'Example Source 발표 분석',
    editorial_story: {
      reader_scenario: `독자가 ${headline}을 검증 입력으로 검토하는 상황을 가정합니다.`,
      what_happened: `${headline}가 2026-05-01에 공개되었습니다.`,
      why_it_matters: 'Camera HAL 검증 입력으로 쓸 수 있는 근거가 생겼습니다.',
      field_scenario: '스트림 구성과 메타데이터 로그 확인 시나리오에 적용됩니다.',
      not_to_overclaim: '이 변경은 HAL API 규격의 직접 변경을 의미하지 않습니다.',
      editor_take: '검증 입력으로만 반영합니다.'
    }
  };
  return built;
}

test('targeted repair keeps issue-level story markers so story-v1 sections stay valid', () => {
  // 2026-07-20 재발 회귀: 최후 가드가 합성 wrapper로 검증할 때 issue 레벨 story marker
  // (public_contract_version/generation_contract_version)를 떨어뜨리면, story marker를 가진
  // section이 story_contract_version_mismatch로 항상 실패한다. baseIssue가 marker를 공급해야 한다.
  const storySection = storyPolicySection('CameraX release', 'https://example.com/camerax');
  const repaired = JSON.parse(JSON.stringify(storySection));
  repaired.public_article.editorial_story.editor_take = '검증 입력으로 반영하고 다음 창에서 재확인합니다.';

  assert.equal(validateTargetedRepairResult({
    beforeSections: [storySection],
    repairSections: [repaired],
    afterSections: [repaired],
    lockedSections: [],
    mode: 'targeted-repair',
    allowCountChange: false,
    date: DATE,
    baseIssue: { public_contract_version: 'story-v1', generation_contract_version: 1 }
  }), true);
});

function storyV2PolicySection(headline, url, bucket = 'direct_aosp_camera') {
  const built = policySection(headline, url, bucket);
  const { body_paragraphs, ...publicArticle } = built.public_article;
  built.public_article = {
    ...publicArticle,
    // retrySection 빌더는 headline과 소스 제목이 같다 — v2는 그 동일성을
    // duplicate_headline issue로 잡으므로(#850) 공개 headline을 구분되는 문장으로 둔다.
    headline: `${headline}이 남긴 검증 신호`,
    body_markdown: [
      `${headline} 패치가 리뷰에서 걸린 지점은 센서가 아니라 계약이었다.`,
      '',
      '### 리뷰어가 되돌린 지점',
      '',
      `${headline}의 실무 해석은 스트림과 메타데이터 검증 범위 안에 머문다.`
    ].join('\n'),
    story_contract_version: 2,
    source_subtitle: 'Example Source 발표 분석',
    editorial_story: {
      not_to_overclaim: '이 변경은 HAL API 규격의 직접 변경을 의미하지 않습니다.',
      editor_take: '검증 입력으로만 반영합니다.'
    }
  };
  return built;
}

test('targeted repair keeps issue-level story markers so story-v2 sections stay valid (#849)', () => {
  // 합성 wrapper의 marker 상속은 값-불가지 pass-through라 v1 회귀 케이스만으로도 동작은
  // 같지만, v2 마커 쌍('story-v2', 2)이 상속되어 section marker(2)와 같은 패밀리로
  // 판정되는 것을 계약으로 잠근다 — 이 상속이 깨지면 T9 flip 이후 모든 v2 patch가
  // story_contract_version_mismatch로 거부된다.
  const storySection = storyV2PolicySection('CameraX release', 'https://example.com/camerax');
  const repaired = JSON.parse(JSON.stringify(storySection));
  repaired.public_article.editorial_story.editor_take = '검증 입력으로 반영하고 다음 창에서 재확인합니다.';

  assert.equal(validateTargetedRepairResult({
    beforeSections: [storySection],
    repairSections: [repaired],
    afterSections: [repaired],
    lockedSections: [],
    mode: 'targeted-repair',
    allowCountChange: false,
    date: DATE,
    baseIssue: { public_contract_version: 'story-v2', generation_contract_version: 2 }
  }), true);
});

test('completion mode accepts a v2 top-up section after a demote reduces the draft (#850)', () => {
  // v2 per-article demote로 줄어든 기사 수는 completion top-up이 보충한다(#850 작업 2).
  // completion 가드(mode: completion, allowCountChange: true)가 v2 마커 아래에서
  // 잔여(locked) 섹션 보존 + 신규 v2 섹션 추가를 수용해야 이 보충 경로가 열린다.
  const kept = storyV2PolicySection('CameraX release', 'https://example.com/camerax');
  const added = storyV2PolicySection('Driver pipeline update', 'https://example.com/driver', 'camera_driver_image_pipeline');

  assert.equal(validateTargetedRepairResult({
    beforeSections: [kept],
    repairSections: [added],
    afterSections: [kept, added],
    lockedSections: [kept],
    mode: 'completion',
    allowCountChange: true,
    date: DATE,
    baseIssue: { public_contract_version: 'story-v2', generation_contract_version: 2 }
  }), true);
});

test('completion mode keeps issue-level story markers for story-v1 sections', () => {
  // completion 경로(mode: completion, allowCountChange: true)도 같은 합성 wrapper를 쓰므로
  // baseIssue marker 상속이 없으면 story-v1 completion 결과가 항상 차단된다.
  const existing = storyPolicySection('CameraX release', 'https://example.com/camerax');
  const added = storyPolicySection('Driver pipeline update', 'https://example.com/driver', 'camera_driver_image_pipeline');

  assert.equal(validateTargetedRepairResult({
    beforeSections: [existing],
    repairSections: [added],
    afterSections: [existing, added],
    lockedSections: [existing],
    mode: 'completion',
    allowCountChange: true,
    date: DATE,
    baseIssue: { public_contract_version: 'story-v1', generation_contract_version: 1 }
  }), true);
});

test('targeted repair rejects same-count article identity drift', () => {
  const a = policySection('CameraX release', 'https://example.com/a');
  const b = policySection('Driver pipeline update', 'https://example.com/b', 'camera_driver_image_pipeline');
  const c = policySection('Android platform update', 'https://example.com/c', 'android');
  const driftedB = policySection('Driver pipeline update', 'https://example.com/b-new', 'camera_driver_image_pipeline', {
    source_candidate_hash: 'new-driver-hash'
  });

  assert.throws(
    () => validateTargetedRepairResult({
      beforeSections: [a, b, c],
      repairSections: [driftedB],
      afterSections: [a, driftedB, c],
      lockedSections: [a, c],
      mode: 'targeted-repair',
      allowCountChange: false,
      date: DATE
    }),
    error => {
      assert.ok(error instanceof EditorSemanticValidationError);
      assert.equal(error.details.reason, 'section_identity_drift');
      return true;
    }
  );
});

test('editor retry contract uses previous valid draft as the target section count', () => {
  const locked = [
    policySection('CameraX release', 'https://example.com/a'),
    policySection('Driver pipeline update', 'https://example.com/b', 'camera_driver_image_pipeline')
  ];
  const previousValidEditor = editorWithSections([
    ...locked,
    policySection('Android platform update', 'https://example.com/c', 'android')
  ]);

  const contract = buildEditorRetryContract({
    lastKnownValidEditor: previousValidEditor,
    currentEditor: editorWithSections(locked),
    lockedSections: locked
  });

  assert.equal(contract.target_section_count, 3);
  assert.equal(contract.locked_section_count, 2);
  assert.equal(contract.replacement_required_count, 1);
});

test('retry includes four writable groups even when the previous draft contained only two sections', () => {
  const locked = policySection('Locked release', 'https://example.com/release');
  const previous = policySection('Previous draft', 'https://example.com/other');
  const contract = buildEditorRetryContract({
    lastKnownValidEditor: editorWithSections([locked, previous]),
    lockedSections: [locked],
    selectedGroupCount: 4
  });
  assert.equal(contract.target_section_count, 5);
  assert.equal(contract.replacement_required_count, 4);
  assert.throws(() => assertEditorRetryOutputContract(editorWithSections([locked, previous]), contract),
    error => error.details.reason === 'editor_retry_section_count_drift');

  const reporter = { candidates: [locked, previous, ...['held', 'blocked', 'duplicate'].map(name =>
    policySection(name, `https://example.com/${name}`))].map(item => ({
    title: item.headline, url: item.sources[0].url, final_selected: true, hasDatedEvidence: true,
    article_group_key: item.sources[0].url, url_hash: item.source_candidate_hash
  })) };
  const accounted = editorWithSections([locked, previous]);
  accounted.explicitly_demoted_groups = reporter.candidates.slice(2).map(candidate => ({
    article_group_key: candidate.article_group_key, demotion_reason: 'Awaiting editorial verification',
    reason_code: 'explicit_editor_hold'
  }));
  assert.equal(assertEditorRetryOutputContract(accounted, contract, reporter), true);
});

test('editor retry contract rejects locked-only output and section count drift', () => {
  const locked = [
    policySection('CameraX release', 'https://example.com/a'),
    policySection('Driver pipeline update', 'https://example.com/b', 'camera_driver_image_pipeline')
  ];
  const replacement = policySection('Android platform update', 'https://example.com/c', 'android');
  const contract = buildEditorRetryContract({
    lastKnownValidEditor: editorWithSections([...locked, replacement]),
    lockedSections: locked
  });

  assert.throws(
    () => assertEditorRetryOutputContract(editorWithSections(locked), contract),
    error => {
      assert.ok(error instanceof EditorSemanticValidationError);
      assert.equal(error.details.reason, 'locked_only_retry_output');
      assert.equal(error.details.target_section_count, 3);
      assert.equal(error.details.locked_section_count, 2);
      assert.equal(error.details.replacement_required_count, 1);
      return true;
    }
  );

  assert.throws(
    () => assertEditorRetryOutputContract(editorWithSections([locked[0], replacement]), contract),
    error => {
      assert.ok(error instanceof EditorSemanticValidationError);
      assert.equal(error.details.reason, 'editor_retry_section_count_drift');
      assert.equal(error.details.expectedCount, 3);
      assert.equal(error.details.actualCount, 2);
      return true;
    }
  );
});

test('targeted repair rejects reordered locked sections around a middle replacement', () => {
  const a = policySection('CameraX release', 'https://example.com/a');
  const b = policySection('Driver pipeline update', 'https://example.com/b', 'camera_driver_image_pipeline');
  const c = policySection('Android platform update', 'https://example.com/c', 'android');
  const repairedB = policySection('Repaired driver pipeline update', 'https://example.com/b-repaired', 'camera_driver_image_pipeline');

  for (const afterSections of [
    [c, repairedB, a],
    [a, c, repairedB]
  ]) {
    assert.throws(
      () => validateTargetedRepairResult({
        beforeSections: [a, b, c],
        repairSections: [repairedB],
        afterSections,
        lockedSections: [a, c],
        mode: 'targeted-repair',
        allowCountChange: false,
        date: DATE
      }),
      error => {
        assert.ok(error instanceof EditorSemanticValidationError);
        assert.equal(error.details.reason, 'locked_section_order_or_source_drift');
        return true;
      }
    );
  }
});

test('invalid repair output writes reviewable fallback without replacing last valid editor draft', t => {
  const { generationRunState } = require('../../publish/orchestrator-run-state');
  const { createProseStyleTrace } = require('../../quality/prose-style-trace');
  const originalTrace = generationRunState.proseTrace;
  t.after(() => { generationRunState.proseTrace = originalTrace; });
  generationRunState.proseTrace = createProseStyleTrace();
  const root = tempRoot();
  const newsroomDir = path.join(root, 'articles', 'content', 'newsroom', DATE);
  const sections = [
    policySection('CameraX release', 'https://example.com/camerax'),
    policySection('Driver pipeline update', 'https://example.com/driver', 'camera_driver_image_pipeline'),
    policySection('Android platform update', 'https://example.com/platform', 'android')
  ].map((item, index) => ({
    ...item,
    evidence_summary: item.confirmed_facts[0],
    claims: [{
      claim_id: `claim-${index + 1}`,
      text: item.confirmed_facts[0],
      claim_type: 'fact',
      evidence_ids: [`primary-${index + 1}`],
      source_urls: [item.sources[0].url],
      impact_level: 'app_api_or_framework_adjacent',
      overclaim_risk: 'low'
    }]
  }));
  const validEditor = editorWithSections(sections);
  const reporter = {
    candidates: sections.map((item, index) => reporterCandidate({
      title: item.headline,
      url: item.sources[0].url,
      source_candidate_hash: item.source_candidate_hash,
      final_selected: true,
      selected_for_editor: true,
      reserve_candidate: false,
      relevance_bucket: item.relevance_bucket,
      primary_evidence_ids: [`primary-${index + 1}`],
      compact_evidence: {
        primary_facts: [item.confirmed_facts[0]],
        evidence_urls: [item.sources[0].url]
      }
    }))
  };
  const factCheck = { status: 'PASS', must_fix: [], recommended_fixes: [], source_gaps: [], source_gap_count: 0 };
  const qualityReport = { status: 'NEEDS_FIX', score: 79, threshold: 85, deductions: [] };
  recordLastKnownValidEditor(validEditor, { date: DATE, reporter, factCheck, qualityReport, attempt: 1 });
  const invalidTwoSectionEditor = editorWithSections(sections.slice(0, 2));
  generationRunState.proseTrace.record(1, 'draft', invalidTwoSectionEditor);
  fs.mkdirSync(newsroomDir, { recursive: true });
  fs.writeFileSync(
    path.join(newsroomDir, 'editor-invalid-attempt-2.json'),
    `${JSON.stringify(invalidTwoSectionEditor, null, 2)}\n`,
    'utf8'
  );
  fs.writeFileSync(
    path.join(newsroomDir, 'editor-validation-error-attempt-2.json'),
    `${JSON.stringify({
      name: 'EditorSemanticValidationError',
      message: 'Editor output must contain 3-5 sections; got 2.',
      details: {
        field: 'sections',
        sectionCount: 2
      }
    }, null, 2)}\n`,
    'utf8'
  );

  writeReviewableRepairFailureArtifacts({
    date: DATE,
    newsroomDir,
    rootDir: root,
    error: new EditorSemanticValidationError('Targeted repair changed main article count outside completion/replacement mode.', {
      field: 'sections',
      reason: 'section_count_drift',
      expectedCount: 3,
      actualCount: 2,
      sectionCount: 2
    }),
    reporter,
    factCheck,
    qualityReport,
    retryHistory: [],
    shortlistReport: {
      selected_article_count: 3,
      composition_summary: {
        selected_article_count: 3,
        primary_camera_stack_topic_count: 1,
        supporting_main_article_count: 2,
        forbidden_main_article_count: 0
      }
    },
    attempt: 1,
    stage: 'editor repair attempt 1/2'
  });

  const fallbackEditor = readJson(path.join(newsroomDir, 'editor-draft.json'));
  const style = readJson(path.join(newsroomDir, 'quality-report.json')).metrics.prose_style;
  assert.equal(style.article_count, 3);
  assert.deepEqual(style.stages.map(s => [s.stage, s.articles.length]), [['draft', 2], ['fallback', 3]]);
  assert.match(fs.readFileSync(path.join(newsroomDir, 'quality-report.md'), 'utf8'), /\| 1 \| fallback \|/);
  const invalidDiagnostic = readJson(path.join(newsroomDir, 'editor-invalid-attempt-2.json'));
  const repairFailure = readJson(path.join(newsroomDir, 'repair-failure.json'));
  const status = readJson(path.join(root, '.tmp', 'newsletter-generation-status.json'));
  const canonicalStatus = readJson(path.join(newsroomDir, 'generation-status.json'));
  for (const fileName of [
    'editor-draft.json',
    'quality-report.json',
    'fact-check-report.json',
    'repair-failure.json',
    'generation-status.json'
  ]) {
    assert.equal(fs.existsSync(path.join(newsroomDir, fileName)), true, `${fileName} should exist`);
  }
  assert.equal(invalidDiagnostic.sections.length, 2);
  assert.deepEqual(fallbackEditor.sections.map(item => item.sources[0].url), sections.map(item => item.sources[0].url));
  assert.equal(fallbackEditor.sections.length, 3);
  assert.equal(repairFailure.details.sectionCount, 2);
  assert.equal(status.status, STATUS_FAILED_REPAIR_REVIEWABLE);
  assert.equal(canonicalStatus.status, status.status);
  assert.equal(canonicalStatus.publish_ready, status.publish_ready);
  assert.equal(canonicalStatus.selection_publish_ready, status.selection_publish_ready);
  assert.equal(canonicalStatus.final_publish_ready, status.final_publish_ready);
  assert.equal(canonicalStatus.publish_gate_passed, status.publish_gate_passed);
  assert.equal(canonicalStatus.composition_mode, status.composition_mode);
  assert.ok(canonicalStatus.run_context);
  assert.equal(typeof canonicalStatus.run_context.github_run_id, 'string');
  assert.equal(typeof canonicalStatus.run_context.github_sha, 'string');
  assert.equal(typeof canonicalStatus.run_context.github_ref, 'string');
  assert.equal(status.publish_ready, false);
  assert.equal(status.selection_publish_ready, false);
  assert.equal(status.final_publish_ready, false);
  assert.equal(status.publish_gate_passed, false);
  assert.equal(status.editor_review_required, true);
  assert.equal(status.composition_mode, 'NEEDS_FIX');
});

test('3-section final draft with a Primary Camera Stack article passes targeted validation', () => {
  const sections = [
    policySection('CameraX release', 'https://example.com/camerax'),
    policySection('SoC thermal update', 'https://example.com/soc', 'soc_platform_signal'),
    policySection('C++ tooling update', 'https://example.com/cpp', 'cpp_ai_tooling_fallback')
  ];

  assert.equal(validateTargetedRepairResult({
    beforeSections: sections,
    repairSections: [],
    afterSections: sections,
    lockedSections: sections,
    mode: 'targeted-repair',
    allowCountChange: false,
    date: DATE
  }), true);
});

test('supporting-only final draft passes targeted validation under one-article policy', () => {
  const sections = [
    policySection('SoC thermal update', 'https://example.com/soc-1', 'soc_platform_signal')
  ];

  assert.equal(validateTargetedRepairResult({
    beforeSections: sections,
    repairSections: [],
    afterSections: sections,
    lockedSections: sections,
    mode: 'targeted-repair',
    allowCountChange: false,
    date: DATE
  }), true);
});

// #632 Option B: structural repair(replace/demote)를 LLM 전체-재생성 대신 결정론 강등으로 처리한다.
// 아래는 그 결정론 demote가 쓰는 구성요소(순수 함수)의 단위 검증이다.

test('#632 completionRefillTargetCount clamps the pre-repair count into [min, max]', () => {
  // 정책: mainArticleCount { min: 1, max: 5 }
  assert.equal(completionRefillTargetCount(3), 3); // demote 이전 수 보존
  assert.equal(completionRefillTargetCount(5), 5);
  assert.equal(completionRefillTargetCount(7), 5); // max로 클램프
  assert.equal(completionRefillTargetCount(0), 1); // min으로 클램프
  assert.equal(completionRefillTargetCount(undefined), 1);
});

test('#632 deterministic demote keeps the complement and records dropped sections as hard-blocked groups', () => {
  const strongA = policySection('CameraX 1.6.1 release', 'https://example.com/camerax', 'direct_aosp_camera');
  const strongB = policySection('atomisp driver fix', 'https://example.com/atomisp', 'soc_platform_signal');
  const weak = policySection('Weak adjacent note', 'https://example.com/weak', 'android');
  const sections = [strongA, strongB, weak];

  // structural repair plan이 약한 1개 섹션만 가리킨다고 가정.
  const structuralPlan = [{ action: 'replace-or-demote', headline: weak.headline, sources: ['https://example.com/weak'] }];

  const dropped = sectionsMatchingRepairPlan(sections, structuralPlan);
  const kept = sectionsOutsideRepairPlan(sections, structuralPlan);

  // 강한 카메라 메인 2개는 유지, 약한 1개만 demote.
  assert.deepEqual(kept.map(s => s.headline), [strongA.headline, strongB.headline]);
  assert.deepEqual(dropped.map(s => s.headline), [weak.headline]);

  // demote된 섹션은 group-coverage 계약을 위해 hard-blocked group으로 기록되어야 한다.
  const blocked = hardBlockedGroupsForDroppedSections(dropped);
  assert.equal(blocked.length, 1);
  assert.equal(blocked[0].reason_code, 'quality_hard_blocker');
  assert.ok(blocked[0].article_group_key);
});
