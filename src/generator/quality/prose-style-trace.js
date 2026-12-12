'use strict';

const { measureProseStyle, splitSentences } = require('./prose-style-metrics');

// 초안은 검증 전이고, 재시도 중에는 기사 순서와 구성도 달라진다.
// 한 단계에서 주 출처가 하나로 식별되는 기사만 추적한다. 원문과 URL은 보고서에 복사하지 않는다.
function createProseStyleTrace() {
  const ids = new Map();
  const stages = [];

  function record(attempt, stage, editor) {
    const sections = Array.isArray(editor?.sections) ? editor.sections : [];
    const urls = sections.map(section => {
      const url = section?.sources?.[0]?.url;
      return typeof url === 'string' ? url.trim() : '';
    });
    const articles = [];
    sections.forEach((section, index) => {
      const url = urls[index];
      if (!url || urls.indexOf(url) !== urls.lastIndexOf(url)) return;
      const metrics = measureProseStyle([section]);
      if (!metrics.sentence_count) return;
      if (!ids.has(url)) ids.set(url, ids.size + 1);
      articles.push({
        article_id: ids.get(url),
        section_index: index,
        lead_sentences: splitSentences(section.public_article.lead).length,
        avg_sentence_length: metrics.avg_sentence_length,
        avg_sentence_length_with_inline_code: metrics.avg_sentence_length_with_inline_code,
        long_sentence_count: metrics.long_sentence_count,
        sentence_count: metrics.sentence_count
      });
    });
    stages.push({ attempt, stage, articles, skipped: sections.length - articles.length });
  }

  return { record, stages };
}

function proseStyleTraceMarkdown(stages) {
  if (!stages?.length) return '';
  const lines = [
    '',
    '### 편집 단계별 문체 변화',
    '',
    '같은 기사 번호는 이번 실행에서 주 출처가 같습니다. 출처가 없거나 중복된 기사와 빈 초안은 제외합니다.',
    '',
    '| 시도 | 단계 | 기사 | 섹션 인덱스 | 도입부 문장 수 | 평균(자) | 인라인 코드 포함 평균(자) | 120자 초과 / 전체 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |'
  ];
  for (const { attempt, stage, articles, skipped } of stages) {
    for (const a of articles) {
      lines.push(`| ${attempt} | ${stage} | ${a.article_id} | ${a.section_index} | ${a.lead_sentences} | ${a.avg_sentence_length} | ${a.avg_sentence_length_with_inline_code} | ${a.long_sentence_count} / ${a.sentence_count} |`);
    }
    if (skipped) lines.push(`| ${attempt} | ${stage} | 제외 ${skipped}건 | - | - | - | - | - |`);
  }
  return lines.join('\n') + '\n';
}

module.exports = { createProseStyleTrace, proseStyleTraceMarkdown };
