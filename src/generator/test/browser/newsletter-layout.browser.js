const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { chromium } = require('playwright');
const { assembleSite } = require('../../publish/assemble-site');

const root = path.resolve(__dirname, '../../../..');
const issuePattern = /^\d{4}-(?:W\d{2}|\d{2}-\d{2})$/;
const deployedUrl = process.env.DEPLOYED_SITE_URL;
const reportDir = path.join(root, '.tmp', 'deployed-layout');

function publishedPages(site) {
  return ['newsletters', 'en/newsletters'].flatMap(prefix =>
    fs.readdirSync(path.join(site, prefix), { withFileTypes: true })
      .filter(entry => entry.isDirectory() && issuePattern.test(entry.name))
      .map(entry => `${prefix}/${entry.name}/index.html`)
      .filter(file => fs.existsSync(path.join(site, file)))
  ).sort();
}

async function checkImages(page) {
  const images = await page.locator('.article-image').evaluateAll(elements => elements.map(img => {
    const rect = img.getBoundingClientRect();
    const parent = img.parentElement;
    const style = getComputedStyle(parent);
    return {
      src: img.getAttribute('src'), width: rect.width, height: rect.height,
      available: parent.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
      loaded: img.complete && img.naturalWidth > 0
    };
  }));
  for (const img of images) {
    assert.ok(img.loaded, `image failed to load: ${img.src}`);
    assert.ok(img.available > 200, `article media unexpectedly narrow: ${JSON.stringify(img)}`);
    assert.ok(Math.abs(img.width - img.available) <= 2, `image must fill article width: ${JSON.stringify(img)}`);
    assert.ok(Math.abs(img.height - img.width * 9 / 16) <= 2, `image must retain 16:9 size: ${JSON.stringify(img)}`);
  }
  return images;
}

async function checkMenu(page) {
  const button = page.locator('.language-button');
  await button.click();
  assert.equal(await button.getAttribute('aria-expanded'), 'true');
  const menu = page.locator('.language-options');
  assert.ok(await menu.isVisible(), 'language menu must open');
  const bounds = await page.locator('.language-options, .language-options a').evaluateAll(elements =>
    elements.map(element => {
      const rect = element.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
      return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
        width: rect.width, height: rect.height, viewport: document.documentElement.clientWidth,
        viewportHeight: innerHeight, reachable: !!hit && element.contains(hit) };
    })
  );
  assert.equal(bounds.length, 3, 'menu must contain both language choices');
  for (const rect of bounds) {
    assert.ok(rect.width > 0 && rect.height > 0 && rect.left >= 0 && rect.right <= rect.viewport
      && rect.top >= 0 && rect.bottom <= rect.viewportHeight && rect.reachable,
    `language menu clipped or covered: ${JSON.stringify(rect)}`);
  }
  await button.click();
  assert.equal(await button.getAttribute('aria-expanded'), 'false');
  assert.equal(await menu.isVisible(), false);
}

