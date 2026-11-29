import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { writeSite } from './site-files.mjs';

export async function build(root = fileURLToPath(new URL('../', import.meta.url))) {
  const items = JSON.parse(await readFile(resolve(root, 'content/catalog.json'), 'utf8'));
  await writeSite(root, items);
  console.log('Built index.html, ' + items.length + ' detail pages, 404.html, sitemap.xml and robots.txt.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await build();
