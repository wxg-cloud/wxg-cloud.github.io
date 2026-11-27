import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Optional browser test dependency; the static site's build has no dependencies.
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const port = process.env.TOOLBOX_TEST_PORT || '4174';
const server = spawn(process.execPath, ['scripts/serve.mjs'], { cwd: root, env: { ...process.env, TOOLBOX_PORT: port }, stdio: ['ignore', 'pipe', 'pipe'] });
let browser;
try {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Preview server did not start')), 10000);
    server.stdout.once('data', () => { clearTimeout(timer); resolve(); });
    server.once('exit', code => { clearTimeout(timer); reject(new Error(`Preview server exited: ${code}`)); });
    server.once('error', error => { clearTimeout(timer); reject(error); });
  });
  browser = await chromium.launch({ headless: true, ...(process.env.TOOLBOX_BROWSER ? { executablePath: process.env.TOOLBOX_BROWSER } : {}) });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1050 } });
  const errors = [];
  const externalRequests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => { if (/^https?:/.test(request.url()) && !request.url().startsWith(`http://127.0.0.1:${port}/`)) externalRequests.push(request.url()); });
  await page.goto(`http://127.0.0.1:${port}/demos/word-to-pdf/`);
  const base64 = await page.evaluate(async () => {
    const zip = new window.JSZip();
    const w = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const rels = 'http://schemas.openxmlformats.org/package/2006/relationships';
    const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const text = value => `<w:r><w:t xml:space="preserve">${value}</w:t></w:r>`;
    const tab = underline => `<w:r>${underline ? '<w:rPr><w:u w:val="single"/></w:rPr>' : ''}<w:tab/></w:r>`;
    const paragraph = (props, content) => `<w:p><w:pPr>${props}</w:pPr>${content}</w:p>`;
    const form = '<w:pStyle w:val="Form"/>';
    const custom = (style, leader = 'none') => `<w:tabs><w:tab w:pos="3600" w:val="${style}" w:leader="${leader}"/></w:tabs>`;
    const body = [
      paragraph(form, text('填表项目：') + tab(true)),
      paragraph(form + '<w:tabs><w:tab w:pos="1207" w:val="left"/></w:tabs>', text('姓') + tab(false) + text('名：') + tab(true)),
      paragraph('', text('A') + tab(false) + text('B')),
      paragraph(custom('right'), text('Right') + tab(false) + text('123.45')),
      paragraph(custom('center'), text('Center') + tab(false) + text('123.45')),
      paragraph(custom('decimal'), text('Decimal') + tab(false) + text('123.45')),
      paragraph(custom('left', 'dot'), text('Leader') + tab(false) + text('End')),
      paragraph('<w:tabs><w:tab w:pos="1440" w:val="left"/></w:tabs>', tab(false) + tab(false) + text('Defaults after explicit stop')),
      paragraph('<w:pStyle w:val="Cleared"/>', text('A') + tab(false) + text('Cleared inherited stop')),
      paragraph('', text('No tabs or underlines in this paragraph.')),
    ].join('');
    zip.file('[Content_Types].xml', `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/></Types>`);
    zip.file('_rels/.rels', `<Relationships xmlns="${rels}"><Relationship Id="doc" Type="${office}/officeDocument" Target="word/document.xml"/></Relationships>`);
    zip.file('word/_rels/document.xml.rels', `<Relationships xmlns="${rels}"><Relationship Id="styles" Type="${office}/styles" Target="styles.xml"/><Relationship Id="settings" Type="${office}/settings" Target="settings.xml"/></Relationships>`);
    zip.file('word/document.xml', `<w:document xmlns:w="${w}"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:bottom="1440" w:left="1700" w:right="1700"/></w:sectPr></w:body></w:document>`);
    zip.file('word/styles.xml', `<w:styles xmlns:w="${w}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="SimSun" w:eastAsia="SimSun"/><w:sz w:val="32"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:styleId="Normal" w:default="1"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="FormBase"><w:basedOn w:val="Normal"/><w:pPr><w:jc w:val="center"/><w:ind w:left="249"/><w:tabs><w:tab w:pos="4325" w:val="left"/></w:tabs></w:pPr></w:style><w:style w:type="paragraph" w:styleId="Form"><w:basedOn w:val="FormBase"/></w:style><w:style w:type="paragraph" w:styleId="Cleared"><w:basedOn w:val="FormBase"/><w:pPr><w:jc w:val="left"/><w:ind w:left="0"/><w:tabs><w:tab w:pos="4325" w:val="clear"/></w:tabs></w:pPr></w:style></w:styles>`);
    zip.file('word/settings.xml', `<w:settings xmlns:w="${w}"><w:defaultTabStop w:val="720"/></w:settings>`);
    return zip.generateAsync({ type: 'base64' });
  });
  await page.locator('#file-input').setInputFiles({ name: 'tab-layout-regression.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', buffer: Buffer.from(base64, 'base64') });
  await page.waitForFunction(() => document.querySelector('#status').dataset.state === 'ready');
  const frame = page.frames()[1];
  async function metrics() {
    return frame.evaluate(() => {
      const ps = [...document.querySelectorAll('article > p')];
      const zoom = parseFloat(getComputedStyle(document.querySelector('.docx-wrapper')).zoom);
      const tabs = p => [...p.querySelectorAll('.toolbox-word-tab')];
      const rect = element => { const r = element.getBoundingClientRect(); return { left: r.left / zoom * .75, right: r.right / zoom * .75, width: r.width / zoom * .75 }; };
      const following = p => { const range = document.createRange(); range.setStartAfter(tabs(p)[0]); range.setEnd(p, p.childNodes.length); return rect({ getBoundingClientRect: () => range.getBoundingClientRect() }); };
      return {
        blankWidths: ps.slice(0, 2).map(p => rect(tabs(p).at(-1)).width),
        blankEnds: ps.slice(0, 2).map(p => rect(tabs(p).at(-1)).right),
        defaultEnd: rect(tabs(ps[2])[0]).right - rect(ps[2]).left,
        rightEnd: following(ps[3]).right - rect(ps[3]).left,
        center: (following(ps[4]).left + following(ps[4]).right) / 2 - rect(ps[4]).left,
        decimal: (() => { const range = document.createRange(); const text = ps[5].lastElementChild.firstChild; range.setStart(text, 3); range.setEnd(text, 4); return rect({getBoundingClientRect: () => range.getBoundingClientRect()}).left - rect(ps[5]).left; })(),
        defaultAfterExplicit: tabs(ps[7]).map(t => rect(t).right - rect(ps[7]).left),
        clearedEnd: rect(tabs(ps[8])[0]).right - rect(ps[8]).left,
        lines: ps.slice(0, 2).map(p => tabs(p).at(-1).dataset.line),
        dot: tabs(ps[6])[0].dataset.line,
        plainText: ps[9].textContent,
      };
    });
  }
  const near = (value, expected, label, tolerance = .15) => assert(Math.abs(value - expected) <= tolerance, `${label}: expected ${expected}, received ${value}`);
  const desktop = await metrics();
  for (const width of desktop.blankWidths) near(width, 123.8, 'Centered underlined tab width', .3);
  near(desktop.blankEnds[0], desktop.blankEnds[1], 'Matching form endpoints');
  near(desktop.defaultEnd, 36, 'Default tab stop');
  near(desktop.rightEnd, 180, 'Right aligned tab');
  near(desktop.center, 180, 'Center aligned tab');
  near(desktop.decimal, 180, 'Decimal aligned tab');
  near(desktop.defaultAfterExplicit[0], 72, 'Explicit stop');
  near(desktop.defaultAfterExplicit[1], 108, 'Default stop after explicit stop');
  near(desktop.clearedEnd, 36, 'Cleared inherited stop');
  assert.deepEqual(desktop.lines, ['underline', 'underline']);
  assert.equal(desktop.dot, 'dot');
  assert.equal(desktop.plainText, 'No tabs or underlines in this paragraph.');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(100);
  const mobile = await metrics();
  for (let i = 0; i < mobile.blankWidths.length; i++) near(mobile.blankWidths[i], desktop.blankWidths[i], 'Width survives preview zoom');
  await page.emulateMedia({ media: 'print' });
  const printed = await metrics();
  // The parent preview zoom is a screen-only concern; print styles restore 100%.
  const printWidths = await frame.locator('.toolbox-word-tab[data-line=underline]').evaluateAll(tabs => tabs.map(t => t.getBoundingClientRect().width * .75));
  for (const width of printWidths) near(width, 123.8, 'Print width', .3);
  const output = fileURLToPath(new URL('../.artifacts/word-layout-test/', import.meta.url));
  await mkdir(output, { recursive: true });
  const printPage = await browser.newPage();
  await printPage.setContent(await frame.content());
  await printPage.evaluate(() => document.fonts.ready);
  await printPage.pdf({ path: `${output}/tab-layout.pdf`, preferCSSPageSize: true, printBackground: true });
  assert.deepEqual(errors, []);
  assert.deepEqual(externalRequests, []);
  await writeFile(`${output}/results.json`, JSON.stringify({ desktop, mobile, printed, errors, externalRequests }, null, 2));
  console.log('Passed: underlined and centered tabs, inherited/cleared stops, default/right/center/decimal stops, leaders, preview zoom and print widths.');
} finally {
  await browser?.close();
  server.kill();
}
