/* Structure editor: draw molecules by dragging atoms, groups, rings and bonds. The drawing is saved as chemfig code, which
   stays visible and editable beside it. While something is dragged, the canvas shows the molecule as it would become.
   open() fills the window. mount() puts the canvas on the page and the parts in the tray, and writes every change at once. */
(function (root) {
  'use strict';
  const Chem = root.Chemfig, { Molecule, read, step, distance, angleTo, LENGTH:L } = root.StructureModel, T = String.raw;
  const atom = (text, name) => ({ kind:'atom', text, name, show:text }), group = (text, name) => ({ kind:'group', text, name, show:`-[,.6]${text}` }), ring = (n, name, show, options = {}) => ({ kind:'ring', n, name, show, options }), bond = (type, name) => ({ kind:'bond', type, name, show:`${type}[:20,.9]` }), mark = (name, show, prefer, value) => ({ kind:'mark', name, show, prefer, value });
  const PALETTE = [
    ['Atoms', [atom('C', 'Carbon'), atom('H', 'Hydrogen'), atom('O', 'Oxygen'), atom('N', 'Nitrogen'), atom('S', 'Sulfur'), atom('P', 'Phosphorus'), atom('F', 'Fluorine'), atom('Cl', 'Chlorine'), atom('Br', 'Bromine'), atom('I', 'Iodine')]],
    ['Groups', [group('OH', 'Hydroxyl'), group('CH_3', 'Methyl'), group('NH_2', 'Amino'), group('COOH', 'Carboxyl'), group('CHO', 'Aldehyde'), group('NO_2', 'Nitro'), group('CN', 'Nitrile'), group('R', 'Any group, R')]],
    ['Rings', [ring(6, 'Benzene', '*6(-=-=-=)', { alternate:true }), ring(6, 'Benzene with a circle', '**6(------)', { circle:true }), ring(6, 'Cyclohexane', '*6(------)'), ring(5, 'Cyclopentane', '*5(-----)'), ring(5, 'Cyclopentadiene', '*5(-=-=-)', { alternate:true }), ring(4, 'Cyclobutane', '*4(----)'), ring(3, 'Cyclopropane', '*3(---)'), ring(7, 'Cycloheptane', '*7(-------)')]],
    ['Bonds', [bond('-', 'Single bond'), bond('=', 'Double bond'), bond('~', 'Triple bond'), bond('<', 'Wedge, towards you'), bond('<:', 'Hashed, away from you')]],
    ['Electrons and charge', [mark('Lone pair', T`\charge{90=\:}{X}`, [90, 270, 0, 180], { kind:'pair' }), mark('Single electron', T`\charge{90=\.}{X}`, [90, 270, 0, 180], { kind:'dot' }), mark('Positive charge', T`\charge{45=+}{X}`, [45, 135, 315, 225], { text:'+' }), mark('Negative charge', T`\charge{45=-}{X}`, [45, 135, 315, 225], { text:'-' })]]
  ];
  const TYPES = [['-', 'Single'], ['=', 'Double'], ['~', 'Triple'], ['<', 'Wedge'], ['<:', 'Hashed'], ['<|', 'Hollow wedge']], CYCLE = { '-':'=', '=':'~', '~':'-' }, KEYS = { c:'C', h:'H', n:'N', o:'O', s:'S', p:'P', f:'F', i:'I', b:'Br', l:'Cl' };
  let ui = null, S = null, toastTimer = null;

  function h(tag, props = {}, ...children) {
    const el = document.createElement(tag); for (const [key, value] of Object.entries(props)) { if (value === undefined || value === null || value === false) continue; if (key.startsWith('on')) el.addEventListener(key.slice(2), value); else if (key === 'class') el.className = value; else if (key === 'html') el.innerHTML = value; else if (key in el) el[key] = value; else el.setAttribute(key, value); }
    el.append(...children.flat(Infinity).filter(child => child !== null && child !== undefined && child !== false)); return el;
  }
  const iconButton = (icon, label, onclick, props = {}) => h('button', { type:'button', title:label, 'aria-label':label, onclick, ...props }, root.Icons.create(icon, 17));
  const textButton = (label, onclick, props = {}) => h('button', { type:'button', onclick, ...props }, label);
  const picture = code => Chem.render(`\\chemfig{${code}}`).svg;

  function build() {
    const el = {}; el.undo = iconButton('undo', 'Undo (Ctrl+Z)', () => travel(-1)); el.redo = iconButton('redo', 'Redo (Ctrl+Y)', () => travel(1)); el.zoom = h('span', { class:'studio-zoom' }); el.apply = h('button', { type:'button', class:'primary', onclick:apply }, root.Icons.create('check', 15), '');
    el.clusters = [h('div', { class:'studio-cluster' }, el.undo, el.redo),
      h('div', { class:'studio-cluster' }, iconButton('rotate-left', 'Turn left', () => turn(30)), iconButton('rotate-right', 'Turn right', () => turn(-30)), iconButton('flip-across', 'Flip left to right', () => flip(true)), iconButton('flip-down', 'Flip top to bottom', () => flip(false))),
      h('div', { class:'studio-cluster' }, iconButton('minus', 'Zoom out', () => zoomBy(1 / 1.25)), el.zoom, iconButton('plus', 'Zoom in', () => zoomBy(1.25)), iconButton('fit', 'Fit to window', () => { S.auto = true; fit(); }))];
    el.title = h('h2', { class:'studio-title', id:'structureTitle' }, root.Icons.create('molecule', 19), 'Structure editor');
    const bar = h('header', { class:'studio-bar' }, el.title, el.clusters, h('span', { class:'studio-spacer' }), el.toCode = textButton('Edit as code', () => leaveForCode()), el.cancel = textButton('Cancel', () => close()), el.apply);
    el.palette = h('aside', { class:'studio-palette structure-palette', 'aria-label':'Parts' }, PALETTE.map(([name, items]) => [h('h3', {}, name), h('div', { class:'structure-parts' }, items.map(part))]));
    el.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); el.svg.setAttribute('class', 'structure-svg'); el.toast = h('div', { class:'studio-toast', role:'status', hidden:true });
    el.canvas = h('div', { class:'studio-canvas structure-canvas', tabIndex:0, role:'application', 'aria-label':'Molecule canvas. Arrow keys move between atoms, letters change an atom, Tab adds one, Delete removes it.' }, el.svg, el.toast);
    el.inspector = h('section', { class:'studio-inspector', 'aria-label':'Selected part' }); el.facts = h('div', { class:'structure-facts', 'aria-live':'polite' }); el.code = h('textarea', { spellcheck:false, 'aria-label':'chemfig code', oninput:codeTyped }); el.problem = h('output'); el.ghost = h('div', { class:'studio-ghost', hidden:true });
    el.side = h('div', { class:'studio-side' }, el.inspector, h('section', { class:'studio-code' }, el.facts, h('h3', {}, 'chemfig code'), h('button', { type:'button', class:'studio-codes', 'aria-expanded':'false', onclick:event => { const open = event.currentTarget.parentElement.classList.toggle('open'); event.currentTarget.textContent = open ? 'Hide code' : 'Show code'; event.currentTarget.setAttribute('aria-expanded', String(open)); } }, 'Show code'), el.code, el.problem)); el.body = h('div', { class:'studio-body' }, el.palette, el.canvas, el.side);
    el.dialog = h('dialog', { class:'studio structure', 'aria-labelledby':'structureTitle' }, bar, el.body, el.ghost); document.body.append(el.dialog);
    el.tools = h('div', { class:'studio-tools' }); el.stageBox = h('div', { class:'studio structure embedded stage' }); el.trayBox = h('div', { class:'studio structure embedded' }, el.tools); for (const box of [el.stageBox, el.trayBox]) box.addEventListener('keydown', keyDown);
    el.canvas.addEventListener('pointerdown', down); el.canvas.addEventListener('pointermove', event => S?.drag ? dragMove(event) : hoverMove(event)); el.canvas.addEventListener('pointerup', dragEnd); el.canvas.addEventListener('pointercancel', dragCancel); el.canvas.addEventListener('pointerleave', () => { if (S && !S.drag) { S.hover = null; draw(); } });
    el.canvas.addEventListener('dblclick', event => { const hit = hitTest(toWorld(event)); if (hit?.atom) { select([hit.atom]); editLabel(hit.atom); } else if (hit?.bond) cycleBond(hit.bond); });
    el.canvas.addEventListener('wheel', event => { if (S.embedded && !event.ctrlKey) return; event.preventDefault(); zoomBy(Math.exp(-event.deltaY * .0014), event); }, { passive:false });
    el.dialog.addEventListener('keydown', keyDown); el.dialog.addEventListener('cancel', event => { event.preventDefault(); if (S.drag) dragCancel(); else if (S.selected.length) select([]); else if (S.live) collapse(); else close(); });
    new ResizeObserver(() => { if (S) { if (S.auto) fit(); else draw(); } }).observe(el.canvas); return el;
  }
  function part(item) {
    const el = h('button', { type:'button', class:`structure-part ${item.kind}`, title:`${item.name}: drag it, or click to add`, 'aria-label':item.name, html:picture(item.show) });
    el.addEventListener('pointerdown', event => { if (event.button) return; S.drag = { kind:'part', item, start:{ x:event.clientX, y:event.clientY } }; el.setPointerCapture(event.pointerId); }); el.addEventListener('pointermove', event => { if (S?.drag?.item === item) dragMove(event); }); el.addEventListener('pointerup', dragEnd); el.addEventListener('pointercancel', dragCancel);
    el.addEventListener('click', event => { if (event.detail === 0) quickAdd(item); }); return el;
  }

  /* ---------- Opening and closing ---------- */
  /* Finds the drawing inside a command. Returns null when it can only be edited as code. */
  function locate(tex) {
    const m = /^\s*(\\chemname\s*\{\s*)?\\chemfig\*?\s*(?=\{)/.exec(tex); if (!m) return null; try { const body = Chem.group(tex, m[0].length), after = tex.slice(body.end - 1); if (m[1] ? !/^\}\s*\}\s*\{[\s\S]*\}\s*$/.test(after) : after.trim() !== '}') return null; read(body.body); return { before:tex.slice(0, m[0].length + 1), code:body.body, after }; } catch (_) { return null; }
  }
  /* onApply receives the finished command and whether it goes on its own line; onCode is offered as a way to the code editor. */
  function open({ tex = '', display = true, isNew = !tex, choosePlace = true, onApply, onCode = null }) {
    const place = tex ? locate(tex) : { before:'\\chemfig{', code:'', after:'}' }; if (!place) return false; ui ??= build();
    const m = place.code.trim() ? read(place.code) : new Molecule(); S = { m, place, original:place.code, onApply, onCode, history:[m.copy()], at:0, selected:[], hover:null, drag:null, preview:null, pan:{ x:0, y:0 }, zoom:1.6, auto:true, display };
    ui.cancel.hidden = false; ui.apply.lastChild.textContent = isNew ? 'Insert structure' : 'Update structure'; ui.toCode.hidden = !onCode; ui.problem.textContent = ''; ui.code.value = place.code; ui.placeToggle = null; S.choosePlace = choosePlace; ui.dialog.showModal(); fit(); refresh(false); ui.canvas.focus(); return true;
  }
  /* ---------- On the page ---------- */
  /* onChange receives the whole command, or "" while nothing is drawn. Returns false when this can only be edited as code. */
  function mount({ tex = '', stage, tray, onChange, onDone }) {
    const place = tex ? locate(tex) : { before:'\\chemfig{', code:'', after:'}' }; if (!place) return false; ui ??= build(); const m = place.code.trim() ? read(place.code) : new Molecule();
    S = { m, place, original:place.code, onChange, onDone, live:true, history:[m.copy()], at:0, selected:[], hover:null, drag:null, preview:null, pan:{ x:0, y:0 }, zoom:1.6, auto:true, choosePlace:false };
    ui.problem.textContent = ''; ui.code.value = place.code; stage.append(ui.stageBox); tray.append(ui.trayBox); embed(); fit(); refresh(false); ui.canvas.focus({ preventScroll:true }); return true;
  }
  function embed() { S.embedded = true; ui.stageBox.append(ui.canvas); ui.tools.append(...ui.clusters); ui.trayBox.append(ui.palette, ui.side); document.body.append(ui.ghost); }
  function gather() { ui.title.after(...ui.clusters); ui.body.append(ui.palette, ui.canvas, ui.side); ui.dialog.append(ui.ghost); }
  /* Fills the window with the same drawing, then puts it back on the page. */
  function expand() { if (!S?.embedded) return; S.embedded = false; gather(); ui.cancel.hidden = ui.toCode.hidden = true; ui.apply.lastChild.textContent = 'Back to the page'; ui.apply.disabled = false; ui.dialog.showModal(); S.auto = true; fit(); ui.canvas.focus(); }
  function collapse() { flushCode(); ui.dialog.close(); embed(); S.auto = true; fit(); ui.canvas.focus({ preventScroll:true }); }
  function unmount() { if (!S?.live) return; flushCode(); clearTimeout(S.typing); if (!S.embedded) ui.dialog.close(); ui.canvas.querySelector('.studio-inline')?.blur(); S = null; ui.ghost.hidden = true; gather(); ui.stageBox.remove(); ui.trayBox.remove(); }
  function tell() { if (S.live) S.onChange(S.m.atoms.length ? command() : ''); }
  const command = () => S.place.before + (S.at === 0 && !S.touched ? S.original : S.m.toChemfig()) + S.place.after;
  async function close(force = false) { if (!S) return true; if (!force && S.at > 0 && !await root.Ask.confirm('Discard this structure?', 'Your drawing has not been added to the document.', 'Discard', true)) return false; clearTimeout(S.typing); ui.ghost.hidden = true; S = null; ui.dialog.close(); return true; }
  async function apply() { if (S?.live) { if (S.embedded) S.onDone(); else collapse(); return; } flushCode(); if (!S || !S.m.atoms.length) return; if (S.broken) { toast('Fix the code before adding the structure.'); ui.code.focus(); return; } const { onApply, display } = S, tex = command(); await close(true); onApply({ tex, display }); }
  async function leaveForCode() { flushCode(); const { onCode, display } = S, tex = S.m.atoms.length ? command() : ''; await close(true); onCode({ tex, display }); }

  /* ---------- Changes ---------- */
  function change(edit) { flushCode(); const m = S.m.copy(), picked = edit(m); commit(m, picked); }
  function commit(m, picked) { S.m = m; S.touched = true; S.history.splice(S.at + 1); S.history.push(m.copy()); S.at++; S.selected = (picked || S.selected).filter(id => m.atom(id) || m.bond(id)); S.hover = null; refresh(); if (S.auto) fit(); else draw(); tell(); }
  function travel(by) { flushCode(); if (!S.history[S.at + by]) return; S.at += by; S.m = S.history[S.at].copy(); S.selected = S.selected.filter(id => S.m.atom(id) || S.m.bond(id)); S.hover = null; refresh(); if (S.auto) fit(); else draw(); tell(); }
  function codeTyped() { clearTimeout(S.typing); S.typed = true; S.typing = setTimeout(flushCode, 350); }
  function flushCode() {
    if (!S?.typed) return; clearTimeout(S.typing); S.typed = false; const code = ui.code.value.trim().replace(/^\\chemfig\s*\{([\s\S]*)\}$/, '$1');
    try { const m = code ? read(code) : new Molecule(); S.broken = false; ui.problem.textContent = ''; S.m = m; S.touched = true; S.history.splice(S.at + 1); S.history.push(m.copy()); S.at++; S.selected = []; refresh(false); if (S.auto) fit(); else draw(); tell(); } catch (error) { S.broken = true; ui.problem.textContent = error.message; }
  }
  const chosenAtoms = () => { const ids = new Set(S.selected.filter(id => S.m.atom(id))); for (const id of S.selected) { const b = S.m.bond(id); if (b) { ids.add(b.a); ids.add(b.b); } } return [...ids]; }, affected = () => { const ids = chosenAtoms(); return ids.length > 1 ? ids : S.m.atoms.map(a => a.id); };
  function turn(angle) { if (S.m.atoms.length > 1) change(m => { m.turn(affected(), angle); }); }
  function flip(across) { if (S.m.atoms.length > 1) change(m => { m.flip(affected(), across); }); }
  function removeSelected() { if (S.selected.length) change(m => { const near = S.selected.length === 1 && m.atom(S.selected[0]) ? m.bondsOf(S.selected[0]).map(b => m.other(b, S.selected[0]).id) : []; m.remove(S.selected); return near.slice(0, 1); }); }
  function cycleBond(id) { change(m => { const b = m.bond(id); b.type = CYCLE[b.type] || '-'; dropCircle(m, b); return [id]; }); }
  /* A ring drawn with a circle has no double bonds of its own. */
  function dropCircle(m, b) { if (b.type !== '-') m.circles = m.circles.filter(ids => !(ids.includes(b.a) && ids.includes(b.b))); }
  /* "CH3" and "NH4+" may be typed without chemfig's underscores. */
  function tidyLabel(text) {
    let label = text.trim(); if (!label) return ''; if (!/[_^\\{]/.test(label)) label = label.replace(/([A-Za-z)\]])(\d+)/g, (_, a, n) => a + '_' + (n.length > 1 ? `{${n}}` : n)).replace(/(\d*[+-])$/, '^{$1}'); if (/[-=~<>()?!*|\s]/.test(label.replace(/\{[^{}]*\}/g, ''))) label = `{${label}}`;
    Chem.render(`\\chemfig{${label}}`); return label;
  }

  /* ---------- What a part does where it lands ---------- */
  const said = (m, id) => { const a = m.atom(id); return a.text ? a.text.replace(/[{}_\\]/g, '') : 'this corner'; }, loose = (m, id) => !m.atom(id).text && m.bondsOf(id).length === 1;
  function describe(item, hit) {
    const m = S.m; if (!hit) return item.kind === 'mark' ? { hint:`Drop it on an atom`, bad:true } : { hint:`Add ${item.name.toLowerCase()}` }; if (hit.bond) return item.kind === 'bond' ? { hint:`Make this a ${item.name.toLowerCase()}` } : item.kind === 'ring' ? { hint:`Join ${item.name.toLowerCase()} along this bond` } : { hint:'Drop it on an atom or on empty space', bad:true };
    const name = said(m, hit.atom), ends = loose(m, hit.atom); return { hint:item.kind === 'atom' ? `Change ${name} to ${item.text}` : item.kind === 'group' ? (ends ? `Make this end ${item.text.replace(/_/g, '')}` : `Attach ${item.text.replace(/_/g, '')} to ${name}`) : item.kind === 'ring' ? (ends || !m.bondsOf(hit.atom).length ? `Start ${item.name.toLowerCase()} here` : `Attach ${item.name.toLowerCase()} to ${name}`) : item.kind === 'bond' ? `Add a ${item.name.toLowerCase()} to ${name}` : `Add ${item.name.toLowerCase()} to ${name}` };
  }
  /* Applies a part to a molecule and returns what should be selected afterwards. */
  function place(m, item, hit, p) {
    if (hit?.bond) { if (item.kind === 'bond') { const b = m.bond(hit.bond); b.type = item.type; dropCircle(m, b); return [b.id]; } if (item.kind === 'ring') { const old = new Set(m.atoms.map(a => a.id)); m.fuseRing(hit.bond, item.n, item.options); return m.atoms.filter(a => !old.has(a.id)).slice(0, 1).map(a => a.id); } return []; }
    if (hit?.atom) {
      const at = m.atom(hit.atom), ends = loose(m, hit.atom);
      if (item.kind === 'atom') { at.text = item.text; return [at.id]; } if (item.kind === 'group') { if (ends) { at.text = item.text; return [at.id]; } return [m.grow(at.id, '-', item.text).id]; } if (item.kind === 'bond') return [m.grow(at.id, item.type).id]; if (item.kind === 'mark') { at.marks.push({ angle:m.freeMarkAngle(at.id, item.prefer), ...item.value }); return [at.id]; }
      if (ends) { const from = m.other(m.bondsOf(at.id)[0], at.id); return m.ringFrom(at.id, angleTo(from, at) - 90 + 180 / item.n, item.n, item.options).slice(1, 2); } if (!m.bondsOf(at.id).length) return m.ringFrom(at.id, -90 + 360 / item.n, item.n, item.options).slice(1, 2); return m.attachRing(at.id, item.n, item.options).slice(1, 2);
    }
    if (item.kind === 'ring') return m.addRing(p.x, p.y, item.n, item.options).slice(0, 1); if (item.kind === 'bond') { const a = m.addAtom(p.x - L * .43, p.y + L * .25); return [m.grow(a.id, item.type, '', 30).id]; } return [m.addAtom(p.x, p.y, item.text).id];
  }
  function quickAdd(item) {
    const id = S.selected.length === 1 ? S.selected[0] : null, hit = id ? S.m.atom(id) ? { atom:id } : { bond:id } : null, plan = describe(item, hit);
    if (!hit && S.m.atoms.length && item.kind !== 'mark') { const box = bounds(S.m); change(m => place(m, item, null, { x:box.r + L * 1.4, y:(box.t + box.b) / 2 })); return; } if (plan.bad) { toast(item.kind === 'mark' ? 'Select an atom first, or drag this onto one.' : 'Select an atom first.'); return; } change(m => place(m, item, hit, { x:0, y:0 }));
  }

  /* ---------- View ---------- */
  const toWorld = event => { const r = ui.canvas.getBoundingClientRect(); return { x:(event.clientX - r.left - S.pan.x) / S.zoom, y:(event.clientY - r.top - S.pan.y) / S.zoom }; };
  function bounds(m) { if (!m.atoms.length) return { l:-60, r:60, t:-40, b:40 }; return Chem.draw(m.shape()).box; }
  function fit() { const w = ui.canvas.clientWidth, height = ui.canvas.clientHeight, b = bounds(S.m), pad = S.embedded ? 34 : 90; if (!w) return; S.zoom = Math.min(S.embedded ? 1.7 : 2.2, Math.max(.3, Math.min((w - pad * 2) / Math.max(b.r - b.l, 1), (height - pad * 2) / Math.max(b.b - b.t, 1)))); S.pan = { x:w / 2 - (b.l + b.r) / 2 * S.zoom, y:height / 2 - (b.t + b.b) / 2 * S.zoom }; draw(); }
  function zoomBy(factor, event) { const r = ui.canvas.getBoundingClientRect(), cx = event ? event.clientX - r.left : r.width / 2, cy = event ? event.clientY - r.top : r.height / 2, next = Math.min(5, Math.max(.3, S.zoom * factor)), k = next / S.zoom; S.auto = false; S.pan = { x:cx - (cx - S.pan.x) * k, y:cy - (cy - S.pan.y) * k }; S.zoom = next; draw(); }
  function hitTest(p, skip = null) {
    let best = null, near = 13; for (const a of S.m.atoms) { if (skip?.includes(a.id)) continue; const d = distance(a, p); if (d < near) { near = d; best = { atom:a.id }; } } if (best) return best;
    const shape = S.m.shape(); for (const [id, { group }] of shape.placed) if (!skip?.includes(id)) for (const g of group) { const e = Chem.extent(g); if (!g.empty && Math.abs(p.x - g.x) < e.x + 2 && p.y > g.y - e.up - 2 && p.y < g.y + e.down + 2) return { atom:id }; }
    near = 8; for (const { bond:b, from, to } of shape.bonds) { if (skip?.includes(b.a) || skip?.includes(b.b)) continue; const dx = to.x - from.x, dy = to.y - from.y, t = Math.max(0, Math.min(1, ((p.x - from.x) * dx + (p.y - from.y) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(p.x - from.x - dx * t, p.y - from.y - dy * t); if (d < near) { near = d; best = { bond:b.id }; } } return best;
  }
  function draw() {
    if (!S) return; const m = S.preview?.m || S.m, shape = m.shape(), { markup } = m.atoms.length ? Chem.draw(shape) : { markup:'' }, over = [], z = 1 / S.zoom, d = S.drag, busy = d?.moved;
    const ringAt = (id, cls) => { const g = shape.placed.get(id); if (!g) return; const first = g.group[0], last = g.group.at(-1), middle = (first.x + last.x) / 2, half = Math.max(12, (last.x + last.line.width / 2 - first.x + first.line.width / 2) / 2 + 5), l = middle - half, r = middle + half, y = first.y; over.push(`<rect class="${cls}" x="${l}" y="${y - 12}" width="${r - l}" height="24" rx="12"/>`); }, lineAt = (id, cls) => { const b = shape.bonds.find(x => x.bond.id === id); if (b) over.push(`<line class="${cls} wide" x1="${b.from.x}" y1="${b.from.y}" x2="${b.to.x}" y2="${b.to.y}"/>`); }, show = (id, cls) => m.atom(id) ? ringAt(id, cls) : lineAt(id, cls);
    for (const a of m.overfull()) ringAt(a.id, 'warn'); if (!busy && S.hover) show(S.hover.atom || S.hover.bond, 'hover'); for (const id of S.preview?.picked || S.selected) show(id, S.preview ? 'target' : 'selected');
    if (d?.kind === 'marquee' && d.moved) over.push(`<rect class="marquee" x="${Math.min(d.from.x, d.point.x)}" y="${Math.min(d.from.y, d.point.y)}" width="${Math.abs(d.from.x - d.point.x)}" height="${Math.abs(d.from.y - d.point.y)}"/>`);
    const grip = !busy && (S.hover?.atom || (S.selected.length === 1 && m.atom(S.selected[0]) && S.selected[0])); if (grip && m.order(grip) < 6) { const p = handleAt(grip); over.push(`<g class="handle" data-atom="${grip}" transform="translate(${p.x} ${p.y}) scale(${z})"><title>Drag to draw a bond, or click to add one</title><circle class="reach" r="15"/><circle r="9"/><path d="M-4 0h8M0-4v8"/></g>`); }
    ui.svg.innerHTML = `<g transform="translate(${S.pan.x} ${S.pan.y}) scale(${S.zoom})" font-family="Arial, Helvetica, sans-serif" fill="currentColor"><g class="under">${over.filter(x => /class="(hover|selected|target|warn)/.test(x)).join('')}</g>${markup}<g class="over">${over.filter(x => !/class="(hover|selected|target|warn)/.test(x)).join('')}</g></g>`; ui.zoom.textContent = Math.round(S.zoom / 1.6 * 100) + '%'; ui.canvas.classList.toggle('empty', !m.atoms.length);
  }
  function handleAt(id) { const a = S.m.atom(id), angle = S.m.freeAngle(id), { group } = S.m.shape().placed.get(id), wide = a.text && Math.abs(Math.cos(angle * Math.PI / 180)) > .7 ? Math.max(...group.map(g => Math.abs(g.x - a.x) + g.line.width / 2)) - 6 : 0; return step(a, angle, 23 + Math.max(0, wide)); }

  /* ---------- Pointer ---------- */
  function hoverMove(event) { if (!S) return; const hit = hitTest(toWorld(event)), handle = event.target.closest?.('[data-atom]'), next = handle ? { atom:Number(handle.dataset.atom) } : hit || (S.hover?.atom && distance(S.m.atom(S.hover.atom) || { x:1e6, y:0 }, toWorld(event)) < 36 ? S.hover : null); if (next?.atom !== S.hover?.atom || next?.bond !== S.hover?.bond) { S.hover = next; draw(); } }
  function down(event) {
    if (event.target.closest?.('.studio-inline')) return; if (document.activeElement !== ui.canvas) { document.activeElement?.blur?.(); ui.canvas.focus({ preventScroll:true }); } flushCode();
    const p = toWorld(event), start = { x:event.clientX, y:event.clientY }, handle = event.target.closest?.('[data-atom]'), hit = hitTest(p), id = hit?.atom || hit?.bond;
    if (event.button === 1 || event.button === 2) S.drag = { kind:'pan', start, pan:{ ...S.pan } }; else if (event.button) return; else if (handle) S.drag = { kind:'link', from:Number(handle.dataset.atom), start };
    else if (id) { if (event.shiftKey) select(S.selected.includes(id) ? S.selected.filter(x => x !== id) : [...S.selected, id]); else if (!S.selected.includes(id)) select([id]); S.drag = { kind:'move', start, from:p }; }
    else S.drag = { kind:'marquee', start, from:p, point:p, keep:event.shiftKey ? S.selected : [] };
    event.preventDefault(); ui.canvas.setPointerCapture(event.pointerId);
  }
  function dragMove(event) {
    const d = S.drag; if (!d) return; if (!d.moved && Math.hypot(event.clientX - d.start.x, event.clientY - d.start.y) < 5) return; d.moved = true; const p = d.point = toWorld(event); let hint = '', bad = false; S.preview = null;
    if (d.kind === 'pan') { S.auto = false; S.pan = { x:d.pan.x + event.clientX - d.start.x, y:d.pan.y + event.clientY - d.start.y }; draw(); return; }
    if (d.kind === 'marquee') { const inside = a => a.x > Math.min(d.from.x, p.x) && a.x < Math.max(d.from.x, p.x) && a.y > Math.min(d.from.y, p.y) && a.y < Math.max(d.from.y, p.y); S.selected = [...new Set([...d.keep, ...S.m.atoms.filter(inside).map(a => a.id)])]; draw(); return; }
    if (d.kind === 'part') { const r = ui.canvas.getBoundingClientRect(), over = event.clientX > r.left && event.clientX < r.right && event.clientY > r.top && event.clientY < r.bottom; hint = d.item.name; if (over) { const hit = hitTest(p), plan = describe(d.item, hit); ({ hint } = plan); bad = !!plan.bad; if (!bad) { const m = S.m.copy(), picked = place(m, d.item, hit, p); S.preview = { m, picked }; } } }
    else if (d.kind === 'link') {
      const hit = hitTest(p, [d.from]), m = S.m.copy(), a = m.atom(d.from); if (hit?.atom) { const old = m.between(d.from, hit.atom), made = old || m.addBond(d.from, hit.atom); if (old) { old.type = CYCLE[old.type] || '='; dropCircle(m, old); } hint = old ? 'Add another bond' : `Join to ${said(m, hit.atom)}`; S.preview = { m, picked:[made.id] }; }
      else { const free = event.altKey, angle = free ? angleTo(a, p) : Math.round(angleTo(a, p) / 15) * 15, made = step(a, angle, free ? distance(a, p) : L), atom_ = m.addAtom(made.x, made.y); m.addBond(d.from, atom_.id); hint = 'Release to add a bond'; S.preview = { m, picked:[atom_.id] }; }
    } else if (d.kind === 'move') {
      const ids = chosenAtoms(), m = S.m.copy(); let dx = p.x - d.from.x, dy = p.y - d.from.y; if (ids.length === 1 && !event.altKey) { const a = S.m.atom(ids[0]), [b] = S.m.bondsOf(a.id), at = { x:a.x + dx, y:a.y + dy }; if (b && !hitTest(at, ids)?.atom) { const c = S.m.other(b, a.id), length = distance(c, at), snapped = step(c, Math.round(angleTo(c, at) / 15) * 15, Math.abs(length - L) < 9 ? L : length); if (distance(snapped, at) < 9) { dx = snapped.x - a.x; dy = snapped.y - a.y; } } }
      for (const id of ids) { const a = m.atom(id); a.x += dx; a.y += dy; } const lands = ids.map(id => [id, hitTest(m.atom(id), ids)?.atom]).find(([, on]) => on); if (lands) { const a = m.atom(lands[0]), b = m.atom(lands[1]), sx = b.x - a.x, sy = b.y - a.y; for (const id of ids) { m.atom(id).x += sx; m.atom(id).y += sy; } m.merge(); hint = `Join onto ${said(S.m, lands[1])}`; } S.preview = { m, picked:S.selected.filter(id => m.atom(id) || m.bond(id)) };
    }
    ui.ghost.hidden = !hint; ui.ghost.className = 'studio-ghost' + (bad ? ' bad' : S.preview ? ' good' : ''); ui.ghost.textContent = hint; ui.ghost.style.transform = `translate(${Math.min(event.clientX + 16, innerWidth - 290)}px, ${Math.min(event.clientY + 20, innerHeight - 50)}px)`; draw();
  }
  function dragCancel() { if (!S) return; S.drag = null; S.preview = null; ui.ghost.hidden = true; draw(); }
  function dragEnd(event) {
    const d = S?.drag; if (!d) return; if (d.moved) dragMove(event); const { preview } = S; S.drag = null; S.preview = null; ui.ghost.hidden = true; if (d.kind === 'part') ui.canvas.focus({ preventScroll:true }); // so letters and Delete act on what was just added
    if (!d.moved) { if (d.kind === 'part') quickAdd(d.item); else if (d.kind === 'link') change(m => [m.grow(d.from).id]); else if (d.kind === 'marquee') select(d.keep); else draw(); return; } if (d.kind === 'marquee') { select(S.selected); return; } if (preview) commit(preview.m, preview.picked); else draw();
  }

  /* ---------- Keyboard and labels ---------- */
  function keyDown(event) {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName), mod = event.ctrlKey || event.metaKey, key = event.key.toLowerCase(), one = S.selected.length === 1 ? S.selected[0] : null, a = one && S.m.atom(one), b = one && S.m.bond(one);
    if (mod && key === 'enter') { event.preventDefault(); apply(); return; } if (mod && ['s', 'o', 'p'].includes(key)) { event.preventDefault(); return; } if (typing) return; if (S.embedded && key === 'escape' && (S.drag || S.selected.length)) { event.preventDefault(); event.stopPropagation(); if (S.drag) dragCancel(); else select([]); return; }
    if (mod && key === 'z') { event.preventDefault(); travel(event.shiftKey ? 1 : -1); return; } if (mod && key === 'y') { event.preventDefault(); travel(1); return; } if (event.target !== ui.canvas) return; if (mod && key === 'a') { event.preventDefault(); select(S.m.atoms.map(x => x.id)); return; } if (mod) return;
    if (key === 'delete' || key === 'backspace') { event.preventDefault(); removeSelected(); } else if (key.startsWith('arrow')) { event.preventDefault(); walk(key.slice(5)); } else if (b && '123'.includes(key)) change(m => { const x = m.bond(one); x.type = '-=~'[key - 1]; dropCircle(m, x); });
    else if (a) { if (key === 'tab') { event.preventDefault(); change(m => [m.grow(one).id]); } else if (key === 'enter' || key === 'f2') { event.preventDefault(); editLabel(one); } else if (key === '+' || key === '-') { event.preventDefault(); setCharge(one, charge(a) + (key === '+' ? 1 : -1)); } else if (KEYS[key]) { event.preventDefault(); change(m => { m.atom(one).text = KEYS[key]; }); } }
  }
  function walk(direction) {
    const from = S.selected.length ? S.m.atom(S.selected[0]) || S.m.atom(S.m.bond(S.selected[0]).a) : null; if (!from) { if (S.m.atoms[0]) select([S.m.atoms[0].id]); return; } const axis = /left|right/.test(direction) ? 'x' : 'y', cross = axis === 'x' ? 'y' : 'x', sign = /right|down/.test(direction) ? 1 : -1;
    const next = S.m.atoms.map(x => ({ x, along:(x[axis] - from[axis]) * sign, off:Math.abs(x[cross] - from[cross]) })).filter(o => o.along > 3).sort((p, q) => p.along + p.off * 2 - q.along - q.off * 2)[0]; if (next) select([next.x.id]);
  }
  function setLabel(id, text) { let label; try { label = tidyLabel(text); } catch (error) { toast(error.message); return; } if (label !== S.m.atom(id)?.text) change(m => { m.atom(id).text = label; }); }
  function editLabel(id) {
    const a = S.m.atom(id); if (!a) return; ui.canvas.querySelector('.studio-inline')?.remove(); let done = false; const field = h('input', { type:'text', class:'studio-inline structure-inline', value:a.text.replace(/_\{?(\d+)\}?/g, '$1'), placeholder:'corner', 'aria-label':'Atom or group' });
    const finish = keep => { if (done) return; done = true; const { value } = field; field.remove(); if (S) { ui.canvas.focus({ preventScroll:true }); if (keep) setLabel(id, value); } }; ui.canvas.append(field); field.style.left = a.x * S.zoom + S.pan.x - 55 + 'px'; field.style.top = a.y * S.zoom + S.pan.y - 17 + 'px';
    field.addEventListener('blur', () => finish(true)); field.addEventListener('keydown', event => { event.stopPropagation(); if (event.key === 'Enter' || event.key === 'Tab') { event.preventDefault(); finish(true); } else if (event.key === 'Escape') { event.preventDefault(); finish(false); } }); field.focus(); field.select();
  }
  const isCharge = k => k.text !== undefined && /^\d*[+-]$/.test(k.text.trim()), charge = a => { const k = a.marks.find(isCharge); return k ? (parseInt(k.text, 10) || 1) * (k.text.includes('-') ? -1 : 1) : 0; };
  function setCharge(id, value) { if (Math.abs(value) > 4) return; change(m => { const a = m.atom(id), old = a.marks.find(isCharge); a.marks = a.marks.filter(k => k !== old); if (value) a.marks.push({ angle:old?.angle ?? m.freeMarkAngle(id, [45, 135, 315, 225]), text:(Math.abs(value) > 1 ? Math.abs(value) : '') + (value > 0 ? '+' : '-') }); }); }
  function setMarks(id, kind, count) { if (count < 0 || count > 4) return; change(m => { const a = m.atom(id), have = a.marks.filter(k => k.kind === kind); if (count < have.length) { const last = have.at(-1); a.marks = a.marks.filter(k => k !== last); } else a.marks.push({ angle:m.freeMarkAngle(id, [90, 270, 0, 180]), kind }); }); }

  /* ---------- Side panel ---------- */
  function select(ids) { S.selected = ids; refresh(false); draw(); }
  function toast(message) { ui.toast.textContent = message; ui.toast.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { ui.toast.hidden = true; }, 4200); }
  function refresh(code = true) {
    ui.undo.disabled = S.at === 0; ui.redo.disabled = S.at === S.history.length - 1; ui.apply.disabled = !S.live && !S.m.atoms.length; if (code) { ui.code.value = S.m.toChemfig(); ui.problem.textContent = ''; S.broken = false; } facts(); inspect();
  }
  function facts() {
    const sum = S.m.composition(), over = S.m.overfull(), spare = S.m.unfilled(), rows = []; if (sum) { const [formula, sign] = sum.formula.split('^'); rows.push(h('strong', { html:formula.replace(/(\d+)/g, '<sub>$1</sub>') + (sign ? `<sup>${sign.replace('-', '−')}</sup>` : '') }), h('span', {}, `Relative mass ${sum.mass.toFixed(1)}`)); } else if (S.m.atoms.length) rows.push(h('span', {}, 'No formula: a label is not an element'));
    if (over.length) rows.push(h('em', {}, over.length === 1 ? `${over[0].text ? over[0].text.replace(/[{}_]/g, '') : 'A carbon'} has more bonds than usual` : `${over.length} atoms have more bonds than usual`));
    else if (spare.length) rows.push(h('span', { class:'structure-spare' }, spare.length === 1 ? `${spare[0].atom.text.replace('_', '')} has bonds to spare. ` : `${spare.length} atoms have bonds to spare. `, h('button', { type:'button', title:'Fills them with hydrogen', onclick:() => change(m => { for (const { atom, text } of m.unfilled()) atom.text = text; }) }, 'Add hydrogens')));
    ui.facts.replaceChildren(...rows);
  }
  const field = (label, control) => h('div', { class:'studio-field', role:'group', 'aria-label':label }, h('span', {}, label), control), counter = (label, value, less, more) => field(label, h('div', { class:'studio-choices structure-counter' }, textButton('−', less, { 'aria-label':`Less: ${label}` }), h('b', {}, String(value).replace('-', '−')), textButton('+', more, { 'aria-label':`More: ${label}` })));
  const remove = () => h('button', { type:'button', onclick:removeSelected }, root.Icons.create('trash', 15), 'Delete');
  function inspect() {
    const m = S.m, one = S.selected.length === 1 ? S.selected[0] : null, a = one && m.atom(one), b = one && m.bond(one), out = [];
    if (a) {
      const input = h('input', { type:'text', value:a.text.replace(/_\{?(\d+)\}?/g, '$1'), placeholder:'Blank: a carbon corner', onchange:event => setLabel(one, event.target.value) }), signed = charge(a);
      out.push(h('h3', {}, 'Atom'), h('label', { class:'studio-field' }, h('span', {}, 'Label, such as O, CH3 or COOH'), input), counter('Charge', signed > 0 ? '+' + signed : signed, () => setCharge(one, signed - 1), () => setCharge(one, signed + 1)), counter('Lone pairs', a.marks.filter(k => k.kind === 'pair').length, () => setMarks(one, 'pair', a.marks.filter(k => k.kind === 'pair').length - 1), () => setMarks(one, 'pair', a.marks.filter(k => k.kind === 'pair').length + 1)), h('div', { class:'studio-actions' }, h('button', { type:'button', title:'Add a bonded carbon (Tab)', onclick:() => change(x => [x.grow(one).id]) }, root.Icons.create('plus', 15), 'Add bond'), remove()));
    } else if (b) {
      const rings = m.rings().filter(r => r.regular && r.bonds.includes(b)), circled = rings.find(r => m.circles.some(ids => ids.length === r.n && ids.every(id => r.ids.includes(id)))), plain = { '>':'<', '>:':'<:', '>|':'<|' }, now = plain[b.type] || b.type;
      out.push(h('h3', {}, 'Bond'), field('Type', h('div', { class:'studio-choices structure-types' }, TYPES.map(([type, name]) => h('button', { type:'button', title:name, 'aria-label':name, 'aria-pressed':String(now === type), html:picture(`${type}[,.6]`), onclick:() => change(x => { const y = x.bond(one); y.type = type; dropCircle(x, y); }) })))));
      if (now.startsWith('<')) out.push(h('div', { class:'studio-actions' }, h('button', { type:'button', onclick:() => change(x => { const y = x.bond(one); [y.a, y.b] = [y.b, y.a]; }) }, root.Icons.create('swap', 15), 'Point the other way')));
      if (rings.length) out.push(h('label', { class:'structure-check' }, h('input', { type:'checkbox', checked:!!circled, onchange:event => change(x => { const r = x.rings().find(y => y.ids.length === (circled || rings[0]).n && y.ids.every(id => (circled || rings[0]).ids.includes(id))); if (event.target.checked) { for (const y of r.bonds) if (y.type === '=') y.type = '-'; x.circles.push(r.ids); } else { x.circles = x.circles.filter(ids => !ids.every(id => r.ids.includes(id))); const full = id => x.bondsOf(id).some(y => y.type === '='); for (const y of r.bonds) if (!full(y.a) && !full(y.b)) y.type = '='; } }) }), 'Draw this ring with a circle'));
      out.push(h('div', { class:'studio-actions' }, remove()));
    } else if (S.selected.length) out.push(h('h3', {}, `${S.selected.length} parts selected`), h('p', {}, 'Drag to move them together. The turn and flip buttons above act on the selection.'), h('div', { class:'studio-actions' }, remove()));
    else out.push(h('h3', {}, m.atoms.length ? 'Nothing selected' : 'Start drawing'), h('ul', { class:'studio-tips structure-tips' }, ['Drag a <b>ring</b>, <b>atom</b> or <b>group</b> onto the canvas.', 'Drop a group <b>on an atom</b> to attach it, or a ring <b>on a bond</b> to join them.', 'Pull the round <b>+</b> on an atom to draw a bond. Release on another atom to connect them.', 'Double-click a <b>bond</b> for double and triple, or an <b>atom</b> to type a label.', 'Keys: <kbd>O</kbd> <kbd>N</kbd> <kbd>C</kbd> … change an atom, <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> set a bond, <kbd>Tab</kbd> adds, <kbd>Del</kbd> removes.'].map(tip => h('li', { html:tip }))));
    if (S.choosePlace) out.push(h('label', { class:'structure-check structure-place' }, h('input', { type:'checkbox', checked:S.display, onchange:event => { S.display = event.target.checked; } }), 'On its own line, centred')); ui.inspector.classList.toggle('idle', !S.selected.length); ui.inspector.replaceChildren(...out);
  }
  root.StructureEditor = Object.freeze({ open, mount, unmount, expand, canEdit:tex => !!locate(tex), get isOpen() { return !!S && !S.live; } });
})(globalThis);
