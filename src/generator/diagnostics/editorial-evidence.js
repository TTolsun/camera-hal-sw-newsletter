'use strict';

// Advisory only. Missing reviewer evidence is unknown, never a passing grade.

function articleEvidence(sections, reviews) {
  return sections.map((section, index) => {
    const article = section.public_article || {};
    const verdict = reviews.find(v => v.section_index === index)?.source_review;
    const checks = verdict?.briefing_checks || {};
    const observed = Object.fromEntries(Object.entries(checks).map(([key, check]) => [
      key, !check?.applicable ? 'not_applicable' : !check.satisfied ? 'missing' :
        check.evidence_passage_ids?.length ? 'cited' : 'unverified'
    ]));
    const prose = [article.headline, article.lead, article.camera_hal_takeaway, article.body_markdown]
      .filter(Boolean).join('\n');
    const flags = [
      ['performance', /(?:오버헤드|지연\s*시간|메모리 사용량|성능)[^\n.]{0,36}(?:줄었|향상|축소|개선|감소)/],
      ['hardware_attribution', /(?:ISP|칩셋|하드웨어|드라이버)[^.\n]{0,32}(?:원인|결함|충돌|문제로|크래시|오류|계산에 실패)/i],
      ['internal_process', /diff_omitted|(?:패치|diff).*?(?:KB|생략)|evidence_id|source_gap/i],
      ['literal_translation', /비행 중인 프레임|자연 드레인|유의미한 인사이트|단일 진실 공급원/]
    ].filter(([, pattern]) => pattern.test(prose)).map(([flag]) => flag);
    return {
      url: section.source_candidate_url || section.sources?.[0]?.url || '',
      headline_chars: article.headline?.length || 0,
      reviewed_sources: verdict?.reviewed_evidence_ids?.length || 0,
      briefing: observed,
      review_flags: flags
    };
  });
}

function sourceFunnel(input, shortlist, articles) {
  const groups = new Map();
  for (const c of input.candidates || []) {
    if (!groups.has(c.source_id)) groups.set(c.source_id, []);
    groups.get(c.source_id).push(c);
  }
  const selected = new Set(articles.map(a => a.url).filter(Boolean));
  const eligible = new Set((shortlist.shortlisted_candidates || []).map(c => c.url));
  const reasons = new Map((shortlist.excluded_candidates || []).map(c => [c.url, c.exclusion_reasons || []]));
  const failures = new Set((input.failures || []).map(f => f.source_id));
  return Object.entries(input.collection_counts_by_source || {}).map(([id, count]) => {
    const issues = input.extraction_issues_by_source?.[id] || [];
    const stages = (groups.get(id) || []).map(c => {
      if (selected.has(c.url)) return 'selected';
      if (eligible.has(c.url)) return 'not_selected';
      const why = (reasons.get(c.url) || []).join(' ');
      if (/exposure|cooldown|already.covered|republication/i.test(why)) return 'already_covered';
      if (/source_gap|evidence|reference_only/i.test(why)) return 'evidence_insufficient';
      return 'filtered_out';
    });
    return {
      source_id: id, collected: count.raw_collected_count, retained: stages.length,
      fetch_failed: failures.has(id), extraction_issues: issues,
      filter_counts: Object.fromEntries(Object.entries(count.filter_counts || {}).filter(([, n]) => n > 0)),
      outcomes: stages.reduce((counts, stage) => {
        counts[stage] = (counts[stage] || 0) + 1;
        return counts;
      }, {})
    };
  });
}

function editorialEvidence(input, shortlist, editor, factCheck) {
  const articles = articleEvidence(editor.sections || [], factCheck.article_quality || []);
  return { version: 1, advisory: true, articles, sources: sourceFunnel(input, shortlist, articles) };
}

function evidenceMarkdown(report) {
  if (!report) return '';
  const notes = report.articles.map((a, i) =>
    '- ' + (i + 1) + '. ' + a.url + ' · 공개 점검 근거 ' + (a.briefing.public_verification || 'unknown') +
      ' · 재확인 ' + (a.review_flags.join(', ') || '표시 없음'));
  const sources = report.sources.filter(s => s.fetch_failed || s.extraction_issues.length ||
    s.outcomes.selected || s.filter_counts.triage || s.outcomes.already_covered);
  return [
    '## 기사별 판단 근거와 출처별 수집 결과', '',
    '참고용입니다. 재확인 표시는 원문 대조가 필요한 표현이며 오류 판정이나 발행 점수가 아닙니다.',
    '수집 0건만으로 관련 변경이 없었다고 판단할 수 없습니다. 전체 출처별 결과는 JSON의 editorial_evidence에 있습니다.',
    '', ...notes, '', '| 출처 | 수집 | 선별 후 | 확인할 단계 |', '| --- | ---: | ---: | --- |',
    ...sources.map(s => '| ' + s.source_id + ' | ' + s.collected + ' | ' + s.retained + ' | ' +
      [s.fetch_failed && 'fetch_failed', ...s.extraction_issues.map(i => i.reason),
        ...Object.entries({ ...s.filter_counts, ...s.outcomes }).map(([k, n]) => k + ' ' + n)]
        .filter(Boolean).join(', ') + ' |'), ''
  ].join('\n');
}

module.exports = { editorialEvidence, evidenceMarkdown };
