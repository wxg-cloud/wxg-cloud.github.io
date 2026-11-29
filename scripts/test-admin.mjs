import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, readFile, writeFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { items as original } from '../content/catalog.mjs';
import { validateCatalog } from '../content/schema.mjs';
import { generateSite } from './render.mjs';
import { createAdminApi } from './admin-api.mjs';
import { connectGitHub } from '../admin/stores.mjs';
import { getSections } from '../content/sections.mjs';

const sample = (slug = 'test-resource') => ({ slug, name: '中文测试资源', category: 'resource', icon: 'book', color: 'sage', description: '这是一条测试内容。', tags: ['测试'], features: ['支持编辑'], steps: ['打开入口'], url: 'https://example.com/' });

test('catalog validation and HTML escaping reject unsafe data', () => {
  assert.equal(validateCatalog(original), original);
  assert.deepEqual(validateCatalog([]), []);
  for (const change of [item => { item.slug = '../index'; }, item => { item.url = 'javascript:alert(1)'; }, item => { item.local = true; item.url = 'demos/../../'; }, item => { item.icon = 'bad'; }, item => { item.features = null; }, item => { item.tags = 'invalid'; }, item => { item.category = 'all'; }, item => { item.name = 'x'.repeat(121); }, item => { item.url = 'https://user:secret@example.com'; }]) {
    const item = sample(); change(item); assert.throws(() => validateCatalog([item]));
  }
  assert.throws(() => validateCatalog([sample(), sample()]));
  const item = sample(); item.name = '<img src=x onerror=alert(1)>'; item.description = '<script>alert(1)</script>';
  const files = generateSite([item]);
  assert(files['index.html'].includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert(!files['index.html'].includes('<img src=x'));
  assert(files['items/test-resource/index.html'].includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert(!files['sitemap.xml'].includes('/admin/'));
  assert(files['robots.txt'].includes('Disallow: /admin/'));
});

test('detail sections are optional and legacy headings remain compatible', () => {
  for (const category of ['tool', 'ai-benefits']) {
    const item = sample(); item.category = category;
    delete item.features; delete item.steps;
    validateCatalog([item]);
    const html = generateSite([item])['items/test-resource/index.html'];
    assert(!html.includes('class="content-section"'));
    assert(!html.includes('class="sidebar-heading"'));
  }
  assert.equal(getSections(original[0])[0].title, '功能用途');
  const item = sample(); item.sections = [];
  assert(!generateSite([item])['items/test-resource/index.html'].includes('class="content-section"'), 'An empty override must not restore legacy blocks');
});

test('custom headings, omitted headings, blank bodies and hidden sections render correctly', () => {
  const item = sample(); item.sections = [
    { id: 'features', title: '功能亮点', type: 'list', content: '亮点一\n亮点二' },
    { id: 'usage', title: '快速上手', type: 'steps', content: '第一步' },
    { id: 'without-heading', title: '', type: 'text', content: '没有标题也能显示正文\n第二行' },
    { id: 'empty', title: '不要显示空栏目', type: 'text', content: ' \n ' },
    { id: 'hidden', title: '已隐藏的栏目', type: 'text', content: '暂不公开', hidden: true },
    { id: 'custom', title: '<img src=x onerror=alert(1)>', type: 'code', content: '<script>bad()</script>' },
  ];
  const html = generateSite([item])['items/test-resource/index.html'];
  assert(html.includes('<h2>功能亮点</h2>'));
  assert(html.includes('href="#features">功能亮点</a>'));
  assert(html.includes('<h2>快速上手</h2>'));
  assert(html.includes('id="without-heading"><p>没有标题也能显示正文<br>第二行</p>'));
  assert(!html.includes('href="#without-heading"'));
  assert(!html.includes('不要显示空栏目') && !html.includes('暂不公开'));
  assert(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert(html.includes('&lt;script&gt;bad()&lt;/script&gt;'));
  assert(!html.includes('<img src=x'));
  for (const change of [sections => { sections[0].title = 5; }, sections => { sections[0].type = 'html'; }, sections => { sections[0].content = null; }, sections => { sections[0].id = 'main'; }, sections => { sections[1].id = 'features'; }, sections => { sections[0].hidden = 'false'; }]) {
    const bad = structuredClone(item); change(bad.sections); assert.throws(() => validateCatalog([bad]));
  }
});

async function localFixture(t) {
  const root = await mkdtemp(resolve(tmpdir(), 'toolbox-admin-'));
  const initial = [sample()];
  await mkdir(resolve(root, 'content'), { recursive: true });
  await mkdir(resolve(root, 'items/test-resource'), { recursive: true });
  await writeFile(resolve(root, 'content/catalog.json'), JSON.stringify(initial));
  await writeFile(resolve(root, 'items/test-resource/index.html'), generateSite(initial)['items/test-resource/index.html']);
  const api = createAdminApi(root);
  const server = createServer(api);
  await new Promise(resolveStart => server.listen(0, '127.0.0.1', resolveStart));
  const origin = 'http://127.0.0.1:' + server.address().port;
  t.after(async () => { await new Promise(resolveClose => server.close(resolveClose)); await rm(root, { recursive: true, force: true }); });
  const data = await (await fetch(origin)).json();
  const put = (items, version = data.version, headers = {}) => fetch(origin, { method: 'PUT', headers: { Origin: origin, 'Content-Type': 'application/json', 'X-Toolbox-CSRF': data.csrf, ...headers }, body: JSON.stringify({ items, version }) });
  return { root, origin, data, put };
}

test('local API saves, renames, deletes and rejects stale writes', async t => {
  const { root, data, put } = await localFixture(t);
  const update = [sample('renamed'), sample('second')];
  update[0].sections = [{ id: 'features', title: '自定义标题', type: 'text', content: '自己的正文' }];
  delete update[0].features; delete update[0].steps;
  const result = await put(update);
  assert.equal(result.status, 200);
  const saved = await result.json();
  assert.notEqual(saved.version, data.version);
  assert.deepEqual(JSON.parse(await readFile(resolve(root, 'content/catalog.json'), 'utf8')), update);
  assert((await readFile(resolve(root, 'index.html'), 'utf8')).includes('中文测试资源'));
  assert((await stat(resolve(root, 'items/renamed/index.html'))).isFile());
  assert((await readFile(resolve(root, 'items/renamed/index.html'), 'utf8')).includes('<h2>自定义标题</h2>'));
  await assert.rejects(stat(resolve(root, 'items/test-resource/index.html')), { code: 'ENOENT' });
  assert.equal((await put([sample('lost-update')])).status, 409);
  const remove = await put([], saved.version);
  assert.equal(remove.status, 200);
  assert.deepEqual(JSON.parse(await readFile(resolve(root, 'content/catalog.json'), 'utf8')), []);
  await assert.rejects(stat(resolve(root, 'items/renamed/index.html')), { code: 'ENOENT' });
});

test('local API blocks cross-origin, missing CSRF, invalid payloads and failed preparations', async t => {
  const { root, origin, data, put } = await localFixture(t);
  assert.equal((await put([sample()], data.version, { Origin: 'https://attacker.invalid' })).status, 403);
  assert.equal((await put([sample()], data.version, { 'X-Toolbox-CSRF': '' })).status, 403);
  assert.equal((await fetch(origin, { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403);
  const bad = sample(); bad.url = 'javascript:alert(1)';
  assert.equal((await put([bad])).status, 422);
  assert.equal((await fetch(origin, { method: 'PUT', headers: { Origin: origin, 'X-Toolbox-CSRF': data.csrf, 'Content-Type': 'application/json' }, body: 'null' })).status, 400);
  assert.equal((await put([sample()], data.version, { 'Content-Type': 'text/plain' })).status, 415);
  const missingLocal = sample(); missingLocal.local = true; missingLocal.url = 'demos/word-to-pdf/';
  assert.equal((await put([missingLocal])).status, 500);
  assert.deepEqual(JSON.parse(await readFile(resolve(root, 'content/catalog.json'), 'utf8')), [sample()]);
  const oversized = await fetch(origin, { method: 'PUT', headers: { Origin: origin, 'X-Toolbox-CSRF': data.csrf, 'Content-Type': 'application/json' }, body: ' '.repeat(2 * 1024 * 1024 + 1) });
  assert.equal(oversized.status, 413);
});

test('local API allows only one writer for a catalog version', async t => {
  const { put } = await localFixture(t);
  const results = await Promise.all([put([sample('first')]), put([sample('second')])]);
  assert.deepEqual(results.map(x => x.status).sort(), [200, 409]);
});

function githubMock({ conflict = false, race = false } = {}) {
  const calls = [];
  let head = 'original-head';
  let reads = 0;
  let rejected = false;
  const fetchImpl = async (url, options) => {
    const path = url.replace('https://api.github.com/repos/example/site', '');
    const body = options.body ? JSON.parse(options.body) : undefined;
    calls.push({ path, method: options.method, body });
    assert.equal(options.headers.Authorization, 'Bearer test-token');
    let data = {}; let status = 200;
    if (path.startsWith('/git/ref/heads/')) { reads++; data = { object: { sha: conflict && reads > 1 ? 'external-head' : head } }; }
    else if (path.startsWith('/contents/')) data = { encoding: 'base64', content: Buffer.from(JSON.stringify([sample()])).toString('base64') };
    else if (path.startsWith('/git/commits/') && options.method === 'GET') data = { tree: { sha: 'original-tree' } };
    else if (path === '/git/trees') data = { sha: 'new-tree' };
    else if (path === '/git/commits') data = { sha: 'new-commit' };
    else if (path.startsWith('/git/refs/heads/')) { if (race) { status = 422; rejected = true; } else { assert.equal(body.force, false); head = body.sha; } }
    else throw new Error('Unexpected GitHub request: ' + path);
    return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  };
  return { calls, fetchImpl, head: () => head, rejected: () => rejected };
}

test('GitHub publish writes data and generated pages in one non-forced commit', async () => {
  const mock = githubMock();
  const store = await connectGitHub({ repo: 'example/site', branch: 'main', token: 'test-token', fetchImpl: mock.fetchImpl });
  const result = await store.save([sample('renamed')], store.initial.version);
  assert.equal(result.version, 'new-commit');
  assert.equal(mock.head(), 'new-commit');
  const tree = mock.calls.find(x => x.path === '/git/trees').body;
  assert.equal(tree.base_tree, 'original-tree');
  assert(tree.tree.some(x => x.path === 'content/catalog.json' && JSON.parse(x.content)[0].name === '中文测试资源'));
  assert(tree.tree.some(x => x.path === 'items/renamed/index.html' && x.content.includes('中文测试资源')));
  assert(tree.tree.some(x => x.path === 'items/test-resource/index.html' && x.sha === null));
  assert(!JSON.stringify(tree).includes('test-token'));
});

test('GitHub refuses stale branches and races without forcing an update', async () => {
  for (const config of [{ conflict: true }, { race: true }]) {
    const mock = githubMock(config);
    const store = await connectGitHub({ repo: 'example/site', branch: 'main', token: 'test-token', fetchImpl: mock.fetchImpl });
    await assert.rejects(store.save([sample('renamed')], store.initial.version));
    assert.equal(mock.head(), 'original-head');
    if (config.conflict) assert.equal(mock.calls.filter(x => x.method !== 'GET').length, 0);
    else assert(mock.rejected());
  }
});
