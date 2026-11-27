import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { categories, items } from '../content/catalog.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const files = ['index.html', '404.html', 'demos/word-to-pdf/index.html', ...items.map(item => `items/${item.slug}/index.html`)];
let links = 0;
for (const file of files) {
  const html = await readFile(resolve(root, file), 'utf8');
  assert(html.includes('lang="zh-CN"'), `${file}: missing language`);
  assert(!/分享|晓光/.test(html), `${file}: unwanted page text`);
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length, `${file}: duplicate IDs`);
  for (const match of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
    const href = match[1].replaceAll('&amp;', '&');
    if (/^(https?:|mailto:|data:)/.test(href)) continue;
    if (href.startsWith('#')) { assert(ids.includes(href.slice(1)), `${file}: missing fragment ${href}`); continue; }
    const local = href.split(/[?#]/)[0];
    let target = local.startsWith('/') ? resolve(root, '.' + local) : resolve(dirname(resolve(root, file)), local);
    const info = await stat(target).catch(() => null);
    assert(info, `${file}: missing local target ${href}`);
    if (info.isDirectory()) target = resolve(target, 'index.html');
    assert((await stat(target)).isFile(), `${file}: invalid target ${href}`);
    links++;
  }
}
const home = await readFile(resolve(root, 'index.html'), 'utf8');
assert.equal((home.match(/class="tool-card"/g) || []).length, items.length);
for (const c of categories) assert(home.includes(`data-filter="${c.id}"`), `Missing category: ${c.name}`);
assert.deepEqual(categories.map(c => c.name), ['全部', 'Skill', '工具', '软件', '网站', '资源', 'AI福利']);
assert(!items.some(item => item.demo), 'Demo entries must not be published');
const detailFolders = (await readdir(resolve(root, 'items'), { withFileTypes: true })).filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
assert.deepEqual(detailFolders, items.map(item => item.slug).sort(), 'Stale detail pages must be removed');
assert(!home.includes('示例'), 'Homepage must not contain demo notices');
const archived = await readFile(resolve(root, 'demos/earth-moon/index.html'), 'utf8');
assert(archived.includes('Three.js 地月系三维交互模型'), 'Original page was not retained');
console.log(`Checked ${files.length} pages, ${links} local links, all categories and the retained model.`);
