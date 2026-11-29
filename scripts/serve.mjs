import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAdminApi } from './admin-api.mjs';

const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const port = Number(process.env.TOOLBOX_PORT || 4173);
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon' };
const adminApi = createAdminApi(root);

const server = createServer(async (req, res) => {
  try {
    if (![`127.0.0.1:${port}`, `localhost:${port}`].includes(req.headers.host)) { res.writeHead(403); res.end('Forbidden host'); return; }
    const url = new URL(req.url, `http://127.0.0.1:${port}`);
    if (url.pathname === '/api/catalog') { await adminApi(req, res); return; }
    const path = decodeURIComponent(url.pathname);
    const target = resolve(root, `.${path}`);
    if (/\.(?:tmp|bak)$/i.test(path)) { res.writeHead(403); res.end('Forbidden'); return; }
    if (path.includes('\\') || path.split('/').some(part => part.startsWith('.')) || !(target === root || target.startsWith(root.endsWith(sep) ? root : root + sep))) {
      res.writeHead(403); res.end('Forbidden'); return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end(); return; }
    let file = target;
    let info;
    try { info = await stat(file); } catch { /* Custom 404 below. */ }
    if (info?.isDirectory()) {
      if (!url.pathname.endsWith('/')) { res.writeHead(301, { Location: url.pathname + '/' + url.search }); res.end(); return; }
      file = resolve(file, 'index.html');
    }
    let body;
    let status = 200;
    try { body = await readFile(file); } catch { body = await readFile(resolve(root, '404.html')); file = '404.html'; status = 404; }
    res.writeHead(status, { 'Content-Type': mime[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...(path.startsWith('/admin/') ? { 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' } : {}) });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch { res.writeHead(400); res.end('Bad request'); }
});
server.listen(port, '127.0.0.1', () => console.log(`Toolbox preview: http://127.0.0.1:${port}\n内容管理后台: http://127.0.0.1:${port}/admin/`));
server.on('error', error => { console.error(error.message); process.exitCode = 1; });
