import { categories } from '../content/categories.mjs';
import { colors, localPages, validateCatalog } from '../content/schema.mjs';
import { icon, iconNames } from '../scripts/icons.mjs';
import { connectLocal, connectGitHub } from './stores.mjs';
import { createSectionEditor } from './section-editor.mjs';

const $ = id => document.getElementById(id);
const form = $('item-form');
const arrayFields = new Set(['tags']);
const categoryName = id => categories.find(c => c.id === id)?.name || '未分类';
const colorNames = { sage: '鼠尾草绿', lavender: '淡紫', mint: '薄荷绿', peach: '浅桃', rose: '玫瑰粉', blue: '晴空蓝', gold: '暖金' };
const iconLabels = { toolbox: '工具箱', search: '搜索', grid: '网格', sparkles: '星光', wrench: '扳手', window: '软件窗口', globe: '地球', layers: '图层', gift: '礼物', document: '文档', layout: '布局', table: '表格', image: '图片', palette: '调色板', code: '代码', crop: '裁剪', orbit: '轨道', compass: '指南针', shapes: '形状', book: '书本', presentation: '演示', arrow: '箭头', back: '返回', external: '外链', sun: '太阳', moon: '月亮', help: '帮助', close: '关闭', sort: '排序', copy: '复制', check: '对勾' };
let store = null;
let items = [];
let version = '';
let clean = '[]';
let selected = -1;
let busy = false;
let draft = null;
let draftTimer;
const sectionEditor = createSectionEditor({ container: $('section-list'), templateSelect: $('section-template'), addButton: $('add-section'), getItem: () => items[selected], onChange: changed });

document.querySelectorAll('[data-icon]').forEach(element => { element.innerHTML = icon(element.dataset.icon); });
for (const category of categories.filter(c => c.id !== 'all')) $('category').add(new Option(category.name, category.id));
for (const name of iconNames) $('icon').add(new Option(iconLabels[name] || name, name));
for (const color of colors) $('color').add(new Option(colorNames[color], color));
for (const path of localPages) $('local-pages').append(new Option(path, path));

