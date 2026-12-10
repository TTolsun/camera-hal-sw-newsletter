'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');

const {
  buildQualityReportMarkdown
} = require('../../quality/newsletter-quality');
const {
  reportFor,
  scopedCandidate,
  section,
  validSections,
  reporterCandidatesFor
} = require('../../../shared/test/helpers/quality-builders');
const {
  seedEvidencePack,
  seedPack
} = require('../../../shared/test/helpers/quality-fixtures');

function linkedEvidenceSummary(overrides = {}) {
  return {
    schema_version: 1,
    total_count: 1,
    by_type: { github_pull_request: 1 },
    by_fetch_status: { resolved: 1 },
    impact_type_counts: {},
    warning_count: 0,
    has_resolved_evidence: true,
    has_unresolved_evidence: false,
    top_identifiers: ['PR #123'],
    ...overrides
  };
}

function impactClassification(overrides = {}) {
  return {
    impact_type: 'runtime_behavior_change',
    hal_runtime_impact: true,
    camera_pipeline_impact: true,
    recommended_article_type: 'main',
    confidence: 0.75,
    reason: 'Synthetic linked evidence impact.',
    warnings: [],
    ...overrides
  };
}

function linkedEvidenceCandidate(url, bucket = 'direct_aosp_camera', overrides = {}) {
  return scopedCandidate(url, bucket, {
    linked_evidence_summary: linkedEvidenceSummary(),
    impact_classification: impactClassification(),
    ...overrides
  });
}

function reportWithTargetSection(targetSection, targetCandidate, extraCandidates = []) {
  const sections = [
    targetSection,
    section({ headline: 'CameraX release B', url: 'https://example.com/linked-b' }),
    section({ headline: 'AOSP Camera change C', url: 'https://example.com/linked-c' }),
    section({ headline: 'Camera HAL metadata update D', url: 'https://example.com/linked-d' })
  ];
  return reportFor(sections, [
    targetCandidate,
    scopedCandidate('https://example.com/linked-b', 'direct_aosp_camera'),
    scopedCandidate('https://example.com/linked-c', 'direct_aosp_camera'),
    scopedCandidate('https://example.com/linked-d', 'direct_aosp_camera'),
    ...extraCandidates
  ]);
}

function linkedDeductions(report, category) {
  return report.deductions.filter(item => item.category === category);
}

test('strict claim validation blocks factual fields without claims', () => {
  const url = 'https://example.com/claimless';
  const report = reportFor(
    [
      section({
        headline: 'Claimless factual article',
        url,
        confirmed_facts: ['CameraX 1.6.1 release date: 2026-05-06.'],
        evidence_summary: 'Version: CameraX 1.6.1; release date: 2026-05-06; API/component: CameraX.'
      }),
      ...validSections().slice(1)
    ],
    [
      scopedCandidate(url, 'direct_aosp_camera', {
        primary_evidence_ids: ['seed-camerax-primary-01'],
        compact_evidence: {
          primary_facts: ['CameraX 1.6.1 release date: 2026-05-06.'],
          evidence_urls: [url]
        }
      }),
      ...reporterCandidatesFor(validSections()).slice(1)
    ],
    { strictClaimValidation: true }
  );

  assert.equal(report.status, 'NEEDS_FIX');
  assert.ok(report.deductions.some(item =>
    item.category === 'claim-contract' &&
    item.reason_code === 'missing_claims'
  ));
  assert.ok(report.uncovered_facts.some(item =>
    item.field === 'article_sections.verified_facts[0]' ||
    item.field === 'confirmed_facts[0]'
  ));
});

test('deterministic binding fills missing evidence_ids on otherwise source-supported fact claims', () => {
  const url = 'https://developer.android.com/jetpack/androidx/releases/camera#1.6.1';
  const article = section({
    headline: 'CameraX 1.6.1 fact claim without evidence_ids',
    url,
    confirmed_facts: ['CameraX 1.6.1 release date: 2026-05-06.'],
    evidence_summary: 'Version: CameraX 1.6.1; release date: 2026-05-06; API/component: CameraX.',
    claims: [{
      claim_id: 'claim-1',
      text: 'CameraX 1.6.1 release date: 2026-05-06.',
      claim_type: 'fact',
      evidence_ids: [],
      source_urls: [url],
      impact_level: 'app_api_or_framework_adjacent',
      overclaim_risk: 'low'
    }]
  });
  const report = reportFor(
    [article, ...validSections().slice(1)],
    [
      scopedCandidate(url, 'android', {
        primary_evidence_ids: ['seed-camerax-primary-01'],
        compact_evidence: {
          primary_facts: ['CameraX 1.6.1 release date: 2026-05-06.'],
          evidence_urls: [url]
        }
      }),
      ...reporterCandidatesFor(validSections()).slice(1)
    ],
    { strictClaimValidation: true }
  );

  assert.ok(!report.deductions.some(item => item.reason_code === 'missing_fact_evidence_ids'));
  const claim = report.claim_results.find(item => item.claim_id === 'claim-1');
  assert.equal(claim.status, 'bound');
  assert.deepEqual(claim.evidence_ids, ['seed-camerax-primary-01']);
});

test('deterministic binding leaves unsupported fact claims unbound (no false evidence binding)', () => {
  const url = 'https://developer.android.com/jetpack/androidx/releases/camera#1.6.1';
  const article = section({
    headline: 'Unsupported fabricated fact claim',
    url,
    confirmed_facts: ['CameraX 9.9.9 adds a fabricated direct HAL API on 2099-01-01.'],
    evidence_summary: 'Version: CameraX 9.9.9; release date: 2099-01-01; API/component: CameraX.',
    claims: [{
      claim_id: 'claim-fabricated',
      text: 'CameraX 9.9.9 adds a fabricated direct HAL API on 2099-01-01.',
      claim_type: 'fact',
      evidence_ids: [],
      source_urls: [url],
      impact_level: 'app_api_or_framework_adjacent',
      overclaim_risk: 'low'
    }]
  });
  const report = reportFor(
    [article, ...validSections().slice(1)],
    [
      scopedCandidate(url, 'android', {
        primary_evidence_ids: ['seed-camerax-primary-01'],
        compact_evidence: {
          primary_facts: ['CameraX 1.6.1 release date: 2026-05-06.'],
          evidence_urls: [url]
        }
      }),
      ...reporterCandidatesFor(validSections()).slice(1)
    ],
    { strictClaimValidation: true }
  );

  // The claim text (fabricated 9.9.9 / 2099) is not supported by the 1.6.1 evidence,
  // so the oracle refuses to bind: the claim stays unbound, not falsely evidence-backed.
  const claim = report.claim_results.find(item => item.claim_id === 'claim-fabricated');
  assert.notEqual(claim.status, 'bound');
  assert.deepEqual(claim.evidence_ids, []);
});

