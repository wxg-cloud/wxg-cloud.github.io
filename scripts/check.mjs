import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { categories, items } from '../content/catalog.mjs';
import { site } from '../content/site.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const files = ['index.html', '404.html', 'demos/word-to-pdf/index.html', 'admin/index.html', ...items.map(item => `items/${item.slug}/index.html`)];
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
const cname = (await readFile(resolve(root, 'CNAME'), 'utf8')).trim();
assert.equal(new URL(site.origin).hostname, cname, 'Canonical host must match CNAME');
assert.equal((home.match(/name="google-site-verification"/g) || []).length, 1, 'Exactly one Google verification tag required');
assert(home.includes(`name="google-site-verification" content="${site.googleVerification}"`), 'Google verification token mismatch');
const expectedPaths = ['/', ...items.map(item => `/items/${item.slug}/`), ...new Set(items.filter(item => item.local).map(item => '/' + item.url))];
const sitemap = await readFile(resolve(root, 'sitemap.xml'), 'utf8');
assert(sitemap.startsWith('<?xml version="1.0" encoding="UTF-8"?>'), 'Sitemap XML declaration missing');
assert(sitemap.includes('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'), 'Sitemap namespace missing');
const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
assert.deepEqual(locations, expectedPaths.map(path => site.origin + path), 'Sitemap must list current pages without query variants or 404');
for (const path of expectedPaths) {
  const file = resolve(root, '.' + path, 'index.html');
  const html = await readFile(file, 'utf8');
  assert.equal((html.match(/rel="canonical"/g) || []).length, 1, `${path}: exactly one canonical URL required`);
  assert(html.includes(`rel="canonical" href="${site.origin + path}"`), `${path}: incorrect canonical URL`);
  assert.equal((html.match(/name="description"/g) || []).length, 1, `${path}: exactly one description required`);
  assert(!/name="robots" content="[^"]*noindex/.test(html), `${path}: indexable page blocked`);
}
const errorPage = await readFile(resolve(root, '404.html'), 'utf8');
assert(errorPage.includes('name="robots" content="noindex"'), '404 must not be indexed');
assert(!errorPage.includes('rel="canonical"'), '404 must not advertise a canonical page');
const robots = await readFile(resolve(root, 'robots.txt'), 'utf8');
assert.equal(robots, `User-agent: *\nAllow: /\nDisallow: /admin/\n\nSitemap: ${site.origin}/sitemap.xml\n`);
const admin = await readFile(resolve(root, 'admin/index.html'), 'utf8');
assert(admin.includes('name="robots" content="noindex, nofollow"'), 'Admin must not be indexed');
assert(admin.includes('Content-Security-Policy'), 'Admin must have a content security policy');
console.log(`Checked ${files.length} pages, ${links} local links, all categories and the retained model.`);
console.log(`Checked Google verification and SEO metadata for ${expectedPaths.length} sitemap URLs.`);
