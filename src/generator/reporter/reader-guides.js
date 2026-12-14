'use strict';

// A guide groups existing, linted plain paragraphs. It never interprets model HTML or Markdown.
const headings = new Map([
  ['버전 비교', 'comparison'], ['Version comparison', 'comparison'],
  ['실무 체크리스트', 'checklist'], ['Practical checklist', 'checklist']
]);

const guideInstructions = [
  '독자가 실제로 비교할 대상과 근거가 있을 때만 다음 평문 형식을 사용하세요. 서술 문단은 따로 유지하세요.',
  '원문에 확인된 버전이나 구성요소별 적용 범위가 둘 이상이고 차이가 판단에 영향을 주면 ### 버전 비교 아래에 열 이름 문단 한 개와 데이터 문단을 두 개 이상 씁니다. 각 문단은 빈 줄로 구분하며 열은 공백을 둔 가운데점( · )으로 나눕니다. 모든 행은 같은 2~4열로 쓰고 각 식별자와 그 영향 버전을 같은 행에 적으세요. 근거가 없는 셀을 추정하지 마세요.',
  '독자가 재현하거나 확인할 방법이 있는 기사는 ### 실무 체크리스트 아래에 조건과 관찰 결과, 필요시 다음 판단을 담은 평문 문단을 항목별로 씁니다. 빈 줄로 구분하고 번호나 목록 기호를 붙이지 마세요. 제안한 점검은 실행 결과와 구분하세요. 반복 설명을 줄이고 확인할 일이 없는 기사에는 생략하세요.'
].join(' ');

function guideBlocks(blocks) {
  const result = [];
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    const type = block.type === 'subheading' && headings.get(block.text);
    result.push(block);
    if (!type) continue;
    const rows = [];
    while (blocks[i + 1]?.type === 'paragraph') {
      const text = blocks[++i].text;
      rows.push(type === 'comparison' ? text.split('·').map(cell => cell.trim()) : [text]);
    }
    const width = rows[0]?.length || 0;
    const valid = type === 'checklist' ? rows.length > 0 :
      rows.length >= 3 && width >= 2 && width <= 4 &&
      rows.every(row => row.length === width && row.every(Boolean));
    result.push({ type, rows, valid, blockIndex: block.blockIndex });
  }
  return result;
}

module.exports = { guideBlocks, guideInstructions };
