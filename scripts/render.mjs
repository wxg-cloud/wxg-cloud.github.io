// Shared deterministic renderer: used by Node.js and the browser admin.
import { categories } from '../content/categories.mjs';
import { validateCatalog } from '../content/schema.mjs';
import { getSections } from '../content/sections.mjs';
import { icon } from './icons.mjs';
import { site } from '../content/site.mjs';

const esc = (value = '') => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export function generateSite(input) {
const items = validateCatalog(input);
const files = {};
const categoryName = id => categories.find(c => c.id === id)?.name || id;
const categoryList = categories.filter(c => c.id !== 'all').map(c => c.name).join('、');

function header(prefix, home = false) {
  return `<header class="site-header"><div class="header-inner">
    <a class="brand" href="${prefix}index.html" aria-label="我的工具箱首页"><span class="brand-mark">${icon('toolbox')}</span><${home ? 'h1' : 'span'} class="brand-name">我的工具箱<span class="brand-caption">TOOLBOX</span></${home ? 'h1' : 'span'}></a>
    <nav class="header-actions" aria-label="辅助导航">${!home ? `<a class="browse-link" href="${prefix}index.html">浏览工具箱 ${icon('arrow')}</a>` : ''}
      <button class="help-button" type="button" data-open-help aria-label="使用说明">${icon('help')}<span>使用说明</span></button>
      <span class="action-divider"></span><button class="icon-button theme-button" type="button" data-theme-toggle aria-label="切换深色模式" aria-pressed="false">${icon('sun', 'sun-icon')}${icon('moon', 'moon-icon')}</button>
    </nav></div></header>`;
}

function footer() {
  return `<footer class="site-footer"><span class="footer-brand">${icon('toolbox')} 我的工具箱</span><span class="footer-shortcut"><kbd>/</kbd> 快速搜索<span class="footer-dot">·</span><kbd>Esc</kbd> 清空搜索</span><a href="/admin/" class="footer-admin">内容管理</a><span class="footer-copyright">© 2026 我的工具箱</span></footer>`;
}

function sharedUi() {
  return `<dialog id="help-dialog" class="help-dialog" aria-labelledby="help-title">
    <div class="dialog-heading"><span class="eyebrow">QUICK GUIDE</span><button class="icon-button" type="button" data-close-help aria-label="关闭使用说明">${icon('close')}</button></div>
    <h2 id="help-title">使用说明</h2><p>按用途寻找需要的内容，打开详情查看使用方式。</p>
    <ul class="help-list"><li>${icon('search')}<div><strong>搜索名称或用途</strong><span>支持名称、简介和标签，例如「文档」「设计」。</span></div></li><li>${icon('grid')}<div><strong>按类型浏览</strong><span>使用分类筛选 ${esc(categoryList)}。</span></div></li><li>${icon('external')}<div><strong>查看详细信息</strong><span>详情页包含功能、操作步骤与可用入口。</span></div></li></ul>
    <button class="primary-button dialog-done" type="button" data-close-help>知道了 ${icon('check')}</button>
  </dialog><div class="toast" id="toast" role="status" aria-live="polite"></div>`;
}

function document(title, description, body, prefix = './', pagePath = null) {
  return `<!DOCTYPE html>
<html lang="zh-CN"><head>
  <meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark"><meta name="description" content="${esc(description)}">
  <meta name="theme-color" content="#f6f7f3"><title>${esc(title)}</title>
  ${pagePath === null ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${esc(site.origin + pagePath)}">`}
${pagePath === '/' ? `<meta name="google-site-verification" content="${esc(site.googleVerification)}">` : ''}
  <link rel="icon" type="image/svg+xml" href="${prefix}assets/favicon.svg">
  <script src="${prefix}assets/theme.js"></script><link rel="stylesheet" href="${prefix}assets/style.css">
  <script src="${prefix}assets/app.js" defer></script>
</head><body><a class="skip-link" href="#main">跳转到主要内容</a>${body}</body></html>
`;
}

function card(item) {
  const search = [item.name, item.description, categoryName(item.category), ...item.tags, item.keywords || ''].join(' ').normalize('NFKC').toLowerCase();
  return `<article class="tool-card" data-category="${esc(item.category)}" data-name="${esc(item.name)}" data-search="${esc(search)}">
    <div class="card-top"><span class="tool-icon color-${item.color}">${icon(item.icon)}</span><span class="card-type">${esc(categoryName(item.category))}</span></div>
    <h2><a class="card-link" href="items/${item.slug}/">${esc(item.name)}</a></h2>
    <p class="card-description">${esc(item.description)}</p>
    <div class="card-bottom"><div class="tags">${item.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div><span class="card-arrow">${icon('arrow')}</span></div>
  </article>`;
}

const tabs = categories.map(c => {
  const count = c.id === 'all' ? items.length : items.filter(i => i.category === c.id).length;
  return `<button class="category-button${c.id === 'all' ? ' active' : ''}" type="button" data-filter="${c.id}" aria-pressed="${c.id === 'all'}">${icon(c.icon)}<span>${c.name}</span><span class="category-count">${count}</span></button>`;
}).join('');

const home = `${header('./', true)}<main id="main" class="home-main">
  <form class="search-form" role="search"><label class="visually-hidden" for="search">搜索名称或用途</label>${icon('search', 'search-icon')}<input id="search" name="q" type="search" placeholder="搜索名称、用途或关键词…" autocomplete="off" spellcheck="false" maxlength="200"><button class="clear-search" type="button" aria-label="清空搜索" hidden>${icon('close')}</button><kbd class="search-shortcut">/</kbd></form>
  <div class="catalog-toolbar"><div class="categories" role="group" aria-label="按类型筛选">${tabs}</div><div class="sort-control">${icon('sort')}<label class="visually-hidden" for="sort">排列顺序</label><select id="sort"><option value="default">默认排序</option><option value="name">名称排序</option><option value="category">类型排序</option></select></div></div>
  <div class="results-meta"><span id="results-count" role="status" aria-live="polite">${items.length} 项内容</span><span id="filter-description">全部类型</span></div>
  <section class="tool-grid" aria-label="工具目录">${items.map(card).join('')}</section>
  <section class="empty-state" id="empty-state" hidden><span class="empty-icon">${icon('search')}</span><h2>没有找到匹配的内容</h2><p>试试其他关键词，或清除当前筛选。</p><button class="secondary-button" id="reset-filters" type="button">清除筛选 ${icon('arrow')}</button></section>
  <noscript><p class="noscript-note">全部内容已列出。启用 JavaScript 后可使用搜索与分类筛选。</p></noscript>
</main>${footer()}${sharedUi()}`;
files['index.html'] = document('我的工具箱', `${categoryList}，按用途查找并查看使用方法。`, home, './', '/');

for (const item of items) {
  const prefix = '../../';
  const url = item.local ? prefix + item.url : item.url;
  const action = url ? `<a class="primary-button" href="${esc(url)}"${item.local ? '' : ' target="_blank" rel="noopener noreferrer"'}>${esc(item.action || '前往原项目')}${icon('external')}</a>` : '';
  const list = (values, ordered = false) => `<${ordered ? 'ol' : 'ul'} class="${ordered ? 'steps-list' : 'feature-list'}">${values.map(x => `<li>${esc(x)}</li>`).join('')}</${ordered ? 'ol' : 'ul'}>`;
  const sections = getSections(item).filter(section => !section.hidden && section.content.trim()).map(section => {
    const title = section.title.trim();
    let html;
    if (section.type === 'list' || section.type === 'steps') html = list(section.content.split(/\r?\n/).map(line => line.trim()).filter(Boolean), section.type === 'steps');
    else if (section.type === 'code') html = `<div class="example-heading"><span>${esc(title || '文本内容')}</span><button class="copy-button" type="button" data-copy="${section.id}-content">${icon('copy')} 复制</button></div><pre class="example-content" id="${section.id}-content"><code>${esc(section.content)}</code></pre>`;
    else html = '<p>' + esc(section.content).replace(/\r?\n/g, '<br>') + '</p>';
    return { ...section, title, html };
  });
  const toc = sections.filter(section => section.title);
  const related = items.filter(i => i.slug !== item.slug).sort((a, b) => Number(b.category === item.category) - Number(a.category === item.category)).slice(0, 3);
  const content = `${header(prefix)}<main id="main" class="detail-main">
    <a class="back-link" href="${prefix}index.html" data-back-catalog>${icon('back')}返回工具箱</a>
    <div class="detail-layout"><article class="detail-article">
      <header class="detail-heading"><span class="tool-icon detail-icon color-${item.color}">${icon(item.icon)}</span><div class="detail-title-meta"><span class="type-label">${esc(categoryName(item.category))}</span></div><h1>${esc(item.name)}</h1><p class="detail-description">${esc(item.description)}</p><div class="tags">${item.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>${action ? `<div class="detail-actions">${action}</div>` : ''}</header>
      ${sections.map(s => `<section class="content-section" id="${s.id}">${s.title ? '<h2>' + esc(s.title) + '</h2>' : ''}${s.html}</section>`).join('')}
    </article><aside class="detail-sidebar" aria-label="页面目录">${toc.length ? '<div class="sidebar-heading">本页内容</div><nav>' + toc.map(s => `<a href="#${s.id}">${esc(s.title)}</a>`).join('') + '</nav><div class="sidebar-separator"></div>' : ''}<span class="sidebar-label">内容类型</span><span class="sidebar-value">${icon(categories.find(c => c.id === item.category).icon)}${esc(categoryName(item.category))}</span>${url ? `<a class="sidebar-source" href="${esc(url)}"${item.local ? '' : ' target="_blank" rel="noopener noreferrer"'}>${esc(item.action || '前往原项目')}${icon('external')}</a>` : ''}</aside></div>
    <section class="related-section"><div class="related-heading"><h2>继续浏览</h2><a href="${prefix}index.html">全部内容 ${icon('arrow')}</a></div><div class="tool-grid">${related.map(i => card(i).replace(`href="items/${i.slug}/"`, `href="../${i.slug}/"`)).join('')}</div></section>
  </main>${footer()}${sharedUi()}`;
  files[`items/${item.slug}/index.html`] = document(`${item.name} · 我的工具箱`, item.description, content, prefix, `/items/${item.slug}/`);
}

const notFound = `${header('./')}<main id="main" class="not-found"><span class="error-code">404</span><h1>这个页面暂时找不到了</h1><p>可以回到工具箱，继续寻找需要的内容。</p><a class="primary-button" href="/">${icon('back')}返回工具箱</a></main>${footer()}${sharedUi()}`;
// 404 可由任意深度的 URL 返回，使用站点根路径加载资源。
files['404.html'] = document('页面未找到 · 我的工具箱', '返回工具箱继续浏览。', notFound.replaceAll('href="./index.html"', 'href="/"'), '/');
const localItems = items.filter(item => item.local);
const paths = ['/', ...items.map(item => `/items/${item.slug}/`), ...new Set(localItems.map(item => '/' + item.url))];
const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n'
  + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
  + paths.map(path => `  <url><loc>${esc(site.origin + path)}</loc></url>`).join('\n')
  + '\n</urlset>\n';
files['sitemap.xml'] = sitemap;
files['robots.txt'] = `User-agent: *\nAllow: /\nDisallow: /admin/\n\nSitemap: ${site.origin}/sitemap.xml\n`;
return files;
}
