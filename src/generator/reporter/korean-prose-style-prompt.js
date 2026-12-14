'use strict';

// 기획·취재·기술 검토는 해당 단계의 지침만 읽는다. 문체와 윤문은 한국어 공개 원고에만 적용한다.
// 영어 번역에는 쓰지 않으므로 공유 지침(readable-prose-prompt)과 파일을 나눕니다.

const fs = require('node:fs');
const path = require('node:path');
const skillPath = path.resolve(__dirname, '../../../.agents/skills/humanizer/SKILL.md');
const cameraSkillPath = path.resolve(__dirname, '../../../.agents/skills/camera-sw-writing/SKILL.md');
const deskSkillPath = path.resolve(__dirname, '../../../.agents/skills/camera-sw-story-desk/SKILL.md');
const preferences = require('../../../.agents/skills/camera-sw-writing/references/preferences.json');

// GitHub Actions도 checkout된 지침만 쓴다. 실행 명령과 다른 단계의 지시는 모델에 보내지 않는다.
const deskStages = ['기사 선정', '원문 취재', '집필과 교정', '기술 검토'];
const deskSections = new Map(fs.readFileSync(deskSkillPath, 'utf8').split(/^## /m).slice(1).map(part => {
  const [title, ...body] = part.split(/\r?\n/);
  return [title.trim(), body.join('\n').trim()];
}));
for (const title of ['독자', ...deskStages]) {
  if (!deskSections.get(title)) throw new Error('Missing camera-sw-story-desk section: ' + title);
}

function storyDeskPrompt(stage) {
  if (!deskStages.includes(stage)) throw new Error('Unknown story desk stage: ' + stage);
  return ['camera-sw-story-desk: ' + stage, deskSections.get('독자'), deskSections.get(stage)].join('\n');
}

