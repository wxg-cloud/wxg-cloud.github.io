import { categories } from './categories.mjs';
import { iconNames } from '../scripts/icons.mjs';
import { validateSections } from './sections.mjs';

export const colors = ['sage', 'lavender', 'mint', 'peach', 'rose', 'blue', 'gold'];
export const localPages = ['demos/word-to-pdf/', 'demos/earth-moon/'];
const strings = { slug: 80, name: 120, description: 500, category: 40, icon: 40, color: 40, keywords: 1000, environment: 3000, notes: 5000, example: 10000, installCommand: 3000, url: 2000, action: 80, validity: 3000, deadline: 1000 };
const lists = { tags: [12, 60], features: [50, 2000], steps: [50, 2000], conditions: [50, 2000] };

export function validateCatalog(input) {
  if (!Array.isArray(input) || input.length > 500) throw new Error('内容必须是列表，最多可管理 500 项。');
  const slugs = new Set();
  for (const [index, item] of input.entries()) {
    const fail = message => { throw new Error(`第 ${index + 1} 项${typeof item?.name === 'string' ? `「${item.name.slice(0, 40)}」` : ''}：${message}`); };
    if (!item || typeof item !== 'object' || Array.isArray(item)) fail('内容格式有误。');
    for (const key of Object.keys(item)) {
      if (!(Object.hasOwn(strings, key) || Object.hasOwn(lists, key) || key === 'local' || key === 'sections')) fail(`不支持字段 ${key}。`);
    }
    for (const [key, limit] of Object.entries(strings)) {
      if (item[key] !== undefined && (typeof item[key] !== 'string' || item[key].length > limit)) fail(`${key} 必须是文本，最多 ${limit} 字。`);
    }
    for (const key of ['slug', 'name', 'description', 'category', 'icon', 'color']) {
      if (!item[key]?.trim()) fail(`${key} 不能为空。`);
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.slug)) fail('地址只能使用小写英文、数字与连接短横线。');
    if (slugs.has(item.slug)) fail('地址已被其他内容使用。');
    slugs.add(item.slug);
    if (!categories.some(c => c.id !== 'all' && c.id === item.category)) fail('请选择有效分类。');
    if (!colors.includes(item.color) || !iconNames.includes(item.icon)) fail('请选择有效的颜色和图标。');
    for (const [key, [count, length]] of Object.entries(lists)) {
      if (item[key] !== undefined && (!Array.isArray(item[key]) || item[key].length > count || item[key].some(x => typeof x !== 'string' || !x.trim() || x.length > length))) fail(`${key} 格式有误；最多 ${count} 条，每条最多 ${length} 字。`);
    }
    if (!Array.isArray(item.tags)) fail('标签必须是列表，可以留空。');
    if (item.sections !== undefined) {
      try { validateSections(item.sections); } catch (error) { fail(error.message); }
    }
    if (item.local !== undefined && typeof item.local !== 'boolean') fail('本地页面选项格式有误。');
    if (item.local && !localPages.includes(item.url)) fail('本地入口只能选择已存在的站内工具。');
    if (item.url && !item.local) {
      let url;
      try { url = new URL(item.url); } catch { fail('请填写完整的 HTTPS 链接。'); }
      if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) fail('入口必须是无账号密码的 HTTPS 链接。');
    }
  }
  return input;
}
