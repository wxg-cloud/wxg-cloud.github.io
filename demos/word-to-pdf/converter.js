(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const input = $('#file-input');
  const choose = $('#choose-file');
  const dropZone = $('#drop-zone');
  const exportButton = $('#export-pdf');
  const status = $('#status');
  const host = $('#preview-host');
  const empty = $('#preview-empty');
  const previewState = $('#preview-state');
  const maxBytes = 20 * 1024 * 1024;
  let generation = 0;
  let busy = false;
  let readyFrame = null;
  let resizeObserver = null;
  let currentTitle = '';

  function message(text, state = '') {
    status.textContent = text;
    status.dataset.state = state;
  }

  function loading(value) {
    busy = value;
    choose.disabled = value;
    input.disabled = value;
    dropZone.setAttribute('aria-disabled', String(value));
    host.setAttribute('aria-busy', String(value));
    exportButton.disabled = value || !readyFrame;
  }

  function clear() {
    generation++;
    resizeObserver?.disconnect();
    resizeObserver = null;
    readyFrame = null;
    currentTitle = '';
    host.replaceChildren();
    host.hidden = true;
    empty.hidden = false;
    $('#file-info').hidden = true;
    $('#file-name').textContent = '';
    $('#file-size').textContent = '';
    input.value = '';
    dropZone.classList.remove('drag-over');
    previewState.textContent = '等待选择文档';
    loading(false);
    message('选择文档后，即可在右侧查看预览。');
  }

  function deadline(promise, milliseconds, text) {
    let timeout;
    return Promise.race([promise, new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error(text)), milliseconds); })])
      .finally(() => clearTimeout(timeout));
  }

  function createPreviewFrame() {
    const frame = document.createElement('iframe');
    frame.className = 'document-frame';
    frame.title = 'Word 文档预览';
    // Untrusted document styles and content stay in a scriptless, network-free frame.
    frame.setAttribute('sandbox', 'allow-same-origin allow-modals');
    const loaded = new Promise(resolve => frame.addEventListener('load', () => resolve(frame), { once: true }));
    frame.srcdoc = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8">
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; style-src 'unsafe-inline' blob:; img-src data: blob:; font-src data: blob:; connect-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'">
      <title>Word 文档</title>
      <style>html,body{margin:0;padding:0;color:#000;background:#e8ebe6;color-scheme:light}body{font-family:'Microsoft YaHei','PingFang SC',sans-serif}#document{overflow:hidden}*{box-sizing:border-box}</style>
      </head><body><div id="document-styles"></div><div id="document"></div></body></html>`;
    host.replaceChildren(frame);
    return loaded;
  }

  async function validateArchive(buffer) {
    let zip;
    try { zip = await window.JSZip.loadAsync(buffer); }
    catch { throw new Error('无法读取此文档。文件可能已损坏、受密码保护，或并非有效的 .docx 文件。'); }
    if (!zip.file('word/document.xml') || !zip.file('[Content_Types].xml')) {
      throw new Error('这不是有效的 Word DOCX 文档，请用 Word 或 WPS 另存为 .docx 后重试。');
    }
    // The vendored JSZip version exposes ZIP central-directory sizes without inflating data.
    const entries = Object.values(zip.files).filter(entry => !entry.dir);
    const expandedSize = entries.reduce((sum, entry) => sum + (entry._data?.uncompressedSize ?? Infinity), 0);
    if (entries.length > 2000 || !Number.isFinite(expandedSize) || expandedSize > 100 * 1024 * 1024) {
      throw new Error('此文档解压后过大或包含太多附件，请压缩文档中的图片或拆分文档后重试。');
    }
  }

  async function preparePreview(frame, buffer) {
    const doc = frame.contentDocument;
    const target = doc.getElementById('document');
    const styles = doc.getElementById('document-styles');
    const options = {
      className: 'docx', inWrapper: true, hideWrapperOnPrint: true,
      breakPages: true, ignoreLastRenderedPageBreak: false,
      renderHeaders: true, renderFooters: true, renderFootnotes: true,
      renderEndnotes: true, renderComments: false, renderChanges: false,
      renderAltChunks: false, useBase64URL: true,
    };
    const parsed = await window.docx.parseAsync(buffer, options);
    const layout = window.toolboxWordLayout.prepare(parsed);
    const rendered = await window.docx.renderDocument(parsed, options);
    for (const node of rendered) (node.nodeName === 'STYLE' ? styles : target).append(node);
    // Hyperlinks are visible text in the preview and cannot navigate the frame.
    target.querySelectorAll('a').forEach(link => { link.removeAttribute('href'); link.removeAttribute('target'); });
    target.querySelectorAll('iframe,object,embed,script,form').forEach(element => element.remove());
    const sections = [...target.querySelectorAll('section.docx')];
    if (!sections.length) throw new Error('文档中没有可预览的页面，请检查文档内容后重试。');
    await doc.fonts.ready;
    await Promise.all([...target.querySelectorAll('img')].map(img => {
      if (img.complete) return Promise.resolve();
      return new Promise(resolve => { img.addEventListener('load', resolve, { once: true }); img.addEventListener('error', resolve, { once: true }); });
    }));
    if ([...target.querySelectorAll('img')].some(img => !img.naturalWidth)) {
      throw new Error('部分图片无法显示，请用 Word 或 WPS 重新保存文档后再试。');
    }
    layout.apply(target);
    const printStyle = doc.createElement('style');
    let pageRules = '';
    sections.forEach((section, index) => {
      // Give each section its own paper size, including mixed portrait / landscape documents.
      const width = section.style.width || '595.3pt';
      const height = section.style.minHeight || '841.9pt';
      if (/^[\d.]+(?:pt|px|mm|cm|in)$/.test(width) && /^[\d.]+(?:pt|px|mm|cm|in)$/.test(height)) {
        section.style.page = `wordpage${index}`;
        pageRules += `@page wordpage${index}{size:${width} ${height};margin:0}`;
      }
    });
    printStyle.textContent = `
      .docx-wrapper{background:#e8ebe6!important;padding:18px!important;align-items:center!important} 
      .docx-wrapper>section.docx{flex-shrink:0;box-shadow:0 2px 12px #0001!important;margin-bottom:18px!important;color:#000} 
      .docx-wrapper>section.docx:last-child{margin-bottom:0!important}
      @media print{
        @page{size:A4;margin:0}${pageRules}
        html,body,#document{background:#fff!important;margin:0!important;padding:0!important;overflow:visible!important}
        body{page:wordpage0}#document-styles{display:none}
        .docx-wrapper{display:block!important;zoom:1!important;background:#fff!important;padding:0!important}
        .docx-wrapper>section.docx{box-shadow:none!important;margin:0!important;break-after:page;overflow:visible!important}
        .docx-wrapper>section.docx:last-child{break-after:auto}
        *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
      }`;
    doc.head.append(printStyle);
    const wrapper = target.querySelector('.docx-wrapper');
    const naturalWidth = Math.max(...sections.map(section => section.getBoundingClientRect().width)) + 36;
    const fit = () => {
      if (frame.isConnected && wrapper) wrapper.style.zoom = String(Math.min(1, Math.max(0.1, (frame.clientWidth - 16) / naturalWidth)));
    };
    fit();
    return { fit, frame };
  }

  async function convert(files) {
    if (busy || !files.length) return;
    clear();
    if (files.length !== 1) { message('每次请选择一个文档，完成后可移除并转换下一份。', 'error'); return; }
    const file = files[0];
    if (/\.doc$/i.test(file.name)) {
      message('暂不支持旧版 .doc。请先用 Word 或 WPS 另存为 .docx，再选择文件。', 'error'); return;
    }
    if (!/\.docx$/i.test(file.name)) { message('请选择 .docx 格式的 Word 文档。', 'error'); return; }
    if (!file.size) { message('文件为空，请重新选择有效的 Word 文档。', 'error'); return; }
    if (file.size > maxBytes) { message('文件超过 20 MB，请压缩图片或拆分文档后重试。', 'error'); return; }
    if (!window.JSZip || !window.docx || !window.toolboxWordLayout) { message('文档解析组件未能加载，请刷新页面后重试。', 'error'); return; }
    const token = generation;
    $('#file-info').hidden = false;
    $('#file-name').textContent = file.name;
    $('#file-size').textContent = file.size < 1024 * 1024 ? `${(file.size / 1024).toFixed(1)} KB` : `${(file.size / 1024 / 1024).toFixed(1)} MB`;
    loading(true);
    previewState.textContent = '正在解析…';
    message('正在本地读取文档，请稍候…', 'loading');
    try {
      const buffer = await file.arrayBuffer();
      if (token !== generation) return;
      await deadline(validateArchive(buffer), 15000, '读取文档超时，请缩小文件后重试。');
      if (token !== generation) return;
      const frame = await deadline(createPreviewFrame(), 10000, '无法创建预览，请刷新页面后重试。');
      if (token !== generation) return;
      // Keep the document laid out while fonts, images and paper dimensions are measured.
      host.hidden = false;
      empty.hidden = true;
      message('正在排版并加载文档中的图片…', 'loading');
      const result = await deadline(preparePreview(frame, buffer), 30000, '文档排版超时，建议压缩图片或用 Word / WPS 导出 PDF。');
      if (token !== generation) return;
      readyFrame = result.frame;
      currentTitle = file.name.replace(/\.docx$/i, '').replace(/[\x00-\x1f<>:"/\\|?*]/g, '_') || 'Word 文档';
      frame.contentDocument.title = currentTitle;
      resizeObserver = new ResizeObserver(result.fit);
      resizeObserver.observe(host);
      previewState.textContent = '预览已就绪';
      message('文档已就绪。请核对预览，再点击「导出 PDF」。', 'ready');
    } catch (error) {
      if (token !== generation) return;
      readyFrame = null;
      host.replaceChildren();
      host.hidden = true;
      empty.hidden = false;
      previewState.textContent = '无法预览';
      const known = error instanceof Error && /文档|文件|图片|预览/.test(error.message);
      message(known ? error.message : '无法解析此文档。请确认文件未损坏、未加密，或用 Word / WPS 重新保存为 .docx。', 'error');
    } finally {
      if (token === generation) loading(false);
    }
  }

  choose.addEventListener('click', () => input.click());
  input.addEventListener('change', () => { const files = Array.from(input.files); input.value = ''; void convert(files); });
  $('#clear-file').addEventListener('click', () => { clear(); choose.focus(); });
  // Prevent accidental browser navigation when a file is dropped outside the target.
  window.addEventListener('dragover', event => { event.preventDefault(); });
  window.addEventListener('drop', event => { event.preventDefault(); dropZone.classList.remove('drag-over'); });
  dropZone.addEventListener('dragover', event => { event.preventDefault(); if (!busy) dropZone.classList.add('drag-over'); });
  dropZone.addEventListener('dragleave', event => { if (!dropZone.contains(event.relatedTarget)) dropZone.classList.remove('drag-over'); });
  dropZone.addEventListener('drop', event => { event.preventDefault(); dropZone.classList.remove('drag-over'); void convert(Array.from(event.dataTransfer?.files || [])); });
  exportButton.addEventListener('click', () => {
    if (!readyFrame || busy) return;
    try {
      readyFrame.contentDocument.title = currentTitle;
      readyFrame.contentWindow.focus();
      readyFrame.contentWindow.print();
      message('已打开打印窗口。请选择「另存为 PDF」或「Microsoft Print to PDF」，核对页数后保存。', 'ready');
    } catch { message('浏览器未能打开打印窗口，建议使用桌面版 Chrome 或 Edge 重试。', 'error'); }
  });
  if (!window.JSZip || !window.docx || !window.toolboxWordLayout) message('文档解析组件未能加载，请刷新页面后重试。', 'error');
})();
