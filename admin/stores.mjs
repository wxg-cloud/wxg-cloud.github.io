import { validateCatalog } from '../content/schema.mjs';
import { generateSite } from '../scripts/render.mjs';

async function jsonResponse(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || ('请求失败（' + response.status + '）。'));
  return data;
}

export async function connectLocal() {
  const first = await jsonResponse(await fetch('/api/catalog', { cache: 'no-store', signal: AbortSignal.timeout(5000) }));
  validateCatalog(first.items);
  if (!first.csrf || !first.version) throw new Error('没有可用的本地管理服务。');
  let csrf = first.csrf;
  return {
    mode: 'local', key: 'local:' + location.origin, label: '本地已连接',
    initial: { items: first.items, version: first.version },
    async load() {
      const data = await jsonResponse(await fetch('/api/catalog', { cache: 'no-store', signal: AbortSignal.timeout(10000) }));
      csrf = data.csrf;
      return data;
    },
    async save(items, version) {
      return jsonResponse(await fetch('/api/catalog', {
        method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Toolbox-CSRF': csrf },
        body: JSON.stringify({ items, version }), signal: AbortSignal.timeout(60000),
      }));
    },
    disconnect() { csrf = ''; },
  };
}

export async function connectGitHub({ repo, branch, token, fetchImpl = fetch }) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) || repo.split('/').some(x => x === '.' || x === '..')) throw new Error('仓库格式应为：用户名/仓库名。');
  if (!branch || branch.length > 200 || /[\s~^:?*\[\\]/.test(branch) || branch.includes('..') || branch.startsWith('/') || branch.endsWith('/')) throw new Error('请填写有效的分支名称。');
  if (!token || /\s/.test(token)) throw new Error('请填写有效的 GitHub 访问令牌。');
  const base = 'https://api.github.com/repos/' + repo;
  const refPath = '/git/ref/heads/' + branch.split('/').map(encodeURIComponent).join('/');
  const updatePath = '/git/refs/heads/' + branch.split('/').map(encodeURIComponent).join('/');
  let secret = token;
  let baseline = [];

  async function api(path, method = 'GET', body) {
    const response = await fetchImpl(base + path, {
      method, headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + secret, 'X-GitHub-Api-Version': '2026-03-10', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}), cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(60000),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const messages = {
        401: '令牌无效或已过期，请重新连接。',
        403: 'GitHub 拒绝访问。请检查仓库 Contents 写入权限、组织授权或 API 配额。',
        404: '找不到仓库、分支或内容文件。请检查名称、访问权限，并确认后台代码已部署。',
        409: '仓库内容存在冲突，请导出修改后重新载入。',
        422: '提交被 GitHub 拒绝，可能有并发修改或分支保护规则。请导出修改后重新载入。',
      };
      throw new Error(messages[response.status] || ('GitHub 请求失败（' + response.status + '）。'));
    }
    return data;
  }

  async function load() {
    const ref = await api(refPath);
    const version = ref.object.sha;
    const data = await api('/contents/content/catalog.json?ref=' + encodeURIComponent(version));
    if (data.encoding !== 'base64' || typeof data.content !== 'string') throw new Error('内容文件格式不受支持，请检查 content/catalog.json。');
    const bytes = Uint8Array.from(atob(data.content.replace(/\s/g, '')), c => c.charCodeAt(0));
    const items = validateCatalog(JSON.parse(new TextDecoder().decode(bytes)));
    baseline = structuredClone(items);
    return { items, version };
  }

  const initial = await load();
  return {
    mode: 'github', key: 'github:' + repo + ':' + branch, label: 'GitHub 已连接', initial,
    load,
    async save(input, version) {
      const items = validateCatalog(input);
      const ref = await api(refPath);
      if (ref.object.sha !== version) throw new Error('分支已有新提交。为避免覆盖他人修改，请先导出你的修改，再重新载入。');
      const parent = await api('/git/commits/' + version);
      const files = generateSite(items);
      files['content/catalog.json'] = JSON.stringify(items, null, 2) + '\n';
      const tree = Object.entries(files).map(([path, content]) => ({ path, mode: '100644', type: 'blob', content }));
      const active = new Set(items.map(item => item.slug));
      for (const old of baseline) if (!active.has(old.slug)) tree.push({ path: 'items/' + old.slug + '/index.html', mode: '100644', type: 'blob', sha: null });
      const createdTree = await api('/git/trees', 'POST', { base_tree: parent.tree.sha, tree });
      const commit = await api('/git/commits', 'POST', { message: '更新工具箱内容（' + items.length + ' 项）', tree: createdTree.sha, parents: [version] });
      // The non-forced update rejects a race with another writer; all files move together.
      await api(updatePath, 'PATCH', { sha: commit.sha, force: false });
      baseline = structuredClone(items);
      return { version: commit.sha, count: items.length, message: '已提交到 GitHub。网站仍在发布，请稍后打开网站核对；如未更新，请检查仓库的 Pages 发布状态。' };
    },
    disconnect() { secret = ''; baseline = []; },
  };
}
