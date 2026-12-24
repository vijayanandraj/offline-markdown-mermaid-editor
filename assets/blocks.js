/* Finds the parts of a Markdown document that can be edited on the page, and where each one sits in the source.
   A document is a list of blocks: { start, raw, tokens, unit }. Joined with the blank space between them, the blocks are the
   document, character for character. A unit is what one click edits: { kind, start, end, text, indent }, with positions
   counted from the start of its block. A list has items, and each item has units of its own.
   Lines after the first are indented in the source when a unit sits in a list; "text" has that indent taken off. */
(function (root) {
  'use strict';
  const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i;
  const OBJECTS = new Set(['math', 'table', 'diagram', 'space', 'break']);
  const optionsFor = marked => ({ ...marked.defaults, gfm:true, breaks:true });

  /* How many HTML tags a piece of source leaves open. */
  function openTags(html) {
    let depth = 0; for (const [, close, name, self] of html.replace(/<!--[\s\S]*?(?:-->|$)/g, '').matchAll(/<(\/?)([a-z][\w-]*)\b(?:"[^"]*"|'[^']*'|[^'">])*?(\/?)>/gi)) if (!VOID.test(name) && !self) depth += close ? -1 : 1;
    return depth;
  }

  function read(markdown, marked) {
    const tokens = marked.lexer(markdown, optionsFor(marked)), blocks = []; let at = 0;
    for (let i = 0; i < tokens.length; i++) {
      const group = [tokens[i]]; let { raw } = tokens[i]; if (tokens[i].type === 'space') { if (markdown.startsWith(raw, at)) at += raw.length; continue; }
      // The parser changes the blank space after an empty last item, so a block is looked for without it, past any blank space.
      if (tokens[i].type === 'list' && EMPTY_ITEM.test(raw.trimEnd())) raw = tokens[i].raw = raw.trimEnd();
      while (!markdown.startsWith(raw, at) && /\s/.test(markdown[at] || '')) at++;
      // <details> and the like may hold Markdown between their tags. All of it is one block, or the tags would not pair up.
      if (tokens[i].type === 'html') {
        let open = openTags(raw); for (let j = i + 1; open > 0 && j < tokens.length; j++) { group.push(tokens[j]); if (tokens[j].type === 'html') open += openTags(tokens[j].raw); }
        if (open > 0) group.length = 1; else i += group.length - 1; raw = group.map(token => token.raw).join('');
      }
      const { length } = raw; if (tokens[i].type === 'list' && EMPTY_ITEM.test(raw)) { const gap = /^[ \t]*/.exec(markdown.slice(at + raw.length))[0]; extend(tokens[i], gap); raw += gap; }
      const block = { start:at, raw, tokens:group }; block.unit = group.length > 1 ? plainUnit('html', raw, 0) : unitFor(tokens[i], new Lines(raw, [0]), 0, raw); blocks.push(block); at += length;
    }
    return { blocks, links:tokens.links || {}, exact:!markdown.slice(at).trim() && blocks.every(({ start, raw }) => markdown.startsWith(raw, start)) };
  }
  /* The space after the marker of an empty last item is not counted as part of the list, but it is where writing goes on. */
  const EMPTY_ITEM = /(?:^|\n)[ \t]*(?:[-*+]|\d{1,9}[.)])$/;
  function extend(list, gap) { list.raw += gap; const item = list.items.at(-1), last = item.tokens.at(-1); item.raw += gap; if (last?.type === 'list') { item.text += gap; extend(last, gap); } }
  /* The HTML of one block, before it is made safe. */
  const html = (block, links, marked) => { const tokens = [...block.tokens]; tokens.links = links; return marked.parser(tokens, optionsFor(marked)); };

  /* A piece of text whose lines start at known places. */
  class Lines {
    constructor(text, starts) { this.starts = starts; this.local = [0]; for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) this.local.push(i + 1); if (starts.length === 1) this.starts = this.local.map(offset => starts[0] + offset); }
    at(offset) { let line = this.local.length - 1; while (line > 0 && this.local[line] > offset) line--; return this.starts[line] + offset - this.local[line]; }
  }
  const indentAt = (raw, start) => raw.slice(raw.lastIndexOf('\n', start - 1) + 1, start).replace(/[^\t]/g, ' ');
  const plainUnit = (kind, raw, start, indent = '') => { const text = raw.replace(/\s+$/, ''); return { kind, start, end:start + text.length, text, indent }; };

  function unitFor(token, lines, offset, raw) {
    if (token.type === 'list') { const items = listItems(token, lines, offset, raw); if (items) return { kind:'list', ordered:token.ordered, first:Number(token.start) || 1, loose:token.loose, start:lines.at(offset), end:items.at(-1).end, items }; }
    const text = token.raw.replace(/\s+$/, ''), start = lines.at(offset), unit = { kind:'text', start, end:lines.at(offset + text.length), text, indent:indentAt(raw, start) };
    if (token.type === 'heading') { unit.kind = 'heading'; unit.depth = token.depth; }
    else if (token.type === 'code') { unit.kind = token.lang === 'mermaid' ? 'diagram' : /^(math|chemfig)$/.test(token.lang) ? 'math' : 'code'; if (unit.kind === 'math') unit.tex = token.text.trim(); if (unit.kind === 'diagram') unit.source = token.text; }
    else if (token.type === 'mathBlock') { unit.kind = 'math'; unit.tex = token.tex; }
    else if (token.type === 'examLayout') { unit.kind = token.page ? 'break' : 'space'; unit.height = token.height; }
    else unit.kind = { blockquote:'quote', table:'table', html:'html', hr:'rule', def:'def', list:'raw' }[token.type] || 'text';
    return unit;
  }
  /* Returns null when a list is written in a way that cannot be traced back to its source; it is then edited whole. */
  function listItems(list, lines, offset, raw) {
    const items = []; let within = 0;
    for (const [index, item] of list.items.entries()) {
      if (!list.raw.startsWith(item.raw, within)) return null; within += item.raw.length;
      const itemStart = offset, rows = item.raw.split('\n'), texts = item.text.split('\n'), starts = []; let row = 0;
      for (let k = 0; k < texts.length; k++) { if (rows[k] === undefined || !rows[k].endsWith(texts[k])) return null; starts.push(lines.at(itemStart + row + rows[k].length - texts[k].length)); row += rows[k].length + 1; }
      const inner = new Lines(item.text, starts.length > 1 ? starts : [starts[0]]); if (starts.length > 1) inner.starts = starts;
      const start = lines.at(itemStart), marker = /^\s*(?:[-*+]|\d{1,9}[.)])[ \t]*/.exec(rows[0])?.[0] || '', body = start + marker.length, children = []; let at = 0;
      for (const token of item.tokens) {
        if (token.type === 'checkbox') continue; const found = item.text.indexOf(token.raw, at); if (found < 0 || item.text.slice(at, found).trim()) return null; at = found + token.raw.length;
        if (token.type === 'space') continue; const unit = unitFor(token, inner, found, raw), last = children.at(-1);
        // Lines of plain text next to each other are one paragraph.
        if (token.type === 'text' && last?.plain) { last.end = unit.end; last.text = item.text.slice(last.from, found + unit.text.length); } else children.push(Object.assign(unit, token.type === 'text' ? { plain:true, from:found } : {}));
      }
      if (!children.length) children.push({ kind:'text', start:body, end:body, text:'', indent:indentAt(raw, body), plain:true });
      items.push({ kind:'item', index, number:list.ordered ? (Number(list.start) || 1) + index : null, marker, task:!!item.task, start, end:Math.max(body, ...children.map(child => child.end)), lead:indentAt(raw, start), children }); offset += item.raw.length;
    }
    return items;
  }

  /* Every unit that can be edited, in reading order, with positions in the document. "path" leads to it: item, child, item, child. */
  function leaves(blocks) {
    const out = [];
    const walk = (block, unit, path, item, question) => {
      if (unit.kind === 'list') { for (const [i, entry] of unit.items.entries()) for (const [c, child] of entry.children.entries()) walk(block, child, [...path, i, c], { ...entry, list:unit, first:c === 0 }, question || (unit.ordered ? { block, item:entry } : null)); return; }
      out.push({ ...unit, start:block.start + unit.start, end:block.start + unit.end, block, path, item, question });
    };
    for (const block of blocks) walk(block, block.unit, [], null, null);
    return out;
  }

  /* ---------- Text as it is written in the source ---------- */
  const toSource = (text, indent) => indent ? text.split('\n').map((line, i) => i && line ? indent + line : line).join('\n') : text;
  /* A position in the text, as a position in its source. */
  const sourceOffset = (text, offset, indent) => { const before = text.slice(0, offset), starting = offset > 0 && before.endsWith('\n') && offset < text.length && text[offset] !== '\n'; return toSource(before, indent).length + (starting ? indent.length : 0); };
  function textOffset(text, offset, indent) { let low = 0, high = text.length; while (low < high) { const middle = (low + high) >> 1; if (sourceOffset(text, middle, indent) < offset) low = middle + 1; else high = middle; } return low; }

  /* Finds where a click on the finished page falls in the source. "seen" is what is visible before the click, with each formula
     as one \ufffc; "formulas" lists where formulas are in the source. */
  function offsetFor(source, seen, formulas = []) {
    let at = 0, next = 0;
    for (const char of seen) {
      if (char === '\ufffc') { while (formulas[next] && formulas[next].end <= at) next++; if (formulas[next]) at = formulas[next++].end; continue; }
      if (/\s/.test(char)) { const gap = /\s+/y; gap.lastIndex = at; const found = gap.exec(source); if (found) at = Math.min(gap.lastIndex, at + 1); continue; }
      let i = at; for (;;) { const formula = formulas.find(f => i >= f.start && i < f.end); if (formula) { i = formula.end; continue; } if (i >= source.length || source[i] === char) break; i++; }
      if (i < source.length) at = i + 1; // a character that is not in the source, such as an entity, is passed over
    }
    return at;
  }

  /* Embedded pictures are thousands of letters long. While text around one is edited, a short stand-in takes its place. */
  const EMBEDDED = /data:image\/[\w.+-]+;base64,[A-Za-z0-9+/=]{200,}/g;
  function fold(text) {
    const kept = []; const shown = text.replace(EMBEDDED, data => { const name = `embedded-picture-${kept.length + 1}`; kept.push([name, data]); return name; });
    return { shown, unfold:edited => kept.reduceRight((out, [name, data]) => out.split(name).join(data), edited) };
  }

  /* ---------- Outline and marks ---------- */
  const MARKS = /\[(\d+(?:\.\d+)?)[ \u00a0]*marks?\](?![(:[])/gi;
  const marksIn = text => [...text.matchAll(MARKS)].reduce((sum, [, value]) => sum + Number(value), 0);
  const plainText = text => text.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(MARKS, '').replace(/^#{1,6}\s+/, '').replace(/[*_`~]+/g, '').replace(/\s+/g, ' ').trim();
  /* The same in Markdown, on one line, so formulas can be drawn in the outline. */
  const labelText = text => text.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(MARKS, '').replace(/^#{1,6}\s+/, '').replace(/\s+/g, ' ').trim();
  /* Headings, and the numbered questions of an exam paper with what they are worth. */
  function outline(units) {
    const out = [], questions = new Map(), exam = units.some(unit => unit.item && /^(text|raw)$/.test(unit.kind) && marksIn(unit.text));
    for (const unit of units) {
      if (unit.kind === 'heading') { out.push({ kind:'heading', depth:unit.depth, text:plainText(unit.text), label:labelText(unit.text), start:unit.start }); continue; }
      if (!exam || !unit.question) continue; const { block, item } = unit.question, key = block.start + item.start;
      if (!questions.has(key)) { const entry = { kind:'question', number:item.number, text:plainText(unit.kind === 'text' ? unit.text : ''), label:labelText(unit.kind === 'text' ? unit.text : ''), start:unit.start, marks:0 }; questions.set(key, entry); out.push(entry); }
      if (/^(text|raw)$/.test(unit.kind)) questions.get(key).marks += marksIn(unit.text);
    }
    return { exam, entries:out.filter(entry => entry.kind === 'heading' || entry.marks), total:units.reduce((sum, unit) => sum + (/^(text|raw|quote|heading)$/.test(unit.kind) ? marksIn(unit.text) : unit.kind === 'table' ? marksIn(unit.text) : 0), 0) };
  }
  /* Sets what a question is worth. Zero takes the marks away. */
  function setMarks(text, value) {
    const label = value ? `[${value} mark${value === 1 ? '' : 's'}]` : '', found = [...text.matchAll(MARKS)].at(-1);
    if (found) { const before = text.slice(0, found.index), after = text.slice(found.index + found[0].length); return label ? before + label + after : before.replace(/[ \t]+$/, '') + after; }
    return label ? text.replace(/\s*$/, text.trim() ? ' ' : '') + label : text;
  }
  /* After a question is added at a position, numbers its list again, and any later questions that carried on from it. */
  function shiftQuestions(markdown, at, marked) {
    const lists = read(markdown, marked).blocks.filter(({ unit }) => unit.kind === 'list' && unit.ordered), first = lists.findIndex(block => at >= block.start && at <= block.start + block.unit.end); if (first < 0) return markdown;
    const edits = []; let number = lists[first].unit.first;
    for (const [index, block] of lists.slice(first).entries()) { if (index && (block.unit.first !== number - 1 || !marksIn(block.raw))) break; for (const item of block.unit.items) edits.push([block.start + item.start, block.start + item.end, item.marker, number++]); }
    for (const [start, end, marker, value] of edits.reverse()) {
      const now = marker.replace(/\d+/, String(value)); if (now === marker) continue; const wider = ' '.repeat(Math.max(0, now.length - marker.length));
      markdown = markdown.slice(0, start) + now + markdown.slice(start + marker.length, end).split('\n').map((line, i) => i && line ? wider + line : line).join('\n') + markdown.slice(end);
    }
    return markdown;
  }
  /* ---------- Bold, italic and the like ---------- */
  /* Whether bold, italic, strikethrough or code (by its mark) has been started and not ended before a position. */
  function isOpen(text, at, mark) {
    const sign = mark[0], hide = part => ' '.repeat(part.length), plain = sign === '`' ? text : text.replace(/`[^`]*`|\$[^$]*\$/g, hide), runs = new RegExp(`\\\\.|\\${sign}+`, 'g'); let bold = false, slanted = false, open = false;
    for (const { 0:run, index } of plain.slice(0, at).matchAll(runs)) {
      if (run[0] !== sign || (!/\S/.test(plain[index - 1] || ' ') && !/\S/.test(plain[index + run.length] || ' '))) continue; // a lone sign with space around it is only a sign
      if (sign !== '*') { if (run.length === mark.length) open = !open; } else if (run.length < 4) { if (run.length > 1) bold = !bold; if (run.length !== 2) slanted = !slanted; }
    }
    return sign !== '*' ? open : mark === '**' ? bold : slanted;
  }
  /* Ends bold (or another mark) when the caret is just before the mark that closes it: { text, at }, or null when it is anywhere else.
     Spaces typed last move outside, because Markdown does not see "**bold **" as bold. A pair with nothing in it goes away. */
  function leaveMark(text, at, mark) {
    let after = 0; while (text[at + after] === mark[0]) after++; if (mark === '*' ? after % 2 === 0 : after < mark.length) return null;
    const inside = text.slice(0, at).replace(/[ \t]+$/, ''), gap = text.slice(inside.length, at), rest = text.slice(at + mark.length);
    if (inside.endsWith(mark) && !isOpen(text, inside.length - mark.length, mark)) { const kept = inside.slice(0, -mark.length) + gap; return { text:kept + rest, at:kept.length }; }
    if (!isOpen(text, at, mark)) return null;
    return { text:inside + mark + gap + rest, at:at + mark.length };
  }
  root.MarkdownBlocks = Object.freeze({ read, html, leaves, isObject:unit => OBJECTS.has(unit?.kind), toSource, sourceOffset, textOffset, offsetFor, fold, outline, marksIn, setMarks, shiftQuestions, leaveMark });
})(globalThis);