test('pack-level evidence fallback is soft and reported as derived mapping', () => {
  const url = 'https://developer.android.com/jetpack/androidx/releases/camera#1.6.1';
  const article = section({
    headline: 'CameraX 1.6.1 claim binding',
    url,
    confirmed_facts: ['CameraX 1.6.1 release date: 2026-05-06.'],
    evidence_summary: 'Version: CameraX 1.6.1; release date: 2026-05-06; API/component: CameraX.',
    claims: [{
      claim_id: 'claim-1',
      text: 'CameraX 1.6.1 release date: 2026-05-06.',
      claim_type: 'fact',
      evidence_ids: ['seed-camerax-pack'],
      source_urls: [url],
      impact_level: 'app_api_or_framework_adjacent',
      overclaim_risk: 'low'
    }]
  });
  const report = reportFor(
    [article, ...validSections().slice(1)],
    [
      scopedCandidate(url, 'android', {
        evidence_pack_ids: ['seed-camerax-pack'],
        primary_evidence_ids: ['seed-camerax-primary-01'],
        compact_evidence: {
          primary_facts: ['CameraX 1.6.1 release date: 2026-05-06.'],
          evidence_urls: [url],
          do_not_claim: ['Do not claim direct Camera HAL API changes.']
        }
      }),
      ...reporterCandidatesFor(validSections()).slice(1)
    ],
    { strictClaimValidation: true }
  );

  assert.ok(report.claim_results.some(item => item.derived_evidence_mapping === true));
  assert.equal(report.metrics.derived_evidence_mapping_count >= 1, true);
  assert.ok(report.deductions.some(item =>
    item.reason_code === 'derived_evidence_mapping' &&
    item.blocking === false
  ));
});

test('claim results expose stable status and markdown diagnostics', () => {
  const url = 'https://developer.android.com/jetpack/androidx/releases/camera#1.6.1';
  const article = section({
    headline: 'CameraX 1.6.1 claim status article',
    url,
    confirmed_facts: ['CameraX 1.6.1 release date: 2026-05-06.'],
    evidence_summary: 'Version: CameraX 1.6.1; release date: 2026-05-06; API/component: CameraX.',
    claims: [{
      claim_id: 'claim-1',
      text: 'CameraX 1.6.1 release date: 2026-05-06.',
      claim_type: 'fact',
      evidence_ids: ['seed-camerax-primary-01'],
      source_urls: [url],
      impact_level: 'app_api_or_framework_adjacent',
      overclaim_risk: 'low'
    }]
  });
  const report = reportFor(
    [article, ...validSections().slice(1)],
    [
      scopedCandidate(url, 'android', {
        primary_evidence_ids: ['seed-camerax-primary-01'],
        compact_evidence: {
          primary_facts: ['CameraX 1.6.1 release date: 2026-05-06.'],
          evidence_urls: [url]
        }
      }),
      ...reporterCandidatesFor(validSections()).slice(1)
    ],
    { strictClaimValidation: true }
  );
  const claim = report.claim_results.find(item => item.claim_id === 'claim-1');
  assert.equal(claim.status, 'bound');
  assert.equal(claim.article_headline, 'CameraX 1.6.1 claim status article');
  assert.deepEqual(claim.invalid_evidence_ids, []);
  assert.deepEqual(claim.blocked_evidence_ids, []);

  const markdown = buildQualityReportMarkdown(report);
  assert.match(markdown, /\| Article \| Claim \| Type \| Status \| Impact \| Risk \| Reason codes \| Evidence \| Source \|/);
  assert.match(markdown, /CameraX 1\.6\.1 claim status article/);
  assert.match(markdown, /\| fact \| bound \| app_api_or_framework_adjacent \| low \|/);
});

test('seed evidence pack unmatched and title fallback diagnostics are soft and explicit', () => {
  const url = 'https://developer.android.com/jetpack/androidx/releases/camera#1.6.1';
  const unmatchedArticle = section({
    headline: 'Seed pack unmatched article',
    url,
    confirmed_facts: ['CameraX 1.6.1 release date: 2026-05-06.'],
    evidence_summary: 'Version: CameraX 1.6.1; release date: 2026-05-06; API/component: CameraX.',
    claims: [{
      claim_id: 'claim-unmatched',
      text: 'CameraX 1.6.1 release date: 2026-05-06.',
      claim_type: 'fact',
      evidence_ids: ['seed-camerax-primary-01'],
      source_urls: [url],
      impact_level: 'app_api_or_framework_adjacent',
      overclaim_risk: 'low'
    }]
  });
  const fallbackCandidateUrl = 'https://example.com/title-fallback-candidate';
  const fallbackEvidenceUrl = 'https://example.com/title-fallback#1.0';
  const fallbackArticle = section({
    headline: 'Title fallback seed article',
    url: fallbackCandidateUrl,
    confirmed_facts: ['CameraX fallback release date: 2026-05-06.'],
    evidence_summary: 'Version: CameraX fallback; release date: 2026-05-06; API/component: CameraX.',
    claims: [{
      claim_id: 'claim-fallback',
      text: 'CameraX fallback release date: 2026-05-06.',
      claim_type: 'fact',
      evidence_ids: ['seed-fallback-primary-01'],
      source_urls: [fallbackEvidenceUrl],
      impact_level: 'app_api_or_framework_adjacent',
      overclaim_risk: 'low'
    }]
  });
  const report = reportFor(
    [unmatchedArticle, fallbackArticle, ...validSections().slice(2)],
    [
      scopedCandidate(url, 'android', {
        evidence_pack_ids: ['missing-pack'],
        primary_evidence_ids: ['seed-camerax-primary-01'],
        compact_evidence: {
          primary_facts: ['CameraX 1.6.1 release date: 2026-05-06.'],
          evidence_urls: [url]
        }
      }),
      scopedCandidate(fallbackCandidateUrl, 'android', {
        title: 'Title fallback seed article',
        source_id: 'fallback-source',
        evidence_pack_ids: [],
        seed_ids: [],
        primary_evidence_ids: [],
        compact_evidence: {
          evidence_urls: [fallbackCandidateUrl]
        }
      }),
      ...reporterCandidatesFor(validSections()).slice(2)
    ],
    {
      strictClaimValidation: true,
      seedEvidencePack: seedEvidencePack([
        seedPack({
          packId: 'fallback-pack',
          seedId: 'fallback-seed',
          sourceId: 'fallback-source',
          url: fallbackEvidenceUrl,
          evidenceId: 'seed-fallback-primary-01',
          title: 'Title fallback seed article',
          fact: 'CameraX fallback release date: 2026-05-06.'
        })
      ])
    }
  );

  assert.ok(report.deductions.some(item =>
    item.reason_code === 'seed_evidence_pack_unmatched' &&
    item.blocking === false
  ));
  assert.ok(report.deductions.some(item =>
    item.reason_code === 'seed_evidence_pack_title_fallback_rejected' &&
    item.blocking === false
  ));
  const fallbackClaim = report.claim_results.find(item => item.claim_id === 'claim-fallback');
  assert.equal(fallbackClaim.status, 'needs_fix');
  assert.ok(fallbackClaim.invalid_evidence_ids.includes('seed-fallback-primary-01'));
  assert.match(buildQualityReportMarkdown(report), /seed_evidence_pack_title_fallback_rejected/);
  assert.equal(report.uncovered_facts.every(item => item.article_headline), true);
});

