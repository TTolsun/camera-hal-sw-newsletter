const assert = require('node:assert/strict');
const test = require('node:test');
const {
  measureProseStyle,
  proseStyleMarkdown,
  splitSentences,
  startsWithPurposeClause
} = require('../../quality/prose-style-metrics');
const { buildNewsletterQualityReport } = require('../../quality/newsletter-quality');
const { buildQualityReportMarkdown } = require('../../quality/quality-markdown');
const { createProseStyleTrace } = require('../../quality/prose-style-trace');
const { koreanProseStylePrompt, koreanProseStyleExamplePrompt } = require('../../reporter/korean-prose-style-prompt');
const { editorialPlanSystemPrompt, reporterSystemPrompt, editorSystemPrompt, editorCompletionSystemPrompt, editorRepairPatchSystemPrompt, factCheckSystemPrompt } = require('../../publish/orchestrator-stage-prompts');
const { repairEditorSemanticWithLlm } = require('../../publish/orchestrator-public-article-judge');
const { LLM_STAGES, stageRun } = require('../../../shared/llm/stage-catalog');
const { INTRO_LETTER_SYSTEM_INSTRUCTION, INTRO_LETTER_REVIEW_SYSTEM_INSTRUCTION } = require('../../editor/intro-letter');

function section(publicArticle) {
  return { public_article: publicArticle };
}

test('카메라 용어 선호는 문맥별 검토 단서만 남기고 원고와 발행 판정을 보존한다', () => {
  const sections = [
    section({ headline: '파일 미리보기', lead: '카메라 앱에서 문서 미리보기를 엽니다.' }),
    section({ headline: 'HDR 녹화 중 미리보기', lead: '프리뷰가 멈춥니다.' }),
    section({ lead: 'CameraX에서 Preview와 PreviewView를 구별합니다.' }),
    section({ lead: '카메라 로그 “미리보기”', body_markdown: '`프리뷰` [링크](https://example.org/미리보기)' }),
    section({ headline: '미리보기', lead: '글을 쓰면서 확인합니다.' })
  ];
  const original = structuredClone(sections);
  const metrics = measureProseStyle(sections);
  assert.deepEqual(metrics.terminology_hints, [
    { section_index: 1, preferred: 'Preview', found: ['미리보기', '프리뷰'] }
  ]);
  assert.match(proseStyleMarkdown(metrics), /본기사 2.*Preview/);
  assert.deepEqual(sections, original);
  const report = word => buildNewsletterQualityReport('2026-11-17', {
    sections: [section({ headline: '카메라 출력', lead: word + '가 멈춥니다.' })]
  }, {}, {});
  const before = report('미리보기');
  const after = report('Preview');
  assert.equal(before.status, after.status);
  assert.equal(before.score, after.score);
  assert.deepEqual(before.deductions, after.deductions);
});

test('선정과 취재에는 저장소의 해당 단계 지침만 주고 독자 배경을 기술 근거로 쓰지 않는다', () => {
  const plan = editorialPlanSystemPrompt();
  const research = reporterSystemPrompt();
  const check = factCheckSystemPrompt();
  for (const prompt of [plan, research, check]) {
    assert.match(prompt, /Exynos Camera HAL.*Custom SoC/);
    assert.match(prompt, /독자 배경은 사실 근거가 아니다/);
    assert.doesNotMatch(prompt, /npm\.cmd|camera-sw-writing:|humanizer:/);
  }
  assert.match(plan, /camera-sw-story-desk: 기사 선정[\s\S]*Driver 패치 자체가 주제인 기사는 제외/);
  assert.match(research, /camera-sw-story-desk: 원문 취재/);
  assert.doesNotMatch(research, /camera-sw-story-desk: 기사 선정/);
  assert.match(check, /camera-sw-story-desk: 기술 검토/);
});

