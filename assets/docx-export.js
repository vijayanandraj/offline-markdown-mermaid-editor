/* Turns the rendered preview into a Word document. Formulas become native Word equations (OMML), built from
   the MathML KaTeX produces, so they can be edited in Word. */
(function (root) {
  'use strict';
  const escapeXml = text => String(text).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' })[c]);

  /* ---------- MathML to OMML ---------- */
  const NARY = '∑∏∐∫∬∭∮∯∰⋃⋂⋁⋀⨁⨂⨀⨄⨆', RELATION = /^[=<>≤≥≠≈≡∼≅∝→⇒⇔∈,;]$/;
  const ACCENTS = { '^':'\u0302', 'ˆ':'\u0302', '~':'\u0303', '˜':'\u0303', '⃗':'\u20d7', '→':'\u20d7', '˙':'\u0307', '¨':'\u0308', 'ˉ':'\u0305', '¯':'\u0305', 'ˇ':'\u030c', '˘':'\u0306', 'ˊ':'\u0301', 'ˋ':'\u0300' };
  const SCRIPTS = { 'double-struck':'double-struck', script:'script', fraktur:'fraktur', 'bold-script':'script', 'bold-fraktur':'fraktur', 'sans-serif':'sans-serif', monospace:'monospace' };
  const FONT = '<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr>';
  const kids = node => [...node.children], tag = node => node?.localName;
  const val = (name, value) => `<m:${name} m:val="${escapeXml(value)}"/>`, box = (name, body) => `<m:${name}>${body}</m:${name}>`;
  function run(text, { style = 'p', script, words } = {}) {
    if (!text) return ''; if (!text.trim()) text = '\u200b' + text; // runs of nothing but spaces are dropped when the XML is read back
    const props = words ? '<m:nor/>' : (script ? val('scr', script) : '') + val('sty', style);
    return `<m:r><m:rPr>${props}</m:rPr>${FONT}<m:t xml:space="preserve">${escapeXml(text)}</m:t></m:r>`;
  }
  /* An empty slot would show as a dotted box in Word, so it gets an invisible character instead. */
  const slot = node => { const body = node ? convert(node) : ''; return body || run('\u200b'); };
  /* Looks through wrappers that hold a single element. */
  function core(node) { while (node && ['mrow', 'mstyle', 'mpadded'].includes(tag(node))) { const inner = kids(node).filter(child => !(tag(child) === 'mo' && child.textContent === '\u2061') && !(tag(child) === 'mrow' && !child.children.length)); if (inner.length !== 1) return node; [node] = inner; } return node; }
  const isFence = node => tag(node) === 'mo' && node.getAttribute('fence') === 'true' && !node.hasAttribute('minsize');
  const isNary = node => tag(core(node)) === 'mo' && NARY.includes(core(node).textContent) && core(node).textContent !== '';

  /* sin, log or lim, on its own or carrying a power or limit. */
  function isFunction(node) { const base = core(['msup', 'msub', 'msubsup', 'munder'].includes(tag(node)) ? node.firstElementChild : node); return tag(base) === 'mi' && base.textContent.length > 1 && !base.hasAttribute('mathvariant'); }
  function row(nodes) {
    let out = ''; nodes = nodes.filter(node => node.textContent !== '\u2061');
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i], big = ['munderover', 'munder', 'msubsup', 'msub', 'mover', 'msup'].includes(tag(node)) ? node.firstElementChild : node;
      if (tag(node) === 'mrow' && !node.children.length) { out += run('\u200b'); continue; } // gives a leading "=" something to sit against
      if (isFunction(node)) { const before = nodes[i - 1], after = nodes[i + 1]; out += (before && tag(before) !== 'mo' ? run('\u2009') : '') + convert(node) + (after && !(tag(after) === 'mo' && /^[([)\]]/.test(after.textContent)) && !isFence(after.firstElementChild) ? run('\u2009') : ''); continue; }
      if (!isNary(big)) { out += convert(node); continue; }
      // Word wants the summand or integrand inside the operator: take what follows, up to the next relation.
      const body = []; while (i + 1 < nodes.length && !(tag(nodes[i + 1]) === 'mo' && RELATION.test(nodes[i + 1].textContent)) && !isNary(nodes[i + 1])) body.push(nodes[++i]);
      const [, first, second] = kids(node), kind = tag(node), lower = big === node ? null : ['mover', 'msup'].includes(kind) ? null : first, upper = big === node ? null : ['mover', 'msup'].includes(kind) ? first : second;
      const props = val('chr', core(big).textContent) + val('limLoc', kind.startsWith('munder') || kind === 'mover' ? 'undOvr' : 'subSup') + (lower ? '' : val('subHide', '1')) + (upper ? '' : val('supHide', '1'));
      out += box('nary', box('naryPr', props) + box('sub', lower ? slot(lower) : '') + box('sup', upper ? slot(upper) : '') + box('e', row(body) || run('\u200b')));
    }
    return out;
  }
  function matrix(table) {
    const rows = kids(table).filter(node => /^m(labeled)?tr$/.test(tag(node))), columns = Math.max(1, ...rows.map(r => r.children.length)), aligns = (table.getAttribute('columnalign') || '').split(/\s+/), tight = /^0(\.0+)?em$/.test(table.getAttribute('columnspacing') || '');
    const spec = Array.from({ length:columns }, (_, i) => box('mc', box('mcPr', val('count', 1) + val('mcJc', ['left', 'right'].includes(aligns[i]) ? aligns[i] : 'center')))).join('');
    return box('m', box('mPr', val('plcHide', '1') + (tight ? val('cGpRule', 3) + val('cGp', 0) : '') + box('mcs', spec)) + rows.map(r => box('mr', Array.from({ length:columns }, (_, i) => box('e', r.children[i] ? slot(r.children[i]) : run('\u200b'))).join(''))).join(''));
  }
  /* A reaction arrow stretches under its conditions, or is a plain long arrow without any. */
  const isArrow = node => tag(node) === 'mo' && node.hasAttribute('minsize') && /[←→↔⇌⇄⇋⇒⇐]/.test(node.textContent);
  function arrow(node, above, below) {
    const sign = node.textContent.trim(), said = label => !!label && !!label.textContent.replace(/[\s\u200b\u2061]/g, ''), space = run('\u2005');
    if (!said(above) && !said(below)) return space + run({ '→':'⟶', '←':'⟵', '↔':'⟷' }[sign] || sign) + space;
    // The arrow is as wide as its label, so short labels are padded out; vertJc keeps the arrow itself on the line.
    const label = said(above) ? above : below, letters = Math.max(...[above, below].filter(said).map(l => l.textContent.replace(/\s/g, '').length)), pad = run('\u2003'.repeat(letters < 4 ? 2 : 1));
    const stretched = box('groupChr', box('groupChrPr', val('chr', sign) + val('pos', said(above) ? 'bot' : 'top') + val('vertJc', said(above) ? 'bot' : 'top')) + box('e', pad + slot(label) + pad));
    return space + (said(above) && said(below) ? box('limLow', box('e', stretched) + box('lim', slot(below))) : stretched) + space;
  }
  function convert(node) {
    const c = kids(node), text = node.textContent;
    switch (tag(node)) {
      case 'mrow': {
        const from = isFence(c[0]) ? 1 : 0, to = c.length > 1 && isFence(c.at(-1)) ? c.length - 1 : c.length;
        if (!from && to === c.length) return row(c);
        return box('d', box('dPr', val('begChr', from ? c[0].textContent.replace('∣', '|') : '') + val('endChr', to < c.length ? c.at(-1).textContent.replace('∣', '|') : '') + val('grow', '1')) + box('e', row(c.slice(from, to)) || run('\u200b')));
      }
      case 'mi': {
        const variant = node.getAttribute('mathvariant') || ''; if (text.length > 1 && !variant) return run(text);
        const bold = variant.includes('bold'), upright = variant === 'normal' || variant === 'bold' || SCRIPTS[variant]; return run(text.replace('∣', '|'), { script:SCRIPTS[variant], style:bold ? (upright ? 'b' : 'bi') : upright ? 'p' : 'i' });
      }
      case 'mn': return run(text, { style:(node.getAttribute('mathvariant') || '').includes('bold') ? 'b' : 'p' });
      case 'mo': return run(text.replace(/[\u2061-\u2064]/g, '').replace('∣', '|').replace('∘', '°'));
      case 'mtext': return run(text.replace(/\u00a0/g, ' '), { words:true });
      case 'mspace': { const width = parseFloat(node.getAttribute('width')) || 0; return width <= 0 ? '' : run(width >= 1 ? '\u2003'.repeat(Math.min(6, Math.round(width))) : width >= .25 ? '\u2005' : '\u2009'); }
      case 'mfrac': return box('f', (/^0/.test(node.getAttribute('linethickness') || '') ? box('fPr', val('type', 'noBar')) : '') + box('num', slot(c[0])) + box('den', slot(c[1])));
      case 'msqrt': return box('rad', box('radPr', val('degHide', '1')) + '<m:deg/>' + box('e', row(c) || run('\u200b')));
      case 'mroot': return box('rad', box('deg', slot(c[1])) + box('e', slot(c[0])));
      case 'msup': return isNary(c[0]) ? row([node]) : box('sSup', box('e', slot(c[0])) + box('sup', slot(c[1])));
      case 'msub': return isNary(c[0]) ? row([node]) : box('sSub', box('e', slot(c[0])) + box('sub', slot(c[1])));
      case 'msubsup': return isNary(c[0]) ? row([node]) : box('sSubSup', box('e', slot(c[0])) + box('sub', slot(c[1])) + box('sup', slot(c[2])));
      case 'munderover': if (isArrow(c[0])) return arrow(c[0], c[2], c[1]); return isNary(c[0]) ? row([node]) : box('limUpp', box('e', box('limLow', box('e', slot(c[0])) + box('lim', slot(c[1])))) + box('lim', slot(c[2])));
      case 'mover': case 'munder': {
        if (isArrow(c[0])) return tag(node) === 'mover' ? arrow(c[0], c[1], null) : arrow(c[0], null, c[1]); if (isNary(c[0])) return row([node]); const over = tag(node) === 'mover', mark = tag(c[1]) === 'mo' ? c[1].textContent.trim() : '';
        if (mark === '‾' || mark === '_') return box('bar', box('barPr', val('pos', over ? 'top' : 'bot')) + box('e', slot(c[0])));
        if (over && ACCENTS[mark] && (node.getAttribute('accent') === 'true')) return box('acc', box('accPr', val('chr', ACCENTS[mark])) + box('e', slot(c[0])));
        if (mark && c[1].getAttribute('stretchy') === 'true') return box('groupChr', box('groupChrPr', val('chr', mark) + val('pos', over ? 'top' : 'bot') + val('vertJc', over ? 'bot' : 'top')) + box('e', slot(c[0])));
        return over ? box('limUpp', box('e', slot(c[0])) + box('lim', slot(c[1]))) : box('limLow', box('e', slot(c[0])) + box('lim', slot(c[1])));
      }
      case 'mtable': return matrix(node);
      case 'mprescripts': return box('sPre', box('sub', slot(c[1])) + box('sup', slot(c[2])) + box('e', slot(c[0])));
      case 'mphantom': return box('phant', box('phantPr', val('show', '0')) + box('e', row(c) || run('\u200b')));
      case 'menclose': {
        const notation = node.getAttribute('notation') || '', hide = ['hideTop', 'hideBot', 'hideLeft', 'hideRight'].map(name => val(name, '1')).join('');
        return box('borderBox', box('borderBoxPr', (notation.includes('box') ? '' : hide) + (notation.includes('horizontalstrike') ? val('strikeH', '1') : '') + (notation.includes('updiagonal') ? val('strikeBLTR', '1') : '') + (notation.includes('downdiagonal') ? val('strikeTLBR', '1') : '')) + box('e', row(c) || run('\u200b')));
      }
      case 'annotation': return '';
      default: return c.length ? row(c) : run(text);
    }
  }
  /* mhchem positions charges and counts with invisible letters and zero-width boxes. This turns its MathML into plain
     scripts on the atom they belong to, with "mprescripts" for isotope numbers in front of one. */
  function tidyChemistry(source) {
    const math = source.cloneNode(true), make = (name, ...children) => { const el = document.createElementNS('http://www.w3.org/1998/Math/MathML', name); el.append(...children); return el; }, positional = /^(msub|msup|msubsup|munder|mover|munderover|mfrac|mroot)$/;
    math.querySelectorAll('annotation, mphantom').forEach(el => el.remove());
    const isEmpty = el => !el.textContent.replace(/[\u2061\u200b]/g, '') && tag(el) !== 'mspace';
    const walk = node => {
      kids(node).forEach(walk); if (!['mrow', 'math', 'semantics', 'mpadded', 'mstyle', 'mtd', 'msqrt'].includes(tag(node))) return;
      for (const child of kids(node)) if (['mrow', 'mpadded'].includes(tag(child)) && !kids(child).some(isFence)) child.replaceWith(...child.childNodes); // flatten
      for (const child of kids(node)) {
        const scripts = kids(child); if (!['msub', 'msup', 'msubsup'].includes(tag(child)) || !isEmpty(scripts[0])) { if (isEmpty(child) && !positional.test(tag(child))) child.remove(); continue; }
        const low = tag(child) === 'msup' ? null : scripts[1], high = tag(child) === 'msub' ? null : scripts.at(-1), sub = low && !isEmpty(low) ? low : null, sup = high && !isEmpty(high) ? high : null; if (!sub && !sup) { child.remove(); continue; }
        const before = child.previousElementSibling, name = tag(before), holds = name === 'mi' || name === 'mn' || name === 'msub' || name === 'msup' || (name === 'mo' && /^[)\]}]$/.test(before.textContent)) || (name === 'mrow' && isFence(before.lastElementChild));
        if (!holds) { const next = child.nextElementSibling; child.replaceWith(make('mprescripts', next || make('mrow'), sub || make('mrow'), sup || make('mrow'))); continue; }
        if (name === 'msub' && sup && !sub) { child.replaceWith(make('msubsup', before.children[0].cloneNode(true), before.children[1].cloneNode(true), sup)); before.remove(); }
        else if (sub && sup) child.replaceWith(make('msubsup', before, sub, sup)); else child.replaceWith(make(sub ? 'msub' : 'msup', before, sub || sup));
      }
    };
    walk(math); return math;
  }
  /* Returns OMML for a rendered formula. */
  function toOmml(element, display) {
    let math = element.querySelector('math'); if (!math) return null; if (math.querySelector('mphantom')) math = tidyChemistry(math);
    const body = `<m:oMath>${convert(math)}</m:oMath>`; return display ? `<m:oMathPara><m:oMathParaPr>${val('jc', 'center')}</m:oMathParaPr>${body}</m:oMathPara>` : body;
  }

  /* ---------- Document ---------- */
  const TWIPS = { cm:567, mm:56.7, in:1440, pt:20, em:240 };
  const BLOCKS = /^(p|div|h[1-6]|ul|ol|pre|table|blockquote|hr|section|article|header|footer|details|summary|figure|figcaption|center|dl|dt|dd)$/;
  async function build(preview, { imageRun, diagramRun, structureRun }) {
    const D = root.docx, numbering = [], exam = !!preview.querySelector('.marks');
    const LETTERS = exam ? [[D.LevelFormat.DECIMAL, '%1.'], [D.LevelFormat.LOWER_LETTER, '(%1)'], [D.LevelFormat.LOWER_ROMAN, '(%1)']] : [[D.LevelFormat.DECIMAL, '%1.']];
    const paragraph = (children, context = {}, options = {}) => new D.Paragraph({ children, spacing:{ after:context.tight ? 40 : 120 }, ...(context.indent ? { indent:{ left:context.indent } } : {}), ...(context.align ? { alignment:context.align } : {}), ...options });
    async function equation(element, display) {
      const drawing = element.querySelector('svg.chem'); if (drawing) { try { const { width, height } = drawing.viewBox.baseVal, scale = Math.min(.93, 590 / width); return await structureRun(drawing, Math.round(width * scale), Math.round(height * scale)); } catch (error) { console.warn('Could not add a structure to the Word file:', error); } }
      try { const xml = toOmml(element, display); if (xml) return D.ImportedXmlComponent.fromXmlString(xml).root[0]; } catch (error) { console.warn('Could not convert a formula for Word:', error); }
      return new D.TextRun({ text:element.dataset.tex || element.textContent, font:'Courier New' });
    }
    async function inline(nodes, style = {}) {
      const out = [];
      for (const node of nodes) {
        if (node.nodeType === Node.TEXT_NODE) { const text = node.data.replace(/\s+/g, ' '); if (text) out.push(new D.TextRun({ text, ...style })); continue; }
        if (node.nodeType !== Node.ELEMENT_NODE) continue; const name = node.localName;
        if (node.classList.contains('math')) out.push(await equation(node, false));
        else if (node.classList.contains('marks')) out.push(new D.TextRun({ children:[new D.PositionalTab({ alignment:D.PositionalTabAlignment.RIGHT, relativeTo:D.PositionalTabRelativeTo.MARGIN, leader:D.PositionalTabLeader.NONE }), node.textContent.replace(/ /g, '\u00a0')], ...style, bold:true }));
        else if (name === 'br') out.push(new D.TextRun({ break:1 }));
        else if (name === 'input') out.push(new D.TextRun({ text:node.checked ? '☑ ' : '☐ ', font:'Segoe UI Symbol' }));
        else if (name === 'img') { try { const width = Math.min(600, node.naturalWidth || 600); out.push(await imageRun(node.src, width, Math.round(width * ((node.naturalHeight || 360) / (node.naturalWidth || 600))))); } catch (_) { out.push(new D.TextRun({ text:node.alt || 'Image', ...style })); } }
        else if (name === 'a' && /^(https?|mailto):/.test(node.href)) out.push(new D.ExternalHyperlink({ link:node.href, children:await inline(node.childNodes, { ...style, color:'1D4ED8', underline:{} }) }));
        else {
          const extra = { strong:{ bold:true }, b:{ bold:true }, th:{ bold:true }, em:{ italics:true }, i:{ italics:true }, del:{ strike:true }, s:{ strike:true }, u:{ underline:{} }, ins:{ underline:{} }, sup:{ superScript:true }, sub:{ subScript:true }, code:{ font:'Courier New' }, kbd:{ font:'Courier New' } }[name];
          out.push(...await inline(node.childNodes, { ...style, ...extra }));
        }
      }
      return out;
    }
    const isBlock = node => node.nodeType === Node.ELEMENT_NODE && (BLOCKS.test(node.localName) || node.classList.contains('math-display'));
    const hasText = nodes => nodes.some(node => node.nodeType === Node.ELEMENT_NODE || node.data?.trim());
    const trimmed = nodes => { const list = [...nodes]; const edge = (index, pattern) => { const node = list.at(index); if (node?.nodeType === Node.TEXT_NODE) { const copy = node.cloneNode(); copy.data = copy.data.replace(pattern, ''); list[index < 0 ? list.length - 1 : 0] = copy; } }; edge(0, /^\s+/); edge(-1, /\s+$/); return list; };
    /* Text and formulas that share a line. A display formula in the middle of a paragraph gets a line of its own. */
    async function flow(nodes, context, options = {}) {
      const out = []; let line = [], first = true;
      const flush = async (force = false) => { if (!force && !hasText(line)) { line = []; return; } const nodes = trimmed(line).filter(node => node.nodeType === Node.ELEMENT_NODE || node.data), runs = await inline(nodes, context.style);
        // Word centres a formula that has a paragraph to itself; an invisible character keeps it in line.
        if (nodes.length && nodes.every(node => node.nodeType === Node.ELEMENT_NODE && node.classList.contains('math'))) runs.push(new D.TextRun('\u200b'));
        out.push(paragraph(runs, context, first ? options : {})); line = []; first = false; };
      for (const node of nodes) { if (node.nodeType === Node.ELEMENT_NODE && node.classList.contains('math-display')) { await flush(first && !!options.numbering); out.push(paragraph([await equation(node, true)], context, { alignment:D.AlignmentType.CENTER })); } else line.push(node); }
      await flush(first && !!options.numbering); return out;
    }
    async function list(element, context) {
      const ordered = element.localName === 'ol', depth = context.depth || 0, reference = `list-${numbering.length}`, left = (context.indent || 0) + 567, [format, text] = ordered ? LETTERS[Math.min(context.numbers || 0, LETTERS.length - 1)] : [D.LevelFormat.BULLET, ['•', '–'][depth % 2]];
      numbering.push({ reference, levels:[{ level:0, format, text, start:ordered ? element.start : 1, alignment:D.AlignmentType.LEFT, style:{ paragraph:{ indent:{ left, hanging:567 } } } }] });
      const out = [], inner = { ...context, indent:left, depth:depth + 1, numbers:(context.numbers || 0) + (ordered ? 1 : 0) };
      for (const item of element.children) out.push(...await blocks(item.childNodes, inner, { numbering:{ reference, level:0 }, indent:undefined }));
      return out;
    }
    async function table(element, context) {
      const align = { center:D.AlignmentType.CENTER, right:D.AlignmentType.RIGHT }, rows = [];
      for (const row of element.rows) {
        if (row.parentElement.localName === 'thead' && !row.textContent.trim() && !row.querySelector('img')) continue; // Markdown tables need a header row even when it is blank
        const cells = []; for (const cell of row.cells) { const children = await blocks(cell.childNodes, { tight:true, align:align[cell.align || cell.style.textAlign], style:cell.localName === 'th' ? { bold:true } : {} }); cells.push(new D.TableCell({ children:children.length ? children : [paragraph([], { tight:true })], columnSpan:cell.colSpan, rowSpan:cell.rowSpan, margins:{ top:50, bottom:30, left:100, right:100 }, ...(cell.localName === 'th' && cell.textContent.trim() ? { shading:{ fill:'E5E7EB' } } : {}) })); }
        rows.push(new D.TableRow({ children:cells, cantSplit:true }));
      }
      return [new D.Table({ rows, width:{ size:100, type:D.WidthType.PERCENTAGE } }), paragraph([], { ...context, tight:true })];
    }
    async function blocks(nodes, context = {}, first = {}) {
      const out = []; let loose = [], options = first; const take = () => { const now = options; options = {}; return now; };
      const flush = async () => { if (hasText(loose)) out.push(...await flow(loose, context, take())); loose = []; };
      for (const node of nodes) {
        if (!isBlock(node)) { loose.push(node); continue; } await flush(); const name = node.localName, is = cls => node.classList.contains(cls);
        // A list item that opens with something other than text still needs its number.
        if (options.numbering && name !== 'p') out.push(paragraph([], { ...context, tight:true }, take()));
        if (is('math-display')) out.push(paragraph([await equation(node, true)], context, { alignment:D.AlignmentType.CENTER }));
        else if (is('page-break')) out.push(new D.Paragraph({ children:[new D.PageBreak()] }));
        else if (is('working-space')) { const [, size, unit] = /([\d.]+)(\w+)/.exec(node.style.height) || [0, 1, 'cm']; out.push(new D.Paragraph({ children:[], spacing:{ line:Math.round(size * (TWIPS[unit] || 38)), lineRule:D.LineRuleType.EXACT } })); }
        else if (is('mermaid')) { try { out.push(paragraph([await diagramRun(node)], {}, { alignment:D.AlignmentType.CENTER })); } catch (error) { console.warn('Could not embed Mermaid diagram in DOCX:', error); out.push(paragraph([new D.TextRun(node.textContent)])); } }
        else if (/^h[1-6]$/.test(name)) out.push(...await flow(node.childNodes, context, { heading:D.HeadingLevel[`HEADING_${name[1]}`], keepNext:true, spacing:{ before:240, after:120 } }));
        else if (name === 'p') out.push(...await flow(node.childNodes, context, take()));
        else if (name === 'ul' || name === 'ol') out.push(...await list(node, context));
        else if (name === 'table') out.push(...await table(node, context));
        else if (name === 'pre') out.push(paragraph(node.textContent.replace(/\n$/, '').split('\n').map((text, i) => new D.TextRun({ text, font:'Courier New', size:19, ...(i ? { break:1 } : {}) })), context, { shading:{ fill:'F3F4F6' } }));
        else if (name === 'hr') out.push(paragraph([], context, { border:{ bottom:{ style:D.BorderStyle.SINGLE, size:6, color:'9CA3AF', space:1 } } }));
        else out.push(...await blocks(node.childNodes, name === 'blockquote' ? { ...context, indent:(context.indent || 0) + 720 } : context));
      }
      await flush(); if (options.numbering) out.push(paragraph([], context, take())); return out;
    }
    const children = await blocks(preview.childNodes);
    return new D.Document({ styles:{ default:{ document:{ run:{ font:'Calibri', size:22 } } } }, numbering:{ config:numbering }, sections:[{ children }] });
  }
  root.DocxExport = Object.freeze({ build, toOmml });
})(globalThis);
