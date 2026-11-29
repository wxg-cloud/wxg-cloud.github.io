import { mkdir, readFile, writeFile, readdir, unlink, rmdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { generateSite } from './render.mjs';
import { site } from '../content/site.mjs';

const esc = value => value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export async function prepareSite(root, items) {
  const files = generateSite(items);
  // Validate every local target before writing any generated pages.
  for (const item of items.filter(x => x.local)) {
    const file = resolve(root, item.url, 'index.html');
    let html = await readFile(file, 'utf8');
    const eol = html.includes('\r\n') ? '\r\n' : '\n';
    html = html.replace(/  <!-- toolbox-seo:start -->[\s\S]*?  <!-- toolbox-seo:end -->\r?\n?/g, '');
    const block = ['  <!-- toolbox-seo:start -->', `  <link rel="canonical" href="${esc(new URL(item.url, site.origin + '/').href)}">`, ...(!/<meta\s+name=["']description["']/i.test(html) ? [`  <meta name="description" content="${esc(item.description)}">`] : []), '  <!-- toolbox-seo:end -->'];
    files[`${item.url}index.html`] = html.replace('</head>', block.join(eol) + eol + '</head>');
  }
  return files;
}

export async function writeSite(root, items) {
  const files = await prepareSite(root, items);
  for (const [path, content] of Object.entries(files)) {
    const file = resolve(root, path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, content);
  }
  // Remove only generated detail files; never recursively remove a tool folder.
  const active = new Set(items.map(item => item.slug));
  for (const folder of await readdir(resolve(root, 'items'), { withFileTypes: true })) {
    if (!folder.isDirectory() || active.has(folder.name)) continue;
    const file = resolve(root, 'items', folder.name, 'index.html');
    const html = await readFile(file, 'utf8').catch(() => '');
    if (!html.includes('class="detail-main"') || !html.includes('我的工具箱')) continue;
    await unlink(file);
    await rmdir(dirname(file)).catch(error => { if (error.code !== 'ENOTEMPTY') throw error; });
  }
  return files;
}
