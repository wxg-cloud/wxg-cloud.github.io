(() => {
  'use strict';
  const $ = (selector, context = document) => context.querySelector(selector);
  const $$ = (selector, context = document) => Array.from(context.querySelectorAll(selector));
  const storage = {
    get(key) { try { return sessionStorage.getItem(key); } catch { return null; } },
    set(key, value) { try { sessionStorage.setItem(key, value); } catch { /* Optional state. */ } },
  };
  let toastTimeout;
  function toast(message) {
    const element = $('#toast');
    element.textContent = message;
    element.classList.add('visible');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => element.classList.remove('visible'), 2600);
  }

  const themeToggle = $('[data-theme-toggle]');
  function syncTheme() {
    const dark = document.documentElement.dataset.theme === 'dark';
    themeToggle?.setAttribute('aria-label', dark ? '切换浅色模式' : '切换深色模式');
    themeToggle?.setAttribute('aria-pressed', String(dark));
    $('meta[name="theme-color"]')?.setAttribute('content', dark ? '#171d19' : '#f6f7f3');
  }
  syncTheme();
  themeToggle?.addEventListener('click', () => {
    const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('toolbox-theme', theme); } catch { /* Theme still works without storage. */ }
    syncTheme();
  });

  const help = $('#help-dialog');
  $('[data-open-help]')?.addEventListener('click', () => help.showModal());
  $$('[data-close-help]').forEach(button => button.addEventListener('click', () => help.close()));
  help?.addEventListener('click', event => {
    const bounds = help.getBoundingClientRect();
    if (event.target === help && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) help.close();
  });

  $$('[data-copy]').forEach(button => {
    button.addEventListener('click', async () => {
      const target = document.getElementById(button.dataset.copy);
      const text = target?.textContent || '';
      try {
        await navigator.clipboard.writeText(text);
        toast(button.dataset.copy === 'install-content' ? '安装命令已复制' : '示例指令已复制');
      } catch {
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(target);
        selection.removeAllRanges();
        selection.addRange(range);
        toast('请使用系统复制快捷键复制已选文字');
      }
    });
  });

  const backLink = $('[data-back-catalog]');
  const savedQuery = storage.get('toolbox-query');
  if (backLink && savedQuery && savedQuery.startsWith('?')) {
    const safeQuery = new URLSearchParams(savedQuery);
    const allowed = new URLSearchParams();
    ['q', 'category', 'sort'].forEach(key => { if (safeQuery.has(key)) allowed.set(key, safeQuery.get(key)); });
    backLink.search = allowed.toString();
  }

  const search = $('#search');
  if (!search) { $('.footer-shortcut')?.remove(); return; }

  const form = $('.search-form');
  const clear = $('.clear-search');
  const sort = $('#sort');
  const buttons = $$('[data-filter]');
  const cards = $$('.tool-card');
  const grid = $('.tool-grid');
  const empty = $('#empty-state');
  const validCategories = buttons.map(button => button.dataset.filter);
  const validSorts = ['default', 'name', 'category'];
  const collator = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' });
  const categoryNames = Object.fromEntries(buttons.map(button => [button.dataset.filter, $('span', button).textContent]));
  let category = 'all';

  function restoreQuery() {
    const params = new URLSearchParams(location.search);
    search.value = (params.get('q') || '').slice(0, 200);
    category = validCategories.includes(params.get('category')) ? params.get('category') : 'all';
    sort.value = validSorts.includes(params.get('sort')) ? params.get('sort') : 'default';
  }
  function persistQuery(push = false) {
    const params = new URLSearchParams();
    if (search.value.trim()) params.set('q', search.value.trim());
    if (category !== 'all') params.set('category', category);
    if (sort.value !== 'default') params.set('sort', sort.value);
    const query = params.size ? `?${params}` : '';
    const url = location.pathname + query;
    if (location.pathname + location.search !== url) {
      try { history[push ? 'pushState' : 'replaceState'](null, '', url); } catch { /* Direct file browsing can restrict history. */ }
    }
    storage.set('toolbox-query', query);
  }
  function render() {
    const terms = search.value.trim().normalize('NFKC').toLocaleLowerCase().split(/\s+/).filter(Boolean);
    let count = 0;
    const ordered = [...cards];
    if (sort.value === 'name') ordered.sort((a, b) => collator.compare(a.dataset.name, b.dataset.name));
    if (sort.value === 'category') ordered.sort((a, b) => validCategories.indexOf(a.dataset.category) - validCategories.indexOf(b.dataset.category));
    ordered.forEach(card => {
      card.hidden = !(category === 'all' || card.dataset.category === category) || !terms.every(term => card.dataset.search.includes(term));
      if (!card.hidden) count++;
      grid.append(card);
    });
    buttons.forEach(button => {
      const active = button.dataset.filter === category;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    $('#results-count').textContent = `${count} 项内容`;
    $('#filter-description').textContent = category === 'all' ? '全部类型' : categoryNames[category];
    clear.hidden = !search.value;
    empty.hidden = count > 0;
    grid.hidden = count === 0;
    const emptyCategory = category !== 'all' && terms.length === 0;
    $('h2', empty).textContent = emptyCategory ? '这个分类还没有内容' : '没有找到匹配的内容';
    $('p', empty).textContent = emptyCategory ? '后续收录的内容会显示在这里。' : '试试其他关键词，或清除当前筛选。';
  }

  form.addEventListener('submit', event => { event.preventDefault(); persistQuery(); render(); });
  search.addEventListener('input', () => { persistQuery(); render(); });
  buttons.forEach(button => button.addEventListener('click', () => { category = button.dataset.filter; persistQuery(true); render(); }));
  sort.addEventListener('change', () => { persistQuery(true); render(); });
  clear.addEventListener('click', () => { search.value = ''; persistQuery(); render(); search.focus(); });
  $('#reset-filters').addEventListener('click', () => { search.value = ''; category = 'all'; sort.value = 'default'; persistQuery(true); render(); search.focus(); });
  window.addEventListener('popstate', () => { restoreQuery(); storage.set('toolbox-query', location.search); render(); });
  document.addEventListener('keydown', event => {
    const editing = event.target instanceof Element && event.target.matches('input, textarea, select, [contenteditable="true"]');
    if (event.key === '/' && !editing && !help.open && !event.ctrlKey && !event.metaKey && !event.altKey) { event.preventDefault(); search.focus(); }
    if (event.key === 'Escape' && !help.open && document.activeElement === search) { search.value = ''; persistQuery(); render(); search.blur(); }
  });
  restoreQuery();
  storage.set('toolbox-query', location.search);
  render();
})();