test('claim results separate source mismatched evidence ids from invalid evidence ids', () => {
  const url = 'https://developer.android.com/jetpack/androidx/releases/camera#1.6.1';
  const article = section({
    headline: 'CameraX mismatched source claim',
    url,
    confirmed_facts: ['CameraX 1.6.1 release date: 2026-05-06.'],
    evidence_summary: 'Version: CameraX 1.6.1; release date: 2026-05-06; API/component: CameraX.',
    claims: [{
      claim_id: 'claim-source-mismatch',
      text: 'CameraX 1.6.1 release date: 2026-05-06.',
      claim_type: 'fact',
      evidence_ids: ['seed-camerax-primary-01'],
      source_urls: ['https://example.com/wrong-source#1.6.1'],
      impact_level: 'app_api_or_framework_adjacent',
      overclaim_risk: 'low'
    }]
  });
  const report = reportFor(
    [article, ...validSections().slice(1)],
    [
      scopedCandidate(url, 'android', {
        primary_evidence_ids: ['seed-camerax-primary-01'],
        compact_evidence: {
          primary_facts: ['CameraX 1.6.1 release date: 2026-05-06.'],
          evidence_urls: [url]
        }
      }),
      ...reporterCandidatesFor(validSections()).slice(1)
    ],
    { strictClaimValidation: true }
  );

  const claim = report.claim_results.find(item => item.claim_id === 'claim-source-mismatch');
  assert.deepEqual(claim.invalid_evidence_ids, []);
  assert.deepEqual(claim.source_mismatched_evidence_ids, ['seed-camerax-primary-01']);
  assert.ok(report.deductions.some(item => item.reason_code === 'source_url_fragment_mismatch'));
});

test('claim-level direct HAL overclaim is reported once by dedupe key', () => {
  const url = 'https://developer.android.com/jetpack/androidx/releases/camera#1.6.1';
  const article = section({
    headline: 'CameraX direct HAL overclaim claim',
    url,
    article_sections: {
      verified_facts: ['CameraX 1.6.1 release date: 2026-05-06.'],
      background_context: 'CameraX sits above camera2.',
      hal_driver_impact: 'CameraX 1.6.1 changes direct Camera HAL API behavior.',
      action_items: [
        'Within 2 weeks, assign a camera owner to compare Camera ITS logs.',
        'Measure preview latency on a representative device.'
      ],
      team_share_points: 'Do not overstate direct HAL impact.'
    },
    claims: [{
      claim_id: 'claim-1',
      text: 'CameraX 1.6.1 changes direct Camera HAL API behavior.',
      claim_type: 'fact',
      evidence_ids: ['seed-camerax-primary-01'],
      source_urls: [url],
      impact_level: 'direct_hal_contract',
      overclaim_risk: 'high'
    }]
  });
  const report = reportFor(
    [article, ...validSections().slice(1)],
    [
      scopedCandidate(url, 'android', {
        primary_evidence_ids: ['seed-camerax-primary-01'],
        compact_evidence: {
          primary_facts: ['CameraX 1.6.1 release date: 2026-05-06.'],
          evidence_urls: [url],
          do_not_claim: ['Do not claim direct Camera HAL API changes.']
        }
      }),
      ...reporterCandidatesFor(validSections()).slice(1)
    ],
    { strictClaimValidation: true }
  );

  const overclaimDeductions = report.deductions.filter(item =>
    item.category === 'claim-overclaim' &&
    item.dedupe_key === '1:claim-1:direct_hal_claim_without_direct_evidence'
  );
  assert.equal(overclaimDeductions.length, 1);
  assert.equal(report.claim_validation_summary.overclaim_risk, 'high');
});

test('claim validation allows cautious CameraX risk_note without direct HAL overclaim', () => {
  const url = 'https://developer.android.com/jetpack/androidx/releases/camera#1.6.1';
  const article = section({
    headline: 'CameraX cautious indirect HAL risk note',
    url,
    what_changed: 'CameraX 1.6.1 was released on 2026-05-06 as an AndroidX camera library update.',
    camera_hal_checks: ['Run CameraX preview and capture regression checks for stream and buffer behavior.'],
    action_items: ['Schedule CameraX regression checks before any HAL runtime claim is made.'],
    confirmed_facts: ['CameraX 1.6.1 release date: 2026-05-06.'],
    evidence_summary: 'CameraX 1.6.1 release date: 2026-05-06.',
    specificity_checks: ['Version: CameraX 1.6.1', 'Release date: 2026-05-06'],
    source_verification_notes: ['Official AndroidX CameraX release-note evidence.'],
    article_sections: {
      verified_facts: ['CameraX 1.6.1 release date: 2026-05-06.'],
      background_context: 'CameraX sits above camera2 and is framework-adjacent evidence.',
      hal_driver_impact: 'Treat this as an app-facing CameraX signal and validate stream and buffer behavior through regression checks before claiming HAL runtime impact.',
      action_items: ['Schedule CameraX regression checks before any HAL runtime claim is made.'],
      team_share_points: 'Use CameraX 1.6.1 as a cautious framework-adjacent signal.'
    },
    claims: [
      {
        claim_id: 'claim-1',
        text: 'CameraX 1.6.1 release date: 2026-05-06.',
        claim_type: 'fact',
        evidence_ids: ['seed-camerax-primary-01'],
        source_urls: [url],
        impact_level: 'app_api_or_framework_adjacent',
        overclaim_risk: 'low'
      },
      {
        claim_id: 'claim-2',
        text: 'Linked evidence fetch failed, so HAL stream buffer regression risk is not confirmed; run CameraX regression checks before treating it as HAL runtime impact.',
        claim_type: 'risk_note',
        evidence_ids: ['linked-failed-1'],
        source_urls: [url],
        impact_level: 'app_api_or_framework_adjacent',
        overclaim_risk: 'low'
      }
    ]
  });
  const report = reportFor(
    [article, ...validSections().slice(1)],
    [
      scopedCandidate(url, 'android', {
        title: 'CameraX Release Notes - CameraX 1.6.1',
        published_date: '2026-05-06',
        version_or_release: 'CameraX 1.6.1',
        api_or_component: 'CameraX',
        primary_evidence_ids: ['seed-camerax-primary-01'],
        failed_linked_evidence_ids: ['linked-failed-1'],
        failed_linked_evidence_urls: [url],
        compact_evidence: {
          primary_facts: ['CameraX 1.6.1 release date: 2026-05-06.'],
          evidence_urls: [url],
          do_not_claim: ['Do not claim direct Camera HAL API changes.']
        },
        source_extraction: {
          adapter_id: 'android-developers-jetpack-release',
          source_type: 'release_note',
          source: {
            name: 'CameraX Release Notes',
            url: 'https://developer.android.com/jetpack/androidx/releases/camera'
          },
          release: {
            version: '1.6.1',
            date: '2026-05-06',
            component: 'CameraX',
            sections: [{
              heading: 'CameraX 1.6.1',
              items: [{
                text: 'CameraX 1.6.1 release date: 2026-05-06.',
                url
              }]
            }]
          },
          extraction_quality: {
            has_concrete_behavior_change: true,
            used_fallback: false,
            raw_table_used_as_body: false,
            main_article_allowed: true,
            warnings: []
          }
        },
        extraction_quality: {
          has_concrete_behavior_change: true,
          used_fallback: false,
          raw_table_used_as_body: false,
          main_article_allowed: true,
          warnings: []
        },
        derived_editorial_hints: {
          relevance_bucket_hint: 'direct_aosp_camera',
          hal_boundary: 'framework_adjacent_not_direct_hal_contract',
          validation_targets: ['stream buffer regression validation'],
          device_specific_notes: [],
          do_not_claim: ['Do not claim direct Camera HAL API changes.'],
          main_article_allowed_hint: true,
          warnings: []
        }
      }),
      ...reporterCandidatesFor(validSections()).slice(1)
    ]
  );

  assert.equal(report.status, 'PASS');
  assert.ok(report.deductions.every(item => item.reason_code !== 'direct_hal_claim_without_direct_evidence'));
  assert.ok(report.claim_results.some(item =>
    item.claim_id === 'claim-2' &&
    item.issues.some(issue => issue.reason_code === 'blocked_or_failed_evidence_id' && issue.blocking === false)
  ));
});