function message(text, kind = 'info') {
  $('status').textContent = text;
  $('status').dataset.kind = kind;
}
function dirty() { return JSON.stringify(items) !== clean; }
function draftKey() { return 'toolbox.admin.draft.v1:' + store.key; }
function updateState() {
  $('save-state').textContent = dirty() ? '有未保存修改 · 草稿仅保存在此浏览器' : '内容已同步 · 共 ' + items.length + ' 项';
  $('save').disabled = busy || !dirty();
  $('save-bottom').disabled = busy || !dirty();
  $('save-label').textContent = busy ? '正在保存…' : (store?.mode === 'github' ? '保存并发布' : '保存全部修改');
  $('save-bottom').textContent = $('save-label').textContent;
}
function persistDraft() {
  if (!store) return;
  try {
    if (dirty()) localStorage.setItem(draftKey(), JSON.stringify({ items, version, selected, time: Date.now() }));
    else localStorage.removeItem(draftKey());
  } catch { $('save-state').textContent = '有未保存修改 · 浏览器无法保存草稿，请及时导出备份'; }
}
function changed() {
  updateState();
  clearTimeout(draftTimer);
  draftTimer = setTimeout(persistDraft, 350);
}
function setBusy(value) {
  busy = value;
  for (const element of document.querySelectorAll('#workspace button, #workspace input, #workspace select, #workspace textarea, #reload, #save')) element.disabled = value;
  if (!value) updateMoveButtons();
  updateState();
}
function updateMoveButtons() {
  $('move-up').disabled = selected <= 0;
  $('move-down').disabled = selected < 0 || selected >= items.length - 1;
  sectionEditor.updateDisabled();
}
function updateEditorHeading() {
  const item = items[selected];
  if (!item) return;
  $('editor-title').textContent = item.name || '未命名内容';
  $('editor-category').textContent = categoryName(item.category) + ' / 内容编辑';
  $('editor-icon').className = 'tool-icon color-' + (colors.includes(item.color) ? item.color : 'sage');
  $('editor-icon').innerHTML = icon(item.icon);
  $('url-hint').textContent = item.local ? '仅支持已有站内页面：' + localPages.join('、') : '填写完整的 HTTPS 链接，留空则不显示入口按钮。';
}
function renderList() {
  $('item-count').textContent = items.length;
  const query = $('filter').value.trim().toLocaleLowerCase();
  const fragment = document.createDocumentFragment();
  for (const [index, item] of items.entries()) {
    if (query && !(item.name + ' ' + categoryName(item.category) + ' ' + item.slug).toLocaleLowerCase().includes(query)) continue;
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'item-button';
    button.setAttribute('aria-pressed', String(selected === index));
    const mark = document.createElement('span'); mark.className = 'tool-icon color-' + (colors.includes(item.color) ? item.color : 'sage'); mark.innerHTML = icon(item.icon);
    const copy = document.createElement('span'); copy.className = 'item-copy';
    const title = document.createElement('strong'); title.textContent = item.name || '未命名内容';
    const subtitle = document.createElement('small'); subtitle.textContent = categoryName(item.category) + ' · ' + (index + 1);
    copy.append(title, subtitle); button.append(mark, copy);
    button.addEventListener('click', () => selectItem(index)); fragment.append(button);
  }
  if (!fragment.childNodes.length) { const empty = document.createElement('p'); empty.className = 'no-results'; empty.textContent = items.length ? '没有匹配的内容' : '还没有内容，点击「新增」开始'; fragment.append(empty); }
  $('item-list').replaceChildren(fragment);
}
function selectItem(index) {
  selected = index;
  const item = items[index];
  $('editor').hidden = !item;
  $('editor-empty').hidden = !!item;
  if (item) {
    for (const element of form.elements) {
      if (!element.name) continue;
      const value = item[element.name];
      element.value = element.name === 'local' ? String(!!value) : (Array.isArray(value) ? value.join(element.name === 'tags' ? ', ' : '\n') : value || '');
    }
    updateEditorHeading();
    sectionEditor.render();
  }
  renderList(); updateMoveButtons();
}
function readEditor(event) {
  if (event?.target.closest('#section-list') || event?.target.id === 'section-template') return;
  const item = items[selected];
  if (!item) return;
  const previousCategory = item.category;
  for (const element of form.elements) {
    const key = element.name;
    if (!key) continue;
    const value = element.value;
    if (key === 'local') { if (value === 'true') item.local = true; else delete item.local; }
    else if (arrayFields.has(key)) {
      const list = value.split(key === 'tags' ? /[,，\n]/ : /\r?\n/).map(x => x.trim()).filter(Boolean);
      if (list.length || key === 'tags' || key === 'features') item[key] = list;
      else if (Object.hasOwn(item, key)) item[key] = [];
    } else if (value || Object.hasOwn(item, key)) item[key] = key === 'example' || key === 'installCommand' ? value : value.trim();
  }
  if (item.category !== previousCategory && !Object.hasOwn(item, 'sections')) sectionEditor.render();
  updateEditorHeading(); renderList(); changed();
}
function loadWorkspace(data) {
  validateCatalog(data.items);
  items = structuredClone(data.items); version = data.version; clean = JSON.stringify(items);
  $('filter').value = '';
  $('connect-panel').hidden = true; $('workspace').hidden = false; $('workspace-actions').hidden = false;
  $('disconnect').hidden = store.mode !== 'github';
  $('connection-state').textContent = store.label; $('connection-state').dataset.connected = '';
  $('mode-note').textContent = store.mode === 'local' ? '本地模式：保存后，当前电脑的首页、详情页和站点地图会立即更新。要同步到线上，请将修改提交并推送到 GitHub。' : '线上模式：保存会向所选分支提交内容与生成的页面。访问令牌仅在当前页面内存中使用，刷新后需要重新连接。';
  draft = null;
  try { draft = JSON.parse(localStorage.getItem(draftKey()) || 'null'); } catch { /* Storage may be unavailable. */ }
  $('draft-notice').hidden = !draft;
  selectItem(items.length ? 0 : -1); updateState();
}

