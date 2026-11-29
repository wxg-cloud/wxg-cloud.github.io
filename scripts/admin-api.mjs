import { createHash, randomBytes } from 'node:crypto';
import { readFile, writeFile, mkdir, rename, unlink, rmdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { validateCatalog } from '../content/schema.mjs';
import { prepareSite } from './site-files.mjs';

const revision = value => createHash('sha256').update(value).digest('hex');
const fail = (status, message) => Object.assign(new Error(message), { status });

async function replaceFile(file, content) {
  await mkdir(dirname(file), { recursive: true });
  const temp = `${file}.${randomBytes(8).toString('hex')}.tmp`;
  try { await writeFile(temp, content); await rename(temp, file); }
  finally { await unlink(temp).catch(() => {}); }
}

function readJson(req) {
  return new Promise((resolveBody, reject) => {
    const chunks = []; let size = 0; let tooLarge = false;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > 2 * 1024 * 1024) { tooLarge = true; chunks.length = 0; }
      else if (!tooLarge) chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) { reject(fail(413, '内容过大，请控制在 2 MB 以内。')); return; }
      try { resolveBody(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(fail(400, '请求必须是有效的 JSON。')); }
    });
    req.on('error', reject);
  });
}

export function createAdminApi(root) {
  const csrf = randomBytes(32).toString('hex');
  const catalogFile = resolve(root, 'content/catalog.json');
  let saving = false;
  return async (req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin' });
      res.end(JSON.stringify(body));
    };
    try {
      const origin = `http://${req.headers.host}`;
      if ((req.headers.origin && req.headers.origin !== origin) || (req.headers['sec-fetch-site'] && !['same-origin', 'none'].includes(req.headers['sec-fetch-site']))) throw fail(403, '请从本机后台页面操作。');
      if (req.method === 'GET') {
        const raw = await readFile(catalogFile, 'utf8');
        send(200, { items: JSON.parse(raw), version: revision(raw), csrf }); return;
      }
      if (req.method !== 'PUT') { res.setHeader('Allow', 'GET, PUT'); throw fail(405, '不支持此操作。'); }
      if (req.headers.origin !== origin || req.headers['x-toolbox-csrf'] !== csrf) throw fail(403, '安全校验失效，请刷新后台重试。');
      if (!req.headers['content-type']?.startsWith('application/json')) throw fail(415, '请使用 JSON 提交。');
      const payload = await readJson(req);
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw fail(400, '请求内容格式有误。');
      if (saving) throw fail(409, '另一项保存正在进行，请稍后再试。');
      saving = true;
      try {
        const raw = await readFile(catalogFile, 'utf8');
        if (payload.version !== revision(raw)) throw fail(409, '内容已被另一窗口或编辑器更新。请先导出你的修改，再重新载入。');
        let items;
        try { items = validateCatalog(payload.items); } catch (error) { throw fail(422, error.message); }
        const files = await prepareSite(root, items);
        const oldItems = validateCatalog(JSON.parse(raw));
        const active = new Set(items.map(item => item.slug));
        for (const old of oldItems) if (!active.has(old.slug)) files[`items/${old.slug}/index.html`] = null;
        files['content/catalog.json'] = JSON.stringify(items, null, 2) + '\n';
        const backups = new Map();
        for (const path of Object.keys(files)) {
          const file = resolve(root, path);
          backups.set(file, await readFile(file).catch(error => { if (error.code === 'ENOENT') return null; throw error; }));
        }
        // Each file is replaced atomically. Restore the complete previous state on failure.
        try {
          for (const [path, content] of Object.entries(files)) {
            const file = resolve(root, path);
            if (content === null) await unlink(file).catch(error => { if (error.code !== 'ENOENT') throw error; });
            else await replaceFile(file, content);
          }
        } catch (error) {
          const restoreErrors = [];
          for (const [file, content] of backups) {
            try { if (content === null) await unlink(file).catch(e => { if (e.code !== 'ENOENT') throw e; }); else await replaceFile(file, content); }
            catch (restoreError) { restoreErrors.push(restoreError); }
          }
          if (restoreErrors.length) console.error('Rollback could not restore all files:', restoreErrors);
          throw error;
        }
        for (const old of oldItems) if (!active.has(old.slug)) await rmdir(resolve(root, 'items', old.slug)).catch(() => {});
        send(200, { version: revision(files['content/catalog.json']), count: items.length, message: '已保存到本地，网页已重新生成。线上内容需要提交到 GitHub 后更新。' });
      } finally { saving = false; }
    } catch (error) {
      if (!error.status) console.error(error);
      send(error.status || 500, error.status ? { error: error.message } : { error: '保存失败，请检查文件权限与本机终端中的错误信息。' });
    }
  };
}