test('linked evidence overclaim detection uses only the bound source candidate', () => {
  const target = section({
    headline: 'CameraX runtime overclaim from unrelated diagnostics',
    url: 'https://example.com/bound-clean',
    what_changed: 'CameraX request/result metadata behavior changed for HAL runtime validation on 2026-05-01.'
  });
  const report = reportWithTargetSection(
    target,
    scopedCandidate('https://example.com/bound-clean', 'direct_aosp_camera'),
    [
      linkedEvidenceCandidate('https://example.com/unrelated-linked', 'direct_aosp_camera', {
        linked_evidence_summary: linkedEvidenceSummary({ by_fetch_status: { skipped: 1 }, has_unresolved_evidence: true }),
        impact_classification: impactClassification({
          impact_type: 'build_dependency_fix',
          hal_runtime_impact: false,
          camera_pipeline_impact: false,
          recommended_article_type: 'watch'
        })
      })
    ]
  );

  assert.equal(linkedDeductions(report, 'linked-evidence-overclaim').length, 0);
  assert.equal(linkedDeductions(report, 'linked-evidence-limitation').length, 0);
});

test('linked evidence overclaim detection does not infer diagnostics when source binding is missing', () => {
  const target = section({
    headline: 'Unbound linked evidence overclaim',
    url: 'https://example.com/unbound-linked-overclaim',
    what_changed: 'GitHub linked evidence confirmed the Camera HAL request metadata fix on 2026-05-01.'
  });
  const report = reportFor([
    target,
    section({ headline: 'CameraX release B', url: 'https://example.com/unbound-b' }),
    section({ headline: 'AOSP Camera change C', url: 'https://example.com/unbound-c' }),
    section({ headline: 'Camera HAL metadata update D', url: 'https://example.com/unbound-d' })
  ], [
    scopedCandidate('https://example.com/unbound-b', 'direct_aosp_camera'),
    scopedCandidate('https://example.com/unbound-c', 'direct_aosp_camera'),
    scopedCandidate('https://example.com/unbound-d', 'direct_aosp_camera'),
    linkedEvidenceCandidate('https://example.com/unrelated-overclaim')
  ]);

  assert.ok(report.deductions.some(item =>
    item.category === 'source-integrity' &&
    item.reason.includes('does not bind')
  ));
  assert.equal(linkedDeductions(report, 'linked-evidence-overclaim').length, 0);
});

test('resolved linked evidence does not bypass source date and source gap contracts', () => {
  const target = section({
    headline: 'Linked evidence cannot repair source gap',
    url: 'https://example.com/linked-source-gap'
  });
  const report = reportWithTargetSection(
    target,
    linkedEvidenceCandidate('https://example.com/linked-source-gap', 'direct_aosp_camera', {
      hasDatedEvidence: false,
      source_gap_risk: true
    })
  );

  assert.equal(report.status, 'NEEDS_FIX');
  assert.ok(report.deductions.some(item => item.reason.includes('missing dated evidence')));
  assert.ok(report.deductions.some(item => item.reason.includes('source_gap_risk=true')));
});

test('linked evidence overclaim blocking deductions cover conservative impact classes', () => {
  const cases = [
    {
      title: 'Build dependency framed as runtime',
      url: 'https://example.com/linked-build',
      section: {
        what_changed: 'CameraX dependency update changed request/result metadata behavior in HAL runtime on 2026-05-01.'
      },
      impact: {
        impact_type: 'build_dependency_fix',
        hal_runtime_impact: false,
        camera_pipeline_impact: false,
        recommended_article_type: 'watch'
      }
    },
    {
      title: 'Test only framed as product runtime',
      url: 'https://example.com/linked-test',
      section: {
        what_changed: 'CameraX test update fixed product runtime behavior for stream buffers on 2026-05-01.'
      },
      impact: {
        impact_type: 'test_only_change',
        hal_runtime_impact: false,
        camera_pipeline_impact: false,
        recommended_article_type: 'watch'
      }
    },
    {
      title: 'Docs framed as implementation',
      url: 'https://example.com/linked-docs',
      section: {
        what_changed: 'CameraX docs update changed implementation behavior for ImageCapture Surface handling on 2026-05-01.'
      },
      impact: {
        impact_type: 'documentation_only',
        hal_runtime_impact: false,
        camera_pipeline_impact: false,
        recommended_article_type: 'watch'
      }
    },
    {
      title: 'Watch evidence promoted to main',
      url: 'https://example.com/linked-watch',
      section: {
        what_changed: 'CameraX watch item is presented as a main implementation update for HAL teams on 2026-05-01.',
        evidence_summary: 'Version: CameraX watch item; release date: 2026-05-01; API/component: CameraX; behavior change: watch signal.'
      },
      impact: {
        impact_type: 'generic_tooling_change',
        hal_runtime_impact: false,
        camera_pipeline_impact: false,
        recommended_article_type: 'watch'
      }
    },
    {
      title: 'Unresolved evidence described as confirmed',
      url: 'https://example.com/linked-unresolved',
      section: {
        what_changed: 'GitHub linked evidence confirmed the Camera HAL request metadata fix on 2026-05-01.'
      },
      summary: {
        by_fetch_status: { skipped: 1 },
        has_resolved_evidence: false,
        has_unresolved_evidence: true
      },
      impact: {
        impact_type: 'runtime_behavior_change',
        hal_runtime_impact: true,
        camera_pipeline_impact: true,
        recommended_article_type: 'main'
      }
    }
  ];

  for (const item of cases) {
    const target = section({
      headline: item.title,
      url: item.url,
      ...item.section
    });
    const report = reportWithTargetSection(
      target,
      linkedEvidenceCandidate(item.url, 'direct_aosp_camera', {
        linked_evidence_summary: linkedEvidenceSummary(item.summary || {}),
        impact_classification: impactClassification(item.impact)
      })
    );
    assert.ok(linkedDeductions(report, 'linked-evidence-overclaim').some(deduction => deduction.blocking === true), item.title);
  }
});