function cameraWritingChecklist() {
  const section = fs.readFileSync(cameraSkillPath, 'utf8').split(/^## /m)
    .find(part => part.trimStart().startsWith('한국어 기사 작성 기준'));
  const rules = section?.split(/\r?\n/).filter(line => line.startsWith('- '));
  if (!rules?.length) throw new Error('Missing camera-sw-writing checklist');
  return [
    'camera-sw-writing: 한국어 공개 문장에만 적용하세요. 아래 용어 예시는 기사의 사실 근거가 아닙니다.',
    ...preferences.map(({ preferred, scope, alternatives, exceptions }) =>
      `- ${scope}을 가리킬 때는 ${alternatives.join('·')} 대신 ${preferred}를 쓰세요. ${exceptions.join('·')} 등 다른 문맥은 제외하세요.`),
    ...rules
  ].join('\n');
}

// 대화용 출력 양식은 제외하고, 실제 스킬의 문장 점검 기준과 의미 보존 항목을 사용한다.
function humanizerChecklist() {
  const skill = fs.readFileSync(skillPath, 'utf8');
  const checklist = ['2단계:', '4.5단계:'].map(prefix => {
    const section = skill.split(/^### /m).find(text => text.startsWith(prefix));
    const items = section?.split(/\r?\n/).filter(line => line.startsWith('- '));
    if (!items?.length) throw new Error('Missing humanizer checklist: ' + prefix);
    return items.join('\n');
  });
  return [
    'humanizer: 한국어 공개 문장을 쓴 다음 아래 항목으로 윤문하고 초안과 대조하세요.',
    ...checklist,
    '코드 식별자, 수치와 단위, 출처 URL 및 근거 연결을 유지하세요. 수정량이 크면 원문으로 돌아가 최소한으로 고치세요.',
    '점검은 내부적으로 수행하고 기존 단계의 JSON 형식으로만 응답하세요.'
  ].join('\n');
}

function koreanWritingChecklists() {
  return [storyDeskPrompt('집필과 교정'), cameraWritingChecklist(), humanizerChecklist()].join('\n');
}

function koreanProseStylePrompt() {
  return [
    koreanWritingChecklists(),
    '한국어 문장 말투: 보고서처럼 무겁게 쓰지 말고, 바쁜 엔지니어에게 설명하듯 자연스러운 한국어로 쓰세요.',
    '핵심 대상(주어)을 앞에 두세요. lead를 "~을 막기 위해", "~하도록"으로 시작하지 마세요. 변경과 이유가 겹치면 두 문장으로 나누세요. 증상으로 시작했다면 다음 문장에서 무엇이 바뀌었는지 답하세요. 짧은 lead는 늘리지 마세요.',
    '한 문장에는 한 가지 판단만 담으세요. 적용 대상을 먼저 좁히고, 그 대상에서 어떤 조건일 때 무엇이 달라지는지 쓰세요. 한 문장에 원인과 결과, 병합 날짜까지 붙이지 마세요.',
    '낯선 용어는 원문이 뒷받침하는 범위에서 하는 일을 먼저 풀고 이름을 붙이세요. 소제목에 독자의 구체적인 질문을 써도 됩니다. 바로 아래에서 답하세요. 소제목 개수와 금지 라벨 규칙은 지키세요.',
    '번역투를 줄이세요. "~에 대해", "~를 통해", "~에 있어", "~되어진다", "~을 위해"를 남발하지 말고 "~을", "~로", "~할 때", "~됩니다"처럼 풀어 쓰세요. 연결어미 바로 뒤에 쉼표를 붙이지 마세요.',
    '명사를 겹쳐 동작을 숨기지 마세요. "재시도 요청 전송이 수행됩니다"는 주체가 원문에 있으면 "클라이언트가 요청을 다시 보냅니다"처럼 쓰세요. API·테스트 식별자는 원문대로 두고 주변 문장을 한국어 어순으로 다듬으세요.',
    '문장을 나눈 뒤 lead와 본문을 각각 근거와 대조하세요. 동시에 필요한 조건은 함께 묶고 예외는 해당 동작 옆에 두세요. "~할 수 있다"를 "~할 수밖에 없다"처럼 확정형으로 바꾸지 마세요. 병합만 확인됐다면 제품 반영이나 증상 해소를 단정하지 마세요.',
    '문장 분리 예시(다른 기사에 사실이나 이름을 옮기지 마세요): "대상은 Galaxy A54 5G입니다. 칩셋은 Exynos s5e8835이고 기기 식별자는 a54x입니다. 이 기기에서 세션을 멈출 때 abortCaptures를 호출하면 간헐적으로 오류가 났습니다."',
    '마지막으로 50자를 넘는 문장에서 덜어낼 수식어를 찾으세요. "개선되었습니다", "문제를 해결했습니다" 같은 평가를 덜어내고 바뀐 동작을 직접 쓰세요. 의미를 지키려면 길어도 좋습니다.'
  ].join('\n');
}

// 한 기사 분량의 전후 쌍입니다. 사실·주제·고유명사는 이 예시에만 해당하므로 다른 기사에 옮겨 쓰면 안 됩니다.
function koreanProseStyleExamplePrompt() {
  return [
    '문체 예시(말투와 문장 길이만 참고하세요): 아래 두 글은 같은 사실을 다른 말투로 쓴 것입니다. 예시 속 사실, 주제, 용어, 숫자는 이 예시에만 해당하며 다른 기사에 가져다 쓰면 안 됩니다.',
    '[피할 말투]',
    'lead: AndroidX의 HEIF 이미지 생성 라이브러리가 8비트 서피스 입력 시 색상 범위를 강제로 전체 범위로 선언하던 로직을 제거해 렌더링 검은색이 들뜨는 현상을 바로잡았습니다.',
    'body: 기존 구현에서는 8비트 SDR 이미지를 서피스나 비트맵 입력 모드로 인코딩할 때 EglWindowSurface가 색상 공간 속성이 지정되지 않은 표준 RGBA_8888 EGL 서피스를 생성했습니다. 이때 amlogic이나 qti 등 일부 벤더 하드웨어 HEVC 인코더는 RGB(0, 0, 0)를 제한된 범위의 루마 값인 Y=16으로 양자화하면서도, 포맷에 지정된 COLOR_RANGE_FULL 지시를 따라 비트스트림 VUI 헤더에는 풀 레인지 플래그를 기록했습니다.',
    '[권장 말투]',
    'lead: 검은색으로 저장한 부분이 회색처럼 보였다면, 픽셀 값과 파일의 색상 범위 표시가 어긋났을 수 있습니다. HeifWriter는 일부 8비트 입력에서 이 불일치를 없애는 수정을 병합했습니다.',
    'body: 이미지 파일에는 픽셀 값뿐 아니라 그 값을 해석하는 방법도 들어갑니다. 이번 문제는 실제 픽셀 값과 색상 범위 표시가 서로 맞지 않아 생겼습니다.',
    '일부 amlogic·qti HEVC 인코더는 검은색 RGB(0, 0, 0)를 밝기 값 Y=16으로 바꿨습니다. 이는 제한 범위에서 검은색을 나타내는 값입니다. 그런데 파일에는 전체 범위인 COLOR_RANGE_FULL이 표시되어, 디코딩할 때 검은색이 0 대신 16/255로 해석되었습니다.',
    '대상은 8비트 SDR 이미지를 Surface나 Bitmap으로 넘기는 경로입니다. 직접 YUV 데이터를 넘기는 버퍼 입력과 10비트 HDR 경로는 그대로입니다.',
    '두 글의 차이는 사실이 아니라 문장 구성입니다. 권장 말투는 개념을 먼저 풀고, 한 문장에 조건을 하나씩 담고, 조건과 한계를 그대로 유지합니다.'
  ].join('\n');
}

module.exports = { storyDeskPrompt, koreanWritingChecklists, koreanProseStylePrompt, koreanProseStyleExamplePrompt };
