// GitHub Pages Actions 배포용 정적 사이트 조립기(#262 phase 6).
//
// 저장소 루트에는 index.html만 남고, 그 외 모든 공개 출력물은 articles/ 아래에 있다.
// 이 스크립트는 _site/ 디렉터리를 다음과 같이 구성해 서빙 URL을 보존한다:
//   _site/index.html        <- 루트 index.html
//   _site/<...>             <- articles/<...> 전체 내용(루트로 평탄화)
//   _site/.nojekyll         <- Jekyll 처리 비활성화
//
// 결과적으로 서빙 URL(/, /newsletters/..., /content/..., /css/..., /assets/...,
// /data/newsletters.json, /sitemap.xml, /robots.txt, /archive.html 등)은 이동 전과 동일하다.
//
// 공개 인덱스로 홈 데이터를 생성하고 공통 footer 링크를 보강한다(네트워크/API 호출 없음).
// import 가능하며 CLI로도 실행된다.

const fs = require('fs');
const path = require('path');

const { writeArticleExplorer } = require('./article-explorer');
const { writeHomepageData } = require('./homepage-data');

const ARTICLES_DIR = 'articles';
const ROOT_INDEX = 'index.html';
const AI_ENGINEERING_PAGE = path.join('learning', 'ai-engineering', 'index.html');
const AI_ENGINEERING_LABEL = 'AI Engineering Lab';