test('linked evidence absent or unresolved without inference does not create overclaim deduction', () => {
  const absent = reportWithTargetSection(
    section({ headline: 'No linked evidence candidate', url: 'https://example.com/no-linked' }),
    scopedCandidate('https://example.com/no-linked', 'direct_aosp_camera')
  );
  assert.equal(linkedDeductions(absent, 'linked-evidence-overclaim').length, 0);

  const unresolved = reportWithTargetSection(
    section({
      headline: 'Unresolved linked evidence disclosed as limited',
      url: 'https://example.com/unresolved-limited',
      what_changed: 'CameraX source note was reviewed on 2026-05-01.',
      evidence_summary: 'Version: CameraX source note; release date: 2026-05-01; API/component: CameraX; behavior change: not claimed.',
      action_items: ['Within 2 weeks, record the source review status.'],
      source_verification_notes: ['Official source checked; linked evidence is unresolved diagnostic context only.'],
      article_sections: {
        verified_facts: ['CameraX source note was reviewed on 2026-05-01.'],
        background_context: 'This item is kept as source review context.',
        hal_driver_impact: 'Use this as limited triage context only.',
        action_items: ['Within 2 weeks, record the source review status.'],
        team_share_points: 'Keep the item as limited source review context.'
      }
    }),
    linkedEvidenceCandidate('https://example.com/unresolved-limited', 'direct_aosp_camera', {
      linked_evidence_summary: linkedEvidenceSummary({
        by_fetch_status: { skipped: 1 },
        has_resolved_evidence: false,
        has_unresolved_evidence: true
      }),
      impact_classification: impactClassification({
        impact_type: 'unknown',
        hal_runtime_impact: false,
        camera_pipeline_impact: false,
        recommended_article_type: 'unknown'
      })
    })
  );
  assert.equal(linkedDeductions(unresolved, 'linked-evidence-overclaim').length, 0);
  assert.equal(linkedDeductions(unresolved, 'linked-evidence-limitation').length, 0);
});

test('primary source confirmation is scoped to a fully read URL and evidence id, not unresolved links', () => {
  const url = 'https://example.com/patch';
  const document = { url, evidence_id: 'source-body:primary', text: 'Patch adds a conditional mute.', truncated: false };
  const candidate = linkedEvidenceCandidate(url, 'direct_aosp_camera', {
    article_source_reading: { status: 'read', documents: [document] },
    linked_evidence_summary: linkedEvidenceSummary({ by_fetch_status: { unsupported: 1 }, has_unresolved_evidence: true }),
    impact_classification: impactClassification({ impact_type: 'unknown', recommended_article_type: 'unknown' })
  });
  const note = `Primary source Gerrit verified: ${url} source-body:primary`;
  const article = section({ url, source_verification_notes: [note] });
  assert.equal(linkedDeductions(reportWithTargetSection(article, candidate), 'linked-evidence-overclaim').length, 0);
  const idBoundNote = { ...article, source_verification_notes: ['Verified from Gerrit patch (source-body:primary).'] };
  assert.equal(linkedDeductions(reportWithTargetSection(idBoundNote, candidate), 'linked-evidence-overclaim').length, 0);
  const splitNotes = [`Source URL: ${url}`, 'Evidence ID: source-body:primary',
    'Verified patch details and commit message in Gerrit.'];
  const splitArticle = { ...article, source_verification_notes: splitNotes };
  const parts = [1, 2].map(part => ({ ...document, revision: 'same-primary-revision', part, parts: 2,
    evidence_id: 'source-body:part' + part }));
  const multipartNotes = splitNotes.flatMap(line => line.startsWith('Evidence ID:')
    ? parts.map(doc => 'Evidence ID: ' + doc.evidence_id) : [line]);
  const multipartBlockers = (docs, notes) => linkedDeductions(reportWithTargetSection(
    { ...article, source_verification_notes: notes },
    { ...candidate, article_source_reading: { status: 'read', documents: docs } }
  ), 'linked-evidence-overclaim');
  assert.equal(multipartBlockers(parts, multipartNotes).length, 0);
  for (const docs of [
    parts.slice(0, 1), [parts[0], { ...parts[1], part: 1 }],
    [parts[0], { ...parts[1], revision: 'other-revision' }],
    [parts[0], { ...parts[1], truncated: true }], [parts[0], { ...parts[1], url: url + '/other' }]
  ]) assert.ok(multipartBlockers(docs, multipartNotes).some(finding => finding.blocking));
  assert.ok(multipartBlockers(parts, [...multipartNotes, 'Gerrit linked evidence verified']).some(finding => finding.blocking));
  assert.equal(linkedDeductions(reportWithTargetSection(splitArticle, candidate), 'linked-evidence-overclaim').length, 0);
  for (const badNotes of [
    splitNotes.slice(1), splitNotes.filter(note => !note.startsWith('Evidence ID:')),
    splitNotes.map(note => note.replace(url, 'https://example.com/other')),
    splitNotes.map(note => note.replace('source-body:primary', 'source-body:missing')),
    [...splitNotes, 'Source URL: https://example.com/other'],
    [...splitNotes, 'Evidence ID: source-body:another'],
    [...splitNotes, 'Gerrit linked evidence verified'],
    [...splitNotes, 'All Gerrit patch details verified']
  ]) {
    assert.ok(linkedDeductions(reportWithTargetSection({ ...article, source_verification_notes: badNotes }, candidate),
      'linked-evidence-overclaim').some(item => item.blocking), JSON.stringify(badNotes));
  }
  for (const badNote of [
    'Gerrit verified', note.replace('source-body:primary', 'source-body:missing'),
    note.replace(url, 'https://example.com/other'), `${note}; all linked evidence verified`,
    `${note} source-body:another`
  ]) {
    const report = reportWithTargetSection({ ...article, source_verification_notes: [badNote] }, candidate);
    assert.ok(linkedDeductions(report, 'linked-evidence-overclaim').some(item => item.blocking));
  }
  for (const reading of [{ status: 'failed', documents: [document] },
    { status: 'read', documents: [{ ...document, truncated: true }] }]) {
    const report = reportWithTargetSection(article, { ...candidate, article_source_reading: reading });
    assert.ok(linkedDeductions(report, 'linked-evidence-overclaim').some(item => item.blocking));
    assert.ok(linkedDeductions(reportWithTargetSection(splitArticle, { ...candidate, article_source_reading: reading }),
      'linked-evidence-overclaim').some(item => item.blocking));
  }
  const prose = { ...article, what_changed: 'Gerrit linked evidence confirmed the implementation.' };
  assert.ok(linkedDeductions(reportWithTargetSection(prose, candidate), 'linked-evidence-overclaim').some(item => item.blocking));
});

