'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const workflowPath = path.join(
  __dirname, '..', '..', '..', '..', '.github', 'workflows', 'site-02-deploy.yml'
);

// push.paths 항목만 뽑아낸다. 저장소에 YAML 파서 의존성이 없으므로 이 파일의 기존 방식대로
// 원문 문자열을 읽는다. `paths:` 다음의 `- "..."` 줄이 끊기는 지점에서 멈춘다.
function pushPathFilters(yaml) {
  const lines = yaml.split(/\r?\n/);
  const startIndex = lines.findIndex(line => /^ {4}paths:$/.test(line));
  assert.notEqual(startIndex, -1, 'push trigger must declare a paths filter');

  const filters = [];
  for (const line of lines.slice(startIndex + 1)) {
    const entry = /^ {6}- "(.+)"$/.exec(line);
    if (!entry) break;
    filters.push(entry[1]);
  }

  // 아래 isCoveredByPathFilters는 `prefix/**` 꼴 단순 접두사 글롭만 이해한다.
  // `articles/**/index.html`이나 `**/index.html` 같은 꼴에 접두사 비교를 그대로 쓰면 조용히
  // 오판하므로(앞의 것은 과대, 뒤의 것은 전부 통과), 필터 목록이 그 꼴로 진화하면 여기서 바로
  // 깨져 helper부터 고치게 한다. 검사는 목록 전체에 한 번씩 돌린다 — 커버 판정 안에서 하면
  // `.some`의 단락 평가 때문에 뒤쪽 필터가 검사되지 않고 지나갈 수 있다.
  for (const filter of filters) {
    const globIndex = filter.indexOf('**');
    if (globIndex === -1) continue;
    // `**`는 비어있지 않은 접두사 뒤 맨 끝에만 와야 한다. 맨 앞(`**/x`, `**`)이면 접두사가
    // 빈 문자열이라 모든 경로가 커버된 것으로 판정돼 이 테스트가 무조건 초록이 된다.
    assert.ok(
      globIndex > 0 && globIndex === filter.length - 2,
      `path filter "${filter}" is not a simple prefix glob; teach isCoveredByPathFilters about it first`
    );
  }
  return filters;
}

// 직접 경로로 적혀 있거나, `**` glob의 접두사에 걸리면 커버된 것으로 본다.
// 필터가 단순 접두사 글롭이라는 전제는 pushPathFilters가 이미 강제했다.
function isCoveredByPathFilters(relPath, filters) {
  const target = relPath.split(path.sep).join('/');
  return filters.some(filter => {
    if (filter === target) return true;
    const globIndex = filter.indexOf('**');
    return globIndex !== -1 && target.startsWith(filter.slice(0, globIndex));
  });
}

test('Site 02 deploy splits build and deploy into separate jobs so rerun --failed is safe', () => {
  const yaml = fs.readFileSync(workflowPath, 'utf8');

  const buildIdx = yaml.indexOf('\n  build:');
  const deployIdx = yaml.indexOf('\n  deploy:');
  assert.ok(buildIdx !== -1, 'must declare a build job');
  assert.ok(deployIdx !== -1, 'must declare a deploy job');
  assert.ok(buildIdx < deployIdx, 'build job must be declared before the deploy job');

  // The deploy job waits on build.
  assert.match(yaml, /needs:\s*build/, 'deploy job must depend on build via needs: build');

  // The site is assembled and the artifact uploaded ONLY in build. Rerunning the
  // failed deploy job then reuses the existing artifact and never uploads a second
  // "github-pages" artifact (the Multiple-artifacts footgun of a single job).
  // 조립기 스크립트 경로는 push.paths에도 적혀 있으므로(#888), 실행 지점을 세려면 파일명이
  // 아니라 `node <경로>` 호출 자체를 봐야 한다.
  const assembleCommand = 'node src/generator/publish/assemble-site.js';
  const assembleIdx = yaml.indexOf(assembleCommand);
  const uploadIdx = yaml.indexOf('upload-pages-artifact');
  const deployPagesIdx = yaml.indexOf('deploy-pages');
  assert.ok(assembleIdx > buildIdx && assembleIdx < deployIdx, 'assemble-site must run in the build job only');
  assert.ok(uploadIdx > buildIdx && uploadIdx < deployIdx, 'upload-pages-artifact must run in the build job only');
  assert.ok(deployPagesIdx > deployIdx, 'deploy-pages must run in the deploy job');
  assert.equal(yaml.indexOf(assembleCommand, assembleIdx + 1), -1, 'assemble-site must be invoked exactly once');
  assert.equal(yaml.indexOf('upload-pages-artifact', uploadIdx + 1), -1, 'upload-pages-artifact must appear exactly once');
});

test('Site 02 deploy preserves the single pages concurrency group, triggers, and permissions', () => {
  const yaml = fs.readFileSync(workflowPath, 'utf8');

  assert.match(yaml, /group: pages/);
  assert.match(yaml, /cancel-in-progress: false/);
  assert.match(yaml, /^\s*workflow_dispatch:/m);
  assert.match(yaml, /pages: write/);
  assert.match(yaml, /id-token: write/);
  // The github-pages environment (with the deployed page URL) lives on the deploy job.
  assert.match(yaml, /name: github-pages/);
  assert.match(yaml, /url: \$\{\{ steps\.deployment\.outputs\.page_url \}\}/);
});

// #888 — 서빙 결과를 정하는 입력이 push.paths에서 빠져 배포를 못 깨우던 회귀를 막는다.
test('Site 02 requires a live browser check after deployment and preserves failure evidence', () => {
  const yaml = fs.readFileSync(workflowPath, 'utf8');
  const verify = yaml.slice(yaml.indexOf('\n  verify-deployed-layout:'));
  assert.match(verify, /needs: deploy/);
  assert.match(verify, /DEPLOYED_SITE_URL: \$\{\{ needs\.deploy\.outputs\.page_url \}\}/);
  assert.match(verify, /test -n "\$DEPLOYED_SITE_URL"/);
  assert.match(verify, /npm run test:browser/);
  assert.doesNotMatch(verify, /continue-on-error: true/);
  assert.match(verify, /if: always\(\)/);
  assert.match(verify, /path: \.tmp\/deployed-layout\//);
  assert.match(verify, /include-hidden-files: true/);
});

test('Site 02 deploy triggers on every input that decides what gets served', () => {
  const yaml = fs.readFileSync(workflowPath, 'utf8');
  const filters = pushPathFilters(yaml);

  for (const input of ['src/generator/publish/article-explorer.js', 'src/generator/publish/homepage-data.js', 'src/shared/config/newsletter-policy.json', 'src/shared/data/homepage-reading.json']) {
    assert.ok(isCoveredByPathFilters(input, filters), input);
  }
  assert.ok(filters.includes('index.html'), 'root index.html must stay in the trigger list');
  assert.ok(filters.includes('articles/**'), 'articles/** must stay in the trigger list');

  // 조립기 스크립트 자체도 서빙 결과를 결정하는 입력이다. 빠지면 복사 동작만 바꾸는 변경이
  // 배포를 깨우지 못한다.
  assert.ok(
    isCoveredByPathFilters('src/generator/publish/assemble-site.js', filters),
    `the assembler script decides what gets served, so push.paths must trigger on it. Current push.paths: ${filters.join(', ')}`
  );
});
