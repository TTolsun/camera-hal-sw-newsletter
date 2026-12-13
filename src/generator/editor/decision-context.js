'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { weeklyKeyForDate } = require('../reporter/weekly-newsletter');

function terms(value) {
  // Compare identifiers and formats across Korean prose and English commits.
  return new Set((String(value).replace(/aspect ratio/gi, '화면비')
    .match(/[A-Za-z][a-zA-Z0-9_]{2,}|화면비|플래시|손떨림|재처리|저조도|노출값|색공간|프레임 드롭/g) || [])
    .map(token => token.toLowerCase())
    .filter(token => !/^(?:android[x]?|camera[x2]?|pipe|hal|platform|support|frameworks|the|and|for|with|from|this|that|when|are|was|change|merged|gerrit|commit|api|test|add|remove|use|fix|enable|disable|update|new)$/.test(token)));
}

function priorCoverage(root, date) {
  const dir = path.join(root, 'articles', 'newsletters');
  if (!fs.existsSync(dir)) return [];
  const key = weeklyKeyForDate(date);
  const keys = fs.readdirSync(dir).filter(k => /^\d{4}-W\d{2}$/.test(k) && k < key).sort().slice(-4).reverse();
  return keys.flatMap(week => {
    const file = path.join(dir, week, 'issue.json');
    if (!fs.existsSync(file)) return [];
    const issue = JSON.parse(fs.readFileSync(file, 'utf8'));
    return (issue.sections || []).map(s => ({
      week, url: s.source_candidate_url, headline: s.public_article?.headline || s.headline,
      terms: terms([s.sources?.[0]?.title, s.public_article?.headline, s.public_article?.lead].join(' '))
    }));
  });
}

function decisionContext(candidates, previous) {
  const rows = candidates.map(c => {
    const current = terms([c.title, c.api_or_component, c.what_changed].join(' '));
    const match = previous.filter(p => p.url && p.url !== c.url && p.headline)
      .map(p => ({ week: p.week, headline: p.headline, shared: [...current].filter(t => p.terms.has(t)) }))
      .filter(p => p.shared.length >= 2)
      .sort((a, b) => b.shared.length - a.shared.length)[0];
    const docs = c.article_source_reading?.documents || [];
    return { url: c.url, prior_topic_hint: match, source_parts: docs.length,
      selected_diff_files: docs[0]?.selected_diff_files,
      incomplete: docs.some(d => d.truncated || d.diff_omitted) };
  });
  return [
    '호 전체의 편집 판단 자료입니다. 과거 제목과 공통 용어는 중복 점검용 단서입니다. 현재 사건의 근거나 동일 결함으로 간주하지 말고 이번 원문으로 확인한 새 조건을 독립적으로 설명하세요.',
    '장애 심각도, 적용 범위, 대응 시급성, 근거 수준을 비교해 먼저 볼 기사를 앞에 쓰세요. 발생 조건과 수정 전후 경로가 확인되는 최대 두 건만 심층 설명하세요. 근거가 약하면 깊이나 분량을 채우지 마세요.',
    JSON.stringify(rows)
  ].join('\n');
}

function engineeringGuidance() {
  return [
    '점검 조건을 보완할 때 같은 점검을 설명한 기존 문단에 결과 해석을 통합하세요. 같은 절차를 끝에 다시 붙이지 마세요. 여러 곳에서 하나의 규칙을 공유한다는 뜻은 어떤 코드가 어떤 값을 결정하는지로 풀어 쓰세요.',
    '제목·도입·본문·체크리스트에 공통 적용합니다. 원문이 HAL crash 또는 Invalid ROI만 보고하면 HAL 요청 실패라고 쓰세요. 원문에 없는 ISP, 드라이버, 센서 등 하위 계층의 장애로 바꾸지 마세요. 우회 패치는 해당 구성을 피하는 조치이며 제품 결함을 해결했다고 단정하지 마세요.',
    '독자가 겪는 증상이나 결정을 제목 앞에 놓고 짧게 씁니다. 긴 명사 나열과 번역투(비행 중인 프레임, 자연 드레인)는 피하고 처리 중인 요청이 어떻게 끝나는지 풀어 쓰세요.',
    '첫 화면의 camera_hal_takeaway에는 조건과 관찰 신호 또는 지금 판단을 유보할 이유를 한두 문장으로 쓰세요. 각 항목은 링크된 본문으로 뒷받침하고 긴 배경은 반복하지 마세요.',
    '장애는 원문이 보여 주는 범위에서 정상 동작이 처음 어긋난 지점부터 실패 전파와 수정 계층까지 설명하세요. 복잡한 순서는 짧은 A → B → C 흐름으로 요약해도 됩니다. 실제 본문 문단에 고정 조건, 바꿀 변수, 관찰할 콜백·값과 결과별 다음 판단을 함께 쓰세요. 점검 제안과 실제 측정을 구분합니다.',
    'API·구조 변경은 새 계약과 제거된 내부 경로, 호환성 경계를 구분합니다. 정리만으로 성능 향상을 단정하지 마세요. 테스트 코드의 assertion과 실측 결과도 다릅니다. CameraX 지원 조회 결과가 촬영 성공을 보장하지 않습니다. HAL 로그만으로 ISP 원인이나 칩셋 전체의 결함을 추정하지 마세요.',
    '보안 공지는 공식 컴포넌트별 대상 버전, 수정 상태와 방어적 검토 범위를 구분하세요. Samsung CameraXService는 AndroidX CameraX와 별개입니다. 플랫폼 릴리스는 도입할 팀의 조건을, 개발 도구는 실제 동작 차이를 설명합니다. 문서 갱신일만으로 규격 변경을 주장하지 마세요.',
    '근거 제한은 독자의 판단에 필요한 범위로 설명하고 내부 처리량, 수집기, JSON 필드명은 본문에 넣지 마세요.'
  ].join('\n');
}

module.exports = { priorCoverage, decisionContext, engineeringGuidance };