test('fetched primary Gerrit merge metadata never confirms unresolved linked evidence', () => {
  const url = 'https://android-review.googlesource.com/c/platform/example/+/123';
  const metadata = { change_number: 123, project: 'platform/example', branch: 'main',
    status: 'MERGED', submitted: '2026-01-02 12:00:00.000000000' };
  const document = { url, evidence_id: 'source-body:primary', truncated: false,
    text: `Official Gerrit metadata (UTC timestamps):\n${JSON.stringify(metadata, null, 2)}\n\nComplete revision patch (commit message and diff):\nSynthetic patch` };
  const candidate = linkedEvidenceCandidate(url, 'direct_aosp_camera', {
    article_source_reading: { status: 'read', documents: [document] },
    linked_evidence_summary: linkedEvidenceSummary({ by_fetch_status: { unsupported: 1 }, has_unresolved_evidence: true }),
    impact_classification: impactClassification({ impact_type: 'unknown', recommended_article_type: 'unknown' })
  });
  const claim = 'Gerrit change 123이 2026-01-02 main 브랜치에 MERGED 상태입니다.';
  const summary = 'Gerrit change 123 (platform/example, status=MERGED)';
  const article = section({ url, what_changed: claim, evidence_summary: summary });
  const blocked = (a, c = candidate) => linkedDeductions(reportWithTargetSection(a, c), 'linked-evidence-overclaim').some(d => d.blocking);
  assert.equal(blocked(article), false);
  const finalMerge = 'Gerrit Change 123로 최종 병합(MERGED)됨.';
  assert.equal(blocked({ ...article, what_changed: finalMerge }), false);
  assert.equal(blocked({ ...article, what_changed: finalMerge.replace('123', '456') }), true);
  const revision = 'a'.repeat(40);
  const exact = { ...document, revision, text: document.text.replace(JSON.stringify(metadata, null, 2),
    JSON.stringify({ ...metadata, revision }, null, 2)) };
  const note = 'Primary source: Gerrit change 123 메타데이터 및 diff 확인 (status=MERGED, submitted 2026-01-02). 배포 라이브러리 및 제품 반영은 미확인.';
  const checkNote = (value, doc = exact) => blocked({ ...article, source_verification_notes: [value] },
    { ...candidate, article_source_reading: { status: 'read', documents: [doc] } });
  assert.equal(checkNote(note), false);
  assert.equal(checkNote(note, { ...exact, revision: 'b'.repeat(40) }), true);
  assert.equal(checkNote(note, { ...exact, diff_omitted: true }), true);
  for (const bad of [note.replace('123', '321'), note.replace('01-02', '01-03'), note + ' Bug 42 confirmed.',
    note.replace('미확인', '확인')]) assert.equal(checkNote(bad), true);
  // diff를 생략한 큰 패치 문서도 같은 공식 메타데이터를 담으므로 1차 변경 상태로 인정한다.
  const diffOmitted = { ...document, diff_omitted: true,
    text: document.text.replace('Complete revision patch (commit message and diff):', 'Revision commit message (diff omitted):') };
  assert.equal(blocked(article, { ...candidate, article_source_reading: { status: 'read', documents: [diffOmitted] } }), false);
  const expandedClaim = 'Gerrit change 123이 2026-01-02에 platform/example main 브랜치에 status=MERGED로 병합됨';
  const koreanClaim = 'Gerrit 변경 123은 2026-01-02에 platform/example의 main 브랜치에 병합(MERGED)되었습니다.';
  assert.equal(blocked({ ...article, confirmed_facts: [koreanClaim] }), false);
  for (const invalid of [koreanClaim.replace('123', '456'), koreanClaim.replace('main', 'release'),
    koreanClaim.replace('platform/example', 'platform/other'), koreanClaim + ' Linked evidence verified.']) {
    assert.equal(blocked({ ...article, confirmed_facts: [invalid] }), true, invalid);
  }
  assert.equal(blocked({ ...article, confirmed_facts: [expandedClaim] }), false);
  // 필드 경계는 문장 경계다. 마침표 없이 끝난 상태 구절 다음 필드의 linked evidence 한계 노트가
  // 그 구절을 차단하게 만들지 않는다.
  assert.equal(blocked({ ...article, confirmed_facts: [], specificity_checks: [],
    source_verification_notes: ['Linked evidence b/42 was not fetched (unsupported).'] }), false);
  // 반대로 문장부호 없이 끝난 앞 필드(제목·라벨)는 뒤 내용을 이끄므로 그 주어를 같은 문장으로 본다.
  assert.equal(blocked({ ...article, headline: 'GitHub issue #7 회귀 해결', what_changed: 'Gerrit change 123 main 브랜치에 MERGED.' }), true);
  assert.equal(blocked({ ...article, confirmed_facts: ['Linked evidence b/42 상태:', 'Gerrit change 123 MERGED'] }), true);
  assert.equal(blocked({ ...article, headline: 'GitHub 정리 노트.', what_changed: 'Gerrit change 123 main 브랜치에 MERGED.' }), false);
  // 같은 사실을 대소문자·조사·어순만 바꿔 적어도 1차 변경의 상태로 인정한다(2026-10-26 실측 문구).
  const reworded = 'Gerrit Change 123은 2026-01-02 main 브랜치에 병합(MERGED)되었습니다.';
  for (const variant of [reworded, 'Gerrit change 123 (main, status=MERGED)', 'Gerrit 커밋 123(status: MERGED)',
    'Gerrit 변경 123이 platform/example의 main 브랜치에 MERGED 상태입니다.']) {
    assert.equal(blocked({ ...article, confirmed_facts: [variant] }), false, variant);
  }
  for (const invalid of [reworded.replace('123', '1234'), reworded.replace('01-02', '01-03'),
    reworded.replace('main', 'release'), reworded.replace('main 브랜치에', 'main 브랜치에 b/42 버그와 함께'),
    reworded.replace('2026-01-02', '2026-01-03'), // KST로 환산한 날짜는 메타데이터(UTC)와 달라 차단된다.
    `${reworded} Linked evidence verified.`,
    // 앞에 linked evidence 주어가 오면 MERGED는 그 주어에 대한 주장일 수 있어 지우지 않는다.
    'GitHub issue #7 is closed by Gerrit change 123 main 브랜치에 MERGED.',
    'Gerrit 커밋 124(status: MERGED)', 'Linked evidence b/42 — Gerrit 커밋 123(status: MERGED).',
    'Linked evidence b/42 — Gerrit change 123 MERGED.', 'CVE-2026-0001 patch: Gerrit change 123 MERGED.',
    // 주어와 구절 사이의 버전 번호·URL 마침표는 문장 경계가 아니다.
    'GitHub issue #7 (v1.2 regression) is closed by Gerrit change 123 MERGED.',
    'See https://github.com/x/y.git issue: Gerrit change 123 MERGED.',
    // 주어가 같은 문장에서 MERGED 뒤에 와도 지우지 않는다.
    'Gerrit change 123 MERGED, GitHub issue #7도 함께 닫힘.', 'Gerrit change 123 MERGED — linked evidence b/42 해결.',
    'Gerrit change 123 MERGED로 CVE-2026-0001 패치 반영.']) {
    assert.equal(blocked({ ...article, confirmed_facts: [invalid] }), true, invalid);
  }
  // 2026-11-16 실측: 제출 시각(UTC)을 넣은 문장도 메타데이터와 일치하면 1차 변경의 상태다.
  const timed = 'Gerrit change 123은 2026-01-02 12:00:00 UTC에 main 브랜치에 MERGED 상태입니다.';
  for (const variant of [timed, 'Gerrit change 123(2026-01-02 MERGED)', 'Gerrit change 123 (2026-01-02 MERGED)',
    'main 브랜치의 Gerrit change 123은 12:00 UTC(2026-01-02)에 MERGED되었습니다.',
    'Gerrit change 123, platform/example, 2026-01-02 12:00:00.000000000 UTC MERGED',
    // 구간 밖에 기술 식별자가 길게 이어져도 구간만 판정한다(2026-11-16 실측 형태).
    'AndroidX Gerrit change 123(2026-01-02 MERGED, branch main)을 통해 Samsung Galaxy A54 5G(a54x, SM-A546*)에서 native HAL SIGSEGV를 피하기 위해 DisableAbortCapturesOnStopQuirk 대상에 추가했습니다.']) {
    assert.equal(blocked({ ...article, confirmed_facts: [variant] }), false, variant);
  }
  for (const invalid of [timed.replace('12:00:00', '12:00:01'), timed.replace('12:00:00', '21:00:00'),
    timed.replace('01-02 12:00:00', '01-02 21:00:00 KST'), timed.replace('12:00:00 UTC', '12:00:00 UTC and verified'),
    timed.replace('MERGED 상태', 'MERGED verified 상태'), timed.replace('2026-01-02', '2026-01-02 (Gerrit change 456)'),
    timed.replace('main 브랜치에', 'main 브랜치에 release'), timed.replace('12:00:00', '12:00:00 b/42'),
    timed.replace('123', '1234'),
    // 구간 안의 한국어도 조사·브랜치·병합·상태 말고는 허용하지 않는다(영어만 보는 차단 정규식 보완).
    'Gerrit change 123은 연결된 버그를 해결하고 MERGED', 'Gerrit 변경 123이 b/42 수정 확인 후 MERGED',
    // 한자·가나·전각 영문·이모지는 낱말 검사를 비켜 가므로 구간 문자 목록으로 막는다.
    'Gerrit change 123 解決 MERGED.', 'Gerrit change 123은 リンク先 修正済み MERGED.',
    'Gerrit change 123 ｆｉｘｅｄ MERGED.', 'Gerrit change 123 ✅ MERGED.']) {
    assert.equal(blocked({ ...article, confirmed_facts: [invalid] }), true, invalid);
  }
  // 소수 초는 metadata 시각의 앞부분과 정확히 같을 때만 허용한다.
  assert.equal(blocked({ ...article, confirmed_facts: [timed.replace('12:00:00', '12:00:00.000')] }), false);
  // 불일치 소수('12:00:00.5')는 isGerritMergedSpan이 거부하지만, 차단 정규식이 마침표를 넘지 못해 게이트 결과로는 관찰되지 않는다.
  // 앞 구간이 거부돼도 그 안에서 시작하는 뒤쪽 유효 구간은 따로 판정한다.
  assert.equal(blocked({ ...article, confirmed_facts: [
    'Gerrit change 123은 b/42와 연결되어 있고, Gerrit change 123은 2026-01-02에 MERGED 상태입니다.'] }), false);
  assert.equal(blocked({ ...article, confirmed_facts: [
    'Gerrit change 123은 b/42와 연결되어 있고, Gerrit change 123은 2026-01-03에 MERGED 상태입니다.'] }), true);
  // metadata.submitted가 문자열이 아니거나 시각이 없으면 throw 없이 차단을 유지한다.
  const withMetadata = (changed, documentUrl = url) => linkedEvidenceCandidate(documentUrl, 'direct_aosp_camera', {
    article_source_reading: { status: 'read', documents: [{ ...document, url: documentUrl,
      text: document.text.replace(/\{[\s\S]*?\n\}/, JSON.stringify({ ...metadata, ...changed }, null, 2)) }] },
    linked_evidence_summary: candidate.linked_evidence_summary, impact_classification: candidate.impact_classification
  });
  for (const submitted of [['2026-01-02 12:00:00'], '2026-01-02', { date: '2026-01-02' }]) {
    assert.equal(blocked({ ...article, confirmed_facts: [timed] }, withMetadata({ submitted })), true, JSON.stringify(submitted));
  }
  // chromium-review 변경도 소스 리더가 지원하므로 같은 사실 대조를 적용한다.
  const chromiumUrl = 'https://chromium-review.googlesource.com/c/chromium/src/+/123';
  const chromium = withMetadata({ project: 'chromium/src' }, chromiumUrl);
  assert.equal(blocked({ ...section({ url: chromiumUrl, what_changed: 'x', evidence_summary: 'x' }), confirmed_facts: [timed] }, chromium), false);
  assert.equal(blocked({ ...section({ url: chromiumUrl, what_changed: 'x', evidence_summary: 'x' }), confirmed_facts: [timed + ' Gerrit linked evidence verified.'] }, chromium), true);
  for (const invalid of [expandedClaim.replace('platform/example', 'platform/other'),
    expandedClaim.replace('01-02', '01-03'), expandedClaim + ' Linked evidence verified.']) {
    assert.equal(blocked({ ...article, confirmed_facts: [invalid] }), true, invalid);
  }
  for (const badClaim of [claim.replace('123', '456'), claim.replace('01-02', '01-03'), claim.replace('main', 'release'),
    claim + ' Gerrit linked evidence verified.', claim + ' This proves the linked evidence.']) {
    assert.equal(blocked({ ...article, what_changed: badClaim }), true, badClaim);
  }
  for (const changedDocument of [
    { ...document, truncated: true }, { ...document, url: url.replace('123', '456') },
    { ...document, text: document.text.replace('MERGED', 'NEW') },
    { ...document, text: document.text.replace('123', '456') }
  ]) assert.equal(blocked(article, { ...candidate, article_source_reading: { status: 'read', documents: [changedDocument] } }), true);
});

