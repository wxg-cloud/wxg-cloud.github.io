import { getSections, sectionTypes, sectionTemplates } from '../content/sections.mjs';

export function createSectionEditor({ container, templateSelect, addButton, getItem, onChange }) {
  for (const template of sectionTemplates) templateSelect.add(new Option(template.title, template.id));
  const placeholders = {
    text: '填写正文，可分行；不需要这一块时留空即可。',
    list: '每行一条，网页会显示为项目列表。',
    steps: '每行一个步骤，网页会自动添加编号。',
    code: '填写代码、命令或其他需要复制的文字。',
  };
  const edit = () => {
    const item = getItem();
    if (!Array.isArray(item.sections)) item.sections = getSections(item);
    return item.sections;
  };
  function label(text, element) {
    const result = document.createElement('label'); result.append(document.createTextNode(text), element); return result;
  }
  function updateDisabled() {
    const sections = getItem() ? getSections(getItem()) : [];
    addButton.disabled = sections.length >= 30;
    for (const [index, row] of [...container.querySelectorAll('.section-editor')].entries()) {
      row.querySelector('[data-section-action="up"]').disabled = index === 0;
      row.querySelector('[data-section-action="down"]').disabled = index === sections.length - 1;
    }
  }
  function render() {
    const fragment = document.createDocumentFragment();
    const sections = getItem() ? getSections(getItem()) : [];
    for (const [index, section] of sections.entries()) {
      const row = document.createElement('article'); row.className = 'section-editor'; row.dataset.sectionId = section.id; row.dataset.hidden = String(!!section.hidden);
      const heading = document.createElement('div'); heading.className = 'section-heading';
      const title = document.createElement('h3'); title.textContent = section.title.trim() || '未命名区块';
      const actions = document.createElement('div'); actions.className = 'section-actions';
      for (const [action, text, accessible] of [['up', '↑', '上移区块'], ['down', '↓', '下移区块'], ['remove', '移除', '移除此区块']]) {
        const button = document.createElement('button'); button.type = 'button'; button.textContent = text; button.dataset.sectionAction = action; button.setAttribute('aria-label', accessible + ' ' + (index + 1)); actions.append(button);
      }
      heading.append(title, actions);
      const grid = document.createElement('div'); grid.className = 'field-grid';
      const titleInput = document.createElement('input'); titleInput.type = 'text'; titleInput.maxLength = 120; titleInput.value = section.title; titleInput.placeholder = '标题可修改，也可留空'; titleInput.dataset.sectionField = 'title';
      const typeSelect = document.createElement('select'); typeSelect.dataset.sectionField = 'type';
      for (const [value, text] of Object.entries(sectionTypes)) typeSelect.add(new Option(text, value));
      typeSelect.value = section.type;
      const body = document.createElement('textarea'); body.rows = 4; body.maxLength = 100000; body.value = section.content; body.placeholder = placeholders[section.type]; body.dataset.sectionField = 'content';
      const bodyLabel = label('正文（选填）', body); bodyLabel.className = 'full-width';
      grid.append(label('区块标题（选填）', titleInput), label('显示格式', typeSelect), bodyLabel);
      const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.checked = !section.hidden; checkbox.dataset.sectionField = 'visible';
      const visible = label('在详情页显示此区块', checkbox); visible.prepend(checkbox); visible.className = 'section-visible';
      row.append(heading, grid, visible); fragment.append(row);
    }
    if (!sections.length) { const empty = document.createElement('p'); empty.className = 'section-empty'; empty.textContent = '没有详情区块也可以保存。需要更多说明时，点击下方添加。'; fragment.append(empty); }
    container.replaceChildren(fragment); updateDisabled();
  }
  container.addEventListener('input', event => {
    const field = event.target.dataset.sectionField;
    const row = event.target.closest('[data-section-id]');
    if (!row || !field) return;
    const section = edit().find(block => block.id === row.dataset.sectionId);
    if (!section) return;
    if (field === 'visible') { section.hidden = !event.target.checked; row.dataset.hidden = String(section.hidden); }
    else if (['title', 'content', 'type'].includes(field)) section[field] = event.target.value;
    if (field === 'title') row.querySelector('h3').textContent = section.title.trim() || '未命名区块';
    if (field === 'type') row.querySelector('textarea').placeholder = placeholders[section.type];
    onChange();
  });
  container.addEventListener('click', event => {
    const button = event.target.closest('[data-section-action]');
    if (!button) return;
    const sections = getSections(getItem());
    const index = sections.findIndex(section => section.id === button.closest('[data-section-id]').dataset.sectionId);
    if (index < 0) return;
    const action = button.dataset.sectionAction;
    if (action === 'remove') {
      if (sections[index].content.trim() && !confirm('移除「' + (sections[index].title || '未命名区块') + '」及其正文？保存后生效。')) return;
      sections.splice(index, 1);
    } else {
      const target = index + (action === 'up' ? -1 : 1);
      if (target < 0 || target >= sections.length) return;
      [sections[index], sections[target]] = [sections[target], sections[index]];
    }
    getItem().sections = sections; render(); onChange();
  });
  addButton.addEventListener('click', () => {
    const sections = edit(); if (sections.length >= 30) return;
    const template = sectionTemplates.find(option => option.id === templateSelect.value);
    let id; do { id = 'section-' + crypto.randomUUID().slice(0, 8); } while (sections.some(section => section.id === id));
    sections.push({ id, title: template?.title || '', type: template?.type || 'text', content: '' });
    render(); onChange(); container.lastElementChild.querySelector('input[type="text"]').focus();
  });
  return { render, updateDisabled };
}