form.addEventListener('input', readEditor);
form.addEventListener('change', readEditor);
form.addEventListener('submit', event => { event.preventDefault(); $('save').click(); });
$('filter').addEventListener('input', renderList);
$('add').addEventListener('click', () => {
  if (busy) return;
  items.unshift({ slug: 'item-' + Date.now().toString(36), name: '', description: '', category: 'tool', icon: 'wrench', color: 'sage', tags: [], features: [], steps: [] });
  $('filter').value = ''; selectItem(0); changed(); form.elements.namedItem('name').focus();
});
$('duplicate').addEventListener('click', () => {
  const item = structuredClone(items[selected]);
  const base = item.slug.slice(0, 65).replace(/-+$/, '') || 'item';
  let suffix = 1; do { item.slug = base + '-copy-' + suffix++; } while (items.some(x => x.slug === item.slug));
  item.name = (item.name.slice(0, 110) || '未命名内容') + '（副本）';
  items.splice(selected + 1, 0, item); $('filter').value = ''; selectItem(selected + 1); changed();
});
$('delete').addEventListener('click', () => {
  if (!confirm('删除「' + (items[selected].name || '未命名内容') + '」？保存后会移除对应详情页。原有站内工具源码会保留。')) return;
  items.splice(selected, 1); selectItem(Math.min(selected, items.length - 1)); changed();
});
for (const [id, offset] of [['move-up', -1], ['move-down', 1]]) $(id).addEventListener('click', () => {
  const target = selected + offset;
  if (target < 0 || target >= items.length) return;
  [items[selected], items[target]] = [items[target], items[selected]]; selectItem(target); changed();
});
$('save').addEventListener('click', async () => {
  if (busy || !store) return;
  try {
    validateCatalog(items);
    setBusy(true); message(store.mode === 'github' ? '正在提交内容与页面，请保持此页面打开…' : '正在保存并重新生成网页…');
    const result = await store.save(structuredClone(items), version);
    version = result.version; clean = JSON.stringify(items); draft = null; $('draft-notice').hidden = true;
    clearTimeout(draftTimer); persistDraft(); message(result.message);
  } catch (error) { persistDraft(); message(error.message + ' 你的修改仍保留在页面中，可以导出备份。', 'error'); }
  finally { setBusy(false); }
});
$('save-bottom').addEventListener('click', () => $('save').click());
$('reload').addEventListener('click', async () => {
  if (dirty() && !confirm('重新载入会替换当前修改。建议先导出备份，是否继续？')) return;
  setBusy(true);
  try { const data = await store.load(); clearTimeout(draftTimer); try { localStorage.removeItem(draftKey()); } catch {} loadWorkspace(data); message('已重新载入最新内容。'); }
  catch (error) { message(error.message, 'error'); }
  finally { setBusy(false); }
});
$('export').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(items, null, 2) + '\n'], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob); const link = document.createElement('a');
  link.href = url; link.download = 'toolbox-catalog-backup.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
});
$('import').addEventListener('change', async event => {
  const file = event.target.files[0]; event.target.value = '';
  if (!file || busy) return;
  try {
    if (file.size > 2 * 1024 * 1024) throw new Error('备份文件不能超过 2 MB。');
    const imported = validateCatalog(JSON.parse(await file.text()));
    if (!confirm('将当前列表替换为导入的 ' + imported.length + ' 项内容？点击保存后才会写入。')) return;
    items = structuredClone(imported); $('filter').value = ''; selectItem(items.length ? 0 : -1); changed(); message('已导入内容，请核对后点击保存。');
  } catch (error) { message('导入失败：' + error.message, 'error'); }
});
$('restore-draft').addEventListener('click', () => {
  if (!draft || !Array.isArray(draft.items)) { message('草稿格式无效，请丢弃后重新编辑。', 'error'); return; }
  if (draft.version !== version) { message('草稿对应的内容版本已过期。可以先恢复并导出备份，与最新内容比较后再保存。', 'error'); }
  else message('已恢复草稿，请核对后保存。');
  items = structuredClone(draft.items); $('filter').value = ''; selectItem(items.length ? Math.min(Math.max(Number.isInteger(draft.selected) ? draft.selected : 0, 0), items.length - 1) : -1); $('draft-notice').hidden = true; changed();
});
$('discard-draft').addEventListener('click', () => { try { localStorage.removeItem(draftKey()); } catch {} draft = null; $('draft-notice').hidden = true; });
$('disconnect').addEventListener('click', () => {
  if (dirty() && !confirm('断开前请先保存或导出修改，是否继续断开？')) return;
  clearTimeout(draftTimer); persistDraft(); store.disconnect(); store = null; items = []; clean = '[]';
  $('workspace').hidden = true; $('workspace-actions').hidden = true; $('connect-panel').hidden = false;
  $('connection-state').textContent = '尚未连接'; delete $('connection-state').dataset.connected; message('已断开连接，访问令牌已从页面内存中清除。');
});
$('connect-form').addEventListener('submit', async event => {
  event.preventDefault(); if (busy) return;
  busy = true; $('connect').disabled = true; message('正在连接 GitHub 仓库…');
  const token = $('token').value.trim(); $('token').value = '';
  try {
    const nextStore = await connectGitHub({ repo: $('repo').value.trim(), branch: $('branch').value.trim(), token });
    store = nextStore; loadWorkspace(store.initial); message('已连接 GitHub，可以开始编辑内容。');
  } catch (error) { message(error.message, 'error'); }
  finally { busy = false; $('connect').disabled = false; updateState(); }
});
$('theme-toggle').addEventListener('click', () => {
  const value = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = value; try { localStorage.setItem('toolbox-theme', value); } catch {}
});
window.addEventListener('beforeunload', event => { if (dirty() || busy) { persistDraft(); event.preventDefault(); event.returnValue = ''; } });
window.addEventListener('pagehide', () => { if (store) { clearTimeout(draftTimer); persistDraft(); if (store.mode === 'github') store.disconnect(); } });
window.addEventListener('pageshow', event => {
  if (event.persisted && store?.mode === 'github') {
    store = null; items = []; clean = '[]';
    $('workspace').hidden = true; $('workspace-actions').hidden = true; $('connect-panel').hidden = false;
    $('connection-state').textContent = '尚未连接'; delete $('connection-state').dataset.connected;
    message('请重新连接 GitHub；如有未保存修改，可在连接后恢复浏览器草稿。');
  }
});

if (['127.0.0.1', 'localhost'].includes(location.hostname)) {
  try { store = await connectLocal(); loadWorkspace(store.initial); message('本地管理服务已连接。修改完成后，点击右上角保存。'); }
  catch { $('connect-panel').hidden = false; message('未检测到本地管理服务。可连接 GitHub，或按下方说明启动本地服务。'); }
} else { $('connect-panel').hidden = false; message('连接 GitHub 后即可编辑内容。只有具有仓库写入权限的令牌才能保存。'); }
