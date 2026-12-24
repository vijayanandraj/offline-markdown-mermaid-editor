/* Table editor: a small spreadsheet over a Markdown table. Cells show their formatting until they are edited.
   open() shows it in a window. mount() puts the cells on the page and the tools in the tray, and writes every change at once. */
(function (root) {
  'use strict';
  const Tables = root.MarkdownTables, FORMAT_LIMIT = 1500; // beyond this many cells, show plain text to stay quick
  let ui = null, S = null, renderCell = null;

  const icon = name => root.Icons.create(name, 17);
  function button(name, label, onclick, text) {
    const el = document.createElement('button'); el.type = 'button'; el.title = label; if (!text) el.setAttribute('aria-label', label); el.append(icon(name)); if (text) el.append(text);
    el.addEventListener('pointerdown', event => event.preventDefault()); // keeps the cursor in its cell
    el.addEventListener('click', onclick); return el;
  }
  const make = (tag, cls, text) => { const el = document.createElement(tag); if (cls) el.className = cls; if (text) el.textContent = text; return el; };

  function build() {
    const dialog = make('dialog', 'table-dialog'); dialog.setAttribute('aria-labelledby', 'tableTitle');
    const head = make('header'), title = make('h2', '', 'Table editor'); title.id = 'tableTitle'; const shut = button('close', 'Close', () => close()); head.append(title, shut);
    const bar = make('div', 'table-bar'), group = (...items) => { const el = make('div', 'table-group'); el.append(...items); bar.append(el); return items; };
    ui = { dialog, bar, head };
    [ui.undo, ui.redo] = group(button('undo', 'Undo (Ctrl+Z)', () => travel(-1)), button('redo', 'Redo (Ctrl+Y)', () => travel(1)));
    group(button('row-above', 'Insert row above', () => addRow(S.row)), button('row-below', 'Insert row below (Ctrl+Enter)', () => addRow(S.row + 1)), button('row-delete', 'Delete row', () => removeRow(S.row)));
    group(button('column-left', 'Insert column to the left', () => addColumn(S.column)), button('column-right', 'Insert column to the right', () => addColumn(S.column + 1)), button('column-delete', 'Delete column', () => removeColumn(S.column)));
    ui.aligns = group(...['left', 'center', 'right'].map(side => { const el = button('align-' + side, `Align column ${side === 'center' ? 'centre' : side}`, () => change(() => { S.table.align[S.column] = S.table.align[S.column] === side ? '' : side; })); el.dataset.side = side; return el; }));
    group(button('sort-up', 'Sort by this column, smallest first', () => sort(false)), button('sort-down', 'Sort by this column, largest first', () => sort(true)));
    group(button('bold', 'Bold (Ctrl+B)', () => wrap('**')), button('italic', 'Italic (Ctrl+I)', () => wrap('*')), button('math', 'Formula (Ctrl+M)', formula));
    ui.scroll = make('div', 'table-scroll'); ui.grid = make('table', 'table-grid'); ui.marker = make('div', 'table-marker'); ui.marker.hidden = true;
    ui.moreRows = button('plus', 'Add a row at the bottom', () => addRow(S.table.rows.length)); ui.moreRows.className = 'table-more rows'; ui.moreColumns = button('plus', 'Add a column on the right', () => addColumn(S.table.align.length)); ui.moreColumns.className = 'table-more columns';
    const frame = make('div', 'table-frame'); frame.append(ui.grid, ui.moreColumns, ui.moreRows, ui.marker); ui.scroll.append(frame);
    const foot = make('footer'), label = make('label', 'table-check'); ui.header = make('input'); ui.header.type = 'checkbox'; label.append(ui.header, 'First row is a heading');
    ui.note = make('span', 'table-note'); ui.apply = make('button', 'primary'); ui.apply.type = 'button'; const cancel = make('button', '', 'Cancel'); cancel.type = 'button'; foot.append(label, ui.note, cancel, ui.apply); Object.assign(ui, { foot, label });
    dialog.append(head, bar, ui.scroll, foot); document.body.append(dialog);
    ui.header.addEventListener('change', () => change(() => { S.table.header = ui.header.checked; })); cancel.addEventListener('click', () => close()); ui.apply.addEventListener('click', apply);
    ui.grid.addEventListener('focusin', event => { if (event.target.matches('textarea')) enter(event.target); }); ui.grid.addEventListener('focusout', event => { if (event.target.matches('textarea')) leave(event.target); });
    ui.grid.addEventListener('input', event => { if (event.target.matches('textarea')) { size(event.target); if (S.live) { S.table.rows[S.row][S.column] = event.target.value; tell(); } } }); ui.grid.addEventListener('paste', paste); ui.grid.addEventListener('keydown', cellKey);
    ui.grid.addEventListener('pointerdown', dragStart);
    dialog.addEventListener('keydown', event => { const mod = event.ctrlKey || event.metaKey; if (mod && ['s', 'o', 'p'].includes(event.key.toLowerCase())) event.preventDefault(); });
    dialog.addEventListener('cancel', event => { event.preventDefault(); if (S.drag) dragEnd(true); else close(); });
  }

  /* ---------- Drawing ---------- */
  const at = (row, column) => ui.grid.querySelector(`textarea[data-row="${row}"][data-column="${column}"]`);
  function show(view, text) { if (S.plain || !text) view.textContent = text; else renderCell(view, text); }
  function draw(focus = true) {
    const { rows, align, header } = S.table; S.plain = rows.length * align.length > FORMAT_LIMIT; S.row = Math.min(S.row, rows.length - 1); S.column = Math.min(S.column, align.length - 1);
    const grip = (kind, index, name) => { const el = make('button', 'table-grip ' + kind); el.type = 'button'; el.tabIndex = -1; el.dataset[kind] = index; el.title = `Drag to move this ${kind}`; el.setAttribute('aria-label', `Move ${kind} ${index + 1}`); el.textContent = name; return el; };
    const top = make('tr'); top.append(make('td', 'corner')); align.forEach((_, i) => { const cell = make('td', 'edge'); cell.append(grip('column', i, String.fromCharCode(65 + i % 26))); top.append(cell); });
    const body = rows.map((row, r) => {
      const line = make('tr', header && r === 0 ? 'heading' : ''), edge = make('td', 'edge'); edge.append(grip('row', r, String(r + 1))); line.append(edge);
      row.forEach((text, c) => { const cell = make('td', 'cell'), view = make('div', 'view'), input = make('textarea'); input.value = text; input.rows = 1; input.dataset.row = r; input.dataset.column = c; input.setAttribute('aria-label', `Row ${r + 1}, column ${c + 1}`); if (align[c]) cell.style.textAlign = input.style.textAlign = align[c]; show(view, text); cell.append(view, input); line.append(cell); });
      return line;
    });
    // Removing the focused cell fires its focusout, which must not write old text into the changed table.
    S.drawing = true; ui.grid.replaceChildren(top, ...body); S.drawing = false; ui.header.checked = header; ui.note.textContent = `${rows.length} row${rows.length === 1 ? '' : 's'} × ${align.length} column${align.length === 1 ? '' : 's'}`; tools();
    if (focus) { const cell = at(S.row, S.column); cell?.focus({ preventScroll:true }); cell?.scrollIntoView({ block:'nearest', inline:'nearest' }); }
  }
  function tools() {
    ui.undo.disabled = S.at === 0; ui.redo.disabled = S.at === S.history.length - 1; for (const el of ui.aligns) el.setAttribute('aria-pressed', String(S.table.align[S.column] === el.dataset.side));
    ui.grid.querySelectorAll('.table-grip').forEach(el => el.classList.toggle('current', el.dataset.row === String(S.row) || el.dataset.column === String(S.column)));
  }
  /* While a cell is edited its hidden view mirrors the raw text, which makes the cell grow with it. */
  function size(input) { input.previousSibling.textContent = input.value + '\u200b'; }
  function enter(input) { S.row = Number(input.dataset.row); S.column = Number(input.dataset.column); size(input); tools(); }
  function leave(input) { if (!S || S.drawing || !input.isConnected) return; keep(input); show(input.previousSibling, input.value); }

  /* ---------- Changes and history ---------- */
  const snapshot = () => JSON.stringify(S.table);
  function record() { const now = snapshot(); if (now === S.history[S.at]) return; S.history.splice(S.at + 1); S.history.push(now); S.at++; tell(); }
  function tell() { if (S.live) S.onChange(Tables.serialize(S.table)); }
  function keep(input) { const { row, column } = input.dataset; if (!S.table.rows[row]) return; S.table.rows[row][column] = input.value; record(); tools(); }
  function flush() { const input = document.activeElement; if (input?.matches?.('.table-grid textarea')) keep(input); }
  function change(edit) { flush(); edit(); record(); draw(); }
  function travel(step) { flush(); if (!S.history[S.at + step]) return; S.at += step; S.table = JSON.parse(S.history[S.at]); tell(); draw(); }
  function addRow(index) { change(() => { S.table.rows.splice(index, 0, Array(S.table.align.length).fill('')); S.row = index; }); }
  function addColumn(index) { change(() => { for (const row of S.table.rows) row.splice(index, 0, ''); S.table.align.splice(index, 0, ''); S.column = index; }); }
  function removeRow(index) { change(() => { if (S.table.rows.length > 1) S.table.rows.splice(index, 1); else S.table.rows[0].fill(''); }); }
  function removeColumn(index) { change(() => { if (S.table.align.length > 1) { for (const row of S.table.rows) row.splice(index, 1); S.table.align.splice(index, 1); } else for (const row of S.table.rows) row[0] = ''; }); }
  function move(kind, from, to) {
    if (from === to) return; const shift = list => list.splice(to, 0, ...list.splice(from, 1));
    change(() => { if (kind === 'row') { shift(S.table.rows); S.row = to; } else { S.table.rows.forEach(shift); shift(S.table.align); S.column = to; } });
  }
  function sort(descending) { change(() => { const head = S.table.header ? S.table.rows.slice(0, 1) : []; S.table.rows = [...head, ...Tables.sortRows(S.table.rows.slice(head.length), S.column, descending)]; }); }

  /* ---------- Cells ---------- */
  function edited(input) { size(input); keep(input); input.focus(); }
  function wrap(mark) { const input = at(S.row, S.column); if (!input) return; const { selectionStart:a, selectionEnd:b, value } = input; input.setRangeText(mark + (value.slice(a, b) || 'text') + mark, a, b, 'end'); if (a === b) input.setSelectionRange(a + mark.length, a + mark.length + 4); edited(input); }
  function formula() {
    const row = S.row, column = S.column, input = at(row, column); if (!input) return; flush(); const { selectionStart:a, selectionEnd:b, value } = input, here = root.MathText.find(value).find(f => a >= f.start && a <= f.end);
    root.MathEditor.open({ tex:here ? here.tex : value.slice(a, b).trim(), inline:true, isNew:!here, onApply:({ tex }) => { const cell = at(row, column); cell.focus(); cell.setRangeText(root.MathText.write(tex, false, { previous:here }), here ? here.start : a, here ? here.end : b, 'end'); edited(cell); } });
  }
  function paste(event) {
    const input = event.target; if (!input.matches('textarea')) return; const block = Tables.readClipboard(event.clipboardData.getData('text/plain')); if (!block) return; event.preventDefault(); const { row, column } = S;
    change(() => {
      const wide = Math.max(...block.map(line => line.length)); while (S.table.align.length < column + wide) { S.table.align.push(''); for (const line of S.table.rows) line.push(''); }
      block.forEach((line, r) => { while (S.table.rows.length <= row + r) S.table.rows.push(Array(S.table.align.length).fill('')); line.forEach((text, c) => { S.table.rows[row + r][column + c] = text; }); });
    });
  }
  function cellKey(event) {
    const input = event.target; if (!input.matches('textarea')) return; const { rows, align } = S.table, { row, column } = S, mod = event.ctrlKey || event.metaKey, key = event.key;
    const go = (r, c) => { event.preventDefault(); const cell = at(r, c); if (cell) { cell.focus(); cell.select(); } }, untouched = input.value === rows[row][column];
    if (event.altKey && key.startsWith('Arrow')) { event.preventDefault(); const step = /Up|Left/.test(key) ? -1 : 1, kind = /Up|Down/.test(key) ? 'row' : 'column', from = S[kind], to = from + step; if (to >= 0 && to < (kind === 'row' ? rows : align).length) move(kind, from, to); return; }
    if (mod) {
      const name = key.toLowerCase(), actions = { b:() => wrap('**'), i:() => wrap('*'), m:formula, enter:() => addRow(row + 1) };
      if (actions[name]) { event.preventDefault(); actions[name](); }
      // The browser undoes typing in this cell; once that is used up, undo steps back through the table.
      else if (name === 'z' && (event.shiftKey || untouched)) { event.preventDefault(); travel(event.shiftKey ? 1 : -1); } else if (name === 'y') { event.preventDefault(); travel(1); }
      return;
    }
    if (key === 'Tab') { const next = row * align.length + column + (event.shiftKey ? -1 : 1); if (next < 0) return; if (next >= rows.length * align.length) { event.preventDefault(); S.column = 0; addRow(rows.length); } else go(Math.floor(next / align.length), next % align.length); }
    else if (key === 'Enter' && !event.shiftKey) { if (row === rows.length - 1) { event.preventDefault(); addRow(rows.length); } else go(row + 1, column); }
    else if (key === 'ArrowUp' && !input.value.slice(0, input.selectionStart).includes('\n') && row > 0) go(row - 1, column);
    else if (key === 'ArrowDown' && !input.value.slice(input.selectionEnd).includes('\n') && row < rows.length - 1) go(row + 1, column);
    else if (key === 'ArrowLeft' && input.selectionEnd === 0 && column > 0) go(row, column - 1);
    else if (key === 'ArrowRight' && input.selectionStart === input.value.length && column < align.length - 1) go(row, column + 1);
  }

  /* ---------- Dragging rows and columns ---------- */
  function dragStart(event) {
    const grip = event.target.closest('.table-grip'); if (!grip || event.button) return; event.preventDefault(); flush();
    const kind = grip.dataset.row !== undefined ? 'row' : 'column', from = Number(grip.dataset[kind]); S[kind] = from; at(S.row, S.column).focus({ preventScroll:true });
    S.drag = { kind, from, to:from, start:kind === 'row' ? event.clientY : event.clientX, grip }; grip.setPointerCapture(event.pointerId);
    grip.onpointermove = dragMove; grip.onpointerup = () => dragEnd(false); grip.onpointercancel = () => dragEnd(true);
  }
  function dragMove(event) {
    const d = S.drag; if (!d) return; const place = d.kind === 'row' ? event.clientY : event.clientX; if (!d.moved && Math.abs(place - d.start) < 5) return; d.moved = true;
    const area = ui.scroll.getBoundingClientRect(), low = d.kind === 'row' ? area.top : area.left, high = d.kind === 'row' ? area.bottom : area.right, push = place < low + 28 ? -12 : place > high - 28 ? 12 : 0; if (push) ui.scroll.scrollBy(d.kind === 'row' ? { top:push } : { left:push });
    const edges = [...ui.grid.querySelectorAll(`.table-grip.${d.kind}`)].map(el => el.parentElement.getBoundingClientRect()), before = edges.filter(b => (d.kind === 'row' ? b.top + b.height / 2 : b.left + b.width / 2) < place).length;
    d.to = before > d.from ? before - 1 : before; const frame = ui.grid.getBoundingClientRect(), box = edges[Math.min(before, edges.length - 1)], line = d.kind === 'row' ? (before === edges.length ? box.bottom : box.top) - frame.top : (before === edges.length ? box.right : box.left) - frame.left;
    ui.marker.hidden = d.to === d.from; ui.marker.className = 'table-marker ' + d.kind; Object.assign(ui.marker.style, d.kind === 'row' ? { top:line - 2 + 'px', left:'0', width:frame.width + 'px', height:'' } : { left:line - 2 + 'px', top:'0', height:frame.height + 'px', width:'' });
    ui.grid.classList.add('dragging');
  }
  function dragEnd(cancelled) {
    const d = S.drag; S.drag = null; if (!d) return; d.grip.onpointermove = d.grip.onpointerup = d.grip.onpointercancel = null; ui.marker.hidden = true; ui.grid.classList.remove('dragging'); if (!cancelled && d.moved) move(d.kind, d.from, d.to);
  }

  /* ---------- On the page ---------- */
  function mount({ source, table = Tables.parse(source), stage, tray, cell = null, onChange }) {
    if (!ui) build(); S = { table, onChange, row:cell ? Math.min(cell[0], table.rows.length - 1) : 0, column:cell ? Math.min(cell[1], table.align.length - 1) : 0, history:[JSON.stringify(table)], at:0, drag:null, live:true };
    stage.classList.add('table-stage'); tray.classList.add('table-tray'); stage.append(ui.scroll); tray.append(ui.bar, ui.label, ui.note); draw();
  }
  function unmount() { if (!S?.live) return; flush(); S = null; ui.head.after(ui.bar, ui.scroll); ui.foot.prepend(ui.label, ui.note); ui.grid.replaceChildren(); }

  /* ---------- Opening and closing ---------- */
  /* onApply receives the finished Markdown table. Leave out source to start a new one. */
  function open({ source, onApply }) {
    if (!ui) build(); const table = source ? Tables.parse(source) : { header:true, align:['', '', ''], rows:Array.from({ length:3 }, () => ['', '', '']) };
    S = { table, onApply, row:0, column:0, history:[JSON.stringify(table)], at:0, drag:null, isNew:!source }; ui.apply.textContent = source ? 'Update table' : 'Insert table'; ui.dialog.showModal(); ui.scroll.scrollTo(0, 0); draw();
  }
  async function close() {
    flush(); if (snapshot() !== S.history[0] && !await root.Ask.confirm('Discard changes to this table?', 'They have not been added to the document.', 'Discard', true)) { at(S.row, S.column)?.focus(); return; } finish();
  }
  function finish() { const { onApply } = S; S = null; ui.dialog.close(); ui.grid.replaceChildren(); return onApply; }
  function apply() { flush(); const text = Tables.serialize(S.table), unchanged = !S.isNew && snapshot() === S.history[0], onApply = finish(); if (!unchanged) onApply(text); }
  root.TableEditor = Object.freeze({ open, mount, unmount, configure:options => { renderCell = options.renderCell; }, get isOpen() { return !!S && !S.live; } });
})(globalThis);
