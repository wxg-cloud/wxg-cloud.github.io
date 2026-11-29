export const sectionTypes = { text: '普通文字', list: '项目列表', steps: '编号步骤', code: '代码 / 可复制文字' };
export const sectionTemplates = [
  { id: 'features', title: '功能用途', type: 'list' },
  { id: 'usage', title: '使用说明', type: 'steps' },
  { id: 'environment', title: '适用环境', type: 'text' },
  { id: 'notes', title: '注意事项', type: 'text' },
  { id: 'example', title: '使用示例', type: 'code' },
  { id: 'install', title: '安装命令', type: 'code' },
  { id: 'benefits', title: '福利内容', type: 'list' },
  { id: 'conditions', title: '领取条件', type: 'list' },
  { id: 'validity', title: '有效期', type: 'text' },
  { id: 'deadline', title: '活动截止', type: 'text' },
];

// Preserve existing headings until their blocks are edited. An empty array hides all blocks.
export function getSections(item) {
  if (Array.isArray(item.sections)) return item.sections.map(section => ({ ...section }));
  const block = (id, title, type, value) => ({ id, title, type, content: Array.isArray(value) ? value.join('\n') : value || '' });
  if (item.category === 'ai-benefits') return [
    block('benefits', '福利内容', 'list', item.features),
    block('conditions', '领取条件', 'list', item.conditions),
    block('validity', '有效期', 'text', item.validity),
    block('deadline', '活动截止', 'text', item.deadline),
  ];
  return [
    block('features', '功能用途', 'list', item.features),
    block('usage', '使用方法', 'steps', item.steps),
    block('example', '使用示例', 'code', item.example),
    block('install', '安装命令', 'code', item.installCommand),
    block('environment', '适用环境', 'text', item.environment),
    block('notes', '注意事项', 'text', item.notes),
  ];
}

export function validateSections(sections) {
  if (!Array.isArray(sections) || sections.length > 30) throw new Error('详情区块必须是列表，最多 30 个，可以全部留空或删除。');
  const ids = new Set(['main', 'help-dialog', 'help-title', 'toast']);
  for (const [index, section] of sections.entries()) {
    const fail = message => { throw new Error('第 ' + (index + 1) + ' 个详情区块：' + message); };
    if (!section || typeof section !== 'object' || Array.isArray(section)) fail('格式有误。');
    if (Object.keys(section).some(key => !['id', 'title', 'type', 'content', 'hidden'].includes(key))) fail('包含不支持的字段。');
    if (typeof section.id !== 'string' || section.id.length > 80 || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(section.id)) fail('区块地址格式有误。');
    if (typeof section.title !== 'string' || section.title.length > 120) fail('标题最多 120 字，可以留空。');
    if (typeof section.content !== 'string' || section.content.length > 100000) fail('正文最多 100000 字，可以留空。');
    if (!Object.hasOwn(sectionTypes, section.type)) fail('请选择有效的内容格式。');
    if (section.hidden !== undefined && typeof section.hidden !== 'boolean') fail('显示选项格式有误。');
    const blockIds = [section.id, ...(section.type === 'code' ? [section.id + '-content'] : [])];
    for (const id of blockIds) { if (ids.has(id)) fail('区块地址重复或占用系统地址。'); ids.add(id); }
  }
  return sections;
}