function escapeRegExp(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// footer 보강에 쓰는 pattern들. 모두 global flag가 없어 호출 간에 상태를 남기지 않으므로
// 파일마다 다시 만들지 않고 module scope에 둔다.
const SITE_FOOTER = /<footer\b[^>]*\bclass=(['"])[^'"]*\bsite-footer\b[^'"]*\1[^>]*>[\s\S]*?<\/footer>/i;
// 이미 있는 링크는 attribute 순서가 아니라 label 텍스트로 찾는다. label에 정규식 metacharacter가
// 들어와도 문자 그대로 비교하도록 escape한다.
const EXISTING_LEARNING_LINK = new RegExp(`<a\\b[^>]*>${escapeRegExp(AI_ENGINEERING_LABEL)}</a>`, 'i');
// 리소스 컬럼도 줄 시작 여부에 의존하지 않고 찾는다. 앞의 들여쓰기는 있으면 그대로 물려받는다.
const FOOTER_RESOURCE_TITLE = /([ \t]*)<span class="footer-col-title">리소스<\/span>/;
const FOOTER_OPENING = /^<footer\b[^>]*>/i;

function copyDirContents(srcDir, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirContents(srcPath, destPath);
    } else if (entry.isSymbolicLink()) {
      // 심볼릭 링크는 대상 파일을 그대로 복사한다(배포물에 링크를 남기지 않는다).
      fs.copyFileSync(fs.realpathSync(srcPath), destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function posixPath(value) {
  return String(value).split(path.sep).join('/');
}

// 과거 newsletter HTML은 생성 산출물 보존 정책상 footer 링크 하나를 위해 다시 쓰지 않는다.
// 대신 배포용 사본에만 공통 리소스 링크를 보강한다. 새 renderer가 이미 링크를 출력하는
// 페이지는 기대 상대경로로 정규화만 하며 중복 링크를 만들지 않는다.
//
// site-footer를 못 찾으면 던진다(fail closed). 링크가 조용히 빠진 페이지를 배포하는 것보다
// 배포를 멈추는 쪽이 안전하다. pageLabel은 어느 페이지가 계약을 깼는지 알리는 용도라 필수다.
//
// 링크 탐지와 리소스 컬럼 탐지는 둘 중 하나만 어긋나도 같은 링크가 한 번 더 주입되므로,
// 두 pattern 모두 attribute 순서·줄바꿈에 의존하지 않게 module scope에 정의해 두었다.
function withLearningFooterLink(html, href, pageLabel) {
  const input = String(html || '');
  const footerMatch = input.match(SITE_FOOTER);
  if (!footerMatch) {
    throw new Error(`assemble-site: ${pageLabel} has no site-footer; cannot add the ${AI_ENGINEERING_LABEL} link`);
  }

  const newline = input.includes('\r\n') ? '\r\n' : '\n';
  const link = `<a class="footer-link" href="${href}">${AI_ENGINEERING_LABEL}</a>`;
  let footer = footerMatch[0];

  if (EXISTING_LEARNING_LINK.test(footer)) {
    footer = footer.replace(EXISTING_LEARNING_LINK, link);
  } else if (FOOTER_RESOURCE_TITLE.test(footer)) {
    footer = footer.replace(FOOTER_RESOURCE_TITLE, (line, indent) => `${line}${newline}${indent}${link}`);
  } else {
    footer = footer.replace(
      FOOTER_OPENING,
      opening => `${opening}${newline}    <div class="content-wrap legacy-footer-resources">${newline}      ${link}${newline}    </div>`
    );
  }

  return `${input.slice(0, footerMatch.index)}${footer}${input.slice(footerMatch.index + footerMatch[0].length)}`;
}

function addLearningFooterLinks(outDir) {
  const learningPage = path.join(outDir, AI_ENGINEERING_PAGE);
  let updated = 0;

  function visit(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        visit(file);
        continue;
      }
      if (!entry.isFile() || path.extname(entry.name).toLowerCase() !== '.html') continue;

      const before = fs.readFileSync(file, 'utf8');
      const href = posixPath(path.relative(path.dirname(file), learningPage)) || 'index.html';
      let after = withLearningFooterLink(before, href, posixPath(path.relative(outDir, file)));
      // 과거 발행 파일은 보존하고 배포용 사본에만 언어 선택 스크립트를 보강한다.
      if (/class="[^"]*\bhomepage-nav-links\b/.test(after) && !/<script\b[^>]*src=["'][^"']*assets\/js\/site-header\.js["']/i.test(after)) {
        const script = posixPath(path.relative(path.dirname(file), path.join(outDir, 'assets', 'js', 'site-header.js')));
        after = after.replace(/<\/body>/i, `  <script src="${script}" defer></script>\n</body>`);
      }
      if (after === before) continue;
      fs.writeFileSync(file, after, 'utf8');
      updated += 1;
    }
  }

  visit(outDir);
  return updated;
}

function assembleSite({ root = process.cwd(), out } = {}) {
  if (!out) throw new Error('assembleSite requires an output directory (out)');
  const outDir = path.resolve(root, out);

  // 깨끗한 출력물을 위해 기존 _site를 비운다.
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  const copied = [];

  const rootIndexPath = path.join(root, ROOT_INDEX);
  if (!fs.existsSync(rootIndexPath)) {
    throw new Error(`assembleSite: root ${ROOT_INDEX} is required but missing`);
  }
  fs.copyFileSync(rootIndexPath, path.join(outDir, ROOT_INDEX));
  copied.push(ROOT_INDEX);

  const articlesDir = path.join(root, ARTICLES_DIR);
  if (!fs.existsSync(articlesDir)) {
    throw new Error(`assembleSite: ${ARTICLES_DIR}/ is required but missing`);
  }
  copyDirContents(articlesDir, outDir);
  copied.push(`${ARTICLES_DIR}/**`);

  writeHomepageData(outDir);
  writeArticleExplorer(outDir);
  const footerLinksUpdated = addLearningFooterLinks(outDir);

  // GitHub Pages가 _ 로 시작하는 디렉터리/파일을 Jekyll로 처리하지 않도록 한다.
  fs.writeFileSync(path.join(outDir, '.nojekyll'), '', 'utf8');

  return { outDir, copied, footerLinksUpdated };
}

function parseArgs(argv) {
  const args = { out: '_site' };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--out' && argv[i + 1]) {
      args.out = argv[++i];
    }
  }
  return args;
}

function main() {
  const args = parseArgs(process.argv);
  const result = assembleSite({ root: process.cwd(), out: args.out });
  console.log(`Assembled static site into ${result.outDir} (${result.copied.join(', ')}).`);
}

if (require.main === module) {
  main();
}

module.exports = {
  assembleSite,
  withLearningFooterLink,
  addLearningFooterLinks
};