test('작성·보완·두 수정 경로와 소개글에는 Camera SW 지침 다음에 humanizer를 넣고 검증에는 넣지 않는다', async () => {
  const prompts = [editorSystemPrompt(), editorCompletionSystemPrompt(), editorRepairPatchSystemPrompt(),
    INTRO_LETTER_SYSTEM_INSTRUCTION];
  await repairEditorSemanticWithLlm({
    date: '2026-11-17', editorStage: stageRun(LLM_STAGES.EDITOR),
    invalidEditor: { sections: [] }, validationError: {}, articleCapsuleReport: {}
  }, { callLlmJson: async (_stage, system) => prompts.push(system) });
  assert.equal(prompts.length, 5);
  const preferences = require('../../../../.agents/skills/camera-sw-writing/references/preferences.json');
  const writingRules = require('node:fs').readFileSync(
    require.resolve('../../../../.agents/skills/camera-sw-writing/SKILL.md'), 'utf8'
  ).split('## 한국어 기사 작성 기준')[1].split(/^## /m)[0].split(/\r?\n/).filter(line => line.startsWith('- '));
  assert.ok(writingRules.length);
  assert.ok(preferences.some(item => item.preferred === 'Preview'));
  for (const prompt of prompts) {
    const start = prompt.indexOf('camera-sw-writing:');
    const end = prompt.indexOf('humanizer:');
    const desk = prompt.indexOf('camera-sw-story-desk: 집필과 교정');
    assert.ok(desk >= 0 && desk < start && start < end);
    assert.match(prompt, /Exynos Camera HAL.*Custom SoC/);
    const writing = prompt.slice(start, end);
    for (const rule of writingRules) assert.ok(writing.includes(rule), rule);
    for (const item of preferences) {
      for (const term of [item.preferred, item.scope, ...item.alternatives, ...item.exceptions]) {
        assert.ok(writing.includes(term), term);
      }
    }
    assert.doesNotMatch(prompt, /AskUserQuestion|✓ 의미 보존 검증/);
  }
  for (const check of [factCheckSystemPrompt(), INTRO_LETTER_REVIEW_SYSTEM_INSTRUCTION]) {
    assert.doesNotMatch(check, /camera-sw-writing:|humanizer:/);
  }
});

test('문장 분리는 소제목·코드 스팬·링크 주소를 길이에서 뺀다', () => {
  const sentences = splitSentences('### 왜 그랬나요?\n\n`EncoderBase.java`를 고쳤습니다. 자세한 내용은 https://example.com/a 에 있습니다.');
  assert.deepEqual(sentences, ['를 고쳤습니다.', '자세한 내용은 에 있습니다.']);
});

test('식별자 표기만 바뀌면 인라인 코드 포함 평균은 유지되고 기존 지표는 코드 스팬을 제외한다', () => {
  const measure = name => measureProseStyle([section({ body_markdown: '### 제목\n' + name + '을 확인합니다.\n```\n제외할 블록\n```' })]);
  const plain = measure('maxImages');
  const code = measure('`maxImages`');
  assert.equal(code.avg_sentence_length_with_inline_code, 'maxImages을 확인합니다.'.length);
  assert.equal(code.avg_sentence_length_with_inline_code, plain.avg_sentence_length);
  assert.equal(code.avg_sentence_length, '을 확인합니다.'.length);
});

test('평균 문장 길이와 120자 초과 비율을 센다', () => {
  const long = `${'가'.repeat(125)}.`;
  const metrics = measureProseStyle([section({ lead: '짧은 문장입니다.', body_markdown: long, camera_hal_takeaway: '' })]);
  assert.equal(metrics.sentence_count, 2);
  assert.equal(metrics.long_sentence_count, 1);
  assert.equal(metrics.long_sentence_ratio, 0.5);
  assert.equal(metrics.avg_sentence_length, 67.5); // (9 + 126) / 2
  assert.equal(metrics.reference_only, true);
});

test('120자는 길지 않고 121자부터 길다고 센다', () => {
  const at = measureProseStyle([section({ lead: '', body_markdown: `${'가'.repeat(119)}.`, camera_hal_takeaway: '' })]);
  const over = measureProseStyle([section({ lead: '', body_markdown: `${'가'.repeat(120)}.`, camera_hal_takeaway: '' })]);
  assert.equal(at.long_sentence_count, 0);
  assert.equal(over.long_sentence_count, 1);
});

test('body_paragraphs로 저장된 초기 호 본문도 센다', () => {
  const metrics = measureProseStyle([section({ lead: '', body_paragraphs: ['첫 문단입니다.', '둘째 문단입니다.'], camera_hal_takeaway: '' })]);
  assert.equal(metrics.sentence_count, 2);
});

test('목적절로 시작한 lead만 센다', () => {
  assert.equal(startsWithPurposeClause('색상 범위 불일치를 막기 위해, 인코더 설정이 병합되었습니다.'), true);
  assert.equal(startsWithPurposeClause('프레임이 늦게 도착하도록, 큐를 바꾼 패치가 병합되었습니다.'), true);
  assert.equal(startsWithPurposeClause('HeifWriter는 일부 8비트 입력의 불일치를 없애는 수정을 병합했습니다.'), false);
  assert.equal(startsWithPurposeClause(''), false);
});

test('번역투 후보를 유형별로 센다', () => {
  const metrics = measureProseStyle([section({
    lead: '이에 대해 설명하며, 이를 통해 확인합니다.',
    body_markdown: '디버깅에 있어 쓰입니다. 이는 만들어졌고, 수정되어진다.',
    camera_hal_takeaway: ''
  })]);
  assert.equal(metrics.translationese_counts.about, 1);
  assert.equal(metrics.translationese_counts.through, 1);
  assert.equal(metrics.translationese_counts.in_terms_of, 1);
  assert.equal(metrics.translationese_counts.double_passive, 1);
  assert.equal(metrics.translationese_counts.comma_after_connective, 1);
});

test('기사가 없으면 0과 빈 값으로 안전하게 돌려준다', () => {
  const metrics = measureProseStyle(undefined);
  assert.equal(metrics.sentence_count, 0);
  assert.equal(metrics.avg_sentence_length, 0);
  assert.equal(metrics.long_sentence_ratio, 0);
});

test('품질 보고서는 문체 지표를 싣되 문체 때문에 판정이 달라지지 않는다', () => {
  const plainArticle = { lead: '짧고 읽기 쉬운 문장입니다.', body_markdown: '본문입니다.', camera_hal_takeaway: '확인하세요.' };
  const heavyArticle = {
    lead: `${'긴 조건을 이어 붙여'.repeat(30)} 막기 위해, 이에 대해 설명되어진다.`,
    body_markdown: `${'가'.repeat(300)}.`,
    camera_hal_takeaway: '확인하세요.'
  };
  const build = publicArticle => buildNewsletterQualityReport('2026-11-17', { date: '2026-11-17', sections: [{ headline: 'h', public_article: publicArticle }] }, {}, {});
  const plain = build(plainArticle);
  const heavy = build(heavyArticle);
  assert.ok(plain.metrics.prose_style);
  assert.ok(heavy.metrics.prose_style.long_sentence_count >= 1);
  assert.equal(heavy.score, plain.score);
  assert.equal(heavy.status, plain.status);
  assert.deepEqual(heavy.deductions.map(item => item.reason), plain.deductions.map(item => item.reason));
  assert.match(buildQualityReportMarkdown(heavy), /## Prose Style \(reference only\)/);
});

test('편집 이력은 주 출처로 재시도를 연결하고 변경 전 지표와 기사 교체를 구분한다', () => {
  const article = url => ({ sources: [{ url }], public_article: { lead: '긴 문장입니다.' } });
  const a = article('https://example.com/a');
  const b = article('https://example.com/b');
  const trace = createProseStyleTrace();
  trace.record(1, 'draft', { sections: [a, b] });
  a.public_article.lead = '변경했습니다. 이유가 있습니다.';
  trace.record(1, 'repair', { sections: [b, a] });
  trace.record(2, 'editor', { sections: [a, article('https://example.com/c')] });
  assert.deepEqual(trace.stages.map(s => s.articles.map(item => item.article_id)), [[1, 2], [2, 1], [1, 3]]);
  assert.equal(trace.stages[0].articles[0].lead_sentences, 1);
  assert.equal(trace.stages[1].articles[1].lead_sentences, 2);
  assert.equal(trace.stages[1].articles[1].section_index, 1);
  assert.doesNotMatch(JSON.stringify(trace.stages), /example\.com|긴 문장|변경했습니다/);

  const report = buildNewsletterQualityReport('2026-11-17', { sections: [a, b] }, {}, {});
  assert.doesNotMatch(buildQualityReportMarkdown(report), /편집 단계별/);
  report.metrics.prose_style.stages = trace.stages;
  assert.match(buildQualityReportMarkdown(report), /\| 1 \| repair \| 1 \| 1 \| 2 \|/);
});

test('검증 전 빈 본문, 출처 누락과 중복은 동일 기사로 추정하지 않는다', () => {
  const trace = createProseStyleTrace();
  const item = { sources: [{ url: 'https://example.com/a' }], public_article: { lead: '본문입니다.' } };
  trace.record(1, 'draft', { sections: [null, item, item, { sources: [{ url: 'other' }] }, section({ lead: '글입니다.' })] });
  assert.deepEqual(trace.stages[0].articles, []);
  assert.equal(trace.stages[0].skipped, 5);
  trace.record(2, 'draft', { sections: [item] });
  assert.equal(trace.stages[1].articles[0].article_id, 1);
});

test('한국어 말투 지침과 예시는 쓰기 단계에만 들어가고 판정 프롬프트에는 들어가지 않는다', () => {
  for (const build of [editorSystemPrompt, editorCompletionSystemPrompt, editorRepairPatchSystemPrompt]) {
    assert.ok(build().includes(koreanProseStylePrompt()));
    assert.ok(build().includes(koreanProseStyleExamplePrompt()));
  }
  assert.ok(!factCheckSystemPrompt().includes(koreanProseStylePrompt()));
  assert.ok(!factCheckSystemPrompt().includes(koreanProseStyleExamplePrompt()));
  assert.match(koreanProseStyleExamplePrompt(), /다른 기사에 가져다 쓰면 안 됩니다/);
  assert.match(koreanProseStylePrompt(), /확정형으로 바꾸지 마세요/);
  assert.match(koreanProseStylePrompt(), /동시에 필요한 조건은 함께 묶고/);
  assert.match(koreanProseStylePrompt(), /변경과 이유가 겹치면 두 문장/);
  assert.match(koreanProseStylePrompt(), /다른 기사에 사실이나 이름을 옮기지 마세요/);
  assert.match(koreanProseStylePrompt(), /humanizer:/);
  assert.match(koreanProseStylePrompt(), /인과관계 방향/);
  assert.doesNotMatch(koreanProseStylePrompt(), /AskUserQuestion|✓ 의미 보존 검증/);
});
