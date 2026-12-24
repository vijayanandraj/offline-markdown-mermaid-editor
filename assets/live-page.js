/* Writing on the finished page. The Markdown source stays the only copy of the document: the page is drawn from it block by
   block, and every change made on the page is written back to the exact stretch of source it came from.
   At most one thing is open at a time: a piece of text ("active"), or a formula, structure, table, diagram or space ("tool"). */
(function (root) {
  'use strict';
  const B = root.MarkdownBlocks, CONTAINER = /^(P|DIV|UL|OL|PRE|TABLE|BLOCKQUOTE|H[1-6]|HR|DETAILS|SECTION|FIGURE)$/, SQUARE = '\\square', SELF_SIZING = root.CSS?.supports?.('field-sizing', 'content');
  let app = null, page = null, scroller = null, panel = null, on = false, sessions = 0;
  let drawn = [], links = '', units = [], outline = { entries:[], total:0, exam:false }, owner = new WeakMap(), active = null, tool = null, focused = null, anchor = null, closing = null;

  function h(tag, props = {}, ...children) {
    const el = document.createElement(tag); for (const [key, value] of Object.entries(props)) { if (value === undefined || value === null || value === false) continue; if (key.startsWith('on')) el.addEventListener(key.slice(2), value); else if (key === 'class') el.className = value; else if (key === 'html') el.innerHTML = value; else if (key in el) el[key] = value; else el.setAttribute(key, value === true ? '' : value); }
    el.append(...children.flat(Infinity).filter(child => child !== null && child !== undefined && child !== false)); return el;
  }
  const icon = (name, size = 17) => root.Icons.create(name, size);
  const button = (label, name, onclick, props = {}) => h('button', { type:'button', onclick, ...props }, name && icon(name), label);
  const iconButton = (label, name, onclick, props = {}) => h('button', { type:'button', title:label, 'aria-label':label, onclick, ...props }, icon(name));

  /* ---------- Drawing the page ---------- */
  function drawBlock(block, defined) {
    const box = document.createElement('div'); box.innerHTML = root.DOMPurify.sanitize(B.html(block, defined, root.marked), { ADD_DATA_URI_TAGS:['img'] }); root.MathText.render(box);
    return [...box.childNodes].filter(node => node.nodeType !== Node.TEXT_NODE || node.data.trim());
  }
  /* Blocks whose source has not changed keep their elements, so diagrams are not drawn again and the page does not jump. */
  function render(markdown) {
    const next = B.read(markdown, root.marked), defined = JSON.stringify(next.links), kept = new Map(); if (defined === links) for (const entry of drawn) if (!entry.dirty) { if (!kept.has(entry.block.raw)) kept.set(entry.block.raw, []); kept.get(entry.block.raw).push(entry); } links = defined;
    drawn = next.blocks.map(block => { const entry = kept.get(block.raw)?.shift() || { nodes:drawBlock(block, next.links) }; entry.block = block; for (const node of entry.nodes) owner.set(node, entry); return entry; });
    let at = page.firstChild; for (const node of drawn.flatMap(entry => entry.nodes)) { if (node === at) at = at.nextSibling; else page.insertBefore(node, at); } while (at) { const after = at.nextSibling; at.remove(); at = after; }
    units = B.leaves(next.blocks).filter(unit => unit.kind !== 'def'); outline = B.outline(units); focused = null; if (on) showPanel();
  }
  /* Called when one element takes the place of another, as when a diagram is drawn. */
  function swap(old, now) { const entry = owner.get(old); if (entry) { entry.nodes = entry.nodes.map(node => node === old ? now : node); owner.set(now, entry); } }
  function reset() { drawn = []; links = ''; }

  /* ---------- From elements to source and back ---------- */
  /* What a list item is made of: blocks, and runs of text between them. */
  function partsOf(li) {
    const parts = []; let run = null;
    for (const node of li.childNodes) { if (node.nodeType === Node.ELEMENT_NODE && CONTAINER.test(node.tagName)) { parts.push([node]); run = null; } else if (run) run.push(node); else if (node.nodeType !== Node.TEXT_NODE || node.data.trim()) parts.push(run = [node]); }
    return parts;
  }
  function whole(entry, unit, item, li, path) {
    const start = entry.block.start + item.start, end = entry.block.start + item.end, indent = item.lead, text = app.text().slice(start, end).split('\n').map((line, i) => i && line.startsWith(indent) ? line.slice(indent.length) : line).join('\n');
    return { unit:{ kind:'raw', start, end, text, indent, block:entry.block, path, item:{ ...item, list:unit } }, nodes:[...li.childNodes], whole:true };
  }
  function descend(entry, choose) {
    let { unit } = entry.block, nodes = entry.nodes; const path = [];
    while (unit.kind === 'list') {
      const list = nodes.find(node => node.nodeType === Node.ELEMENT_NODE), items = [...list.children], i = choose.item(items), item = unit.items[i], li = items[i]; if (!li || !item) return null; const parts = partsOf(li), children = item.children;
      if (!parts.length && children.length === 1) return { unit:units.find(u => u.block === entry.block && u.path.join() === [...path, i, 0].join()), nodes:[], li };
      if (parts.length !== children.filter(child => child.kind !== 'def').length) return whole(entry, unit, item, li, [...path, i]);
      const c = choose.child(parts, li); path.push(i, c); unit = children[c]; nodes = parts[c];
    }
    return { unit:units.find(u => u.block === entry.block && u.path.join() === path.join()), nodes };
  }
  function entryOf(node) { while (node && node.parentNode !== page) node = node.parentNode; return node ? owner.get(node) : null; }
  function locate(node, y = 0) {
    const entry = entryOf(node); if (!entry) return null; const has = el => el === node || el.contains?.(node), near = list => { let best = 0, gap = Infinity; list.forEach((nodes, i) => { const range = document.createRange(); range.setStartBefore(nodes[0]); range.setEndAfter(nodes.at(-1)); const box = range.getBoundingClientRect(), off = y < box.top ? box.top - y : y > box.bottom ? y - box.bottom : 0; if (off < gap) { gap = off; best = i; } }); return best; };
    const found = descend(entry, { item:items => { const i = items.findIndex(has); return i < 0 ? near(items.map(item => [item])) : i; }, child:parts => { const i = parts.findIndex(nodes => nodes.some(has)); return i < 0 ? near(parts) : i; } }); return found?.unit ? found : null;
  }
  function placeOf(unit) { const entry = drawn.find(entry => entry.block === unit.block); if (!entry) return null; let step = 0; return unit.path.length ? descend(entry, { item:() => unit.path[step], child:() => unit.path[step += 1, step++] }) : { unit, nodes:entry.nodes }; }
  const boxOf = nodes => { if (!nodes?.length) return null; const range = document.createRange(); range.setStartBefore(nodes[0]); range.setEndAfter(nodes.at(-1)); return range.getBoundingClientRect(); };
  const unitAt = offset => units.find(unit => offset >= unit.start && offset <= unit.end) || units.find(unit => unit.start > offset) || units.at(-1);
  const isText = unit => !B.isObject(unit) && unit.kind !== 'rule';

  /* The place in the source that a point in the drawn text stands for. */
  function sourceAt(place, node, offset) {
    const { unit, nodes } = place; if (!nodes.length) return unit.start; const range = document.createRange(); range.setStartBefore(nodes[0]); try { range.setEnd(node, offset); } catch (_) { return unit.start; }
    const copy = range.cloneContents(); for (const formula of copy.querySelectorAll('.math')) formula.replaceWith('\ufffc'); for (const line of copy.querySelectorAll('br')) line.replaceWith('\n');
    const skip = unit.kind === 'code' && /^(`{3,}|~{3,})/.test(unit.text) ? unit.text.indexOf('\n') + 1 : 0, body = unit.text.slice(skip), formulas = root.MathText.find(body); return unit.start + B.sourceOffset(unit.text, skip + B.offsetFor(body, copy.textContent, formulas), unit.indent);
  }
  function pointAt(x, y) { const at = document.caretPositionFromPoint?.(x, y); if (at) return [at.offsetNode, at.offset]; const range = document.caretRangeFromPoint?.(x, y); return range ? [range.startContainer, range.startOffset] : null; }

  /* ---------- Writing text ---------- */
  function startText(unit, from = unit.end, to = from, { blank = null } = {}) {
    const place = blank ? { nodes:[] } : placeOf(unit) || { nodes:[] }, { shown, unfold } = B.fold(unit.text), area = h('textarea', { class:'live-text', rows:1, spellcheck:true, 'aria-label':'Text', placeholder:blank ? 'Type here, or press / to insert something' : '' }), host = h('div', { class:'live' }, area), kind = unit.kind;
    if (blank) { if (blank.beside?.length) blank.before ? blank.beside[0].before(host) : blank.beside.at(-1).after(host); else if (blank.li) blank.li.append(host); else page.append(host); }
    else { const entry = drawn.find(entry => entry.block === unit.block); entry.dirty = true; const spot = place.nodes[0]; if (spot) spot.before(host); else (place.li || page).append(host); for (const node of place.nodes) node.remove(); }
    active = { unit, kind, start:unit.start, end:unit.end, indent:unit.indent, area, host, unfold, blank, caret:[from, to] }; area.value = shown; anchor = null;
    const local = offset => Math.min(shown.length, B.textOffset(shown, offset - unit.start, unit.indent)); area.focus({ preventScroll:true }); area.setSelectionRange(local(from), local(to)); dress(); showPanel(); keepInView(host);
    area.addEventListener('input', typed); area.addEventListener('keydown', textKey); area.addEventListener('beforeinput', event => { active.caret = caret(); if (/^history/.test(event.inputType)) { event.preventDefault(); app.undo(event.inputType === 'historyRedo' ? 1 : -1); } });
    area.addEventListener('paste', event => { const file = [...event.clipboardData.files].find(file => file.type.startsWith('image/')); if (file) { event.preventDefault(); app.embed(file); } });
  }
  const caret = () => [active.area.selectionStart, active.area.selectionEnd].map(at => active.start + B.sourceOffset(active.area.value, at, active.indent));
  /* Makes the box look like what is being written, and as tall as it needs to be. */
  function dress() {
    const { area, host, kind } = active, text = area.value, depth = /^ {0,3}(#{1,6})\s/.exec(text); host.dataset.kind = /^(`{3}|~{3})/.test(text) ? 'code' : kind; if (depth && kind !== 'code') host.dataset.depth = depth[1].length; else delete host.dataset.depth;
    if (!SELF_SIZING) { area.style.height = '0'; area.style.height = area.scrollHeight + 'px'; }
  }
  function typed() {
    const { area } = active, text = area.value; if (active.blank && text === '/') { area.value = ''; dress(); openMenu(active.host.getBoundingClientRect()); return; }
    writeText({ group:'typing' });
  }
  function writeText({ group = null } = {}) {
    const source = B.toSource(active.unfold(active.area.value), active.indent), all = app.text(), before = active.caret, next = all.slice(0, active.start) + source + all.slice(active.end); active.end = active.start + source.length; active.caret = caret(); app.change(next, { group, before, after:active.caret, quiet:true }); dress();
  }
  /* Ends writing. Text that was emptied goes away together with the blank line it leaves. */
  function endText() {
    const { area, start, end, blank, unit } = active, empty = !area.value.trim(); active.host.remove(); active = null; if (!empty) return; const all = app.text();
    if (blank) { if (app.discard(blank.group)) return; const at = start - blank.lead.length, now = all.slice(at, start) + all.slice(end, end + blank.tail.length); if (now === blank.lead + blank.tail) app.change(all.slice(0, at) + all.slice(end + blank.tail.length), { group:blank.group, quiet:true }); return; }
    if (unit.item && !unit.text) return; // a list item that was empty to begin with may stay
    const cut = without({ ...unit, start, end }); app.change(cut.text, { after:[cut.at, cut.at], quiet:true });
  }
  /* The document without one unit, and without a list item that would be left empty. */
  function without(unit) {
    const all = app.text(); let { start, end } = unit; const { item } = unit;
    if (item && item.children.filter(child => child.kind !== 'def').length < 2) { start = unit.block.start + item.start; start = all.lastIndexOf('\n', start - 1) + 1; end = Math.max(end, unit.block.start + item.end); }
    let from = start; while (from > 0 && /\s/.test(all[from - 1])) from--; let to = end; if (!from) while (to < all.length && /\s/.test(all[to])) to++; return { text:all.slice(0, from) + all.slice(to), at:from };
  }

  /* ---------- Keys while writing ---------- */
  function textKey(event) {
    const { area, kind, unit } = active, { selectionStart:a, selectionEnd:b, value } = area, mod = event.ctrlKey || event.metaKey, key = event.key;
    if (event.isComposing) return;
    if (key === 'Escape') { event.preventDefault(); event.stopPropagation(); const at = active.start; finish().then(() => focusUnit(unitAt(at))); return; }
    if (mod && key === 'Enter') { event.preventDefault(); finish(); return; }
    if (mod && key.toLowerCase() === 'a' && a === 0 && b === value.length) { event.preventDefault(); finish().then(() => { getSelection().selectAllChildren(page); page.focus({ preventScroll:true }); }); return; }
    if (mod || event.altKey) return;
    const plainText = /^(text|heading)$/.test(kind) && !/^(`{3}|~{3}|\$\$|\|)/.test(value);
    if (key === 'Enter' && !event.shiftKey && plainText) { event.preventDefault(); newLine(); return; }
    if (key === 'Enter' && kind === 'quote' && !event.shiftKey) { event.preventDefault(); if (/(^|\n)>\s*$/.test(value.slice(0, a))) { area.setRangeText('', value.lastIndexOf('\n', a - 1) < 0 ? 0 : value.lastIndexOf('\n', a - 1), a, 'end'); writeText(); blankAfter(); } else { area.setRangeText('\n> ', a, b, 'end'); writeText({ group:'typing' }); } return; }
    if (key === 'Tab') { event.preventDefault(); if (plainText && !event.shiftKey && (unit.item || /^ {0,3}(?:[-*+]|\d{1,9}[.)])\s/.test(value))) { nest(); return; } area.setRangeText('  ', a, b, 'end'); writeText({ group:'typing' }); return; }
    if (key === 'Backspace' && a === 0 && b === 0 && plainText) { event.preventDefault(); joinBefore(); return; }
    if (key === 'ArrowLeft' && a === 0 && b === 0) { event.preventDefault(); step(-1); return; } if (key === 'ArrowRight' && a === value.length && b === a) { event.preventDefault(); step(1); return; }
    if ((key === 'ArrowUp' || key === 'ArrowDown') && !event.shiftKey) { const down = key === 'ArrowDown', edge = down ? value.length : 0; setTimeout(() => { if (active?.area !== area || area.selectionStart !== area.selectionEnd) return; const now = area.selectionStart; if (now === a || (now === edge && !(down ? value.slice(a) : value.slice(0, a)).includes('\n') && now !== a && area.clientHeight < 1.9 * parseFloat(getComputedStyle(area).lineHeight))) step(down ? 1 : -1); }); }
  }
  async function step(by) {
    const start = active ? active.start : focused?.start, blank = !!active?.blank, before = app.text().length; await finish(); const shift = app.text().length - before, list = units, at = list.findIndex(unit => unit.start >= start + (blank && by > 0 ? shift : 0)), index = blank ? (by > 0 ? at : (at < 0 ? list.length : at) - 1) : (at < 0 ? list.length - 1 : at) + by, next = list[index]; if (next) openUnit(next, by > 0 ? next.start : next.end); else if (by > 0) addAtEnd();
  }
  function openUnit(unit, offset = unit.end) { if (isText(unit)) startText(unit, offset); else focusUnit(unit); }
  /* Marks a formula, table or other object, so the keyboard can open, pass or remove it. */
  function focusUnit(unit) { blurUnit(); if (!unit) return; const el = placeOf(unit)?.nodes.find(node => node.nodeType === Node.ELEMENT_NODE); focused = { ...unit, el }; if (el) { el.classList.add('live-focus'); keepInView(el); } page.focus({ preventScroll:true }); }
  function blurUnit() { focused?.el?.classList.remove('live-focus'); focused = null; }

  /* Replaces source, draws the page again and goes on writing at a position. */
  function rewrite(text, at, to = at, options = {}) { if (active) { active.host.remove(); active = null; } app.change(text, { after:[at, to], ...options }); let unit = unitAt(at); const all = app.text(), before = [...units].reverse().find(other => other.end < at);
    // A new checklist item ends in a space that is not counted as part of it.
    if (before && isText(before) && /^[ \t]+$/.test(all.slice(before.end, at)) && !(unit && at >= unit.start && at <= unit.end)) unit = { ...before, end:at, text:before.text + all.slice(before.end, at) }; if (unit && at >= unit.start && at <= unit.end && isText(unit)) startText(unit, at, Math.min(to, unit.end)); else if (unit) focusUnit(unit); }
  /* Something just typed may have become a block of its own, or a list. Reads it again and goes on at the same place. */
  function reread() { const { area, blank, unit } = active; if (!area.value.trim() || (!blank && !(!unit.item && /^ {0,3}(?:[-*+]|\d{1,9}[.)])\s+\S/.test(area.value)))) return; const [at, to] = caret(); active.host.remove(); active = null; app.render(); startText(unitAt(at), at, to); }
  async function newLine() {
    reread(); const { area, unit } = active;
    let { selectionStart:a, selectionEnd:b } = area; const { value } = area, all = app.text(), { item } = unit;
    if (/^\s*\[\d+(?:\.\d+)?[ \u00a0]*marks?\]\s*$/i.test(value.slice(b)) && value.slice(0, a).trim()) { a = b = value.length; area.setSelectionRange(a, a); } // the marks stay with their question
    if (item && unit.kind === 'text' && item.children.length === 1) {
      if (!value.trim()) { const cut = without(unit), rest = cut.text.slice(cut.at); active.host.remove(); active = null; app.change(cut.text, { after:[cut.at, cut.at] }); const last = unitAt(cut.at); blankAfter(last && last.end <= cut.at ? last : null, { outside:true, rest }); return; }
      const mark = item.marker.replace(/\d+/, n => Number(n) + 1) + (item.task ? '[ ] ' : ''), gap = item.list.loose ? '\n\n' : '\n', [from] = caret(), end = active.end, left = B.toSource(value.slice(0, a).replace(/\s+$/, ''), active.indent), right = value.slice(b).replace(/^\s+/, ''), head = all.slice(0, active.start) + left + gap + item.lead + mark;
      void from; rewrite(renumber(head + B.toSource(right, item.lead + mark.replace(/[^\t]/g, ' ')) + all.slice(end), head.length), head.length); return;
    }
    const left = value.slice(0, a).replace(/\s+$/, ''), right = value.slice(b).replace(/^\s+/, ''), { start, end, indent } = active;
    if (!left) { blankBefore(); return; } if (!right) { area.value = left; if (left !== value) writeText(); blankAfter(); return; }
    const head = all.slice(0, start) + B.toSource(left, indent) + '\n\n' + indent; rewrite(head + B.toSource(right, indent) + all.slice(end), head.length);
  }
  /* Keeps the numbers of an ordered list in order in the source, after an item was added or removed at a position. */
  function renumber(text, at) {
    const block = B.read(text, root.marked).blocks.find(block => at >= block.start && at <= block.start + block.raw.length + 1); if (!block) return text; const edits = [];
    const walk = unit => { if (unit.kind !== 'list') return; if (unit.ordered && at >= block.start + unit.start && at <= block.start + unit.end + 1) unit.items.forEach((item, i) => { const digits = /\d+/.exec(item.marker); if (digits && Number(digits[0]) !== unit.first + i && String(unit.first + i).length === digits[0].length) edits.push([block.start + item.start + digits.index, digits[0].length, String(unit.first + i)]); }); for (const item of unit.items) item.children.forEach(walk); };
    walk(block.unit); for (const [start, length, value] of edits.reverse()) text = text.slice(0, start) + value + text.slice(start + length); return text;
  }
  /* Makes a list item a part of the one before it. */
  function nest() {
    reread(); if (!active.unit.item) return;
    const { unit } = active, { item } = unit; if (!item.index) return; const all = app.text(), above = item.list.items[item.index - 1], deeper = above.marker.replace(/[^\t]/g, ' '), from = unit.block.start + item.start, to = unit.block.start + item.end, [at] = caret(), kept = above.children.find(child => child.kind === 'list'), number = kept ? kept.first + kept.items.length : 1;
    const marker = item.marker.replace(/\d+/, String(number)), body = marker + all.slice(from + item.marker.length, to), text = deeper + body.split('\n').map((line, i) => i && line ? deeper + line : line).join('\n'); rewrite(renumber(all.slice(0, from) + text + all.slice(to), from), at + deeper.length + marker.length - item.marker.length);
  }
  async function joinBefore() {
    reread();
    const { unit, area, start } = active, all = app.text(), { item } = unit;
    if (unit.kind === 'heading') { const text = area.value.replace(/^ {0,3}#{1,6}\s*/, ''); if (text !== area.value) { area.value = text; writeText(); area.setSelectionRange(0, 0); } return; }
    if (active.blank || !area.value) { const by = active; if (!by.blank) { const cut = without(unit); active.host.remove(); active = null; app.change(cut.text, { after:[cut.at, cut.at] }); const last = [...units].reverse().find(u => u.end <= cut.at) || units[0]; if (last) openUnit(last); else addAtEnd(); return; } step(-1); return; }
    const before = [...units].reverse().find(other => other.end <= start && other.start < unit.start); if (item && unit.item.children[0].start + unit.block.start === unit.start && (!before || !item.index)) { const from = unit.block.start + item.start; rewrite(all.slice(0, from) + all.slice(from + item.marker.length), from); return; }
    if (!before) return; if (!/^(text|heading)$/.test(before.kind)) { const at = before.start; await finish(); focusUnit(units.find(other => other.start === at)); return; }
    rewrite(renumber(all.slice(0, before.end) + all.slice(start), before.end), before.end);
  }

  /* ---------- New blocks ---------- */
  /* An empty paragraph cannot be written in Markdown, so it exists only while it is being written in. */
  function startBlank(at, { lead = '', tail = '', indent = '', beside, before, li }) {
    const all = app.text(), group = 'blank-' + ++sessions; if (lead || tail) app.change(all.slice(0, at) + lead + tail + all.slice(at), { group, after:[at + lead.length, at + lead.length], quiet:true });
    startText({ kind:'text', start:at + lead.length, end:at + lead.length, text:'', indent, path:[], block:null }, undefined, undefined, { blank:{ lead, tail, group, beside, before, li } });
  }
  const gapAfter = (all, end) => { const rest = all.slice(end); return !rest.trim() ? '' : /^[ \t]*\n[ \t]*\n/.test(rest) ? '' : /^[ \t]*\n/.test(rest) ? '\n' : '\n\n'; };
  function blankAfter(unit = active?.unit, { outside = false } = {}) {
    if (active) { unit = { ...unit, end:active.end }; const { start } = active; if (active.blank) { return; } active.host.remove(); active = null; app.render(); unit = units.find(other => other.start === start) || unit; }
    if (!unit) { startBlank(app.text().length, { lead:app.text().trim() ? '\n\n' : '' }); return; } const place = placeOf(unit), out = outside && unit.path.length, all = app.text(), end = out ? unit.block.start + unit.block.raw.trimEnd().length : unit.end, indent = out ? '' : unit.indent;
    startBlank(end, { lead:'\n\n' + indent, tail:gapAfter(all, end), indent, beside:out ? drawn.find(entry => entry.block === unit.block).nodes : place?.nodes });
  }
  function blankBefore() { const { unit } = active, { start } = active; active.host.remove(); active = null; app.render(); const now = units.find(other => other.start === start) || unit; if (now.item && now.item.children[0].start + now.block.start === now.start) { startText(now, now.start); return; } startBlank(now.start, { tail:'\n\n' + now.indent, indent:now.indent, beside:placeOf(now)?.nodes, before:true }); }
  async function addAtEnd() { await finish(); const last = units.at(-1); if (last && last.kind === 'text' && !last.text) { startText(last); return; } blankAfter(last || null, { outside:true }); }

  /* Where something new goes: after what is being written or was last used, or else after what can be seen. */
  function placeForNew() {
    if (active) return active.blank ? { blank:active.blank, start:active.start } : active.unit; const last = anchor !== null && unitAt(anchor); if (last) return last;
    const view = scroller.getBoundingClientRect(); return [...units].reverse().find(unit => { const box = boxOf(placeOf(unit)?.nodes); return box && box.top < view.bottom - 60; }) || units.at(-1) || null;
  }
  /* Adds Markdown as a block of its own after a unit, and returns where it starts. */
  async function addBlock(source, { group = null, outside = false } = {}) {
    let spot = placeForNew(); const blank = spot?.blank;
    if (blank) { const { start, indent } = active; active.host.remove(); active = null; const all = app.text(), text = B.toSource(source, indent); app.change(all.slice(0, start) + text + all.slice(start), { group, after:[start, start + text.length] }); return start; }
    const from = spot?.start; await finish(); spot = units.find(unit => unit.start === from) || spot; const all = app.text(); if (!spot) { app.change(source + (all.trim() ? '\n\n' + all : ''), { group }); return 0; }
    // In an exam paper a new thing belongs to its question. A plain list is left alone, and it goes after the list.
    const inside = !outside && spot.item && (outline.exam && spot.question || spot.item.children.length > 1), end = inside || !spot.path.length ? spot.end : spot.block.start + spot.block.raw.trimEnd().length, indent = inside ? spot.indent : '', lead = '\n\n' + indent; app.change(all.slice(0, end) + lead + B.toSource(source, indent) + gapAfter(all, end) + all.slice(end), { group, after:[end + lead.length, end + lead.length] }); return end + lead.length;
  }
  const reveal = start => { const unit = units.find(unit => unit.start <= start && unit.end >= start); return unit && { unit, place:placeOf(unit) }; };

  /* ---------- Things to insert ---------- */
  const DIAGRAMS = [['flowchart', 'Flowchart'], ['sequence', 'Sequence'], ['class', 'Class diagram'], ['state', 'States'], ['er', 'Data model'], ['gantt', 'Gantt chart']];
  const INSERT = [
    ['', [['formula', 'Formula', 'math', 'maths equation fraction latex'], ['physics', 'Physics', 'atom', 'physics formula equation unit value constant'], ['reaction', 'Reaction', 'flask', 'chemistry equation ion chemical'], ['molecule', 'Molecule', 'molecule', 'structure chemistry draw ring benzene'], ['table', 'Table', 'table', 'grid spreadsheet'], ['picture', 'Picture', 'image', 'image photo file'], ['code', 'Code', 'code-block', 'program listing']]],
    ['Diagrams', DIAGRAMS.map(([type, name]) => ['diagram:' + type, name, type, 'diagram chart mermaid'])],
    ['Exam paper', [['question', 'Question', 'exam', 'number'], ['part', 'Part (a), (b)', 'numbered', 'sub question'], ['marks', 'Marks', 'marks', 'score points'], ['space', 'Working space', 'space', 'lines answer gap'], ['break', 'Page break', 'page', 'new page']]]
  ];
  const MORE = [['', [['heading', 'Heading', 'h2', 'title section'], ['paragraph', 'Paragraph', 'note', 'text'], ['bullets', 'Bullet list', 'bullets', 'points'], ['numbered', 'Numbered list', 'numbered', 'steps'], ['quote', 'Quote', 'quote', ''], ['rule', 'Line across', 'rule', 'divider horizontal']]]];
  async function insert(what) {
    closeMenu(); if (!on) return; if (tool) await finish(); const [name, type] = what.split(':');
    const text = async (source, pick, options) => { const at = await addBlock(source, options), from = at + source.indexOf(pick), unit = unitAt(from); if (unit) startText(unit, Math.max(from, unit.start), Math.min(unit.end, from + pick.length)); };
    if (name === 'formula' || name === 'physics' || name === 'reaction' || name === 'molecule') {
      // In the middle of a sentence a formula joins the sentence. On an empty line it gets a line of its own.
      const group = 'tool-' + ++sessions, here = active && !active.blank && isText(active.unit) && active.area.value.trim() && name !== 'molecule' && !/^(code|html)$/.test(active.kind); let start;
      if (here) { const { area } = active, a = area.selectionStart, b = area.selectionEnd, before = area.value[a - 1], after = area.value[b], lead = before && !/[\s(]/.test(before) ? ' ' : '', tail = after && /[A-Za-z0-9]/.test(after) ? ' ' : ''; area.setRangeText(`${lead}$${SQUARE}$${tail}`, a, b, 'start'); area.setSelectionRange(a + lead.length, a + lead.length); writeText({ group }); [start] = caret(); await finish(); }
      else start = await addBlock(`$$\n${SQUARE}\n$$`, { group }); const formula = root.MathText.find(app.text()).find(item => item.start >= start - 1 && item.tex === SQUARE); if (formula) openFormula(formula, { kind:{ formula:'maths', physics:'physics' }[name] || 'chemistry', draw:name === 'molecule', fresh:true, group }); return;
    }
    if (name === 'table') { const blank = { header:true, align:['', '', ''], rows:Array.from({ length:3 }, () => ['', '', '']) }, group = 'tool-' + ++sessions, start = await addBlock(root.MarkdownTables.serialize(blank), { group }), found = root.MarkdownTables.find(app.text()).find(table => table.start >= start - 1); if (found) openTable(found, { fresh:blank, group }); return; }
    if (name === 'diagram') { const group = 'tool-' + ++sessions, start = await addBlock('```mermaid\n' + app.diagrams[type] + '\n```', { group }), found = root.DiagramModels.findBlocks(app.text()).find(block => block.bodyStart > start); if (found) openDiagram(found, { group }); return; }
    if (name === 'picture') { app.pickImage(); return; }
    if (name === 'marks') { const target = active && isText(active.unit) ? null : placeForNew(); if (target && isText(target)) startText(target); if (active) changeMarks(B.marksIn(active.area.value) || 2); return; }
    if (name === 'question') { await addQuestion(); return; } if (name === 'part') { await addPart(); return; }
    if (name === 'space' || name === 'break') { const start = await addBlock(name === 'space' ? '\\vspace{3cm}' : '\\newpage', { outside:name === 'break' }), found = reveal(start); if (found) openLayout(found.unit); return; }
    if (name === 'code') return text('```\ncode\n```', 'code'); if (name === 'heading') return text('## Heading', 'Heading', { outside:true }); if (name === 'bullets') return text('- Item', 'Item', { outside:true }); if (name === 'numbered') return text('1. Item', 'Item', { outside:true }); if (name === 'quote') return text('> Quote', 'Quote');
    if (name === 'rule') { const start = await addBlock('---', { outside:true }); focusUnit(reveal(start)?.unit); return; } if (name === 'paragraph') { if (active?.blank) active.area.focus(); else { const spot = placeForNew(), from = spot?.start; await finish(); blankAfter(units.find(unit => unit.start === from) || null); } }
  }
  const questions = () => outline.entries.filter(entry => entry.kind === 'question');
  async function addQuestion() {
    const spot = placeForNew(), at = spot?.start ?? 0; await finish(); const unit = units.find(unit => unit.start === at) || units.at(-1), all = app.text(), words = 'Question';
    if (unit?.question && outline.exam) { const { block, item } = unit.question, end = block.start + item.end, number = item.number + 1, head = `${all.slice(0, end)}\n\n${number}. `; app.change(B.shiftQuestions(head + `${words} [2 marks]` + gapAfter(all, end) + all.slice(end), head.length, root.marked), { after:[head.length, head.length] }); const now = units.find(u => u.start === head.length) || unitAt(head.length); startText(now, now.start, now.start + words.length); return; }
    const before = questions().filter(entry => entry.start <= at).at(-1)?.number || 0, source = `${before + 1}. ${words} [2 marks]`, start = await addBlock(source, { outside:true }), now = unitAt(start + source.indexOf(words)); startText(now, now.start, now.start + words.length);
  }
  async function addPart() {
    const spot = placeForNew(), at = spot?.start ?? 0; await finish(); const unit = units.find(unit => unit.start === at) || units.at(-1); if (!unit?.question) { app.status('Add a question first, then its parts'); return; }
    const { block, item } = unit.question, list = item.children.find(child => child.kind === 'list' && child.ordered), all = app.text(), words = 'Part'; let head, end;
    if (list) { const current = unit.path.length > 2 ? unit.path[2] : list.items.length - 1, sibling = list.items[current] || list.items.at(-1); end = block.start + sibling.end; head = `${all.slice(0, end)}\n${sibling.lead}${sibling.marker.replace(/\d+/, n => Number(n) + 1)}`; }
    else { const first = item.children[0]; end = unit.path.length ? unit.end : block.start + first.end; const indent = first.indent; head = `${all.slice(0, end)}\n\n${indent}1. `; }
    app.change(renumber(head + `${words} [1 mark]` + (list ? '' : gapAfter(all, end)) + all.slice(end), head.length), { after:[head.length, head.length] }); const now = unitAt(head.length); startText(now, now.start, now.start + words.length);
  }

  /* ---------- Formulas, structures, tables, diagrams and space ---------- */
  /* Opens a stretch of source for a visual editor. write() puts new source there; it refuses if the document changed under it. */
  function begin(start, end, { title, name, group = 'tool-' + ++sessions, full = null, close, undo = null, remove = true }) {
    const last = app.text().slice(start, end), now = { start, end, last, group, title, name, full, undo, remove, el:null, stage:null, touched:false, close:close || (() => {}) }; tool = now; anchor = null;
    now.write = source => { if (tool !== now || source === now.last) return; const all = app.text(); if (all.slice(now.start, now.end) !== now.last) { console.error('Live page: the document changed while something was open'); app.status('That change could not be added. Close and open it again.'); return; } now.touched = true; app.change(all.slice(0, now.start) + source + all.slice(now.end), { group, before:[now.start, now.start], after:[now.start, now.start], quiet:true }); now.last = source; now.end = now.start + source.length; };
    return now;
  }
  /* Puts a visual editor where the object is drawn. The object comes back when the page is drawn again. */
  function stageAt(el, cls = '') { const stage = h('div', { class:'live-stage ' + cls }); const entry = entryOf(el); if (entry) entry.dirty = true; el.after(stage); el.hidden = true; el.classList.add('live-hidden'); tool.stage = stage; return stage; }
  const abandon = now => { if (app.discard(now.group)) return; const all = app.text(); if (all.slice(now.start, now.end) !== now.last) return; const unit = unitsNow().find(unit => unit.start <= now.start && unit.end >= now.end); if (!unit) return; if (isText(unit)) { const text = (all.slice(0, now.start).replace(/ $/, '') + all.slice(now.end)); app.change(text, { group:now.group, quiet:true }); return; } const cut = without(unit); app.change(cut.text, { group:now.group, quiet:true, after:[cut.at, cut.at] }); };
  const unitsNow = () => B.leaves(B.read(app.text(), root.marked).blocks);
  function drawnFormula(formula) { const unit = units.find(unit => formula.start >= unit.start && formula.start <= unit.end), place = unit && placeOf(unit); if (!place) return null; const list = place.nodes.flatMap(node => node.nodeType !== Node.ELEMENT_NODE ? [] : [...(node.matches('.math') ? [node] : []), ...node.querySelectorAll('.math')]), here = root.MathText.find(app.text()).filter(item => item.start >= unit.start && item.start < unit.end), index = here.findIndex(item => item.start === formula.start); return list[index]?.dataset.tex === formula.tex ? list[index] : list.find(el => el.dataset.tex === formula.tex) || null; }

  function openFormula(formula, { kind, draw = root.StructureEditor.canEdit(formula.tex), fresh = false, group } = {}) {
    const el = drawnFormula(formula); if (!el) { app.status('Edit this formula in the source'); return; } const tex = fresh ? '' : formula.tex, { indent } = formula; let { display } = formula, previous = formula;
    const written = value => root.MathText.write(value, display, { indent, previous }), problem = 'Leave out $ signs (write \\$ for a dollar) and blank lines.';
    const put = value => { const source = written(value || SQUARE); if (source === null) return problem; now.write(source); now.empty = !value; return ''; }, empty = fresh;
    if (draw) {
      const now_ = begin(formula.start, formula.end, { title:'Molecule', name:'molecule', group, full:() => root.StructureEditor.expand(), close:() => { root.StructureEditor.unmount(); if (now_.empty) abandon(now_); } }); var now = now_; now.empty = empty; showPanel(); const stage = stageAt(el, 'drawing'); if (root.StructureEditor.mount({ tex, stage, tray:panel.querySelector('.panel-tool'), onChange:put, onDone:() => finish() })) { keepInView(stage); return; } stage.remove(); el.hidden = false; el.classList.remove('live-hidden');
    }
    now = begin(formula.start, formula.end, { title:kind === 'chemistry' || (!kind && root.MathText.isChemistry(tex)) ? 'Formula or reaction' : 'Formula', name:'math', group, undo:by => root.MathEditor.travel(by), close:() => { root.MathEditor.unmount(); if (now.empty) abandon(now); } }); now.empty = empty; now.el = el; const entry = entryOf(el); entry.dirty = true; el.classList.add('live-formula'); showPanel();
    const redraw = value => { const view = root.MathEditor.view(); el.classList.toggle('waiting', !value.trim()); if (!value.trim()) { el.textContent = kind === 'chemistry' ? 'Your formula or reaction' : 'Your formula'; return; } if (view) { try { el.innerHTML = root.katex.renderToString(view.tex, { displayMode:display, strict:'ignore', throwOnError:true, trust:({ command }) => command === '\\htmlData', maxSize:40, maxExpand:1000 }); el.querySelector(`[data-part="${view.part}"]`)?.classList.add('chosen'); return; } catch (_) { /* half-typed: drawn below with the mistake in red */ } } root.MathText.draw(el, value, display); };
    let value = tex; const placeRow = h('label', { class:'panel-check' }, h('input', { type:'checkbox', checked:display, onchange:event => { display = event.target.checked; const old = previous; previous = null; const source = written(value || SQUARE); if (source === null) { event.target.checked = display = !display; previous = old; return; }
      const unit = units.find(unit => formula.start >= unit.start && formula.start <= unit.end), all = app.text();
      if (display && unit && isText(unit) && all.slice(now.start, now.end) === now.last) { // the sentence it was in is parted around it
        const gap = '\n\n' + unit.indent, left = all.slice(0, now.start).replace(/[ \t]+$/, ''), right = all.slice(now.end).replace(/^[ \t]+/, ''), lead = now.start > unit.start && left.length > unit.start ? gap : ''; app.change((lead ? left : all.slice(0, now.start)) + lead + source + (right && !right.startsWith('\n') ? gap : '') + right, { group:now.group, quiet:true }); now.start = (lead ? left.length : now.start) + lead.length; now.last = source; now.end = now.start + source.length;
      } else now.write(source); finish().then(() => { const again = root.MathText.find(app.text()).find(item => item.start >= now.start - 2 && item.tex === (value || SQUARE)); if (again) openFormula(again, { kind, group:now.group, fresh:!value }); }); } }), 'On a line of its own');
    root.MathEditor.mount({ host:panel.querySelector('.panel-tool'), tex, kind, display, onChange:next => { value = next; const wrong = put(next); redraw(next); return wrong; }, onPart:() => redraw(value), onDone:() => finish() }); if (!unitsNow().some(unit => unit.kind === 'table' && unit.start <= formula.start && unit.end >= formula.end)) panel.querySelector('.panel-tool').append(placeRow); redraw(tex); keepInView(el);
  }
  function openTable(table, { group, fresh = false, cell = null } = {}) {
    const unit = units.find(unit => table.start >= unit.start && table.start <= unit.end), place = unit && placeOf(unit), el = place?.nodes.flatMap(node => node.nodeType !== Node.ELEMENT_NODE ? [] : node.matches('table') ? [node] : [...node.querySelectorAll('table')])[0]; if (!el) return;
    const now = begin(table.start, table.end, { title:'Table', name:'table', group, close:() => { root.TableEditor.unmount(); if (now.empty) abandon(now); } }); now.empty = !!fresh; showPanel(); const stage = stageAt(el, 'table');
    root.TableEditor.mount({ source:table.source, ...(fresh ? { table:fresh } : {}), stage, tray:panel.querySelector('.panel-tool'), cell, onChange:text => { now.empty = fresh && !/[^\s|:-]/.test(text); now.write(text.split('\n').join('\n' + table.indent)); } }); panel.querySelector('.panel-tool').append(h('p', { class:'panel-tip' }, 'Type in the cells. Drag a row number or column letter to move it. You can paste cells from Excel or Google Sheets.')); keepInView(stage);
  }
  function openDiagram(block, { group } = {}) {
    const unit = units.find(unit => block.bodyStart >= unit.start && block.bodyStart <= unit.end + 1), place = unit && placeOf(unit), el = place?.nodes.flatMap(node => node.nodeType !== Node.ELEMENT_NODE ? [] : node.matches('.mermaid, .mermaid-error, pre') ? [node] : [...node.querySelectorAll('.mermaid, .mermaid-error, pre')])[0]; if (!el) return;
    const now = begin(block.bodyStart, block.bodyEnd, { title:'Diagram', name:'diagram', group, full:() => root.DiagramStudio.expand(), close:() => root.DiagramStudio.unmount() }); showPanel(); const stage = stageAt(el, 'drawing');
    root.DiagramStudio.mount({ source:block.source.replace(/\s+$/, ''), stage, tray:panel.querySelector('.panel-tool'), onChange:text => now.write(text.split('\n').map(line => line ? block.indent + line : line).join('\n') + '\n'), onDone:() => finish() }); keepInView(stage);
  }
  const CM = { cm:1, mm:.1, in:2.54, pt:.03528, em:.42 };
  function openLayout(unit) {
    const el = placeOf(unit)?.nodes[0]; if (!el) return; if (unit.kind === 'break') { begin(unit.start, unit.end, { title:'Page break', name:'page' }); el.classList.add('live-focus'); entryOf(el).dirty = true; showPanel(); panel.querySelector('.panel-tool').append(h('p', { class:'panel-tip' }, 'What follows starts on a new page in PDF and Word.')); return; }
    const now = begin(unit.start, unit.end, { title:'Working space', name:'space' }), [, size, kind] = /([\d.]+)(\w+)/.exec(unit.height); let value = Math.max(.5, Math.round(size * CM[kind] * 2) / 2); entryOf(el).dirty = true; el.classList.add('live-focus', 'live-space'); const shown = h('output', {}, `${value} cm`), set = next => { value = Math.min(30, Math.max(.5, Math.round(next * 2) / 2)); el.style.height = value + 'cm'; shown.textContent = `${value} cm`; now.write(`\\vspace{${value}cm}`); };
    const grip = h('span', { class:'live-grip', title:'Drag to change the space' }); el.append(grip); grip.addEventListener('pointerdown', event => { event.preventDefault(); const from = event.clientY, was = value, scale = el.getBoundingClientRect().height / value; grip.setPointerCapture(event.pointerId); grip.onpointermove = move => set(was + (move.clientY - from) / scale); grip.onpointerup = () => { grip.onpointermove = null; }; });
    showPanel(); panel.querySelector('.panel-tool').append(stepper('Height', shown, () => set(value - .5), () => set(value + .5)), h('p', { class:'panel-tip' }, 'Or drag the handle on the page.')); keepInView(el);
  }
  const stepper = (label, shown, less, more) => h('div', { class:'panel-row' }, h('span', {}, label), h('div', { class:'panel-step', role:'group', 'aria-label':label }, iconButton('Less', 'minus', less), shown, iconButton('More', 'plus', more)));

  /* Closes whatever is open and draws the page from the source. Waits for a diagram that is still checking an edit. */
  function finish() {
    if (closing) return closing; closeMenu(); if (!active && !tool) { blurUnit(); return Promise.resolve(); }
    if (active) { anchor = active.start; endText(); app.pause(); app.render(); return Promise.resolve(); }
    const now = tool, done = () => { anchor = now.start; tool = null; closing = null; app.pause(); app.render(); }, wait = now.close(); if (wait?.then) return closing = wait.then(done, error => { console.error('Live page:', error); done(); }); done(); return Promise.resolve();
  }
  async function removeOpen() { const { start } = tool; if (tool.empty) { await finish(); return; } await finish(); const unit = units.find(unit => start >= unit.start && start <= unit.end + 1); if (!unit) return; if (isText(unit)) { const formula = root.MathText.find(app.text()).find(item => item.start === start), all = app.text(); if (formula) app.change(all.slice(0, formula.start).replace(/ $/, '') + all.slice(formula.end)); return; } removeUnit(unit); }
  function removeUnit(unit) { const cut = without(unit); app.change(cut.text, { after:[cut.at, cut.at] }); anchor = cut.at; }

  /* ---------- The mouse ---------- */
  const dragged = () => { const range = getSelection(); return range.rangeCount && !range.isCollapsed && page.contains(range.anchorNode) && page.contains(range.focusNode) ? range.getRangeAt(0) : null; };
  function goalOf(event) {
    const { target } = event; if (target === page || target === scroller) { const last = units.at(-1), box = last && boxOf(placeOf(last)?.nodes); if (!last || (box && event.clientY > box.bottom + 8)) return { end:true }; }
    const place = locate(target, event.clientY) || (target === page ? nearest(event.clientY) : null); if (!place) return null; const { unit } = place, all = app.text(), inside = item => item.start >= unit.start && item.start <= unit.end, element = target.nodeType === Node.ELEMENT_NODE ? target : target.parentElement;
    const formulas = element.closest?.('.math'), table = element.closest?.('table'), diagram = element.closest?.('.mermaid, .mermaid-error'), nth = (el, selector) => place.nodes.flatMap(node => node.nodeType !== Node.ELEMENT_NODE ? [] : [...(node.matches(selector) ? [node] : []), ...node.querySelectorAll(selector)]).indexOf(el);
    if (table) { const found = root.MarkdownTables.find(all).filter(inside)[nth(table, 'table')]; if (found) { const cell = element.closest('td, th'), skip = table.tHead && !table.tHead.textContent.trim() ? 1 : 0; return { start:found.start, open:'table', cell:cell && [Math.max(0, cell.parentElement.rowIndex - skip), cell.cellIndex] }; } }
    if (formulas) { const list = root.MathText.find(all).filter(item => item.start >= unit.start && item.start < unit.end), found = list[nth(formulas, '.math')]; if (found?.tex === formulas.dataset.tex) { const box = formulas.getBoundingClientRect(); return { start:found.start, open:'formula', x:event.clientX - box.left, y:event.clientY - box.top }; } }
    if (diagram) { const found = root.DiagramModels.findBlocks(all).filter(item => item.bodyStart >= unit.start && item.bodyStart <= unit.end + 1)[nth(diagram, '.mermaid, .mermaid-error')]; if (found) return { start:found.bodyStart, open:'diagram' }; }
    if (/^(space|break)$/.test(unit.kind)) return { start:unit.start, open:'layout' }; if (!isText(unit)) return { start:unit.start, open:'focus' }; const point = pointAt(event.clientX, event.clientY), at = point && place.nodes.some(node => node === point[0] || node.contains(point[0])) ? sourceAt(place, ...point) : unit.end; return { start:unit.start, at };
  }
  function nearest(y) { let best = null, gap = Infinity; for (const unit of units) { const place = placeOf(unit), box = boxOf(place?.nodes); if (!box) continue; const off = y < box.top ? box.top - y : y > box.bottom ? y - box.bottom : 0; if (off < gap) { gap = off; best = place; } } return best; }
  function openGoal(goal) {
    if (goal.end) { addAtEnd(); return; } const all = app.text(), { start } = goal;
    if (goal.open === 'table') { const found = root.MarkdownTables.find(all).find(item => item.start === start); if (found) openTable(found, { cell:goal.cell }); return; }
    if (goal.open === 'formula') { const found = root.MathText.find(all).find(item => item.start === start); if (found) openFormula(found); if (goal.x !== undefined && tool?.el) { const box = tool.el.getBoundingClientRect(), part = document.elementFromPoint(box.left + goal.x, box.top + goal.y)?.closest('[data-part]'); if (part) root.MathEditor.choose(Number(part.dataset.part)); } return; }
    if (goal.open === 'diagram') { const found = root.DiagramModels.findBlocks(all).find(item => item.bodyStart === start); if (found) openDiagram(found); return; }
    const unit = units.find(unit => unit.start === start) || unitAt(start); if (!unit) return; if (goal.open === 'layout') openLayout(unit); else if (goal.open === 'focus') focusUnit(unit); else startText(unit, goal.at, goal.to ?? goal.at);
  }
  async function clicked(event) {
    if (!on || event.button) return; const { target } = event, link = target.closest('a[href]'); if (link) { event.preventDefault(); if (event.ctrlKey || event.metaKey) { event.stopPropagation(); app.openLink(link); return; } }
    if (target.closest('.live, .live-stage')) return; if (tool?.el?.contains(target)) { const part = target.closest('[data-part]'); if (part) root.MathEditor.choose(Number(part.dataset.part)); return; } if (tool?.name === 'space' && target.closest('.live-space')) return;
    const range = dragged(); let goal; if (range) { const first = locate(range.startContainer), last = locate(range.endContainer); if (!first || !last || first.unit !== last.unit || !isText(first.unit)) return; const from = sourceAt(first, range.startContainer, range.startOffset), to = sourceAt(first, range.endContainer, range.endOffset); goal = { start:first.unit.start, at:from, to }; } else goal = goalOf(event); if (!goal) return;
    // Closing what was open can change the length of the source before the place that was clicked.
    const before = app.text().length, edge = active?.start ?? tool?.start; await finish(); const shift = app.text().length - before; if (shift && goal.start > edge) { goal.start += shift; if (goal.at !== undefined) goal.at += shift; if (goal.to !== undefined) goal.to += shift; } openGoal(goal);
  }
  /* The + beside a block, for adding something under it. */
  function hover(event) {
    if (!on || event.pointerType === 'touch') return; if (event.target.closest?.('.live-add')) return; const add = app.add, near = event.target.closest?.('.live') ? null : locate(event.target, event.clientY) || (event.target === page ? nearest(event.clientY) : null); if (!near?.nodes.length || active?.blank) { add.hidden = true; return; }
    const box = boxOf(near.nodes), frame = scroller.getBoundingClientRect(), edge = page.getBoundingClientRect(); add.hidden = false; add.dataset.start = near.unit.start; add.style.top = box.bottom - frame.top + scroller.scrollTop - 9 + 'px'; add.style.left = Math.max(2, edge.left - frame.left + parseFloat(getComputedStyle(page).paddingLeft) - 40) + 'px';
  }
  async function addHere(event) { const start = Number(app.add.dataset.start), before = app.text().length, edge = active?.start ?? tool?.start ?? Infinity, box = app.add.getBoundingClientRect(); event.stopPropagation(); await finish(); const at = start > edge ? start + app.text().length - before : start; anchor = at; const unit = units.find(unit => unit.start === at); if (unit) blankAfter(unit, { outside:!!unit.item && !unit.question && unit.item.children.length === 1 }); openMenu(active ? active.host.getBoundingClientRect() : box); }

  /* ---------- Keys on the page when nothing is open ---------- */
  async function pageKey(event) {
    if (!on || active || tool || event.target !== page) return; const range = dragged(), mod = event.ctrlKey || event.metaKey, { key } = event, letter = key.length === 1 && !mod && !event.altKey;
    if (range && (/^(Backspace|Delete)$/.test(key) || letter || (mod && key.toLowerCase() === 'x'))) { event.preventDefault(); if (mod) document.execCommand('copy'); removeRange(range, letter ? key : ''); return; } if (mod || event.altKey) return;
    if (/^Arrow(Up|Down|Left|Right)$/.test(key)) { if (!focused) return; event.preventDefault(); step(/Down|Right/.test(key) ? 1 : -1); }
    else if (key === 'Enter') { event.preventDefault(); const unit = focused || unitAt(anchor ?? 0); if (!unit) addAtEnd(); else openGoal(goalFor(unit)); } else if (/^(Backspace|Delete)$/.test(key) && focused && !isText(focused)) { event.preventDefault(); const unit = focused; removeUnit(unit); const next = unitAt(anchor); if (next) openUnit(next, next.end); } else if (key === 'Escape') blurUnit();
  }
  function goalFor(unit) {
    if (unit.kind === 'math') return { start:root.MathText.find(app.text()).find(item => item.start >= unit.start && item.start < unit.end)?.start, open:'formula' }; if (unit.kind === 'table') return { start:root.MarkdownTables.find(app.text()).find(item => item.start >= unit.start && item.start < unit.end)?.start, open:'table' };
    if (unit.kind === 'diagram') return { start:root.DiagramModels.findBlocks(app.text()).find(item => item.bodyStart >= unit.start && item.bodyStart < unit.end)?.bodyStart, open:'diagram' }; if (/^(space|break)$/.test(unit.kind)) return { start:unit.start, open:'layout' }; return { start:unit.start, at:unit.end };
  }
  function removeRange(range, instead = '') {
    const all = app.text(), everything = range.startContainer === page && range.endContainer === page && range.startOffset === 0 && range.endOffset >= page.childNodes.length; if (everything) { app.change(instead, { after:[instead.length, instead.length] }); if (units.length) startText(units[0], units[0].end); else addAtEnd(); return; }
    const inner = node => node === page ? page.childNodes[Math.min(range.startOffset, page.childNodes.length - 1)] : node, first = locate(inner(range.startContainer)), last = range.endContainer === page ? locate(page.childNodes[Math.max(0, range.endOffset - 1)]) : locate(range.endContainer); if (!first || !last) return;
    let from = isText(first.unit) && range.startContainer !== page ? sourceAt(first, range.startContainer, range.startOffset) : first.unit.start, to = isText(last.unit) && range.endContainer !== page ? sourceAt(last, range.endContainer, range.endOffset) : last.unit.end; if (to < from) [from, to] = [to, from]; if (range.endOffset === 0 && last.unit !== first.unit && isText(last.unit)) to = last.unit.start;
    getSelection().removeAllRanges(); rewrite(all.slice(0, from) + instead + all.slice(to), from + instead.length);
  }

  /* ---------- Commands from buttons ---------- */
  const inText = () => active && !/^(code|html|raw)$/.test(active.kind);
  function wrap(mark) {
    if (!active) return; const { area } = active, a = area.selectionStart, b = area.selectionEnd, { value } = area, left = a === b && B.leaveMark(value, a, mark); active.caret = caret();
    if (left) { area.value = left.text; area.setSelectionRange(left.at, left.at); if (left.text !== value) writeText(); area.focus({ preventScroll:true }); showPanel(); return; }
    if (a !== b && value.slice(a - mark.length, a) === mark && value.slice(b, b + mark.length) === mark) { area.setRangeText(value.slice(a, b), a - mark.length, b + mark.length, 'select'); } else { const inside = value.slice(a, b) || 'text'; area.setRangeText(mark + inside + mark, a, b, 'end'); area.setSelectionRange(a + mark.length, a + mark.length + inside.length); }
    writeText(); area.focus({ preventScroll:true }); showPanel();
  }
  function put(text, choose = null) { if (!active) return false; const { area } = active, a = area.selectionStart; active.caret = caret(); area.setRangeText(text, a, area.selectionEnd, 'end'); if (choose) { const at = a + text.indexOf(choose); area.setSelectionRange(at, at + choose.length); } writeText(); area.focus({ preventScroll:true }); return true; }
  function heading(depth) { if (!inText() || active.unit.item) return; const { area } = active, text = area.value.replace(/^ {0,3}(#{1,6}\s+|>\s?)/, ''); active.caret = caret(); area.value = (depth ? '#'.repeat(depth) + ' ' : '') + text.replace(/\n/g, depth ? ' ' : '\n'); area.setSelectionRange(area.value.length, area.value.length); writeText(); active.kind = depth ? 'heading' : 'text'; dress(); area.focus({ preventScroll:true }); showPanel(); }
  function quote() { if (!inText() || active.unit.item) return; const { area } = active, quoted = /^>/.test(area.value); active.caret = caret(); area.value = area.value.split('\n').map(line => quoted ? line.replace(/^>\s?/, '') : '> ' + line).join('\n'); writeText(); active.kind = quoted ? 'text' : 'quote'; dress(); area.focus({ preventScroll:true }); showPanel(); }
  /* Turns text into a list, a list into the other kind, or a list back into text. */
  function list(ordered) {
    if (!inText()) return; reread(); const { unit, area } = active, all = app.text(), { item } = unit;
    if (!item) { if (!area.value.trim()) { put(ordered ? '1. ' : '- '); return; } const lines = area.value.split('\n').map((line, i) => (ordered ? `${i + 1}. ` : '- ') + line.replace(/^ {0,3}#{1,6}\s+/, '')), text = lines.join('\n'); rewrite(all.slice(0, active.start) + text + all.slice(active.end), active.start + text.length); return; }
    const [at] = caret(), change = active.end - unit.end, same = item.list.ordered === ordered, edits = same ? [item] : item.list.items; let text = all, moved = 0; for (const each of [...edits].reverse()) { const start = unit.block.start + each.start + (each.start > item.start ? change : 0), marker = same ? '' : ordered ? `${each.index + 1}. ` : '- '; text = text.slice(0, start) + marker + text.slice(start + each.marker.length); if (each.start <= item.start) moved += marker.length - each.marker.length; }
    if (same) { const start = unit.block.start + item.start; if (item.index) { text = text.slice(0, start).replace(/\n$/, '\n\n') + text.slice(start); moved += /\n\n$/.test(all.slice(0, start)) ? 0 : 1; } const end = at + moved + (active.end - at); if (/^\n(?!\n)/.test(text.slice(end))) text = text.slice(0, end) + '\n' + text.slice(end); } rewrite(text, at + moved);
  }
  function changeMarks(value) { if (!active) return; const { area } = active; active.caret = caret(); area.value = B.setMarks(area.value, Math.max(0, value)); writeText(); area.focus({ preventScroll:true }); refreshCounts(); showPanel(); }
  function refreshCounts() { outline = B.outline(unitsNow()); }

  /* ---------- The panel ---------- */
  const tiles = (list, cls = '') => h('div', { class:'panel-tiles ' + cls }, list.map(([what, name, picture]) => button(name, picture, () => insert(what), { 'data-insert':what })));
  const label = entry => { const el = h('span', { title:entry.text }); if (entry.label) app.drawInline(el, entry.label); else el.textContent = entry.kind === 'question' ? 'Question' : 'Untitled'; for (const link of el.querySelectorAll('a')) link.replaceWith(...link.childNodes); return el; };
  const opened = {}; let shownFor = '', examShown = false;
  function showPanel() {
    if (!panel) return; document.body.classList.toggle('live-busy', on && !!(active || tool)); if (!on) return;
    if (tool) { shownFor = 'tool'; panel.replaceChildren(h('header', { class:'panel-head' }, icon(tool.name, 19), h('h2', {}, tool.title), tool.full && iconButton('Fill the window', 'expand', tool.full), iconButton('Remove from the page', 'trash', removeOpen), button('Done', 'check', () => finish(), { class:'primary' })), h('div', { class:'panel-tool' })); return; }
    if (outline.exam !== examShown) opened['Exam paper'] = examShown = outline.exam; const folded = (name, list) => h('details', { 'data-name':name, open:!!opened[name], ontoggle:event => { opened[name] = event.target.open; } }, h('summary', {}, name), tiles(list)), scroll = panel.scrollTop, out = []; const keep = event => { if (!event.target.closest('input, summary')) event.preventDefault(); }; // keeps the cursor in the text
    if (active) {
      const text = active.area.value, depth = Number(active.host.dataset.depth || 0), { item } = active.unit, plain = inText(), format = (label, name, run, pressed) => iconButton(label, name, run, { 'aria-pressed':pressed === undefined ? null : String(pressed), disabled:!plain });
      out.push(h('section', { class:'panel-part', 'aria-label':'Text' }, h('h3', {}, 'Text'), !item && h('div', { class:'panel-style', role:'group', 'aria-label':'Style' }, [[0, 'Text'], [1, 'Title'], [2, 'Heading'], [3, 'Smaller heading']].map(([level, name]) => h('button', { type:'button', 'aria-pressed':String(depth === level && active.host.dataset.kind !== 'quote'), disabled:!plain, onclick:() => heading(level) }, name))),
        h('div', { class:'panel-format' }, format('Bold (Ctrl+B)', 'bold', () => wrap('**')), format('Italic (Ctrl+I)', 'italic', () => wrap('*')), format('Strikethrough', 'strike', () => wrap('~~')), format('Code in a sentence', 'code', () => wrap('`')), format('Link', 'link', () => app.link()), format('Bullet list', 'bullets', () => list(false), !!item && !item.list.ordered), format('Numbered list', 'numbered', () => list(true), !!item && item.list.ordered), format('Quote', 'quote', quote, active.host.dataset.kind === 'quote'))));
      if (plain && (active.unit.question || outline.exam || B.marksIn(text))) { const marks = B.marksIn(text); out.push(h('section', { class:'panel-part' }, stepper('Marks for this question', h('output', {}, String(marks)), () => changeMarks(marks - 1), () => changeMarks(marks + 1)))); }
    }
    out.push(h('section', { class:'panel-part', 'aria-label':'Insert' }, h('h3', {}, 'Insert'), tiles(INSERT[0][1]), INSERT.slice(1).map(([name, list]) => folded(name, list)), folded('More', MORE[0][1])));
    if (outline.entries.length) out.push(h('section', { class:'panel-part panel-outline', 'aria-label':'Outline' }, h('h3', {}, 'Outline', outline.total ? h('b', { class:'panel-total' }, `${outline.total} mark${outline.total === 1 ? '' : 's'} in all`) : null), h('nav', {}, outline.entries.map(entry => h('button', { type:'button', class:entry.kind, 'data-depth':entry.depth, onclick:() => goTo(entry.start) }, entry.kind === 'question' && h('b', {}, entry.number + '.'), label(entry), entry.marks ? h('i', { title:`${entry.marks} marks` }, String(entry.marks)) : null)))));
    out.push(h('p', { class:'panel-count' }, app.counts())); panel.replaceChildren(...out); for (const part of panel.querySelectorAll('.panel-part')) part.addEventListener('mousedown', keep); panel.scrollTop = shownFor === 'page' ? scroll : 0; shownFor = 'page';
  }
  async function goTo(start) { const before = app.text().length, edge = active?.start ?? Infinity; await finish(); const at = start > edge ? start + app.text().length - before : start, unit = unitAt(at), el = placeOf(unit)?.nodes.find(node => node.nodeType === Node.ELEMENT_NODE) || placeOf(unit)?.nodes[0]?.parentElement; anchor = unit.start; el?.scrollIntoView({ block:'start', behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  function keepInView(el) { const box = el.getBoundingClientRect(), frame = scroller.getBoundingClientRect(), pad = 24; if (box.bottom > frame.bottom - pad || box.top < frame.top + pad) scroller.scrollBy({ top:box.height > frame.height - pad * 2 || box.top < frame.top + pad ? box.top - frame.top - pad : box.bottom - frame.bottom + pad }); }

  /* The list that opens under + and after typing "/". */
  function openMenu(box) {
    const { menu } = app, all = [...INSERT, ...MORE].flatMap(([, list]) => list), search = h('input', { type:'text', placeholder:'Search', 'aria-label':'Search things to insert' }), items = h('div', { class:'insert-items' }); let chosen = 0;
    const show = () => { const words = search.value.toLowerCase().trim().split(/\s+/), found = all.filter(([, name, , more]) => words.every(word => (name + ' ' + more).toLowerCase().includes(word))).sort((a, b) => b[1].toLowerCase().startsWith(words[0]) - a[1].toLowerCase().startsWith(words[0])); chosen = Math.min(chosen, Math.max(0, found.length - 1)); items.replaceChildren(...found.map(([what, name, picture], i) => button(name, picture, () => insert(what), { 'data-insert':what, 'aria-current':i === chosen ? 'true' : null }))); if (!found.length) items.append(h('p', {}, 'Nothing by that name')); };
    search.addEventListener('input', () => { chosen = 0; show(); }); search.addEventListener('keydown', event => { const list = items.querySelectorAll('button'); if (/^Arrow(Up|Down)$/.test(event.key)) { event.preventDefault(); chosen = (chosen + (event.key === 'ArrowDown' ? 1 : -1) + list.length) % (list.length || 1); show(); items.children[chosen]?.scrollIntoView({ block:'nearest' }); } else if (event.key === 'Enter') { event.preventDefault(); list[chosen]?.click(); } else if (event.key === 'Escape' || (event.key === 'Backspace' && !search.value)) { event.preventDefault(); event.stopPropagation(); closeMenu(); active?.area.focus({ preventScroll:true }); } });
    show(); menu.replaceChildren(search, items); menu.hidden = false; const frame = menu.offsetParent.getBoundingClientRect(), height = menu.offsetHeight, below = box.bottom - frame.top + 4; menu.style.left = Math.max(8, Math.min(box.left - frame.left, frame.width - menu.offsetWidth - 8)) + 'px'; menu.style.top = Math.max(8, below + height > frame.height ? Math.min(box.top - frame.top - height - 4, frame.height - height - 8) : below) + 'px'; search.focus({ preventScroll:true });
  }
  function closeMenu() { if (app?.menu && !app.menu.hidden) { app.menu.hidden = true; app.menu.replaceChildren(); } }

  /* ---------- Starting ---------- */
  function configure(options) {
    app = options; ({ page, scroller, panel } = options); scroller.addEventListener('click', clicked); page.addEventListener('keydown', pageKey); scroller.addEventListener('pointermove', hover); scroller.addEventListener('pointerleave', event => { if (!event.relatedTarget?.closest?.('.live-add')) app.add.hidden = true; }); app.add.addEventListener('click', addHere);
    document.addEventListener('pointerdown', event => { if (!app.menu.hidden && !event.target.closest('.insert-menu, .live-add')) closeMenu(); });
    page.addEventListener('mousedown', event => { if (tool?.el?.contains(event.target)) event.preventDefault(); }); // choosing a part keeps the keyboard in the panel
    document.addEventListener('keydown', event => { if (event.key === 'Escape' && tool && !document.querySelector('dialog[open]') && !event.defaultPrevented) { event.preventDefault(); const at = tool.start; finish().then(() => focusUnit(units.find(unit => at >= unit.start && at <= unit.end + 1))); } });
    addEventListener('resize', () => { if (active) dress(); });
  }
  function enable(value) { if (on === value) return; on = value; page.classList.toggle('live-page', on); app.add.hidden = true; if (on) showPanel(); else { blurUnit(); closeMenu(); } }
  /* Undo inside an open tool first. Returns true when it handled the step. */
  const travel = by => !!tool?.undo?.(by);
  function show(offset) { const unit = unitAt(offset); if (!unit) return; anchor = unit.start; const el = placeOf(unit)?.nodes.find(node => node.nodeType === Node.ELEMENT_NODE); if (el) keepInView(el); }
  root.LivePage = Object.freeze({ configure, enable, render, reset, swap, finish, insert, wrap, put, travel, show, openAt:offset => { const unit = unitAt(offset); if (unit && isText(unit)) startText(unit, Math.max(unit.start, Math.min(unit.end, offset))); else if (!unit) addAtEnd(); }, addAtEnd, addPicture:async source => { if (active && !active.blank) put(source); else await addBlock(source); }, refreshPanel:() => { if (!tool) showPanel(); }, get isOpen() { return !!(active || tool); }, get isWriting() { return !!active; }, get selection() { return active ? active.area.value.slice(active.area.selectionStart, active.area.selectionEnd) : ''; }, get outline() { return outline; } });
})(globalThis);
