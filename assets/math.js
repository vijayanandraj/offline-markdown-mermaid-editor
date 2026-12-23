/* Maths in Markdown: $inline$, $$display$$, \(inline\), \[display\] and ```math blocks, drawn by KaTeX.
   Chemistry: \ce{…} and \pu{…} (mhchem, through KaTeX) and \chemfig{…} structures, with or without dollar signs.
   Also the small exam-paper syntax: [3 marks], \vspace{3cm} for working space, and \newpage. */
(function (root) {
  'use strict';
  // A formula never runs across a blank line, so one stray "$" cannot swallow the rest of the document.
  const BODY = '(?:\\\\[\\s\\S]|(?!\\n[ \\t]*\\n)[^\\\\$])+?';
  const BRACKETED = '(?:\\\\[\\s\\S]|(?!\\n[ \\t]*\\n)[^\\\\])+?';
  const FORMS = [
    { display:true, pattern:new RegExp(`\\$\\$(${BODY})\\$\\$`, 'y') },
    { display:true, pattern:new RegExp(`\\\\\\[(${BRACKETED})\\\\\\]`, 'y') },
    { display:false, pattern:new RegExp(`\\$(?![\\s$])(${BODY})(?<!\\s)\\$(?!\\$)`, 'y'), money:true },
    { display:false, pattern:new RegExp(`\\\\\\((${BRACKETED})\\\\\\)`, 'y') }
  ];
  const MARKS = /\[(\d+(?:\.\d+)?[ \u00a0]*marks?)\](?![(:[])/iy;
  const LENGTH = /^(\d+(?:\.\d+)?)[ ]*(cm|mm|in|pt|em)$/;
  const escapeHtml = text => text.replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' })[c]);

  /* ---------- Chemistry commands ---------- */
  const COMMAND = /\\(ce|pu|chemfig|chemname|schemestart|definesubmol|setchemfig)(?![A-Za-z])/y;
  function closing(text, at) { let depth = 0; for (let i = at; i < text.length; i++) { if (text[i] === '\\') i++; else if (text[i] === '{') depth++; else if (text[i] === '}' && --depth === 0) return i + 1; } return -1; }
  /* Reads one whole chemistry command, brackets balanced, and returns where it ends. */
  function commandEnd(text, at) {
    for (;;) {
      COMMAND.lastIndex = at; const found = COMMAND.exec(text); if (!found) return -1; let end = COMMAND.lastIndex; const name = found[1], space = () => { while (/\s/.test(text[end] || '')) end++; };
      if (name === 'schemestart') { const stop = text.indexOf('\\schemestop', end); return stop < 0 ? -1 : stop + 11; }
      if (text[end] === '*') end++; space(); while (text[end] === '[') { end = text.indexOf(']', end) + 1; if (!end) return -1; space(); }
      for (let groups = ['chemname', 'definesubmol'].includes(name) ? 2 : 1; groups; groups--) { space(); if (text[end] !== '{' || (end = closing(text, end)) < 0) return -1; }
      if (!['definesubmol', 'setchemfig'].includes(name)) return end; space(); at = end;
    }
  }
  function matchChemistry(text, at) {
    const mark = /\$\$?\s*/y; mark.lastIndex = at; const open = text[at] === '$' ? mark.exec(text)[0] : '', start = at + open.length, end = commandEnd(text, start); if (end < 0) return null;
    const tex = text.slice(start, end), fence = open.trim(), rest = fence ? new RegExp(`\\s*\\${fence === '$$' ? '$\\$' : '$(?!\\$)'}`, 'y') : null; let raw = text.slice(at, end); if (rest) { rest.lastIndex = end; const close = rest.exec(text); if (!close) return null; raw += close[0]; }
    return /\n[ \t]*\n/.test(raw) ? null : { raw, tex, display:fence === '$$', bare:!fence };
  }
  const isChemistry = tex => { COMMAND.lastIndex = /^\s*/.exec(tex)[0].length; return COMMAND.test(tex); };

  /* Reads a formula that starts exactly at a position. "$5 and $10" is money, not maths. */
  function match(text, at = 0) {
    const chemistry = matchChemistry(text, at); if (chemistry) return chemistry; if (text[at] === '\\' && !/[([]/.test(text[at + 1] || '')) return null;
    for (const { display, pattern, money } of FORMS) {
      pattern.lastIndex = at; const found = pattern.exec(text); if (!found || !found[1].trim()) continue;
      if (money && /^\d/.test(found[1]) && /\d/.test(text[at + found[0].length] || '')) continue;
      return { raw:found[0], tex:found[1].trim(), display };
    }
    return null;
  }
  const canOpen = (text, at) => text[at] === '$' ? !/[A-Za-z\\$]/.test(text[at - 1] || '') : text[at] === '\\' && /[([cps]|def/.test(text.slice(at + 1, at + 4)) && text[at - 1] !== '\\';
  function next(text, from = 0) { for (let at = from; at < text.length; at++) if (canOpen(text, at) && match(text, at)) return at; return -1; }
  const holder = (tex, display) => display ? `<div class="math math-display">${escapeHtml(tex)}</div>` : `<span class="math">${escapeHtml(tex)}</span>`;

  /* A display formula alone on its lines. */
  function readBlock(text) {
    const indent = /^ {0,3}/.exec(text)[0].length; if (!/^(\$\$|\\\[)/.test(text.slice(indent, indent + 2))) return null;
    const found = match(text, indent); if (!found?.display) return null;
    const rest = /^[ \t]*(?:\n+|$)/.exec(text.slice(indent + found.raw.length)); return rest && { raw:text.slice(0, indent) + found.raw + rest[0], tex:found.tex };
  }
  const LAYOUT = /^ {0,3}\\(newpage|vspace\{([^}\n]*)\})[ \t]*(?:\n+|$)/;
  function readLayout(text) {
    const found = LAYOUT.exec(text); if (!found) return null; if (found[1] === 'newpage') return { raw:found[0], page:true };
    const size = LENGTH.exec(found[2].trim()); return size && Number(size[1]) <= 100 ? { raw:found[0], height:size[1] + size[2] } : null;
  }
  const lineStart = (text, test) => { for (const line of text.matchAll(/^ {0,3}[\\$]/gm)) if (test(text.slice(line.index))) return line.index; };

  const extension = {
    extensions:[
      { name:'mathBlock', level:'block', start:text => lineStart(text, readBlock), tokenizer(text) { const found = readBlock(text); return found ? { type:'mathBlock', ...found } : undefined; }, renderer:token => holder(token.tex, true) + '\n' },
      { name:'examLayout', level:'block', start:text => lineStart(text, readLayout), tokenizer(text) { const found = readLayout(text); return found ? { type:'examLayout', ...found } : undefined; }, renderer:token => token.page ? '<div class="page-break"></div>\n' : `<div class="working-space" style="height:${token.height}"></div>\n` },
      { name:'mathInline', level:'inline', start:text => { const at = next(text); return at < 0 ? undefined : at; }, tokenizer(text) { const found = match(text); return found ? { type:'mathInline', ...found } : undefined; }, renderer:token => token.display ? `<span class="math math-display">${escapeHtml(token.tex)}</span>` : holder(token.tex, false) },
      { name:'marks', level:'inline', start:text => { const at = text.search(/\[\d/); return at < 0 ? undefined : at; }, tokenizer(text) { MARKS.lastIndex = 0; const found = MARKS.exec(text); return found ? { type:'marks', raw:found[0], text:found[1] } : undefined; }, renderer:token => `<span class="marks">[${escapeHtml(token.text)}]</span>` }
    ],
    // Keeps * and _ inside formulas from pairing up with emphasis around them.
    hooks:{ emStrongMask:text => { let out = text, at = -1; while ((at = next(text, at + 1)) >= 0) { const { raw } = match(text, at); out = out.slice(0, at) + '[' + 'a'.repeat(raw.length - 2) + ']' + out.slice(at + raw.length); at += raw.length - 1; } return out; } }
  };

  /* Lists formulas in a document with their positions, skipping code. */
  function find(markdown) {
    const blank = text => text.replace(/[^\n]/g, ' '), found = []; let masked = '', open = null, offset = 0;
    for (const line of markdown.split('\n')) {
      const fence = /^(\s*)(`{3,}|~{3,})\s*([^\s`]*)[^`]*$/.exec(line);
      if (open) {
        if (fence && !fence[3] && fence[2][0] === open.fence[0] && fence[2].length >= open.fence.length) { if (open.math) found.push({ start:open.start, end:offset + line.length, tex:open.lines.join('\n').trim(), display:true, indent:open.indent, fence:open.fence, language:open.math }); open = null; }
        else open.lines.push(line); masked += blank(line) + '\n';
      } else if (fence) { open = { fence:fence[2], math:['math', 'chemfig'].includes(fence[3]) && fence[3], start:offset + fence[1].length, indent:fence[1], lines:[] }; masked += blank(line) + '\n'; }
      else masked += line + '\n';
      offset += line.length + 1;
    }
    masked = masked.replace(/(?<![`\\])(`+)(?!`)((?:(?!\n[ \t]*\n)[\s\S])+?)(?<!`)\1(?!`)/g, blank);
    for (let at = next(masked); at >= 0; at = next(masked, at)) { const { raw, tex, display, bare } = match(masked, at); found.push({ start:at, end:at + raw.length, tex, display, raw, bare, indent:/[^\n]*$/.exec(masked.slice(0, at))[0].match(/^\s*/)[0] }); at += raw.length; }
    return found.sort((a, b) => a.start - b.start);
  }

  /* Writes a formula as Markdown, in the style of the one it replaces. Returns null when it cannot be written, such as
     maths containing a bare "$". */
  function write(tex, display, { indent = '', previous = null } = {}) {
    const reads = (source, want) => { const found = match(source); return !!found && found.raw === source && found.tex === want; }, flat = tex.replace(/\s*\n\s*/g, ' ').trim(), lines = text => text.join('\n' + indent), chemistry = isChemistry(tex);
    if (!display) return [previous?.bare && flat, `$${flat}$`, chemistry && flat].find(source => source && reads(source, flat)) ?? null;
    if (previous?.fence) return lines([previous.fence + (root.Chemfig?.isStructure(tex) ? 'chemfig' : 'math'), ...tex.split('\n'), previous.fence]);
    if (previous?.display && !previous.raw.includes('\n') && !tex.includes('\n') && reads(`$$${tex}$$`, tex)) return `$$${tex}$$`;
    if (reads(`$$\n${tex}\n$$`, tex)) return lines(['$$', ...tex.split('\n'), '$$']);
    return root.Chemfig?.isStructure(tex) ? lines(['```chemfig', ...tex.split('\n'), '```']) : null;
  }

  /* Draws formulas after the page has been sanitized. KaTeX runs untrusted, so it cannot add links, HTML or images. */
  const drawn = new Map();
  function draw(element, tex, display) {
    const key = (display ? 'd' : 'i') + tex; let html = drawn.get(key);
    if (html === undefined) {
      if (root.Chemfig?.isStructure(tex)) { try { html = root.Chemfig.render(tex).svg; } catch (error) { if (!(error instanceof root.Chemfig.ChemfigError)) console.error('Chemfig:', error); html = `<span class="katex-error" title="${escapeHtml(error.message)}" style="color:var(--error)">${escapeHtml(tex)}</span>`; } }
      else html = root.katex.renderToString(tex, { displayMode:display, throwOnError:false, errorColor:'var(--error)', strict:'ignore', trust:false, maxSize:40, maxExpand:1000 });
      if (drawn.size > 800) drawn.clear(); drawn.set(key, html);
    }
    element.innerHTML = html; element.dataset.tex = tex;
  }
  function render(container) {
    for (const code of container.querySelectorAll('pre > code.language-math, pre > code.language-chemfig')) { const block = document.createElement('div'); block.className = 'math math-display'; block.textContent = code.textContent.trim(); code.parentElement.replaceWith(block); }
    if (root.katex) for (const element of container.querySelectorAll('.math')) draw(element, element.textContent.trim(), element.classList.contains('math-display'));
  }
  /* Copied HTML carries plain MathML, which browsers and Word read without KaTeX's fonts and styles. */
  function plainHtml(container) {
    const copy = container.cloneNode(true);
    for (const element of copy.querySelectorAll('.math')) { const math = element.querySelector('math'); if (math) { math.querySelector('annotation')?.remove(); element.replaceChildren(math); } element.removeAttribute('data-tex'); }
    return copy.innerHTML;
  }
  root.MathText = Object.freeze({ extension, match, find, write, isChemistry, draw, render, plainHtml });
})(globalThis);