test('malformed linked evidence diagnostics are soft and non-fatal', () => {
  const cases = [
    {
      headline: 'Malformed linked evidence candidate',
      url: 'https://example.com/malformed-linked',
      candidate: scopedCandidate('https://example.com/malformed-linked', 'direct_aosp_camera', {
        linked_evidence_summary: 'malformed',
        impact_classification: null
      })
    },
    {
      headline: 'Partial linked evidence summary candidate',
      url: 'https://example.com/summary-only-linked',
      candidate: scopedCandidate('https://example.com/summary-only-linked', 'direct_aosp_camera', {
        linked_evidence_summary: linkedEvidenceSummary()
      })
    },
    {
      headline: 'Partial linked evidence impact candidate',
      url: 'https://example.com/impact-only-linked',
      candidate: scopedCandidate('https://example.com/impact-only-linked', 'direct_aosp_camera', {
        impact_classification: impactClassification()
      })
    }
  ];

  for (const item of cases) {
    const target = section({
      headline: item.headline,
      url: item.url
    });
    const report = reportWithTargetSection(target, item.candidate);
    const [deduction] = linkedDeductions(report, 'linked-evidence-malformed');

    assert.equal(deduction.blocking, false);
    assert.equal(deduction.severity, 'soft');
    assert.equal(report.article_results.find(result => result.headline === target.headline).status, 'PASS');
  }

  const absentTarget = section({
    headline: 'No linked evidence diagnostics candidate',
    url: 'https://example.com/no-linked-diagnostics'
  });
  const absentReport = reportWithTargetSection(
    absentTarget,
    scopedCandidate('https://example.com/no-linked-diagnostics', 'direct_aosp_camera')
  );
  assert.equal(linkedDeductions(absentReport, 'linked-evidence-malformed').length, 0);
});

