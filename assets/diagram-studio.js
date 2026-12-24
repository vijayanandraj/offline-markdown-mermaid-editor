/* Diagram studio: drag-and-drop editing on top of the diagram Mermaid actually renders.
   Every gesture edits the model from diagram-models.js, which writes Mermaid source, which is rendered again.
   Mermaid always owns the layout, so the canvas shows exactly what the document will show.
   open() fills the window. mount() puts the canvas on the page and the shapes in the tray, and writes every change at once. */
(function (root) {
  'use strict';
  const { parse } = root.DiagramModels;

  /* ---------- What each diagram type offers ---------- */
  const shape = (name, label, text) => ({ icon:'shape-' + name, label, make:{ shape:name, label:text || label } });
  const KINDS = {
    flowchart:{
      name:'Flowchart', icon:'flowchart', split:true, regroup:true, colour:true,
      palette:[shape('rect', 'Step'), shape('stadium', 'Start / end', 'Start'), shape('diamond', 'Decision', 'Decision?'), shape('round', 'Event'), shape('lean_r', 'Input / output', 'Input'), shape('cylinder', 'Database'), shape('subroutine', 'Subprocess'), shape('hexagon', 'Prepare'), shape('circle', 'Connector', 'Go'), shape('doublecircle', 'Stop'), shape('trapezoid', 'Manual'), shape('flag', 'Tag'), { icon:'group', label:'Group', group:true }]
    },
    state:{
      name:'State diagram', icon:'state', split:true,
      palette:[{ icon:'shape-round', label:'State', make:{ label:'New state' } }, { icon:'shape-diamond', label:'Choice', make:{ kind:'choice', label:'' } }, { icon:'start', label:'Start', point:'start' }, { icon:'finish', label:'End', point:'end' }, { icon:'fork', label:'Fork', make:{ kind:'fork', label:'' } }]
    },
    class:{
      name:'Class diagram', icon:'class',
      palette:[{ icon:'class', label:'Class', make:{ members:['+String name', '+run() void'] } }, { icon:'interface', label:'Interface', make:{ annotation:'interface', members:['+run() void'] } }, { icon:'abstract', label:'Abstract', make:{ annotation:'abstract', members:['+run()* void'] } }, { icon:'enum', label:'Enum', make:{ annotation:'enumeration', members:['ONE', 'TWO'] } }]
    },
    er:{ name:'Entity relationship', icon:'er', palette:[{ icon:'table', label:'Entity', make:{ members:['int id PK', 'string name'] } }] },
    sequence:{
      name:'Sequence diagram', icon:'sequence',
      palette:[{ icon:'shape-rect', label:'Participant', person:'participant' }, { icon:'actor', label:'Actor', person:'actor' }, { icon:'message', label:'Message', arrow:'->>', text:'Request' }, { icon:'reply', label:'Reply', arrow:'-->>', text:'Response', back:true }, { icon:'async', label:'Async', arrow:'-)', text:'Event' }, { icon:'note', label:'Note', note:true }, { icon:'loop', label:'Loop', wrap:'loop', text:'Every item' }, { icon:'branch', label:'If / else', wrap:'alt', text:'Success' }, { icon:'option', label:'Optional', wrap:'opt', text:'If needed' }, { icon:'parallel', label:'Parallel', wrap:'par', text:'At once' }]
    }
  };
  const COLOURS = [['Default', ''], ['Blue', 'fill:#dbeafe,stroke:#2563eb,color:#1e3a8a'], ['Green', 'fill:#dcfce7,stroke:#16a34a,color:#14532d'], ['Amber', 'fill:#fef3c7,stroke:#d97706,color:#78350f'], ['Red', 'fill:#fee2e2,stroke:#dc2626,color:#7f1d1d'], ['Purple', 'fill:#ede9fe,stroke:#7c3aed,color:#4c1d95'], ['Grey', 'fill:#e5e7eb,stroke:#6b7280,color:#1f2937'], ['Dark', 'fill:#1f2937,stroke:#111827,color:#f9fafb']];
  const FLOW_ARROWS = [['-->', 'Arrow'], ['---', 'Line'], ['-.->', 'Dotted arrow'], ['-.-', 'Dotted line'], ['==>', 'Thick arrow'], ['<-->', 'Two-way arrow'], ['--o', 'Circle end'], ['--x', 'Cross end']];
  const RELATIONS = [['', '--', '>', 'Association'], ['', '--', '|>', 'Inherits from'], ['', '..', '|>', 'Implements'], ['*', '--', '', 'Composed of'], ['o', '--', '', 'Aggregates'], ['', '..', '>', 'Depends on'], ['', '--', '', 'Linked to']];
  const CARDINALITY = [['||', '||', 'Exactly one'], ['|o', 'o|', 'Zero or one'], ['}|', '|{', 'One or more'], ['}o', 'o{', 'Zero or more']];
  const SEQUENCE_ARROWS = [['->>', 'Solid arrow'], ['-->>', 'Dashed arrow (reply)'], ['-)', 'Open arrow (async)'], ['--)', 'Dashed open arrow'], ['->', 'Solid line'], ['-->', 'Dashed line'], ['-x', 'Solid with cross (lost)'], ['--x', 'Dashed with cross'], ['<<->>', 'Two-way'], ['<<-->>', 'Dashed two-way']];
  const TIPS = {
    graph:['Drop a shape <b>on a line</b> to insert it there, or <b>on a box</b> to connect it.', 'Drag the round <b>+</b> handles to another box to connect them. Click one to add the next box.', 'Drag a box onto a line to move it there, or onto another box to swap them.', 'Double-click any text to edit it.', '<kbd>Tab</kbd> adds the next box, <kbd>Del</kbd> removes, <kbd>Ctrl</kbd>+<kbd>Z</kbd> undoes.'],
    plain:['Drop a box <b>on another box</b> to connect it.', 'Drag the round <b>+</b> handles to another box to connect them.', 'Double-click a name or line to edit it.', '<kbd>Tab</kbd> adds the next box, <kbd>Del</kbd> removes, <kbd>Ctrl</kbd>+<kbd>Z</kbd> undoes.'],
    sequence:['Drag from one <b>lifeline</b> to another to draw a message.', 'Drag messages up or down, and names left or right, to reorder them.', 'Drop a loop or if / else <b>on a message</b> to wrap it.', 'Double-click any text to edit it.', '<kbd>Del</kbd> removes, <kbd>Ctrl</kbd>+<kbd>Z</kbd> undoes.']
  };

  /* ---------- Small DOM helpers ---------- */
  function h(tag, props = {}, ...children) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
      else if (key === 'class') el.className = value; else if (key === 'html') el.innerHTML = value;
      else if (key in el && key !== 'list') el[key] = value; else el.setAttribute(key, value);
    }
    el.append(...children.flat().filter(child => child !== null && child !== undefined && child !== false)); return el;
  }
  const iconButton = (icon, label, onclick, props = {}) => h('button', { type:'button', title:label, 'aria-label':label, onclick, ...props }, root.Icons.create(icon, 17));
  const labelledButton = (icon, label, onclick, props = {}) => h('button', { type:'button', onclick, ...props }, root.Icons.create(icon, 15), label);
  const escapeXml = text => String(text).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' })[c]);
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const inside = (p, b, m = 0) => p.x >= b.x - m && p.x <= b.x + b.w + m && p.y >= b.y - m && p.y <= b.y + b.h + m;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  let ui = null, S = null, renderCount = 0, saveBlob = null, toastTimer = null, queue = Promise.resolve();

  function build() {
    const el = {};
    el.title = h('span'); el.titleIcon = h('span');
    el.directions = h('div', { class:'studio-cluster', role:'group', 'aria-label':'Layout direction' }, [['TB', 'down', 'Top to bottom'], ['LR', 'right', 'Left to right'], ['BT', 'up', 'Bottom to top'], ['RL', 'left', 'Right to left']].map(([value, icon, label]) => iconButton(icon, label, () => commit(model => { model.direction = value; }, { refit:true }), { 'data-direction':value })));
    el.undo = iconButton('undo', 'Undo (Ctrl+Z)', () => travel(-1)); el.redo = iconButton('redo', 'Redo (Ctrl+Y)', () => travel(1));
    el.zoom = h('span', { class:'studio-zoom' });
    el.apply = labelledButton('check', '', apply, { class:'primary' });
    el.heading = h('h2', { class:'studio-title', id:'studioTitle' }, el.titleIcon, el.title);
    el.clusters = [h('div', { class:'studio-cluster' }, el.undo, el.redo), el.directions,
      h('div', { class:'studio-cluster' }, iconButton('minus', 'Zoom out', () => zoomBy(1 / 1.25)), el.zoom, iconButton('plus', 'Zoom in', () => zoomBy(1.25)), iconButton('fit', 'Fit diagram to window (0)', () => { S.auto = true; fit(); })),
      h('div', { class:'studio-cluster' }, labelledButton('download', 'SVG', () => exportAs('svg'), { title:'Save this diagram as an SVG file' }), labelledButton('image', 'PNG', () => exportAs('png'), { title:'Save this diagram as a PNG image' }))];
    const bar = h('header', { class:'studio-bar' }, el.heading, ...el.clusters, h('span', { class:'studio-spacer' }), el.cancel = h('button', { type:'button', onclick:() => close() }, 'Cancel'), el.apply);
    el.palette = h('aside', { class:'studio-palette', 'aria-label':'Shapes' });
    el.world = h('div', { class:'studio-world' });
    el.overlay = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); el.overlay.setAttribute('class', 'studio-overlay');
    el.toast = h('div', { class:'studio-toast', role:'status', hidden:true });
    el.canvas = h('div', { class:'studio-canvas', tabIndex:0, role:'application', 'aria-label':'Diagram canvas. Use arrow keys to move between items, Enter to edit text, Tab to add, Delete to remove.' }, el.world, el.overlay, el.toast);
    el.inspector = h('section', { class:'studio-inspector', 'aria-label':'Selected item' });
    el.code = h('textarea', { spellcheck:false, 'aria-label':'Mermaid source', oninput:codeChanged }); el.error = h('output');
    el.ghost = h('div', { class:'studio-ghost', hidden:true });
    el.side = h('div', { class:'studio-side' }, el.inspector, h('section', { class:'studio-code' }, h('h3', {}, 'Mermaid code'), h('button', { type:'button', class:'studio-codes', 'aria-expanded':'false', onclick:event => { const open = event.currentTarget.parentElement.classList.toggle('open'); event.currentTarget.textContent = open ? 'Hide code' : 'Show code'; event.currentTarget.setAttribute('aria-expanded', String(open)); } }, 'Show code'), el.code, el.error)); el.body = h('div', { class:'studio-body' }, el.palette, el.canvas, el.side);
    el.dialog = h('dialog', { class:'studio', 'aria-labelledby':'studioTitle' }, bar, el.body, el.ghost);
    el.tools = h('div', { class:'studio-tools' }); el.stageBox = h('div', { class:'studio embedded stage diagram' }); el.trayBox = h('div', { class:'studio embedded diagram' }, el.tools); for (const box of [el.stageBox, el.trayBox]) box.addEventListener('keydown', keyDown);
    document.body.append(el.dialog);
    el.canvas.addEventListener('pointerdown', canvasDown); el.canvas.addEventListener('pointermove', canvasMove); el.canvas.addEventListener('pointerup', dragEnd); el.canvas.addEventListener('pointercancel', dragCancel);
    el.canvas.addEventListener('pointerleave', () => { if (S && !S.drag) { S.hover = null; draw(); } });
    el.canvas.addEventListener('dblclick', event => { const hit = hitTest(toWorld(event)); if (hit) { select(hit); beginEdit(hit); } });
    el.canvas.addEventListener('wheel', event => { if (S.embedded && !event.ctrlKey) return; event.preventDefault(); if (event.ctrlKey || !event.shiftKey) zoomBy(Math.exp(-event.deltaY * .0014), event); else { S.auto = false; S.pan.x -= event.deltaY; place(); } }, { passive:false });
    el.dialog.addEventListener('keydown', keyDown);
    el.dialog.addEventListener('cancel', event => { event.preventDefault(); if (S.drag) dragCancel(); else if (S.selection) select(null); else if (S.live) collapse(); else close(); });
    new ResizeObserver(() => { if (S?.svg) { if (S.auto) fit(); else draw(); } }).observe(el.canvas);
    return el;
  }

  /* ---------- Opening and closing ---------- */
  async function open({ source, isNew = false, onApply }) {
    ui ??= build();
    S = { text:source, saved:isNew ? null : source, onApply, model:null, history:[source], at:0, selection:null, hover:null, drag:null, pan:{ x:0, y:0 }, zoom:1, auto:true, geo:null, svg:null, size:{ w:0, h:0 }, revision:0, codeTimer:null };
    ui.cancel.hidden = false; ui.apply.lastChild.textContent = isNew ? 'Insert into document' : 'Update document';
    ui.world.replaceChildren(); ui.overlay.replaceChildren(); ui.error.textContent = ''; ui.dialog.showModal();
    await loadText(source); ui.canvas.focus();
  }
  /* ---------- On the page ---------- */
  function mount({ source, stage, tray, onChange, onDone }) {
    ui ??= build(); S = { text:source, saved:source, onChange, onDone, live:true, model:null, history:[source], at:0, selection:null, hover:null, drag:null, pan:{ x:0, y:0 }, zoom:1, auto:true, geo:null, svg:null, size:{ w:0, h:0 }, revision:0, codeTimer:null };
    ui.world.replaceChildren(); ui.overlay.replaceChildren(); ui.error.textContent = ''; stage.append(ui.stageBox); tray.append(ui.trayBox); embed(); ui.canvas.focus({ preventScroll:true }); return loadText(source);
  }
  function embed() { S.embedded = true; ui.stageBox.append(ui.canvas); ui.tools.append(...ui.clusters); ui.trayBox.append(ui.palette, ui.side); document.body.append(ui.ghost); }
  function gather() { ui.heading.after(...ui.clusters); ui.body.append(ui.palette, ui.canvas, ui.side); ui.dialog.append(ui.ghost); }
  /* Fills the window with the same diagram, then puts it back on the page. */
  function expand() { if (!S?.embedded) return; S.embedded = false; gather(); ui.cancel.hidden = true; ui.apply.lastChild.textContent = 'Back to the page'; ui.dialog.showModal(); S.auto = true; fit(); ui.canvas.focus(); }
  function collapse() { ui.dialog.close(); embed(); S.auto = true; fit(); ui.canvas.focus({ preventScroll:true }); }
  /* A label still being typed and an edit still being checked are finished first. Code with a mistake is kept too: the page then says what is wrong. */
  async function unmount() {
    if (!S?.live) return; const session = S; ui.canvas.querySelector('.studio-inline')?.blur(); if (S.codeDirty || S.broken) { clearTimeout(S.codeTimer); S.codeDirty = false; S.onChange(ui.code.value); } await queue; if (S !== session) return;
    if (!S.embedded) ui.dialog.close(); S = null; ui.ghost.hidden = true; gather(); ui.stageBox.remove(); ui.trayBox.remove(); ui.world.replaceChildren(); ui.overlay.replaceChildren();
  }
  function tell() { if (S?.live) S.onChange(S.text); }

  async function close(force = false) {
    if (!S) return;
    await flushCode();
    const changed = S.text !== (S.saved ?? S.history[0]);
    if (!force && changed && !await root.Ask.confirm('Discard this diagram?', 'Your changes to this diagram have not been added to the document.', 'Discard', true)) return;
    clearTimeout(S.codeTimer); ui.ghost.hidden = true; S = null; ui.dialog.close();
  }
  async function apply() {
    if (S?.live) { if (S.embedded) S.onDone(); else collapse(); return; } await flushCode(); if (!S) return;
    if (S.broken) { toast('Fix the Mermaid code before adding it to the document.'); ui.code.focus(); return; }
    const { onApply, text } = S; await close(true); onApply(text);
  }

  /* ---------- Text, model and history ---------- */
  async function check(text) { try { await mermaid.parse(text); return null; } catch (error) { return String(error?.message || error); } }
  /* A flowchart is only edited visually when our reading of it agrees with Mermaid's own parser. */
  async function agrees(model, text) {
    if (model.type !== 'flowchart') return true;
    const { db } = await mermaid.mermaidAPI.getDiagramFromText(text), groups = new Set(model.groups().map(g => g.id));
    const theirs = [...db.getVertices().keys()].filter(id => !groups.has(id)).sort(), ours = [...model.nodes.keys()].filter(id => !groups.has(id)).sort();
    const edges = db.getEdges(), mine = model.edges();
    return theirs.join('\n') === ours.join('\n') && edges.length === mine.length && edges.every((edge, i) => edge.start === mine[i].from && edge.end === mine[i].to);
  }
  async function read(text) {
    const model = parse(text); if (model.unsupported) return model;
    try { if (!await agrees(model, text)) return { type:model.type, unsupported:'it uses Mermaid syntax the visual editor cannot follow' }; } catch (_) { return { type:model.type, unsupported:'it could not be read' }; }
    return model;
  }
  async function loadText(text, { keepCode = false } = {}) {
    const session = S, revision = ++S.revision, error = await check(text); if (S !== session || revision !== S.revision) return false;
    S.broken = !!error; ui.code.setAttribute('aria-invalid', String(!!error)); ui.error.textContent = error || ''; if (!keepCode) ui.code.value = text;
    if (error) { if (!S.model) { S.model = { type:'', unsupported:'the code has a syntax error' }; S.geo = null; } refreshPanels(); return false; }
    const model = await read(text); if (S !== session || revision !== S.revision) return false;
    S.text = text; S.model = model; S.selection = keepSelection(S.selection); refreshPanels(); await render(); return true;
  }
  function keepSelection(selection) {
    if (!selection || S.model.unsupported) return null;
    const { kind, id, index } = selection, m = S.model;
    const exists = kind === 'node' ? m.nodes?.has(id) : kind === 'group' ? m.isGroup?.(id) : kind === 'edge' ? !!m.edges?.()[index] : kind === 'person' ? m.participants?.().some(p => p.id === id) : kind === 'item' ? !!m.items?.()[index] : !!m.captions?.()[index];
    return exists ? selection : null;
  }
  /* Runs one edit. The change may return the item to select, given as { kind, id } or { kind, ref: statement }. */
  function commit(change, options = {}) {
    const session = S;
    queue = queue.then(async () => {
      if (S !== session) return; await flushCode(); if (S !== session || !S.model || S.model.unsupported) return;
      const before = S.text; let picked, text;
      try { picked = change(S.model); text = S.model.serialize(); }
      catch (error) { S.model = parse(before); toast(error.message); refreshPanels(); return; }
      if (picked?.ref) picked = { kind:picked.kind, index:(picked.kind === 'edge' ? S.model.edges() : picked.kind === 'item' ? S.model.items() : S.model.captions()).indexOf(picked.ref) };
      const problem = text === before ? null : await check(text); if (S !== session) return;
      if (problem) { S.model = parse(before); toast('Mermaid cannot draw that change, so it was undone.'); refreshPanels(); draw(); return; }
      S.text = text; S.model = parse(text); if (picked !== undefined) S.selection = picked;
      S.selection = keepSelection(S.selection); if (options.refit) S.auto = true;
      if (text !== before) { S.history.splice(S.at + 1); S.history.push(text); S.at++; tell(); }
      ui.code.value = text; ui.error.textContent = ''; refreshPanels(); if (text !== before) await render(); else draw();
      if (S === session && options.edit && S.selection) beginEdit(S.selection);
    }).catch(error => { console.error('Diagram studio:', error); if (S === session) toast('Something went wrong with that change.'); });
    return queue;
  }
  async function travel(step) {
    await flushCode(); const next = S.at + step; if (next < 0 || next >= S.history.length) return;
    S.at = next; if (await loadText(S.history[next])) tell();
  }
  function codeChanged() { clearTimeout(S.codeTimer); S.codeDirty = true; S.codeTimer = setTimeout(flushCode, 350); }
  async function flushCode() {
    if (!S?.codeDirty) return; clearTimeout(S.codeTimer); S.codeDirty = false;
    const text = ui.code.value; if (text === S.text) { S.broken = false; ui.error.textContent = ''; ui.code.setAttribute('aria-invalid', 'false'); return; }
    if (await loadText(text, { keepCode:true })) { S.history.splice(S.at + 1); S.history.push(text); S.at++; refreshPanels(); tell(); }
  }

  /* ---------- Rendering and geometry ---------- */
  async function render() {
    const session = S, revision = S.revision, old = new Map(); if (S.geo?.nodes) for (const n of S.geo.nodes) old.set(n.id, toScreen(n));
    let svgText; try { svgText = (await mermaid.render('studio-diagram-' + ++renderCount, S.text)).svg; } catch (error) { if (S === session) ui.error.textContent = String(error?.message || error); return; }
    if (S !== session || revision !== S.revision) return;
    ui.world.innerHTML = svgText; const svg = S.svg = ui.world.querySelector('svg'), view = svg.viewBox.baseVal; root.DiagramModels.repairLabels(svg);
    S.size = { w:view.width || svg.clientWidth || 300, h:view.height || svg.clientHeight || 200 };
    svg.setAttribute('width', S.size.w); svg.setAttribute('height', S.size.h);
    S.geo = S.model.unsupported ? null : S.model.type === 'sequence' ? measureSequence() : measureGraph();
    if (S.auto) fit(); else { place(); reveal(); }
    if (!calm() && S.geo?.nodes) {
      for (const node of S.geo.nodes) {
        const was = old.get(node.id), now = toScreen(node), dx = was && (was.x - now.x) / S.zoom, dy = was && (was.y - now.y) / S.zoom;
        if (!was) { if (old.size) node.el.animate([{ opacity:0 }, { opacity:1 }], 260); }
        else if (Math.abs(dx) + Math.abs(dy) > 1) node.el.animate([{ translate:`${dx}px ${dy}px` }, { translate:'0px 0px' }], { duration:260, easing:'cubic-bezier(.2,.8,.2,1)' });
      }
      if (old.size) for (const edge of S.geo.edges) for (const path of edge.els) path.animate([{ opacity:0 }, { opacity:0, offset:.4 }, { opacity:1 }], 340);
    }
  }
  function ruler() {
    const frame = S.svg.getBoundingClientRect(), k = frame.width / S.size.w || 1;
    const point = (x, y) => ({ x:(x - frame.left) / k, y:(y - frame.top) / k });
    return { point, box:el => { const b = el.getBoundingClientRect(); return { ...point(b.left, b.top), w:b.width / k, h:b.height / k }; } };
  }
  function tracePath(el, point) {
    const length = el.getTotalLength(), matrix = el.getScreenCTM(), count = clamp(Math.round(length / 10), 6, 80), out = [];
    for (let i = 0; i <= count; i++) { const p = el.getPointAtLength(length * i / count).matrixTransform(matrix); out.push(point(p.x, p.y)); }
    return out;
  }
  function measureGraph() {
    const { point, box } = ruler(), svg = S.svg, model = S.model, all = selector => [...svg.querySelectorAll(selector)];
    const prefix = { flowchart:'flowchart', state:'state', class:'classId', er:'entity' }[model.type], pattern = new RegExp(`(?:^|-)${prefix}-(.+)-\\d+$`);
    const domId = node => node.pseudo ? `${node.scope}_${node.kind}` : node.id, byDom = new Map([...model.nodes.values()].map(node => [domId(node), node]));
    const nodes = []; for (const el of all('g.node')) { const node = byDom.get(el.id.match(pattern)?.[1]); if (node && !nodes.some(n => n.id === node.id)) nodes.push({ id:node.id, el, ...box(el) }); }
    const groups = model.groups().map(group => { const el = all('g.cluster, g.statediagram-cluster').find(g => g.id === group.id || g.id.endsWith('-' + group.id) || g.dataset.id === group.id); return el && { id:group.id, el, ...box(el) }; }).filter(Boolean);
    const paths = all('path[data-edge="true"]'), used = new Set(), number = el => Number(el.id.match(/(\d+)$/)?.[1]);
    const ordered = paths.filter(el => model.type === 'state' ? /(^|-)edge\d+$/.test(el.id) : /(^|-)id_/.test(el.id)).sort((a, b) => number(a) - number(b));
    const labels = new Map(all('g.edgeLabel g.label[data-id]').map(el => [el.dataset.id, el]));
    const edges = model.edges().map((edge, index) => {
      let els;
      if (model.type === 'flowchart') {
        if (edge.from === edge.to) els = paths.filter(el => el.id.includes(`${edge.from}-cyclic-special-`) && !used.has(el));
        else { const start = `L_${edge.from}_${edge.to}_`; els = paths.filter(el => !used.has(el) && (el.dataset.id || el.id).startsWith(start) && /^\d+$/.test((el.dataset.id || el.id).slice(start.length))).sort((a, b) => number(a) - number(b)).slice(0, 1); }
      } else els = ordered.slice(index, index + 1);
      els.forEach(el => used.add(el)); if (!els.length) return null;
      const label = els.map(el => labels.get(el.dataset.id)).find(el => el?.textContent.trim());
      return { index, els, points:els.flatMap(el => tracePath(el, point)), label:label ? box(label) : null };
    }).filter(Boolean);
    return { nodes, groups, edges };
  }
  function measureSequence() {
    const { box } = ruler(), svg = S.svg, all = selector => [...svg.querySelectorAll(selector)], named = (selector, id) => all(selector).find(el => el.getAttribute('name') === id);
    const people = S.model.participants().map(p => { const line = named('line.actor-line', p.id), head = named('.actor-top', p.id); if (!line || !head) return null; const l = box(line), b = box(head); return { id:p.id, x:l.x + l.w / 2, top:l.y, bottom:l.y + l.h, head:b }; }).filter(Boolean).sort((a, b) => a.x - b.x);
    const lines = all('.messageLine0, .messageLine1'), texts = all('.messageText'), notes = all('rect.note'); let m = 0, n = 0;
    const items = S.model.items().map((item, index) => {
      if (item.t === 'note') { const el = notes[n++]; return el && { index, ...box(el) }; }
      const el = lines[m++]; if (!el) return null; const line = box(el);
      // The caption sits just above its line; take every text row whose centre falls in that band.
      const rows = texts.map(box).filter(t => t.y + t.h <= line.y + line.h + 4 && t.y > line.y - 24 - 18 * item.text.split('\n').length && t.x < line.x + line.w + 60 && t.x + t.w > line.x - 60);
      const near = rows.sort((a, b) => b.y - a.y)[0], top = near ? Math.min(near.y, line.y) : line.y - 8;
      return { index, x:Math.min(line.x, near?.x ?? line.x), y:top, w:Math.max(line.w, near?.w ?? 0), h:Math.max(line.y + line.h - top, 12), parts:[line, near].filter(Boolean) };
    }).filter(Boolean);
    const captions = [], pieces = all('.loopText').filter(el => el.textContent.trim()), squash = text => text.replace(/[\s[\]\u200b]/g, ''); let at = 0;
    S.model.captions().forEach((caption, index) => {
      const want = squash(caption.text); let got = '', area = null; if (!want) return;
      while (at < pieces.length && got.length < want.length) { const b = box(pieces[at]); got += squash(pieces[at++].textContent); area = area ? { x:Math.min(area.x, b.x), y:Math.min(area.y, b.y), w:Math.max(area.w, b.w), h:b.y + b.h - Math.min(area.y, b.y) } : b; }
      if (area) captions.push({ index, ...area });
    });
    return { people, items, captions };
  }

  /* ---------- View ---------- */
  const toWorld = event => { const r = ui.canvas.getBoundingClientRect(); return { x:(event.clientX - r.left - S.pan.x) / S.zoom, y:(event.clientY - r.top - S.pan.y) / S.zoom }; };
  const toScreen = p => ({ x:p.x * S.zoom + S.pan.x, y:p.y * S.zoom + S.pan.y });
  const toScreenBox = b => ({ ...toScreen(b), w:b.w * S.zoom, h:b.h * S.zoom });
  function place() { ui.world.style.transform = `translate(${S.pan.x}px, ${S.pan.y}px) scale(${S.zoom})`; ui.zoom.textContent = Math.round(S.zoom * 100) + '%'; draw(); }
  function fit() {
    const w = ui.canvas.clientWidth, height = ui.canvas.clientHeight, margin = S.embedded ? 30 : 70; if (!w || !S.svg) return;
    S.zoom = clamp(Math.min((w - margin * 2) / S.size.w, (height - margin * 2) / S.size.h), .15, 1.3);
    S.pan = { x:(w - S.size.w * S.zoom) / 2, y:(height - S.size.h * S.zoom) / 2 }; place();
  }
  function zoomBy(factor, event) {
    const r = ui.canvas.getBoundingClientRect(), cx = event ? event.clientX - r.left : r.width / 2, cy = event ? event.clientY - r.top : r.height / 2, next = clamp(S.zoom * factor, .15, 4), k = next / S.zoom;
    S.auto = false; S.pan = { x:cx - (cx - S.pan.x) * k, y:cy - (cy - S.pan.y) * k }; S.zoom = next; place();
  }
  /* Scrolls just enough to bring the selected item back into view. */
  function reveal() {
    const area = boundsOf(S.selection); if (!area) return; const b = toScreenBox(area), w = ui.canvas.clientWidth, height = ui.canvas.clientHeight, pad = 50;
    const dx = b.x < pad ? pad - b.x : b.x + b.w > w - pad ? w - pad - b.x - b.w : 0, dy = b.y < pad ? pad - b.y : b.y + b.h > height - pad ? height - pad - b.y - b.h : 0;
    if (dx || dy) { S.pan.x += dx; S.pan.y += dy; place(); }
  }

  /* ---------- Hit testing ---------- */
  const nodeAt = (p, margin = 0) => S.geo.nodes.filter(n => inside(p, n, margin)).sort((a, b) => a.w * a.h - b.w * b.h)[0];
  const groupAt = p => S.geo.groups.filter(g => inside(p, g)).sort((a, b) => a.w * a.h - b.w * b.h)[0];
  function edgeAt(p, reach, skip = () => false) {
    let best = null, limit = reach / S.zoom;
    for (const edge of S.geo.edges) {
      if (skip(edge)) continue; if (edge.label && inside(p, edge.label, 3)) return edge;
      for (const q of edge.points) { const d = Math.hypot(p.x - q.x, p.y - q.y); if (d < limit + 5) { if (d < limit) { limit = d; best = edge; } } }
    }
    return best;
  }
  function hitTest(p) {
    if (!S.geo) return null;
    if (S.model.type === 'sequence') {
      const person = S.geo.people.find(a => inside(p, a.head, 2)); if (person) return { kind:'person', id:person.id };
      const caption = S.geo.captions.find(c => inside(p, c, 5)); if (caption) return { kind:'caption', index:caption.index };
      const item = S.geo.items.find(i => (i.parts || [i]).some(part => inside(p, part, 5))); return item ? { kind:'item', index:item.index } : null;
    }
    const node = nodeAt(p); if (node) return { kind:'node', id:node.id };
    const edge = edgeAt(p, 9); if (edge) return { kind:'edge', index:edge.index };
    const group = groupAt(p); return group ? { kind:'group', id:group.id } : null;
  }
  function boundsOf(item) {
    if (!item || !S.geo) return null; const g = S.geo;
    if (item.kind === 'node') return g.nodes.find(n => n.id === item.id); if (item.kind === 'group') return g.groups.find(n => n.id === item.id);
    if (item.kind === 'person') return g.people.find(n => n.id === item.id)?.head; if (item.kind === 'item') return g.items.find(n => n.index === item.index); if (item.kind === 'caption') return g.captions.find(n => n.index === item.index);
    const edge = g.edges.find(e => e.index === item.index); if (!edge) return null; if (edge.label) return edge.label;
    const mid = edge.points[Math.floor(edge.points.length / 2)]; return { x:mid.x - 30, y:mid.y - 12, w:60, h:24 };
  }
  const horizontal = () => ['LR', 'RL'].includes(S.model.direction);
  const forward = () => ['LR', 'TB'].includes(S.model.direction);
  const nameOf = id => { const n = S.model.nodes.get(id); return n?.pseudo ? n.label : (n?.label || n?.kind || id).replace(/\s*\n\s*/g, ' '); };
  const lane = (p, reach) => S.geo.people.map(a => ({ a, d:Math.abs(p.x - a.x) })).filter(({ d }) => d * S.zoom <= reach).sort((x, y) => x.d - y.d)[0]?.a;

  /* Where something dragged from the palette, or an existing box, would land. */
  function graphTarget(p, drag) {
    const { type } = S.model, moving = drag.kind === 'node', item = drag.item || {};
    if (item.group) { const node = nodeAt(p, 4); return node ? { mode:'group-node', id:node.id, hint:`Group around “${nameOf(node.id)}”` } : { mode:'canvas', hint:'Add an empty group' }; }
    const node = nodeAt(p, moving ? 0 : 12);
    if (node && moving) { if (node.id === drag.id) return null; const special = [node.id, drag.id].some(id => S.model.nodes.get(id).pseudo); return special ? { mode:'none', hint:'Start and end points cannot be swapped', bad:true } : { mode:'swap', id:node.id, hint:`Swap with “${nameOf(node.id)}”` }; }
    if (node) {
      const n = S.model.nodes.get(node.id);
      if (item.point) return n.pseudo ? { mode:'none', hint:'Drop it on a state', bad:true } : { mode:item.point === 'start' ? 'before' : 'after', id:node.id, hint:item.point === 'start' ? `Start at “${nameOf(node.id)}”` : `End after “${nameOf(node.id)}”` };
      const late = horizontal() ? p.x > node.x + node.w / 2 : p.y > node.y + node.h / 2; let after = late === forward(); if (n.pseudo) after = n.kind === 'start';
      return { mode:after ? 'after' : 'before', id:node.id, hint:`${after ? 'Add after' : 'Add before'} “${nameOf(node.id)}”` };
    }
    if (KINDS[type].split && !item.point) {
      const edges = S.model.edges(), edge = edgeAt(p, 22, e => moving && (edges[e.index].from === drag.id || edges[e.index].to === drag.id));
      if (edge) { const e = edges[edge.index]; if (moving && !S.model.canLift(drag.id)) return { mode:'none', hint:'This box joins several lines, so it cannot be moved onto one', bad:true }; return { mode:'split', index:edge.index, hint:`Insert between “${nameOf(e.from)}” and “${nameOf(e.to)}”` }; }
    }
    const group = groupAt(p);
    if (moving) {
      if (!KINDS[type].regroup) return null; const home = S.model.membership().get(drag.id);
      if ((group?.id || undefined) === home) return null;
      return group ? { mode:'into', id:group.id, hint:`Move into “${S.model.group(group.id).label}”` } : { mode:'out', hint:`Move out of “${S.model.group(home).label}”` };
    }
    if (item.point) return { mode:'canvas', hint:item.point === 'start' ? 'Add a start point with a new state' : 'Drop it on a state', bad:item.point === 'end' };
    return group ? { mode:'into', id:group.id, hint:`Add inside “${S.model.group(group.id).label}”` } : { mode:'canvas', hint:'Add to the diagram' };
  }
  function sequencePlace(y) {
    const items = S.geo.items, next = items.find(i => i.y + i.h / 2 > y), last = items.at(-1), top = S.geo.people[0]?.top ?? 0;
    if (next) { const before = items[items.indexOf(next) - 1]; return { place:{ index:next.index, side:'before' }, y:before ? (before.y + before.h + next.y) / 2 : next.y - 8 }; }
    if (!last) return { place:null, y:top + 24 };
    return y > last.y + last.h + 34 ? { place:null, y:Math.min(y, S.geo.people[0].bottom) } : { place:{ index:last.index, side:'after' }, y:last.y + last.h + 10 };
  }
  function sequenceTarget(p, drag) {
    const people = S.geo.people, item = drag.item || {};
    if (drag.kind === 'person' || item.person) {
      if (drag.kind === 'person' && S.model.fixedOrder) return { mode:'none', hint:'Boxed participants keep the order in the code', bad:true };
      const index = people.filter(a => a.x < p.x).length, left = people[index - 1], right = people[index], at = drag.kind === 'person' ? people.findIndex(a => a.id === drag.id) : -1;
      if (at >= 0 && (index === at || index === at + 1)) return null;
      return { mode:'column', index, x:left && right ? (left.x + right.x) / 2 : left ? left.head.x + left.head.w + 14 : right ? right.head.x - 14 : 20, hint:drag.kind === 'person' ? 'Move here' : 'Add here' };
    }
    if (item.wrap) { const hit = S.geo.items.find(i => inside(p, i, 14)); return hit ? { mode:'wrap', index:hit.index, hint:`Wrap in ${item.label.toLowerCase()}` } : { mode:'none', hint:'Drop it on a message', bad:true }; }
    const spot = sequencePlace(p.y);
    if (drag.kind === 'item') { if (spot.place && spot.place.index === drag.index) return null; const next = spot.place?.side === 'before' && spot.place.index === drag.index + 1; return next ? null : { mode:'row', ...spot, hint:'Move here' }; }
    if (!people.length) return { mode:'none', hint:'Add a participant first', bad:true };
    if (item.note) { const a = [...people].sort((m, n) => Math.abs(m.x - p.x) - Math.abs(n.x - p.x))[0]; return { mode:'row', ...spot, over:a.id, hint:`Note over ${personName(a.id)}` }; }
    let from = people.filter(a => a.x <= p.x).at(-1) || people[0], to = people[people.indexOf(from) + 1]; if (!to) { to = from; from = people[people.indexOf(to) - 1] || to; }
    if (item.back) [from, to] = [to, from];
    return { mode:'row', ...spot, from:from.id, to:to.id, hint:`${personName(from.id)} → ${personName(to.id)}` };
  }
  const personName = id => (S.model.participants().find(p => p.id === id)?.label || id).replace(/\n/g, ' ');

  /* ---------- Pointer gestures ---------- */
  function canvasDown(event) {
    if (event.target.closest?.('.studio-inline')) return; if (document.activeElement !== ui.canvas) { document.activeElement?.blur?.(); ui.canvas.focus({ preventScroll:true }); }
    const start = { x:event.clientX, y:event.clientY }, p = S.svg ? toWorld(event) : null, handle = event.target.closest?.('[data-handle]');
    if (event.button === 1 || event.button === 2 || !S.geo) S.drag = { kind:'pan', start, pan:{ ...S.pan } };
    else if (event.button !== 0) return;
    else if (handle?.dataset.handle === 'end') S.drag = { kind:'rewire', index:Number(handle.dataset.index), end:handle.dataset.end, start };
    else if (handle?.dataset.handle === 'lane') S.drag = { kind:'message', from:handle.dataset.id, y:p.y, start };
    else if (handle) S.drag = { kind:'link', id:handle.dataset.id, side:handle.dataset.side, start };
    else {
      const hit = hitTest(p); select(hit);
      if (hit?.kind === 'node') S.drag = { kind:'node', id:hit.id, start };
      else if (hit?.kind === 'person') S.drag = { kind:'person', id:hit.id, start };
      else if (hit?.kind === 'item') S.drag = { kind:'item', index:hit.index, start };
      else S.drag = { kind:'pan', start, pan:{ ...S.pan } };
    }
    event.preventDefault(); ui.canvas.setPointerCapture(event.pointerId);
  }
  function canvasMove(event) {
    if (S?.drag) { dragMove(event); return; } if (!S?.geo) return;
    const p = toWorld(event); let hover = hitTest(p);
    if (S.model.type === 'sequence') { const a = !hover && lane(p, 16); if (a && p.y > a.top + 4 && p.y < a.bottom) hover = { kind:'lane', id:a.id, y:p.y }; }
    else if (!hover || hover.kind === 'group' || hover.kind === 'edge') { const near = nodeAt(p, 24 / S.zoom); if (near) hover = { kind:'node', id:near.id }; }
    const key = item => item ? `${item.kind}:${item.id ?? item.index}:${item.y ? Math.round(item.y) : ''}` : '';
    if (key(hover) !== key(S.hover)) { S.hover = hover; draw(); }
  }
  function dragMove(event) {
    const d = S.drag; d.x = event.clientX; d.y2 = event.clientY;
    if (!d.moved && Math.hypot(event.clientX - d.start.x, event.clientY - d.start.y) < 5) return;
    d.moved = true;
    if (d.kind === 'pan') { S.auto = false; S.pan = { x:d.pan.x + event.clientX - d.start.x, y:d.pan.y + event.clientY - d.start.y }; ui.canvas.classList.add('panning'); place(); return; }
    const r = ui.canvas.getBoundingClientRect(), over = event.clientX > r.left && event.clientX < r.right && event.clientY > r.top && event.clientY < r.bottom, p = toWorld(event);
    d.point = p; d.target = null;
    if (over && S.geo) {
      if (d.kind === 'link' || d.kind === 'rewire') {
        const node = nodeAt(p, 12), from = d.kind === 'link' ? d.id : null, n = node && S.model.nodes.get(node.id), wrong = n?.pseudo && (d.kind === 'link' || d.end === 'to' ? n.kind === 'start' : n.kind === 'end');
        if (wrong) d.target = { mode:'none', hint:n.kind === 'start' ? 'Nothing can lead into the start' : 'Nothing can leave the end', bad:true };
        else if (node && (node.id !== from || d.left)) d.target = { mode:'connect', id:node.id, hint:node.id === from ? 'Loop back to itself' : `Connect to “${nameOf(node.id)}”` };
        else if (!node && d.kind === 'link') { d.left = true; d.target = { mode:'canvas', hint:'Release to add a new box here' }; }
      } else if (d.kind === 'message') { const a = lane(p, 70); d.target = a ? { mode:'lane', id:a.id, hint:`${personName(d.from)} → ${personName(a.id)}` } : { mode:'none', hint:'Release on a lifeline', bad:true }; }
      else d.target = S.model.type === 'sequence' ? sequenceTarget(p, d) : graphTarget(p, d);
    }
    ui.canvas.classList.toggle('linking', ['link', 'rewire', 'message'].includes(d.kind));
    const hint = d.target?.hint || (d.kind === 'palette' ? d.item.label : ''); ui.ghost.hidden = !hint; ui.ghost.className = 'studio-ghost' + (d.target ? d.target.bad ? ' bad' : ' good' : '');
    ui.ghost.replaceChildren(...(d.item ? [root.Icons.create(d.item.icon, 18)] : []), hint);
    ui.ghost.style.transform = `translate(${clamp(event.clientX + 16, 0, innerWidth - 290)}px, ${clamp(event.clientY + 18, 0, innerHeight - 50)}px)`;
    draw();
  }
  function dragCancel() { if (!S) return; S.drag = null; ui.ghost.hidden = true; ui.canvas.classList.remove('panning', 'linking'); draw(); }
  function dragEnd(event) {
    const d = S?.drag; if (!d) return; if (d.moved) dragMove(event); const { target } = d; dragCancel();
    if (!d.moved) { if (d.kind === 'link') addNext(d.id, sideIsAfter(d.side)); if (d.kind === 'palette') quickAdd(d.item); return; }
    if (!target || target.bad || target.mode === 'none') return;
    const { mode } = target;
    if (d.kind === 'palette') { if (S.model.type === 'sequence') dropSequence(d.item, target); else dropShape(d.item, target); }
    else if (d.kind === 'link') { if (mode === 'connect') commit(m => ({ kind:'edge', ref:m.connect(d.id, target.id) })); else addNext(d.id, true); }
    else if (d.kind === 'rewire') commit(m => { const edge = m.edges()[d.index]; m.keeping(() => { edge[d.end] = target.id; }); return { kind:'edge', ref:edge }; });
    else if (d.kind === 'message') commit(m => ({ kind:'item', ref:m.insert([{ t:'message', from:d.from, to:target.id, arrow:'->>', text:'Message' }], placeIn(m, sequencePlace(d.y).place)) }), { edit:true });
    else if (d.kind === 'person') commit(m => { m.moveParticipant(d.id, target.index); return { kind:'person', id:d.id }; });
    else if (d.kind === 'item') commit(m => { const item = m.items()[d.index]; m.move(item, placeIn(m, target.place)); return { kind:'item', ref:item }; });
    else if (d.kind === 'node') commit(m => {
      if (mode === 'swap') m.swapNodes(d.id, target.id);
      else if (mode === 'into') m.moveToGroup(d.id, target.id);
      else if (mode === 'out') m.moveToGroup(d.id, null);
      else if (mode === 'split') {
        const edge = m.edges()[target.index]; m.lift(d.id);
        if (KINDS[m.type].regroup) { const owner = m.membership(), home = owner.get(edge.from) === owner.get(edge.to) ? owner.get(edge.from) : null; if ((owner.get(d.id) || null) !== (home || null)) m.moveToGroup(d.id, home || null); }
        m.splitEdge(edge, d.id);
      }
      return { kind:'node', id:d.id };
    });
  }
  const placeIn = (model, spot) => spot ? { ref:model.items()[spot.index], side:spot.side } : null;
  const sideIsAfter = side => (horizontal() ? side === 'right' : side === 'bottom') === forward() || (horizontal() ? ['top', 'bottom'] : ['left', 'right']).includes(side);

  /* ---------- Edits ---------- */
  const defaultShape = () => KINDS[S.model.type].palette[0].make;
  const fresh = make => ({ ...make, ...(make.members ? { members:[...make.members] } : {}) });
  function dropShape(item, target) {
    if (item.group) { commit(m => ({ kind:'group', id:m.addGroup('Group', target.mode === 'group-node' ? [target.id] : [m.addNode({ label:'Step', shape:'rect' })]) }), { edit:true }); return; }
    if (item.point) { commit(m => { const scope = target.id ? m.membership().get(target.id) || 'root' : 'root', id = target.id || m.addNode({ label:'New state' }), point = `[*]${item.point}:${scope}`; m.ensure(point, { label:item.label, kind:item.point, pseudo:true, scope }); if (item.point === 'start') m.connect(point, id); else m.connect(id, point); return { kind:'node', id }; }); return; }
    commit(m => {
      if (target.mode === 'after' || target.mode === 'before') return { kind:'node', id:m.attach(target.id, target.mode === 'after', fresh(item.make)) };
      if (target.mode === 'split') { const edge = m.edges()[target.index], id = m.nextId(); m.ensure(id, { label:id, ...fresh(item.make) }); m.splitEdge(edge, id); return { kind:'node', id }; }
      return { kind:'node', id:m.addNode(fresh(item.make), target.mode === 'into' ? target.id : null) };
    }, { edit:item.make.kind === undefined });
  }
  function addNext(id, after) {
    const node = S.model.nodes.get(id); if (node.pseudo) after = node.kind === 'start';
    const make = S.model.type === 'flowchart' && node.shape && !['diamond', 'stadium', 'doublecircle'].includes(node.shape) ? { shape:node.shape, label:'Step' } : defaultShape();
    commit(m => ({ kind:'node', id:m.attach(id, after, fresh(make)) }), { edit:true });
  }
  /* Clicking a palette item, or pressing Enter on it, adds it next to the current selection. */
  function quickAdd(item) {
    if (S.model.type === 'sequence') {
      const people = S.geo?.people || [], chosen = S.selection?.kind === 'item' ? S.selection.index : S.model.items().length - 1, place = chosen >= 0 ? { index:chosen, side:'after' } : null;
      if (item.person) dropSequence(item, { index:people.length });
      else if (item.wrap) { if (chosen < 0) toast('Add a message first, then wrap it.'); else dropSequence(item, { index:chosen }); }
      else if (!people.length) toast('Add a participant first.');
      else { const a = people[0].id, b = (people[1] || people[0]).id; dropSequence(item, { place, over:a, from:item.back ? b : a, to:item.back ? a : b }); }
      return;
    }
    const id = S.selection?.kind === 'node' ? S.selection.id : null, node = id && S.model.nodes.get(id);
    if (item.point && !id) { if (item.point === 'start') dropShape(item, { mode:'canvas' }); else toast('Select the state that should lead to the end first.'); return; }
    if (item.point && node.pseudo) return;
    if (item.group) dropShape(item, id ? { mode:'group-node', id } : { mode:'canvas' });
    else dropShape(item, id ? { mode:node.pseudo && node.kind === 'end' ? 'before' : 'after', id } : S.selection?.kind === 'group' ? { mode:'into', id:S.selection.id } : { mode:'canvas' });
  }
  function dropSequence(item, target) {
    commit(m => {
      if (item.person) return { kind:'person', id:m.addParticipant(item.person, target.index) };
      if (item.wrap) { const block = m.wrap(m.items()[target.index], item.wrap, item.text); return { kind:'caption', ref:block }; }
      if (item.note) return { kind:'item', ref:m.insert([{ t:'note', side:'over', ids:[target.over], text:'Note' }], placeIn(m, target.place)) };
      return { kind:'item', ref:m.insert([{ t:'message', from:target.from, to:target.to, arrow:item.arrow, text:item.text }], placeIn(m, target.place)) };
    }, { edit:true });
  }
  function removeSelection() {
    const s = S.selection; if (!s) return;
    if (s.kind === 'node' && S.model.nodes.size === 1) { toast('A diagram needs at least one box.'); return; }
    commit(m => {
      if (s.kind === 'node') m.removeNode(s.id); else if (s.kind === 'edge') m.removeEdge(m.edges()[s.index]); else if (s.kind === 'group') m.ungroup(s.id);
      else if (s.kind === 'person') m.removeParticipant(s.id); else if (s.kind === 'item') m.remove(m.items()[s.index]); else m.unwrap(m.captions()[s.index]);
      return null;
    });
  }
  function duplicate() {
    const s = S.selection; if (!s) return;
    if (s.kind === 'node' && !S.model.nodes.get(s.id).pseudo) commit(m => { const { id:_, ...copy } = m.nodes.get(s.id); if (['class', 'er'].includes(m.type)) delete copy.label; const id = m.addNode(fresh(copy), m.membership().get(s.id)); const css = m.styleOf?.(s.id); if (css) m.setStyle(id, css); return { kind:'node', id }; });
    if (s.kind === 'item') commit(m => { const item = m.items()[s.index], copy = { ...item, ...(item.ids ? { ids:[...item.ids] } : {}) }; return { kind:'item', ref:m.insert([copy], { ref:item, side:'after' }) }; });
  }
  function textOf(item) {
    const m = S.model; if (item.kind === 'node') { const n = m.nodes.get(item.id); return n.kind ? null : n.label; }
    if (item.kind === 'group') return m.group(item.id).label.trim(); if (item.kind === 'edge') return m.edges()[item.index].label;
    if (item.kind === 'person') return m.participants().find(p => p.id === item.id).label; if (item.kind === 'item') return m.items()[item.index].text; return m.captions()[item.index].text;
  }
  function setText(item, text) {
    commit(m => {
      if (item.kind === 'node') return { kind:'node', id:m.rename(item.id, text) };
      if (item.kind === 'group') m.group(item.id).label = text.trim() || 'Group'; else if (item.kind === 'edge') m.edges()[item.index].label = text.trim();
      else if (item.kind === 'person') m.setParticipant(item.id, { label:text.trim() || item.id }); else if (item.kind === 'item') m.items()[item.index].text = text.trim(); else m.captions()[item.index].text = text.trim();
    });
  }
  /* Edits text in place, right on top of the diagram. */
  function beginEdit(item) {
    const area = boundsOf(item), text = area && textOf(item); if (!area || text === null || text === undefined) return;
    ui.canvas.querySelector('.studio-inline')?.remove(); const b = toScreenBox(area), width = Math.max(140, Math.min(b.w + 24, 340));
    let done = false; const field = h('textarea', { class:'studio-inline', value:text, 'aria-label':'Edit text', spellcheck:true });
    const grow = () => { field.style.height = 'auto'; field.style.height = field.scrollHeight + 4 + 'px'; };
    const finish = keep => { if (done) return; done = true; const value = field.value; field.remove(); if (S) { ui.canvas.focus({ preventScroll:true }); if (keep && value.trim() !== text.trim()) setText(item, value); } };
    field.style.width = width + 'px'; ui.canvas.append(field); grow();
    const top = item.kind === 'group' ? b.y + 4 : b.y + b.h / 2 - field.offsetHeight / 2;
    field.style.left = clamp(b.x + b.w / 2 - width / 2, 4, Math.max(4, ui.canvas.clientWidth - width - 4)) + 'px'; field.style.top = clamp(top, 4, Math.max(4, ui.canvas.clientHeight - field.offsetHeight - 4)) + 'px';
    field.addEventListener('input', grow); field.addEventListener('blur', () => finish(true));
    field.addEventListener('keydown', event => { event.stopPropagation(); if (event.key === 'Escape') { event.preventDefault(); finish(false); } else if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); finish(true); } else if (event.key === 'Tab') { event.preventDefault(); finish(true); if (item.kind === 'node') queue.then(() => { if (S?.selection?.kind === 'node') addNext(S.selection.id, !event.shiftKey); }); } });
    field.focus(); field.select();
  }

  /* ---------- Keyboard ---------- */
  function keyDown(event) {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName), mod = event.ctrlKey || event.metaKey, key = event.key.toLowerCase();
    if (mod && key === 'enter') { event.preventDefault(); apply(); return; } if (mod && ['s', 'o', 'p'].includes(key)) { event.preventDefault(); return; }
    if (typing) return; if (S.embedded && key === 'escape' && (S.drag || S.selection)) { event.preventDefault(); event.stopPropagation(); if (S.drag) dragCancel(); else select(null); return; }
    if (mod && key === 'z') { event.preventDefault(); travel(event.shiftKey ? 1 : -1); return; } if (mod && key === 'y') { event.preventDefault(); travel(1); return; }
    if (mod && key === 'd') { event.preventDefault(); duplicate(); return; }
    if (event.target !== ui.canvas || mod) return;
    if (key === 'delete' || key === 'backspace') { event.preventDefault(); removeSelection(); }
    else if (key === 'enter' || key === 'f2') { if (S.selection) { event.preventDefault(); beginEdit(S.selection); } }
    else if (key === 'tab' && S.selection?.kind === 'node') { event.preventDefault(); addNext(S.selection.id, !event.shiftKey); }
    else if (key === '0') { S.auto = true; fit(); } else if (key === '+' || key === '=') zoomBy(1.25); else if (key === '-') zoomBy(1 / 1.25);
    else if (key.startsWith('arrow')) { event.preventDefault(); step(key.slice(5)); }
  }
  function step(direction) {
    if (!S.geo) return; const g = S.geo, everything = g.nodes ? [...g.nodes.map(n => ({ kind:'node', id:n.id })), ...g.edges.map(e => ({ kind:'edge', index:e.index })), ...g.groups.map(n => ({ kind:'group', id:n.id }))] : [...g.people.map(p => ({ kind:'person', id:p.id })), ...g.items.map(i => ({ kind:'item', index:i.index })), ...g.captions.map(c => ({ kind:'caption', index:c.index }))];
    const centre = item => { const b = boundsOf(item); return { x:b.x + b.w / 2, y:b.y + b.h / 2 }; }, from = S.selection && boundsOf(S.selection) ? centre(S.selection) : null;
    if (!from) { if (everything[0]) { select(everything[0]); reveal(); } return; }
    const axis = ['left', 'right'].includes(direction) ? 'x' : 'y', cross = axis === 'x' ? 'y' : 'x', sign = ['right', 'down'].includes(direction) ? 1 : -1;
    const best = everything.map(item => { const c = centre(item); return { item, along:(c[axis] - from[axis]) * sign, off:Math.abs(c[cross] - from[cross]) }; }).filter(o => o.along > 3).sort((a, b) => a.along + a.off * 2 - b.along - b.off * 2)[0];
    if (best) { select(best.item); reveal(); }
  }

  /* ---------- Overlay ---------- */
  function draw() {
    if (!S) return; const out = [], d = S.drag, geo = S.geo; if (!geo) { ui.overlay.replaceChildren(); return; }
    const rect = (b, cls, grow = 4) => { const s = toScreenBox(b); out.push(`<rect class="${cls}" x="${s.x - grow}" y="${s.y - grow}" width="${s.w + grow * 2}" height="${s.h + grow * 2}" rx="7"/>`); };
    const line = (points, cls) => out.push(`<polyline class="${cls}" points="${points.map(p => { const s = toScreen(p); return `${s.x.toFixed(1)},${s.y.toFixed(1)}`; }).join(' ')}"/>`);
    const mark = (item, cls) => { if (!item) return; if (item.kind === 'edge') { const edge = geo.edges.find(e => e.index === item.index); if (edge) for (let i = 0, n = edge.points.length / edge.els.length; i < edge.els.length; i++) line(edge.points.slice(i * n, (i + 1) * n), cls + ' wide'); } else if (item.kind !== 'lane') { const b = boundsOf(item); if (b) rect(b, cls); } };
    const dragging = d?.moved && d.kind !== 'pan';
    if (!dragging) mark(S.hover, 'hover'); mark(S.selection, 'selected');
    if (dragging && d.target && !d.target.bad) {
      const t = d.target, width = ui.canvas.clientWidth;
      if (t.mode === 'split') line(geo.edges.find(e => e.index === t.index).points, 'target-line');
      else if (t.mode === 'row' || t.mode === 'column') { const p = toScreen({ x:t.x || 0, y:t.y || 0 }), a = toScreen({ x:geo.people[0]?.head.x || 0, y:geo.people[0]?.head.y || 0 }), last = geo.people.at(-1), b = last ? toScreen({ x:last.head.x + last.head.w, y:last.bottom }) : { x:width, y:200 }; out.push(t.mode === 'row' ? `<path class="target-line" d="M${a.x} ${p.y}H${b.x}"/>` : `<path class="target-line" d="M${p.x} ${a.y}V${b.y}"/>`); }
      else if (t.mode === 'wrap') rect(geo.items.find(i => i.index === t.index), 'target', 12);
      else if (t.mode === 'lane') { const a = geo.people.find(q => q.id === t.id), p = toScreen(a), q = toScreen({ x:a.x, y:a.bottom }); out.push(`<path class="target-line" d="M${p.x} ${toScreen({ x:0, y:a.top }).y}V${q.y}"/>`); }
      else if (t.id !== undefined) {
        const node = geo.nodes?.find(n => n.id === t.id) || geo.groups?.find(g => g.id === t.id); if (node) rect(node, 'target', 6);
        if (node && (t.mode === 'after' || t.mode === 'before')) { const s = toScreenBox(node), far = (t.mode === 'after') === forward(); out.push(horizontal() ? `<path class="target-line" d="M${far ? s.x + s.w + 12 : s.x - 12} ${s.y}v${s.h}"/>` : `<path class="target-line" d="M${s.x} ${far ? s.y + s.h + 12 : s.y - 12}h${s.w}"/>`); }
      }
    }
    if (dragging && d.point) {
      if (d.kind === 'link') { const b = geo.nodes.find(n => n.id === d.id); if (b) line([{ x:b.x + b.w / 2, y:b.y + b.h / 2 }, d.point], 'rubber'); }
      if (d.kind === 'rewire') { const edge = geo.edges.find(e => e.index === d.index); if (edge) line([d.end === 'to' ? edge.points[0] : edge.points.at(-1), d.point], 'rubber'); }
      if (d.kind === 'message') { const a = geo.people.find(p => p.id === d.from); if (a) line([{ x:a.x, y:d.y }, { x:d.point.x, y:d.y }], 'rubber'); }
    }
    if (!dragging && geo.nodes) {
      const node = geo.nodes.find(n => n.id === (S.hover?.kind === 'node' ? S.hover.id : S.selection?.kind === 'node' ? S.selection.id : null)), info = node && S.model.nodes.get(node.id);
      if (node) { const s = toScreenBox(node), gap = 13, spots = { right:[s.x + s.w + gap, s.y + s.h / 2], left:[s.x - gap, s.y + s.h / 2], bottom:[s.x + s.w / 2, s.y + s.h + gap], top:[s.x + s.w / 2, s.y - gap] };
        if (!(info.pseudo && info.kind === 'end')) for (const [side, [x, y]] of Object.entries(spots)) out.push(`<g class="handle" data-handle="node" data-side="${side}" data-id="${escapeXml(node.id)}" transform="translate(${x} ${y})"><title>Drag to connect, or click to add a box</title><circle class="reach" r="13"/><circle r="8"/><path d="M-3.500 0h7M0-3.500v7"/></g>`); }
      const edge = S.selection?.kind === 'edge' && geo.edges.find(e => e.index === S.selection.index);
      if (edge) for (const [end, p] of [['from', edge.points[0]], ['to', edge.points.at(-1)]]) { const s = toScreen(p); out.push(`<g class="handle end" data-handle="end" data-end="${end}" data-index="${edge.index}" transform="translate(${s.x} ${s.y})"><title>Drag to connect this end somewhere else</title><circle class="reach" r="13"/><circle r="7"/></g>`); }
    }
    if (!dragging && S.hover?.kind === 'lane') { const a = geo.people.find(p => p.id === S.hover.id), s = toScreen({ x:a.x, y:S.hover.y }); out.push(`<g class="handle" data-handle="lane" data-id="${escapeXml(a.id)}" transform="translate(${s.x} ${s.y})"><circle class="reach" r="14"/><circle r="8"/><path d="M-3.500 0h7M.8-2.700L3.500 0 .8 2.700"/></g>`); }
    ui.overlay.innerHTML = out.join('');
  }
  function select(item) { S.selection = item; refreshPanels(); draw(); }
  function toast(message) { ui.toast.textContent = message; ui.toast.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { ui.toast.hidden = true; }, 4200); }

  /* ---------- Palette and inspector ---------- */
  function refreshPanels() {
    const kind = KINDS[S.model.type], visual = !S.model.unsupported;
    ui.title.textContent = kind?.name || 'Diagram'; ui.titleIcon.replaceChildren(root.Icons.create(kind?.icon || 'diagram', 19));
    ui.undo.disabled = S.at === 0; ui.redo.disabled = S.at >= S.history.length - 1;
    ui.directions.hidden = !visual || S.model.type === 'sequence';
    if (!ui.directions.hidden) for (const button of ui.directions.children) button.setAttribute('aria-pressed', String(button.dataset.direction === S.model.direction));
    const paletteKey = visual ? S.model.type : 'code'; if (ui.palette.dataset.kind !== paletteKey) { ui.palette.dataset.kind = paletteKey; buildPalette(visual ? kind : null); }
    buildInspector(visual); if (!visual) { const box = ui.code.parentElement; box.classList.add('open'); box.querySelector('.studio-codes').textContent = 'Hide code'; }
  }
  function buildPalette(kind) {
    if (!kind) { ui.palette.replaceChildren(h('h3', {}, 'Code editing'), h('p', { class:'studio-tips' }, 'Edit the Mermaid code and the picture updates as you type.')); return; }
    const buttons = kind.palette.map(item => { const button = h('button', { type:'button', class:'studio-shape', title:`Drag onto the diagram, or click to add: ${item.label}` }, root.Icons.create(item.icon, 26), item.label);
      button.addEventListener('pointerdown', event => { if (event.button !== 0) return; S.drag = { kind:'palette', item, start:{ x:event.clientX, y:event.clientY } }; button.setPointerCapture(event.pointerId); });
      button.addEventListener('pointermove', event => { if (S?.drag?.item === item) dragMove(event); }); button.addEventListener('pointerup', dragEnd); button.addEventListener('pointercancel', dragCancel);
      button.addEventListener('click', event => { if (event.detail === 0) quickAdd(item); }); return button; });
    const tips = TIPS[S.model.type === 'sequence' ? 'sequence' : kind.split ? 'graph' : 'plain'];
    ui.palette.replaceChildren(h('h3', {}, 'Drag onto diagram'), h('div', { class:'studio-shapes' }, buttons), h('ul', { class:'studio-tips' }, tips.map(tip => h('li', { html:tip }))));
  }
  const field = (label, control, cls = '') => h('label', { class:'studio-field ' + cls }, h('span', {}, label), control);
  const textField = (label, value, onchange, props = {}) => { const { rows, cls, ...rest } = props; const control = rows ? h('textarea', { value, rows, 'data-key':label, onchange:event => onchange(event.target.value), ...rest }) : h('input', { type:'text', value, 'data-key':label, onchange:event => onchange(event.target.value), ...rest }); return field(label, control, cls); };
  const pick = (label, value, options, onchange) => { const list = options.some(([v]) => v === value) ? options : [[value, value], ...options]; return field(label, h('select', { 'data-key':label, onchange:event => onchange(event.target.value) }, list.map(([v, text]) => h('option', { value:v, selected:v === value }, text)))); };
  const choices = (label, buttons) => h('div', { class:'studio-field', role:'group', 'aria-label':label }, h('span', {}, label), h('div', { class:'studio-choices' }, buttons));
  const actions = (...buttons) => h('div', { class:'studio-actions' }, buttons);
  const removeButton = (label = 'Delete') => labelledButton('trash', label, removeSelection);
  function buildInspector(visual) { ui.inspector.classList.toggle('idle', !S.selection);
    const key = ui.inspector.contains(document.activeElement) ? document.activeElement.dataset.key : null, s = S.selection, m = S.model; let parts;
    if (!visual) parts = [h('h3', {}, 'Code only'), h('p', {}, `This diagram is shown live but edited as code, because ${m.unsupported}.`)];
    else if (!s) parts = [h('h3', {}, 'Nothing selected'), h('p', {}, m.type === 'sequence' ? 'Click a message, name, note or frame to change it. Drag between lifelines to draw a message.' : 'Click a box or line to change it. Drag a shape onto the diagram, or click it, to add one.')];
    else parts = [h('h3', {}, { node:'Box', edge:'Connection', group:'Group', person:'Participant', item:'Message', caption:'Frame' }[s.kind]), ...INSPECT[s.kind](m, s)];
    ui.inspector.replaceChildren(...parts.flat().filter(Boolean)); if (key) [...ui.inspector.querySelectorAll('[data-key]')].find(el => el.dataset.key === key)?.focus();
  }
  const INSPECT = {
    node(m, s) {
      const n = m.nodes.get(s.id); if (n.pseudo) return [h('p', {}, n.kind === 'start' ? 'The start point. Drag its handle to a state.' : 'The end point.'), actions(removeButton())];
      const out = [], edit = change => commit(model => { change(model.nodes.get(s.id), model); });
      if (n.kind) out.push(pick('Kind', n.kind, [['choice', 'Choice'], ['fork', 'Fork'], ['join', 'Join']], value => edit(node => { node.kind = value; })));
      else out.push(textField(m.type === 'class' || m.type === 'er' ? 'Name' : 'Text', n.label, value => setText(s, value), m.type === 'flowchart' ? { rows:2 } : {}));
      if (m.type === 'flowchart') {
        out.push(choices('Shape', KINDS.flowchart.palette.filter(item => item.make).map(item => iconButton(item.icon, item.label, () => edit(node => { node.shape = item.make.shape; }), { 'aria-pressed':String((n.shape || 'rect') === item.make.shape) }))));
        const css = m.styleOf(s.id); out.push(choices('Colour', COLOURS.map(([label, value]) => { const fill = value.match(/fill:([^,]+)/)?.[1], stroke = value.match(/stroke:([^,]+)/)?.[1]; const b = h('button', { type:'button', class:'studio-swatch', title:label, 'aria-label':label, 'aria-pressed':String(css === value), onclick:() => commit(model => { model.setStyle(s.id, value); }) }); if (fill) { b.style.background = fill; b.style.borderColor = stroke; } return b; })));
        const groups = m.groups(); if (groups.length) out.push(pick('Group', m.membership().get(s.id) || '', [['', 'None'], ...groups.map(g => [g.id, g.label])], value => commit(model => { model.moveToGroup(s.id, value || null); })));
      }
      if (m.type === 'class') out.push(pick('Type', n.annotation || '', [['', 'Class'], ['interface', 'Interface'], ['abstract', 'Abstract'], ['enumeration', 'Enum'], ['service', 'Service']], value => edit((node, model) => { node.annotation = value; declared(model, s.id); })));
      if (m.type === 'class' || m.type === 'er') out.push(textField(m.type === 'class' ? 'Members, one per line' : 'Attributes, one per line (type name PK)', (n.members || []).join('\n'), value => edit((node, model) => { node.members = value.split('\n').map(line => line.trim()).filter(Boolean); declared(model, s.id); }), { rows:6, cls:'mono', spellcheck:false }));
      out.push(actions(labelledButton('plus', 'Add next', () => addNext(s.id, true), { title:'Add a connected box (Tab)' }), labelledButton('copy', 'Duplicate', duplicate), removeButton())); return out;
    },
    edge(m, s) {
      const e = m.edges()[s.index], edit = change => commit(model => { change(model.edges()[s.index]); }), title = h('p', {}, `${nameOf(e.from)} → ${nameOf(e.to)}`);
      const out = [title, textField('Label', e.label, value => setText(s, value))];
      if (m.type === 'flowchart') out.push(pick('Line', e.arrow, FLOW_ARROWS, value => edit(edge => { edge.arrow = value; })));
      if (m.type === 'class') { out.push(pick('Relation', [e.left, e.line, e.right].join(' '), RELATIONS.map(r => [r.slice(0, 3).join(' '), r[3]]), value => edit(edge => { [edge.left, edge.line, edge.right] = value.split(' '); })), textField(`Count at ${e.from}`, e.fromCount || '', value => edit(edge => { edge.fromCount = value.replace(/"/g, '').trim(); }), { placeholder:'1, 0..1, *' }), textField(`Count at ${e.to}`, e.toCount || '', value => edit(edge => { edge.toCount = value.replace(/"/g, '').trim(); }), { placeholder:'1, 0..1, *' })); }
      if (m.type === 'er') out.push(pick(`${e.from} side`, e.left, CARDINALITY.map(c => [c[0], c[2]]), value => edit(edge => { edge.left = value; })), pick(`${e.to} side`, e.right, CARDINALITY.map(c => [c[1], c[2]]), value => edit(edge => { edge.right = value; })), pick('Line', e.line, [['--', 'Solid (identifying)'], ['..', 'Dashed (non-identifying)']], value => edit(edge => { edge.line = value; })));
      const pseudo = [e.from, e.to].some(id => m.nodes.get(id)?.pseudo);
      out.push(actions(!pseudo && labelledButton('swap', 'Reverse', () => edit(edge => { [edge.from, edge.to] = [edge.to, edge.from]; if (m.type === 'er') { const flip = { '||':'||', '|o':'o|', '}|':'|{', '}o':'o{' }, back = Object.fromEntries(Object.entries(flip).map(([a, b]) => [b, a])); [edge.left, edge.right] = [back[edge.right], flip[edge.left]]; } if (m.type === 'class') [edge.fromCount, edge.toCount] = [edge.toCount, edge.fromCount]; })), removeButton()));
      return out;
    },
    group:(m, s) => [textField('Title', m.group(s.id).label.trim(), value => setText(s, value)), actions(removeButton('Remove group, keep contents'))],
    person(m, s) {
      const p = m.participants().find(a => a.id === s.id);
      return [textField('Name', p.label, value => setText(s, value)), pick('Drawn as', p.kind, [['participant', 'Box'], ['actor', 'Person']], value => commit(model => { model.setParticipant(s.id, { kind:value }); })), actions(removeButton('Delete with its messages'))];
    },
    item(m, s) {
      const item = m.items()[s.index], edit = change => commit(model => { change(model.items()[s.index]); }), people = m.participants().map(p => [p.id, p.label]);
      if (item.t === 'note') return [textField('Note text', item.text, value => setText(s, value), { rows:3 }), pick('Position', item.side, [['over', 'Over'], ['left of', 'Left of'], ['right of', 'Right of']], value => edit(i => { i.side = value; if (value !== 'over') i.ids = i.ids.slice(0, 1); })), pick('Participant', item.ids.join(','), people, value => edit(i => { i.ids = value.split(','); })), actions(labelledButton('copy', 'Duplicate', duplicate), removeButton())];
      return [textField('Text', item.text, value => setText(s, value)), pick('From', item.from, people, value => edit(i => { i.from = value; })), pick('To', item.to, people, value => edit(i => { i.to = value; })), pick('Arrow', item.arrow, SEQUENCE_ARROWS, value => edit(i => { i.arrow = value; })), pick('Activation', item.mark || '', [['', 'None'], ['+', 'Receiver becomes active'], ['-', 'Sender finishes']], value => edit(i => { i.mark = value; })),
        choices('Wrap in', KINDS.sequence.palette.filter(i => i.wrap).map(i => iconButton(i.icon, i.label, () => dropSequence(i, { index:s.index })))), actions(labelledButton('swap', 'Reverse', () => edit(i => { [i.from, i.to] = [i.to, i.from]; })), labelledButton('copy', 'Duplicate', duplicate), removeButton())];
    },
    caption(m, s) {
      const c = m.captions()[s.index]; return [textField(c.t === 'section' ? 'Branch condition' : 'Condition', c.text, value => setText(s, value)), c.t === 'block' && pick('Frame', c.kind, [['loop', 'Loop'], ['alt', 'If / else'], ['opt', 'Optional'], ['par', 'Parallel'], ['break', 'Break'], ['critical', 'Critical']], value => commit(model => { model.captions()[s.index].kind = value; })), actions(removeButton(c.t === 'section' ? 'Remove branch line' : 'Remove frame, keep contents'))];
    }
  };
  function declared(model, id) { if (!model.st.some(s => s.t === 'node' && s.id === id)) model.insert({ t:'node', id }, null); }

  /* ---------- Export ---------- */
  function standaloneSvg() {
    const copy = S.svg.cloneNode(true); copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); copy.setAttribute('width', S.size.w); copy.setAttribute('height', S.size.h); copy.style.maxWidth = '';
    return new XMLSerializer().serializeToString(copy);
  }
  async function exportAs(format) {
    await flushCode(); if (!S?.svg) return; const markup = standaloneSvg(), { w, h:height } = S.size; let blob = new Blob([markup], { type:'image/svg+xml' });
    try {
      if (format === 'png') {
        const image = new Image(), url = URL.createObjectURL(blob);
        try { await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; image.src = url; }); } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
        const scale = Math.min(3, 8000 / Math.max(w, height)), canvas = h('canvas', { width:Math.ceil(w * scale), height:Math.ceil(height * scale) }), context = canvas.getContext('2d');
        context.fillStyle = document.body.classList.contains('dark') ? '#1f2937' : '#ffffff'; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(image, 0, 0, canvas.width, canvas.height);
        blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      }
      const saved = await saveBlob(blob, `diagram.${format}`); if (saved !== false) toast(`Diagram saved as ${format.toUpperCase()}`);
    } catch (error) { console.error('Diagram export:', error); toast('Could not export this diagram.'); }
  }

  root.DiagramStudio = Object.freeze({ open, mount, unmount, expand, configure:options => { saveBlob = options.saveBlob; }, get isOpen() { return !!S && !S.live; } });
})(globalThis);
