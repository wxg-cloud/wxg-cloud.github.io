// 通过 /admin/ 管理内容，或直接编辑 catalog.json。
import { readFile } from 'node:fs/promises';
export { categories } from './categories.mjs';
export const items = JSON.parse(await readFile(new URL('./catalog.json', import.meta.url), 'utf8'));