test('published weekly and historical daily pages preserve full-size images and reachable language menus', { timeout: deployedUrl ? 1200000 : 240000 }, async t => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'newsletter-layout-'));
  let browser;
  let server;
  t.after(async () => {
    if (browser) await browser.close();
    if (server) {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
    fs.rmSync(temporary, { recursive: true, force: true });
  });
  const site = path.join(temporary, 'site');
  assembleSite({ root, out: site });
  const pages = publishedPages(site);
  assert.ok(pages.some(file => /\/\d{4}-\d{2}-\d{2}\//.test(file)), 'historical daily coverage required');
  for (const prefix of ['newsletters/', 'en/newsletters/']) {
    assert.ok(pages.filter(file => file.startsWith(prefix) && /-W\d{2}\//.test(file)).length > 1,
      `latest and earlier weekly issues required: ${prefix}`);
  }
  const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.mp4': 'video/mp4' };
  server = http.createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = path.resolve(site, `.${pathname.endsWith('/') ? `${pathname}index.html` : pathname}`);
    if (!file.startsWith(`${site}${path.sep}`) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404).end();
      return;
    }
    res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = deployedUrl ? new URL(deployedUrl).origin : `http://127.0.0.1:${server.address().port}`;
  const baseUrl = deployedUrl ? `${deployedUrl.replace(/\/$/, '')}/` : `${origin}/`;
  const results = [];
  if (deployedUrl) {
    fs.mkdirSync(reportDir, { recursive: true });
    t.after(() => fs.writeFileSync(path.join(reportDir, 'results.json'), JSON.stringify({ baseUrl, results }, null, 2)));
  }
  browser = await chromium.launch(process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : {});
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  // External availability is outside this layout contract. Local fallback SVGs are served unchanged.
  if (!deployedUrl) await page.route('**/*', route => {
    if (new URL(route.request().url()).origin === origin) return route.continue();
    if (route.request().resourceType() === 'image') {
      return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="gray"/></svg>' });
    }
    return route.abort();
  });
  let fallbackCount = 0;
  let imageCount = 0;
  const widths = deployedUrl ? [320] : [320, 390, 1280];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    for (const file of pages) {
      await t.test(`${width}px ${file}`, async () => {
        const result = { file, width, passed: false };
        results.push(result);
        try {
          const response = await page.goto(new URL(file, baseUrl).href);
          assert.equal(response.status(), 200);
          await page.locator('.language-button').waitFor();
          const columns = page.locator('.brief-columns');
          if (await columns.count()) {
            assert.equal(await columns.isVisible(), width >= 840);
            const rows = await page.locator('.brief-columns + .reader-brief-items li').evaluateAll(items =>
              items.map(item => ({
                fits: item.scrollWidth <= item.clientWidth + 1,
                linked: Boolean(document.getElementById(item.querySelector('a').hash.slice(1))),
                grid: getComputedStyle(item).display === 'grid'
              })));
            assert.ok(rows.length > 1);
            for (const row of rows) assert.deepEqual(row, { fits: true, linked: true, grid: width >= 840 });
          }
          // Force lazy images to load without changing their sizing or scrolling the header away.
          await page.locator('.article-image').evaluateAll(elements => Promise.all(elements.map(async img => {
            img.loading = 'eager';
            let timer;
            try {
              await Promise.race([
                img.decode(),
                new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`image load timeout: ${img.src}`)), 30000); })
              ]);
            } finally {
              clearTimeout(timer);
            }
          })));
          const images = await checkImages(page);
          const expectedImages = (fs.readFileSync(path.join(site, file), 'utf8').match(/class="article-image"/g) || []).length;
          assert.equal(images.length, expectedImages, 'all published article images must be present');
          imageCount += images.length;
          fallbackCount += images.filter(img => img.src.includes('/images/fallback/')).length;
          await checkMenu(page);
          result.images = images;
          result.passed = true;
        } catch (error) {
          result.error = error.message;
          if (deployedUrl) await page.screenshot({ path: path.join(reportDir, `${file.replaceAll('/', '-')}.png`), fullPage: true });
          throw error;
        }
      });
    }
  }
  assert.ok(imageCount > 0 && fallbackCount > 0, 'must exercise real article and fallback images');
  t.diagnostic(`${pages.length} published pages × ${widths.length} viewports; ${imageCount} image checks (${fallbackCount} fallback)`);
  if (deployedUrl) return;
  await t.test('home intro autoplays on every visit and keeps the final frame without controls', async t => {
    if (!await page.evaluate(() => document.createElement('video').canPlayType('video/mp4; codecs="avc1.42E01E"'))) {
      return t.skip('Browser lacks H.264 support');
    }
    await page.context().addCookies([{ name: 'camera_hal_intro_seen', value: '1', url: baseUrl }]);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const video = page.locator('.site-intro video');
    const playing = async () => {
      await page.waitForFunction(() => {
        const v = document.querySelector('.site-intro video');
        return v && !v.paused && v.currentTime > 0 && v.muted && !v.controls;
      });
      assert.equal(await video.count(), 1);
    };
    await page.goto(baseUrl);
    await playing();
    await page.locator('.site-intro-skip').click();
    await page.locator('.site-intro').waitFor({ state: 'detached' });
    await page.reload();
    await playing();
    // Let the 10-second clip finish naturally, including on servers without range support.
    await page.waitForFunction(() => document.querySelector('.site-intro video')?.ended, null, { timeout: 25000 });
    assert.ok(await video.isVisible());
    assert.equal(await video.evaluate(v => v.controls), false);
    assert.equal(await page.locator('.site-intro-skip').innerText(), '닫기');
    await page.goto(baseUrl + 'en/index.html');
    await playing();
    await page.goto(baseUrl + 'en/archive.html');
    await page.goBack();
    await playing();
    await page.context().clearCookies();
  });
  const { previewLimit, maxBytes, highlightLimit, readingLimit, pastIssueLimit } = require('../../../shared/config/newsletter-policy.json').homepage;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [file, data] of [['index.html', 'homepage.json'], ['en/index.html', 'homepage-en.json']]) {
    await t.test(file + ' uses a bounded preview and retains topic navigation', async () => {
      const requests = [];
      const capture = request => {
        if (request.resourceType() === 'fetch') requests.push(new URL(request.url()).pathname);
      };
      page.on('request', capture);
      try {
        await page.goto(baseUrl + file);
        const source = fs.readFileSync(path.join(site, file), 'utf8');
        const model = JSON.parse(fs.readFileSync(path.join(site, 'data', data)));
        assert.ok(source.includes('class="reader-issue-copy"'));
        assert.ok(await page.locator('.home-highlights li').count() <= highlightLimit);
        assert.equal(await page.locator('.home-highlights li').count(), model.highlights.length);
        assert.ok(await page.locator('.home-reading li').count() <= readingLimit);
        assert.equal(await page.locator('.home-past li').count(), pastIssueLimit);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        const cards = page.locator('#latest-grid .archive-card');
        await cards.first().waitFor();
        assert.equal(await page.locator('.site-intro').count(), 0);
        const checkThumbnails = async () => {
          const images = cards.locator('.card-thumb-img');
          assert.equal(await images.count(), await cards.count());
          await images.evaluateAll(nodes => Promise.all(nodes.map(img => {
            img.loading = 'eager';
            return img.decode();
          })));
          for (const image of await images.all()) {
            assert.ok(await image.isVisible(), 'article thumbnails including fallbacks must be visible');
          }
        };
        await checkThumbnails();
        const links = await page.locator('.home-story, #latest-grid .archive-card[href*="#"], .reader-actions a[href*="#"]').evaluateAll(nodes => nodes.map(node => node.href));
        assert.equal(new Set(links).size, links.length);
        for (const link of links) {
          const url = new URL(link);
          const article = fs.readFileSync(path.join(site, url.pathname), 'utf8');
          assert.ok(url.hash && article.includes('id="' + url.hash.slice(1) + '"'), link);
        }
        assert.ok(await cards.count() <= previewLimit);
        await page.locator('[data-latest-topic]:not([disabled]):not([data-latest-topic="all"])').first().click();
        assert.ok(await cards.count() > 0 && await cards.count() <= previewLimit);
        await checkThumbnails();
        const archive = new URL(await page.locator('#latest-archive').getAttribute('href'), page.url());
        assert.equal(archive.searchParams.get('topic'), new URL(page.url()).searchParams.get('topic'));
        await page.goBack();
        await page.locator('[data-latest-topic="all"][aria-pressed="true"]').waitFor();
        assert.deepEqual(requests, ['/data/' + data]);
        assert.ok(fs.statSync(path.join(site, 'data', data)).size <= maxBytes);
      } finally {
        page.off('request', capture);
      }
    });
  }
  for (const prefix of ['', 'en/']) {
    await t.test(prefix + 'topic navigation, lazy search and article history', async () => {
      const indexRequests = [];
      const capture = request => {
        if (request.url().includes('/data/search/')) indexRequests.push(request.url());
      };
      page.on('request', capture);
      try {
        await page.setViewportSize({ width: 320, height: 850 });
        await page.goto(baseUrl + prefix + 'index.html');
        await page.locator('.explore-links a[href="topics/index.html"]').click();
        await page.locator('.explore-topics a[href="driver/index.html"]').click();
        assert.ok(await page.locator('.explore-result').count() > 0);
        await page.locator('a[rel="next"]').click();
        assert.ok(page.url().endsWith('/driver/page-2.html'));
        await checkMenu(page);
        await page.locator('.language-button').click();
        const alternate = await page.locator('.language-options a:not([aria-current])').getAttribute('href');
        assert.equal(alternate, '/' + (prefix ? '' : 'en/') + 'topics/driver/page-2.html');
        await page.locator('.language-button').click();
        await page.locator('a[href="oldest.html"]').click();
        await page.locator('a[href$="search.html?topic=driver"]').click();
        assert.equal(await page.locator('[name=topic]').inputValue(), 'driver');
        assert.deepEqual(indexRequests, []);
        await page.fill('[name=q]', 'V4L2');
        await page.locator('#article-search button').click();
        await page.locator('.explore-result').first().waitFor();
        assert.ok(indexRequests.length > 0);
        assert.ok(page.url().includes('topic=driver'));
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        const first = await page.locator('.explore-result h2 a').first().getAttribute('href');
        await page.reload();
        assert.equal(await page.locator('.explore-result h2 a').first().getAttribute('href'), first);
        await page.locator('.explore-result h2 a').first().click();
        assert.ok(await page.evaluate(() => !!document.getElementById(location.hash.slice(1))));
        await page.locator('.article-history a[href*="timeline="]').first().click();
        await page.locator('.explore-result').first().waitFor();
        const dates = await page.locator('.explore-result time').allTextContents();
        assert.deepEqual(dates, dates.slice().sort());
        assert.equal(await page.locator('[name=sort]').inputValue(), 'oldest');
        assert.ok(await page.locator('.article-timeline').count());
        await page.goto(baseUrl + prefix + 'search.html?q=CameraX');
        await page.locator('a[rel="next"]').click();
        assert.equal(new URL(page.url()).searchParams.get('page'), '2');
        await page.locator('a[rel="prev"]').click();
        assert.equal(new URL(page.url()).searchParams.get('q'), 'CameraX');
        await page.fill('[name=q]', '<script>no-such-public-topic-998877');
        await page.locator('#article-search button').click();
        await page.locator('#search-status').filter({ hasText: /No matches|검색 결과가 없습니다/ }).waitFor();
        assert.equal(await page.locator('.explore-result').count(), 0);
        const unavailable = route => route.abort();
        await page.route('**/data/search/**', unavailable);
        try {
          await page.goto(baseUrl + prefix + 'search.html?q=CameraX');
          await page.locator('#search-status').filter({ hasText: /Search unavailable|검색 데이터를 불러오지/ }).waitFor();
          await page.locator('.explore-links a[href="topics/index.html"]').click();
          assert.ok(await page.locator('.explore-topics li').count() > 0);
        } finally {
          await page.unroute('**/data/search/**', unavailable);
        }
      } finally {
        page.off('request', capture);
      }
    });
  }
  // Prove the assertions catch the original bugs on an earlier issue, not just the latest.
  const olderIssue = pages.find(file => file.startsWith('newsletters/') && /-W\d{2}\//.test(file)
    && fs.readFileSync(path.join(site, file), 'utf8').includes('/images/fallback/'));
  assert.ok(olderIssue, 'an earlier weekly issue with a fallback image is required');
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto(`${origin}/${olderIssue}`);
  await page.locator('.article-image').evaluateAll(elements => Promise.all(elements.map(async img => {
    img.loading = 'eager';
    await img.decode();
  })));
  await t.test('detects the former 160×90 fallback regression', async () => {
    await page.addStyleTag({ content: '.newsletter-issue-page .article-image[src*="assets/images/fallback/"] { width: 160px; max-height: 90px; }' });
    await assert.rejects(() => checkImages(page), /image must fill article width/);
  });
  await t.test('detects the former 320px language menu clipping', async () => {
    await page.addStyleTag({ content: '@media(max-width:600px) { .language-selector { margin-inline-start: 0; } }' });
    await assert.rejects(() => checkMenu(page), /language menu clipped or covered/);
  });
});
