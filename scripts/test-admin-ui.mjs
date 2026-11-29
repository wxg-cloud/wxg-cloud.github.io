import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const artifacts = resolve(root, '.artifacts/admin-ui');
const port = process.env.TOOLBOX_TEST_PORT || '4176';
const origin = 'http://127.0.0.1:' + port;
await mkdir(artifacts, { recursive: true });
const fixture = await mkdtemp(resolve(artifacts, 'fixture-'));
for (const name of ['admin', 'assets', 'content', 'scripts', 'items', 'demos']) await cp(resolve(root, name), resolve(fixture, name), { recursive: true });
for (const name of ['index.html', '404.html', 'package.json', 'robots.txt', 'sitemap.xml']) await cp(resolve(root, name), resolve(fixture, name));
const server = spawn(process.execPath, ['scripts/serve.mjs'], { cwd: fixture, env: { ...process.env, TOOLBOX_PORT: port }, stdio: ['ignore', 'pipe', 'pipe'] });
let browser;
const errors = [];
let serverErrors = '';
server.stderr.on('data', chunk => { serverErrors += chunk; });
try {
  await new Promise((resolveStart, reject) => {
    const timer = setTimeout(() => reject(new Error('Admin test server timed out: ' + serverErrors)), 10000);
    server.stdout.once('data', () => { clearTimeout(timer); resolveStart(); });
    server.once('exit', code => { clearTimeout(timer); reject(new Error('Admin server exited: ' + code + ' ' + serverErrors)); });
  });
  browser = await chromium.launch({ headless: true, ...(process.env.TOOLBOX_BROWSER ? { executablePath: process.env.TOOLBOX_BROWSER } : {}) });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1050 } });
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => dialog.accept());
  await page.goto(origin + '/admin/');
  await page.locator('#workspace').waitFor({ state: 'visible' });
  assert.equal(await page.locator('.item-button').count(), 3);
  await page.screenshot({ path: resolve(artifacts, 'desktop.png') });
  const originalName = await page.locator('[name=name]').inputValue();
  await page.locator('[name=name]').fill(originalName + '（后台测试）');
  await page.locator('[data-section-id="features"] [data-section-field="title"]').fill('功能亮点');
  await page.locator('[data-section-id="usage"] [data-section-field="title"]').fill('快速上手');
  await page.locator('[data-section-id="notes"] [data-section-field="title"]').fill('');
  await page.locator('[data-section-id="environment"] textarea').fill('');
  await page.locator('#save').click();
  await page.waitForFunction(() => document.getElementById('save-state').textContent.startsWith('内容已同步'));
  assert((await readFile(resolve(fixture, 'index.html'), 'utf8')).includes(originalName + '（后台测试）'));
  assert((await readFile(resolve(fixture, 'items/word-to-pdf/index.html'), 'utf8')).includes(originalName + '（后台测试）'));
  const editedPage = await readFile(resolve(fixture, 'items/word-to-pdf/index.html'), 'utf8');
  assert(editedPage.includes('<h2>功能亮点</h2>') && editedPage.includes('href="#usage">快速上手</a>'));
  assert(!editedPage.includes('id="environment"') && !editedPage.includes('<h2>注意事项</h2>'));
  await page.reload();
  await page.locator('#workspace').waitFor({ state: 'visible' });
  assert.equal(await page.locator('[name=name]').inputValue(), originalName + '（后台测试）');
  assert.equal(await page.locator('[data-section-id="features"] [data-section-field="title"]').inputValue(), '功能亮点');
  await page.locator('[data-section-id="features"]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: resolve(artifacts, 'editable-sections.png') });

  // Add a fully custom block, change its order, hide it and remove it again.
  await page.locator('#add-section').click();
  let custom = page.locator('.section-editor').last();
  await custom.locator('[data-section-field="title"]').fill('自定义栏目');
  await custom.locator('textarea').fill('自己的介绍文字');
  await custom.locator('[data-section-action="up"]').click();
  custom = page.locator('.section-editor').filter({ has: page.locator('h3', { hasText: '自定义栏目' }) });
  await custom.locator('[data-section-field="visible"]').uncheck();
  await page.locator('#save').click();
  await page.waitForFunction(() => document.getElementById('save-state').textContent.startsWith('内容已同步'));
  assert(!(await readFile(resolve(fixture, 'items/word-to-pdf/index.html'), 'utf8')).includes('自定义栏目'));
  await custom.locator('[data-section-field="visible"]').check();
  await page.locator('#save').click();
  await page.waitForFunction(() => document.getElementById('save-state').textContent.startsWith('内容已同步'));
  assert((await readFile(resolve(fixture, 'items/word-to-pdf/index.html'), 'utf8')).includes('<h2>自定义栏目</h2>'));
  await custom.locator('[data-section-action="remove"]').click();

  // Nothing in the detail area is required, even for a newly added item.
  await page.locator('#add').click();
  for (const [name, value] of Object.entries({ name: '无详情内容', slug: 'no-details', description: '只填写基本信息也能保存。' })) await page.locator('[name=' + name + ']').fill(value);
  await page.locator('#save').click();
  await page.waitForFunction(() => document.getElementById('save-state').textContent.startsWith('内容已同步'));
  assert(!(await readFile(resolve(fixture, 'items/no-details/index.html'), 'utf8')).includes('class="content-section"'));
  await page.locator('#delete').click();
  await page.locator('#save').click();
  await page.waitForFunction(() => document.getElementById('save-state').textContent.startsWith('内容已同步'));

  await page.locator('#add').click();
  for (const [name, value] of Object.entries({ name: '浏览器测试福利', slug: 'browser-test-benefit', description: '用于验证后台完整增改流程。' })) {
    await page.locator('[name=' + name + ']').fill(value);
  }
  await page.locator('[name=category]').selectOption('ai-benefits');
  for (const [id, value] of Object.entries({ benefits: '第一项福利\n第二项福利', conditions: '完成认证', validity: '领取后一个月', deadline: '以活动页面为准' })) await page.locator('[data-section-id="' + id + '"] textarea').fill(value);
  await page.locator('#save').click();
  await page.waitForFunction(() => document.getElementById('save-state').textContent.startsWith('内容已同步'));
  assert.equal(JSON.parse(await readFile(resolve(fixture, 'content/catalog.json'), 'utf8')).length, 4);
  assert((await readFile(resolve(fixture, 'items/browser-test-benefit/index.html'), 'utf8')).includes('领取条件'));
  await page.locator('#move-down').click();
  await page.locator('#save').click();
  await page.waitForFunction(() => document.getElementById('save-state').textContent.startsWith('内容已同步'));
  assert.equal(JSON.parse(await readFile(resolve(fixture, 'content/catalog.json'), 'utf8'))[1].slug, 'browser-test-benefit');
  await page.locator('#duplicate').click();
  assert.equal(await page.locator('.item-button').count(), 5);
  await page.locator('#delete').click();
  assert.equal(await page.locator('.item-button').count(), 4);
  await page.locator('#filter').fill('浏览器测试');
  assert.equal(await page.locator('.item-button').count(), 1);
  await page.locator('.item-button').click();
  await page.locator('[name=slug]').fill('renamed-browser-benefit');
  await page.locator('#save').click();
  await page.waitForFunction(() => document.getElementById('save-state').textContent.startsWith('内容已同步'));
  await assert.rejects(readFile(resolve(fixture, 'items/browser-test-benefit/index.html')), { code: 'ENOENT' });
  assert((await readFile(resolve(fixture, 'items/renamed-browser-benefit/index.html'), 'utf8')).includes('浏览器测试福利'));

  await page.locator('[name=name]').fill('未保存的草稿');
  await page.reload();
  await page.locator('#draft-notice').waitFor({ state: 'visible' });
  await page.locator('#restore-draft').click();
  assert.equal(await page.locator('[name=name]').inputValue(), '未保存的草稿');
  await page.locator('#reload').click();
  await page.waitForFunction(() => document.getElementById('status').textContent === '已重新载入最新内容。');

  await page.locator('[name=name]').fill('本窗口的编辑');
  const external = JSON.parse(await readFile(resolve(fixture, 'content/catalog.json'), 'utf8'));
  external[0].name = '另一窗口的新内容';
  await writeFile(resolve(fixture, 'content/catalog.json'), JSON.stringify(external, null, 2));
  await page.locator('#save').click();
  await page.waitForFunction(() => document.getElementById('status').dataset.kind === 'error');
  assert((await page.locator('#status').textContent()).includes('另一窗口'));
  assert.equal(JSON.parse(await readFile(resolve(fixture, 'content/catalog.json'), 'utf8'))[0].name, '另一窗口的新内容');
  await page.locator('#reload').click();
  await page.waitForFunction(() => document.getElementById('status').textContent === '已重新载入最新内容。');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: resolve(artifacts, 'mobile.png') });
  await page.locator('.section-editor').first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: resolve(artifacts, 'sections-mobile.png') });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Mobile layout must not scroll horizontally');
  await page.locator('#theme-toggle').click();
  await page.screenshot({ path: resolve(artifacts, 'mobile-dark.png') });
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.screenshot({ path: resolve(artifacts, 'desktop-dark.png') });

  // Simulate static hosting without a local API; exercise online authentication UI.
  const online = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  online.on('pageerror', error => errors.push(error.message));
  await online.route('**/api/catalog', route => route.fulfill({ status: 404, contentType: 'application/json', body: '{}' }));
  await online.route('https://api.github.com/**', route => {
    const path = new URL(route.request().url()).pathname;
    const body = path.includes('/contents/') ? { encoding: 'base64', content: Buffer.from(JSON.stringify(external)).toString('base64') } : { object: { sha: 'test-head' } };
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  });
  await online.goto(origin + '/admin/');
  await online.locator('#connect-panel').waitFor({ state: 'visible' });
  await online.screenshot({ path: resolve(artifacts, 'github-login.png') });
  await online.locator('#token').fill('test-browser-token');
  await online.locator('#connect').click();
  await online.locator('#workspace').waitFor({ state: 'visible' });
  assert.equal(await online.locator('#token').inputValue(), '');
  assert.equal(await online.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }).includes('test-browser-token')), false);
  await online.locator('#disconnect').click();
  await online.locator('#connect-panel').waitFor({ state: 'visible' });

  assert.deepEqual(errors, [], 'No browser runtime errors');
  console.log('Admin browser checks passed: optional details, editable headings, custom blocks, hidden/removed/reordered blocks, edit, add, benefits, order, duplicate, delete, rename, drafts, conflicts, mobile, dark mode and GitHub login.');
  console.log('Screenshots: ' + artifacts);
} finally {
  if (browser) await browser.close();
  server.kill();
  await new Promise(resolveExit => { if (server.exitCode !== null) resolveExit(); else server.once('exit', resolveExit); });
  await rm(fixture, { recursive: true, force: true });
}