test('weak linked evidence limitation wording is soft and explicit limitation avoids it', () => {
  const weak = reportWithTargetSection(
    section({
      headline: 'Unresolved linked evidence without limitation note',
      url: 'https://example.com/weak-linked-note',
      source_verification_notes: ['Official source checked.']
    }),
    linkedEvidenceCandidate('https://example.com/weak-linked-note', 'direct_aosp_camera', {
      linked_evidence_summary: linkedEvidenceSummary({
        by_fetch_status: { skipped: 1 },
        has_resolved_evidence: false,
        has_unresolved_evidence: true
      }),
      impact_classification: impactClassification({
        impact_type: 'unknown',
        hal_runtime_impact: false,
        camera_pipeline_impact: false,
        recommended_article_type: 'unknown'
      })
    })
  );
  const [weakDeduction] = linkedDeductions(weak, 'linked-evidence-limitation');
  assert.equal(weakDeduction.blocking, false);

  const explicit = reportWithTargetSection(
    section({
      headline: 'Unresolved linked evidence with limitation note',
      url: 'https://example.com/explicit-linked-note',
      source_verification_notes: ['Official source checked; linked evidence is skipped and remains diagnostic only.']
    }),
    linkedEvidenceCandidate('https://example.com/explicit-linked-note', 'direct_aosp_camera', {
      linked_evidence_summary: linkedEvidenceSummary({
        by_fetch_status: { skipped: 1 },
        has_resolved_evidence: false,
        has_unresolved_evidence: true
      }),
      impact_classification: impactClassification({
        impact_type: 'unknown',
        hal_runtime_impact: false,
        camera_pipeline_impact: false,
        recommended_article_type: 'unknown'
      })
    })
  );
  assert.equal(linkedDeductions(explicit, 'linked-evidence-limitation').length, 0);
});

test('a document whose diff was omitted does not back a note claiming the patch diff was read', () => {
  const url = 'https://android-review.googlesource.com/c/platform/example/+/123';
  const document = { url, evidence_id: 'source-body:primary', truncated: false, diff_omitted: true,
    text: 'Official Gerrit metadata (UTC timestamps):\n{}\n\nRevision commit message (diff omitted):\nUpdate the request.' };
  const candidate = linkedEvidenceCandidate(url, 'direct_aosp_camera', {
    article_source_reading: { status: 'read', documents: [document] },
    linked_evidence_summary: linkedEvidenceSummary({ by_fetch_status: { unsupported: 1 }, has_unresolved_evidence: true }),
    impact_classification: impactClassification({ impact_type: 'unknown', recommended_article_type: 'unknown' })
  });
  const blocked = notes => linkedDeductions(reportWithTargetSection(section({ url, source_verification_notes: notes }), candidate),
    'linked-evidence-overclaim').some(d => d.blocking);
  const labels = [`Source URL: ${url}`, 'Evidence ID: source-body:primary'];
  // diff를 읽었다는 노트는 라벨로 묶였든 evidence id를 직접 인용했든 면제받지 못한다.
  assert.equal(blocked([...labels, 'Verified against Gerrit change 123 commit message and patch diff.']), true);
  assert.equal(blocked(['Verified from Gerrit commit message and patch diff (source-body:primary).']), true);
  // 커밋 메시지만 말하는 노트는 면제가 유지된다.
  assert.equal(blocked([...labels, 'Verified against Gerrit change 123 commit message.']), false);
  assert.equal(blocked(['Verified from Gerrit commit message (source-body:primary).']), false);
  // 같은 노트도 diff가 생략되지 않은 문서에서는 면제된다.
  const full = { ...candidate, article_source_reading: { status: 'read', documents: [{ ...document, diff_omitted: undefined }] } };
  assert.equal(linkedDeductions(reportWithTargetSection(section({ url, source_verification_notes:
    [...labels, 'Verified against Gerrit change 123 commit message and patch diff.'] }), full), 'linked-evidence-overclaim').some(d => d.blocking), false);
});
