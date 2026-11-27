(() => {
  'use strict';
  const pointsToPixels = 96 / 72;

  // docx-preview's default renderer replaces every tab with a single em space.
  // Keep the actual stops from its parsed model and measure them before preview zoom.
  function prepare(documentModel) {
    const paragraphs = [];
    const styles = new Map((documentModel.stylesPart?.styles || []).map(style => [style.id, style]));
    const defaultTab = parseFloat(documentModel.settingsPart?.settings?.defaultTabStop) || 36;
    let tabId = 0;

    function inheritedTabs(styleId, seen = new Set()) {
      if (!styleId || seen.has(styleId)) return [];
      seen.add(styleId);
      const style = styles.get(styleId);
      return mergeTabs(inheritedTabs(style?.basedOn, seen), style?.paragraphProps?.tabs);
    }

    function mergeTabs(base, overrides = []) {
      const stops = new Map(base.map(stop => [parseFloat(stop.position), stop]));
      for (const stop of overrides || []) {
        const position = parseFloat(stop.position);
        if (!Number.isFinite(position)) continue;
        if (stop.style === 'clear') stops.delete(position);
        else stops.set(position, stop);
      }
      return [...stops.values()].sort((a, b) => parseFloat(a.position) - parseFloat(b.position));
    }

    function visit(node, paragraph) {
      if (!node) return;
      if (node.type === 'paragraph') {
        paragraph = { className: `toolbox-tab-paragraph-${paragraphs.length}`, stops: mergeTabs(inheritedTabs(node.styleName), node.tabs), tabs: [] };
        paragraphs.push(paragraph);
        node.className = [node.className, paragraph.className].filter(Boolean).join(' ');
      }
      if (node.type === 'tab' && paragraph) {
        const className = `toolbox-tab-${tabId++}`;
        paragraph.tabs.push(className);
        // A run gives the tab its own addressable, fixed-width inline box.
        node.type = 'run';
        node.className = `${className} toolbox-word-tab`;
        node.cssStyle = { ...node.cssStyle, display: 'inline-block', width: '0pt', 'white-space': 'pre', 'text-decoration': 'none' };
        node.children = [{ type: 'text', text: ' ' }];
      } else {
        for (const child of node.children || []) visit(child, paragraph);
      }
    }

    const roots = new Set([documentModel.documentPart?.body]);
    for (const part of documentModel.parts || []) {
      if (part.rootElement) roots.add(part.rootElement);
      for (const note of part.notes || []) roots.add(note);
    }
    for (const root of roots) visit(root, null);

    return {
      apply(target) {
        const doc = target.ownerDocument;
        const view = doc.defaultView;
        const sheet = doc.createElement('style');
        sheet.textContent = `
          .toolbox-word-tab{position:relative;text-decoration:none!important;letter-spacing:0;word-spacing:0}
          .toolbox-word-tab[data-line]::after{content:'';position:absolute;inset-inline:0;bottom:.06em;border-bottom:.045em solid currentColor}
          .toolbox-word-tab[data-line=dot]::after,.toolbox-word-tab[data-line=middleDot]::after{border-bottom-style:dotted}
          .toolbox-word-tab[data-line=hyphen]::after{border-bottom-style:dashed}
          .toolbox-word-tab[data-line=heavy]::after{border-bottom-width:.08em}`;
        doc.head.append(sheet);
        for (const paragraph of paragraphs.filter(item => item.tabs.length)) {
          for (const element of target.querySelectorAll(`p.${paragraph.className}`)) {
            const tabs = paragraph.tabs.map(className => element.querySelector(`.${className}`)).filter(Boolean);
            const originalAlign = element.style.textAlign;
            const originalPriority = element.style.getPropertyPriority('text-align');
            // Tab positions are relative to the unindented paragraph origin. Measure
            // with left alignment, then restore center/right alignment for the whole line.
            element.style.setProperty('text-align', 'left', 'important');
            try {
              const paragraphStyle = view.getComputedStyle(element);
              const origin = element.getBoundingClientRect().left - (parseFloat(paragraphStyle.marginLeft) || 0);
              for (let index = 0; index < tabs.length; index++) {
                const tab = tabs[index];
                const current = (tab.getBoundingClientRect().left - origin) / pointsToPixels;
                let stop = paragraph.stops.find(item => item.style !== 'bar' && parseFloat(item.position) > current + 0.05);
                stop ||= { position: `${(Math.floor((current + 0.05) / defaultTab) + 1) * defaultTab}pt`, style: 'left' };
                let offset = 0;
                if (['right', 'center', 'decimal'].includes(stop.style)) {
                  const range = doc.createRange();
                  range.setStartAfter(tab);
                  if (tabs[index + 1]) range.setEndBefore(tabs[index + 1]);
                  else range.setEnd(element, element.childNodes.length);
                  if (stop.style === 'decimal') {
                    // Align on the first decimal separator in the following segment.
                    const walker = doc.createTreeWalker(element, 4);
                    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
                      if (!range.intersectsNode(text)) continue;
                      const separator = text.data.search(/[.,]/);
                      if (separator !== -1) { range.setEnd(text, separator); break; }
                    }
                  }
                  offset = range.getBoundingClientRect().width / pointsToPixels;
                  if (stop.style === 'center') offset /= 2;
                }
                tab.style.width = `${Math.max(0, parseFloat(stop.position) - current - offset).toFixed(3)}pt`;
                if (stop.leader && stop.leader !== 'none') tab.dataset.line = stop.leader;
                else {
                  for (let ancestor = tab.parentElement; ancestor && ancestor !== element.parentElement; ancestor = ancestor.parentElement) {
                    if (view.getComputedStyle(ancestor).textDecorationLine.includes('underline')) { tab.dataset.line = 'underline'; break; }
                  }
                }
              }
            } finally {
              if (originalAlign) element.style.setProperty('text-align', originalAlign, originalPriority);
              else element.style.removeProperty('text-align');
            }
          }
        }
      },
    };
  }

  window.toolboxWordLayout = { prepare };
})();
