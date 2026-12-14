'use strict';

const { ensureArray } = require('../../shared/common/value-coercion');

// 전체 초안의 0-based 판정만 대상으로 한다. 원문 대조의 부분 응답에는 적용하지 않는다.
// 누락과 중복은 해당 기사만 막는다. 귀속할 수 없는 행은 어느 기사의 거절인지
// 알 수 없으므로 초안 전체에 대해 재검토가 필요하다.
function articleVerdictsForSections(sections, rows) {
  const verdicts = ensureArray(rows);
  const invalidIndex = verdicts.some(row =>
    !Number.isInteger(row?.section_index) || row.section_index < 0 || row.section_index >= sections.length
  );
  return sections.map((section, index) => {
    const matches = verdicts.filter(row => row?.section_index === index);
    const [verdict] = matches;
    let reason;
    if (invalidIndex) reason = 'Invalid article_quality section_index.';
    else if (!matches.length) reason = 'Missing article_quality verdict.';
    else if (matches.length > 1) reason = 'Duplicate article_quality verdicts.';
    else if (typeof verdict.publishable !== 'boolean') reason = 'Invalid article_quality publishable value.';
    else return verdict;

    return {
      ...(matches.length === 1 ? verdict : {}),
      section_index: index,
      headline: section?.headline || verdict?.headline || '',
      publishable: false,
      reason: [reason, ...matches.map(row => row.reason)].filter(Boolean).join(' / ')
    };
  });
}

module.exports = { articleVerdictsForSections };
