/* Draws chemical structures written in the syntax of LaTeX's chemfig package, as SVG. This is an independent
   implementation of the parts used in teaching: atoms, every bond type, angles, branches, rings, hooks, charges,
   lone pairs, named molecules and one-line reaction schemes. Anything else is reported rather than drawn wrongly. */
(function (root) {
  'use strict';
  const FONT = 15, BOND = 3 * FONT, GAP = .2 * FONT, LINE = 1.25; // chemfig's own proportions: 3em bonds, 2pt gaps
  const rad = angle => angle * Math.PI / 180, norm = angle => ((angle % 360) + 360) % 360, round = value => Math.round(value * 100) / 100;
  const escapeXml = text => String(text).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' })[c]);
  class ChemfigError extends Error {}
  const fail = message => { throw new ChemfigError(message); };

  /* ---------- Reading ---------- */
  /* Returns the text inside a bracket pair that opens at a position, and where it ends. */
  function group(text, at, open = '{', close = '}') {
    if (text[at] !== open) fail(`Expected “${open}”${text.slice(at, at + 12) ? ` before “${text.slice(at, at + 12)}”` : ' at the end'}`); let depth = 0;
    for (let i = at; i < text.length; i++) {
      if (text[i] === '\\') { i++; continue; } if (text[i] === '{' && open !== '{') { i = group(text, i).end - 1; continue; }
      if (text[i] === open) depth++; else if (text[i] === close && --depth === 0) return { body:text.slice(at + 1, i), end:i + 1 };
    }
    fail(`A “${open}” is never closed`);
  }
  /* Splits on commas that are not inside braces. */
  function commas(text) { const parts = ['']; let depth = 0; for (const c of text) { if (c === '{') depth++; if (c === '}') depth--; if (c === ',' && !depth) parts.push(''); else parts[parts.length - 1] += c; } return parts.map(part => part.trim()); }

  /* ---------- Text such as H_3, SO_4^{2-} or \color{red}O ---------- */
  const SYMBOLS = { oplus:'⊕', ominus:'⊖', alpha:'α', beta:'β', gamma:'γ', delta:'δ', Delta:'Δ', lambda:'λ', mu:'μ', nu:'ν', pi:'π', sigma:'σ', cdot:'·', bullet:'•', circ:'°', degree:'°', times:'×', pm:'±', rightarrow:'→', to:'→', uparrow:'↑', downarrow:'↓', infty:'∞', dots:'…', ldots:'…', prime:'′', ',':'\u2009', ';':'\u2005', ' ':' ', '%':'%', '&':'&', '#':'#', _:'_', '{':'{', '}':'}', quad:'\u2003' };
  const SILENT = new Set(['scriptstyle', 'scriptscriptstyle', 'textstyle', 'displaystyle', 'small', 'footnotesize', 'scriptsize', 'tiny', 'normalsize', 'large', 'bf', 'it', 'rm', 'sf', 'left', 'right', 'relax', 'strut']);
  const WRAPPERS = new Set(['mathrm', 'text', 'textrm', 'mbox', 'hbox', 'mathsf', 'textsf', 'ensuremath', 'mathbf', 'textbf', 'mathit', 'textit', 'phantom', 'vphantom', 'ce']);
  const COLOURS = new Set('red green blue cyan magenta yellow black gray grey white darkgray lightgray brown lime olive orange pink purple teal violet'.split(' '));
  const colour = name => { const base = name.trim().split('!')[0]; if (!COLOURS.has(base)) fail(`Unknown colour “${name.trim()}”`); return base === 'green' ? '#15803d' : base === 'yellow' ? '#ca8a04' : base; };
  const WIDE = { A:667, B:667, C:722, D:722, E:667, F:611, G:778, H:722, I:278, J:500, K:667, L:556, M:833, N:722, O:778, P:667, Q:778, R:722, S:667, T:611, U:722, V:667, W:944, X:667, Y:667, Z:611, c:500, f:278, i:222, j:222, k:500, l:222, m:833, r:333, s:500, t:278, v:500, w:722, x:500, y:500, z:500, ' ':278, '.':278, ',':278, ':':278, '(':333, ')':333, '[':278, ']':278, "'":191, '/':278, '+':584, '−':584, '=':584, '•':350, '·':278, '°':400, '⊕':760, '⊖':760, '→':1000, '\u2009':150, '\u2005':250, '\u2003':1000 };
  const widthOf = (text, size) => [...text].reduce((sum, c) => sum + (WIDE[c] ?? 556), 0) / 1000 * size;

  function richText(source, state = {}) {
    const parts = [], text = source.replace(/\$/g, ''); let ink = state.ink, i = 0; const add = (t, extra = {}) => { const last = parts.at(-1); if (last && !last.level && !extra.level && last.ink === ink && !state.level) last.text += t; else parts.push({ text:t, level:state.level || 0, ink, ...extra }); };
    while (i < text.length) {
      const c = text[i];
      if (c === '_' || c === '^') {
        i++; while (text[i] === ' ') i++; let inner; if (text[i] === '{') { const g = group(text, i); inner = g.body; i = g.end; } else if (text[i] === '\\') { const m = /^\\([A-Za-z]+|.)/.exec(text.slice(i)); inner = m[0]; i += m[0].length; } else inner = text[i++] || '';
        const flat = richText(inner, { ink }).map(p => p.text).join(''); parts.push({ text:flat, level:c === '_' ? -1 : 1, ink });
      } else if (c === '{') { const g = group(text, i); for (const p of richText(g.body, { ink })) p.level ? parts.push(p) : add(p.text, p.ink !== ink ? { ink:p.ink } : {}); i = g.end; }
      else if (c === '\\') {
        const m = /^\\([A-Za-z]+|[\s\S])\s*/.exec(text.slice(i)); const name = m[1]; i += /^[A-Za-z]/.test(name) ? m[0].length : 2;
        if (name === 'color') { const g = group(text, i); ink = colour(g.body); i = g.end; }
        else if (name === 'textcolor') { const g = group(text, i), h = group(text, g.end); for (const p of richText(h.body, { ink:colour(g.body) })) parts.push(p); i = h.end; }
        else if (WRAPPERS.has(name)) { if (text[i] === '{') { const g = group(text, i); if (!/phantom/.test(name)) for (const p of name === 'ce' ? formula(g.body) : richText(g.body, { ink })) p.level ? parts.push(p) : add(p.text); i = g.end; } }
        else if (name in SYMBOLS) add(SYMBOLS[name]); else if (!SILENT.has(name)) fail(`\\${name} is not supported in a structure`);
      } else { add(c === '-' ? '−' : c === '~' ? '\u00a0' : c === '\n' ? ' ' : c === "'" ? '′' : c); i++; }
    }
    return parts;
  }
  /* Plain formulas such as H2O and SO4^2- inside a scheme. */
  const formula = text => richText(text.replace(/([A-Za-z)\]])(\d+)/g, '$1_{$2}').replace(/\^(\d*[+-])/g, '^{$1}'));
  /* Lays a line of text out from x = 0 on its baseline. A superscript straight after a subscript sits above it. */
  function layoutText(parts, size = FONT) {
    let x = 0, start = 0, top = .72 * size, bottom = 0; const runs = [];
    parts.forEach((part, i) => {
      const small = part.level ? size * .7 : size, width = widthOf(part.text, small), before = parts[i - 1]; if (part.level && before?.level === -part.level) x = Math.min(x, start); else start = x;
      const from = part.level && before?.level === -part.level ? start : x; runs.push({ text:part.text, x:from, y:part.level === 1 ? -.36 * size : part.level === -1 ? .2 * size : 0, size:small, ink:part.ink }); x = Math.max(from + width, x, ...(part.level && before?.level === -part.level ? [start + widthOf(before.text, small)] : [])); if (part.level === 1) top = Math.max(top, .88 * size); if (part.level === -1) bottom = Math.max(bottom, .22 * size);
    });
    return { runs, width:x, top, bottom };
  }

  /* ---------- Atoms ---------- */
  const MARKS = { '.':'dot', ':':'pair', '|':'bar', '"':'box' };
  function readCharge(text, at, name) {
    if (text[at] === '[') at = group(text, at, '[', ']').end; const spec = group(text, at), marks = [];
    if (name === 'lewis' || name === 'Lewis') {
      const split = spec.body.indexOf(','); if (split < 0) fail('\\lewis needs a position and an atom, as in \\lewis{0:2:,O}');
      for (const m of spec.body.slice(0, split).matchAll(/([0-7])([.:|]?)/g)) marks.push({ angle:m[1] * 45, kind:m[2] ? MARKS[m[2]] : 'bar' }); return { body:spec.body.slice(split + 1), marks, end:spec.end };
    }
    for (const item of commas(spec.body)) { const m = /^\s*([^=:]+)(?::[^=]*)?=([\s\S]*)$/.exec(item); if (!m || isNaN(m[1])) fail('\\charge needs angles, as in \\charge{90=\\:}{O}'); const dot = /^\s*\\([.:|"])\s*$/.exec(m[2]); marks.push(dot ? { angle:Number(m[1]), kind:MARKS[dot[1]] } : { angle:Number(m[1]), text:m[2] }); }
    const atom = group(text, spec.end); return { body:atom.body, marks, end:atom.end };
  }
  /* A group such as CH_3 is several atoms, C and H_3: each capital letter starts a new one, and so does "|". */
  function readAtoms(text, at) {
    const atoms = []; let i = at, current = null; const begin = () => { current = { source:'', marks:[] }; atoms.push(current); };
    while (i < text.length) {
      const c = text[i]; if ('-=~<>()?!'.includes(c) || (c === '*' && /[*\d[]/.test(text[i + 1] || ''))) break;
      if (c === '|') { begin(); i++; continue; }
      if (c === '@') { i++; if (text[i] === '{') i = group(text, i).end; continue; }
      if (/\s/.test(c)) { i++; continue; }
      const command = /^\\([A-Za-z]+)\s*/.exec(text.slice(i));
      if (command && ['charge', 'Charge', 'lewis', 'Lewis'].includes(command[1])) { const read = readCharge(text, i + command[0].length, command[1]); if (!current || current.source) begin(); current.source += `{${read.body}}`; current.marks.push(...read.marks); i = read.end; continue; }
      if (command && ['chemabove', 'chembelow', 'Chemabove', 'Chembelow'].includes(command[1])) { let j = i + command[0].length; if (text[j] === '[') j = group(text, j, '[', ']').end; const body = group(text, j), mark = group(text, body.end); if (!current || current.source) begin(); current.source += `{${body.body}}`; current.marks.push({ angle:/above/.test(command[1]) ? 90 : 270, text:mark.body }); i = mark.end; continue; }
      if (command && ['chemmove', 'polymerdelim', 'definesubmol', 'arrow', 'schemestart'].includes(command[1])) fail(`\\${command[1]} is not supported inside a molecule`);
      if (/[A-Z]/.test(c) || !current) begin();
      if (c === '{') { const g = group(text, i); current.source += text.slice(i, g.end); i = g.end; }
      else if (c === '^' || c === '_') { let j = i + 1; while (text[j] === ' ') j++; const end = text[j] === '{' ? group(text, j).end : text[j] === '\\' ? j + /^\\([A-Za-z]+|.)/.exec(text.slice(j))[0].length : j + 1; current.source += text.slice(i, end); i = end; }
      else if (command) { let end = i + command[0].length; while (text[end] === '{') end = group(text, end).end; current.source += text.slice(i, end); i = end; }
      else if (c === '\\') { current.source += text.slice(i, i + 2); i += 2; } else { current.source += c; i++; }
    }
    if (!atoms.length) begin(); return { atoms, end:i };
  }

  /* ---------- Bonds ---------- */
  const BONDS = ['>:', '<:', '>|', '<|', '-', '=', '~', '>', '<'], NUMBERED = ['-', '=', '~', '>', '<', '>:', '<:', '>|', '<|'];
  function bondStyle(text) {
    const style = {}; if (!text) return style;
    for (const raw of commas(text.replace(/^\{([\s\S]*)\}$/, '$1'))) {
      const item = raw.trim(); let m; if (!item || item === 'solid') continue;
      if (item === 'draw=none') style.hidden = true; else if ((m = /^line width\s*=\s*([\d.]+)\s*(pt|mm)?$/.exec(item))) style.width = Math.min(12, Number(m[1]) * (m[2] === 'mm' ? 2.85 : 1) * FONT / 10);
      else if (/^(densely |loosely )?dash/.test(item)) style.dash = '4 3'; else if (/^(densely |loosely )?dot/.test(item)) style.dash = '1.3 2.8'; else if (item === 'thick' || item === 'very thick' || item === 'ultra thick') style.width = item === 'thick' ? 2 : 3;
      else if (['->', '-stealth', '-latex'].includes(item)) style.head = true; else if (['<-', 'stealth-', 'latex-'].includes(item)) style.tail = true; else if (item === '<->') style.head = style.tail = true;
      else if ((m = /^(?:draw\s*=\s*|color\s*=\s*)?([a-z]+)(?:!.*)?$/.exec(item)) && COLOURS.has(m[1])) style.ink = colour(m[1]); else fail(`Bond option “${item}” is not supported`);
    }
    return style;
  }
  function readBond(text, at) {
    const type = BONDS.find(bond => text.startsWith(bond, at)); if (!type) return null; let i = at + type.length, side = 0, options = []; if (type === '=' && /[\^_]/.test(text[i] || '')) side = text[i++] === '^' ? 1 : -1;
    while (/\s/.test(text[i] || '')) i++; if (text[i] === '[') { const g = group(text, i, '[', ']'); options = commas(g.body); i = g.end; } return { type, side, options, end:i };
  }
  function readAngle(text, previous) {
    if (!text) return null; const m = /^(::?)?\s*([+-]?\d*\.?\d+)$/.exec(text.replace(/\s/g, '')); if (!m) fail(`“${text}” is not an angle`); return m[1] === '::' ? previous + Number(m[2]) : m[1] ? Number(m[2]) : Number(m[2]) * 45;
  }

  /* ---------- Placing ---------- */
  /* Sets a group's atoms side by side with one of them centred on a point. */
  function placeAtoms(list, anchor, x, y) {
    const placed = list.map(({ source, marks = [] }) => { const line = layoutText(richText(source)); return { source, empty:!line.runs.some(run => run.text.trim()), line, marks, x:0, y }; }), centre = i => placed.slice(0, i).reduce((sum, a) => sum + a.line.width, 0) + placed[i].line.width / 2, shift = x - centre(anchor);
    placed.forEach((atom, i) => { atom.x = centre(i) + shift; atom.group = placed; }); return placed;
  }
  function molecule(source, submols) {
    const atoms = [], bonds = [], circles = [], hooks = new Map(); let expansions = 0;
    const expand = text => text.replace(/!\s*(?:\{([^{}]*)\}|\\?([A-Za-z]+))/g, (_, braced, bare) => { const name = (braced ?? bare).trim(); if (!submols.has(name)) fail(`“!{${name}}” has not been defined with \\definesubmol`); if (++expansions > 200) fail('These \\definesubmol names refer to each other in a loop'); return expand(submols.get(name)); });
    const text = expand(source.replace(/%.*$/gm, ''));

    function addGroup(list, anchor, x, y) {
      const placed = placeAtoms(list, anchor, x, y); atoms.push(...placed); if (atoms.length > 600) fail('This structure is too large to draw'); return placed;
    }
    /* chemfig joins the nearest ends: rightward bonds leave the last atom and reach the first, leftward ones the reverse.
       Upright bonds leave the first atom and reach the first. */
    const leavesLast = angle => { const a = norm(angle); return a < 89.999 || a > 270.001; }, reachesFirst = angle => { const a = norm(angle); return a <= 90.001 || a >= 269.999; };
    const pick = (list, wanted, fallback, what) => { if (!wanted) return fallback; const index = Number(wanted) - 1; if (!list[index]) fail(`There is no atom ${wanted} to ${what}`); return index; };

    /* context: { group, previous, base, rotate, length, outward, ring } — the state a branch starts from. */
    function chain(code, context) {
      let i = 0, group_ = context.group, previous = context.previous, defaults = context.defaults || [], arrival = context.arrival || 0, arrived = context.arrived || false, turned = null; const space = () => { while (/\s/.test(code[i] || '')) i++; };
      space(); if (code[i] === '[') { const g = group(code, i, '[', ']'); defaults = commas(g.body).map((value, k) => value || defaults[k] || ''); i = g.end; }
      if (!group_) { const read = readAtoms(code, i); group_ = addGroup(read.atoms, 0, 0, 0); i = read.end; }
      while (true) {
        space(); if (i >= code.length) return;
        if (code[i] === '(') { const g = group(code, i, '(', ')'); i = g.end; chain(g.body, { group:group_, arrival, previous:previous ?? 0, defaults, base:context.base, outward:context.base !== undefined }); continue; }
        if (code[i] === '?') { i++; let options = []; if (code[i] === '[') { const g = group(code, i, '[', ']'); options = commas(g.body); i = g.end; } hook(options, group_.at(-1)); continue; }
        if (code[i] === '*') {
          const aromatic = code[i + 1] === '*'; i += aromatic ? 2 : 1; let arc = null; if (code[i] === '[') { const g = group(code, i, '[', ']'); arc = commas(g.body); i = g.end; }
          const size = /^\d+/.exec(code.slice(i))?.[0]; if (!size || size < 3 || size > 20) fail('A ring needs a size from 3 to 20, as in *6(-=-=-=)'); i += size.length; space(); const g = group(code, i, '(', ')'); i = g.end;
          const n = Number(size), step = 360 / n, turn = !arrived && defaults[0] ? readAngle(defaults[0], 0) : 0, into = arrived ? previous : context.outward ? context.base : null;
          ring(g.body, { group:group_, arrival, n, alpha:into === null || into === undefined ? -90 + step + turn : into - 90 + step / 2, defaults, aromatic, arc }); continue;
        }
        const bond = readBond(code, i); if (!bond) fail(`Unexpected “${code.slice(i, i + 12)}”`); i = bond.end;
        const option = k => bond.options[k] || defaults[k] || '', own = bond.options[0], angle = own ? readAngle(own, previous ?? 0) : context.base !== undefined && !defaults[0] ? context.base : readAngle(defaults[0] || '', previous ?? turned ?? 0) ?? 0;
        const read = readAtoms(code, i); i = read.end; const from = pick(group_, bond.options[2], leavesLast(angle) ? group_.length - 1 : 0, 'leave from'), to = pick(read.atoms, bond.options[3], reachesFirst(angle) ? 0 : read.atoms.length - 1, 'reach'), length = lengthOf(option(1)), start = group_[from];
        const next = addGroup(read.atoms, to, start.x + Math.cos(rad(angle)) * length, start.y - Math.sin(rad(angle)) * length); join(start, next[to], bond, option(4)); group_ = next; arrival = to; previous = angle; arrived = true; turned = angle;
      }
    }
    const lengthOf = text => { if (!text) return BOND; const value = Number(text); if (isNaN(value) || value < 0 || value > 20) fail(`“${text}” is not a bond length`); return value * BOND; };
    function join(from, to, bond, style, centre = null) { bonds.push({ from, to, type:bond.type, side:bond.side, centre, style:style || '', ...bondStyle(style) }); }
    function hook([name = 'a', kind, style], atom) {
      const key = name || 'a', first = hooks.get(key); if (!first) { hooks.set(key, atom); return; }
      const plain = (kind || '-').replace(/^\{([\s\S]*)\}$/, '$1').trim(), type = /^\d$/.test(plain) ? NUMBERED[plain - 1] : plain; if (!BONDS.includes(type)) fail(`“${plain}” is not a bond`); join(first, atom, { type, side:0 }, style);
    }
    function ring(code, { group:start, arrival, n, alpha, defaults, aromatic, arc }) {
      const step = 360 / n, home = start[arrival] || start[0]; let i = 0, k = 0, here = start, anchor = arrival, size = null; const space = () => { while (/\s/.test(code[i] || '')) i++; };
      const middle = () => { const r = (size ?? lengthOf(defaults[1])) / (2 * Math.sin(Math.PI / n)), a = rad(alpha + 90 - step / 2); return { x:home.x + Math.cos(a) * r, y:home.y - Math.sin(a) * r, r }; };
      while (true) {
        space(); if (i >= code.length) break; const ahead = alpha + k * step, outward = ahead - 90 - step / 2;
        if (code[i] === '(') { const g = group(code, i, '(', ')'); i = g.end; chain(g.body, { group:here, arrival:anchor, previous:ahead - step, base:outward, defaults:['', ...defaults.slice(1)], outward:true }); continue; }
        if (code[i] === '?') { i++; let options = []; if (code[i] === '[') { const g = group(code, i, '[', ']'); options = commas(g.body); i = g.end; } hook(options, here.at(-1)); continue; }
        if (code[i] === '*') { // a fused ring: it shares the side that this ring draws next
          const round_ = code[i + 1] === '*'; i += round_ ? 2 : 1; const m = /^\d+/.exec(code.slice(i)); if (!m || m[0] < 3 || m[0] > 20) fail('A ring needs a size from 3 to 20, as in *6(-=-=-=)'); i += m[0].length; const g = group(code, i, '(', ')'); i = g.end; ring(g.body, { group:here, arrival:anchor, n:Number(m[0]), alpha:ahead + 180 + 360 / m[0], defaults, aromatic:round_, arc:null }); continue;
        }
        const bond = readBond(code, i); if (!bond) fail(`Unexpected “${code.slice(i, i + 12)}” in a ring`); i = bond.end; if (k >= n) fail(`This ring of ${n} has more than ${n} bonds`);
        const length = lengthOf(bond.options[1] || defaults[1]); size ??= length; const from = here[pick(here, bond.options[2], anchor, 'leave from')], centre = middle();
        if (k === n - 1) { join(from, home, bond, bond.options[4] || defaults[4], centre); const rest = readAtoms(code, i); if (rest.atoms.some(a => a.source.trim())) fail(`This ring of ${n} has more than ${n} atoms`); i = rest.end; here = start; anchor = arrival; k++; continue; }
        const read = readAtoms(code, i); i = read.end; const to = pick(read.atoms, bond.options[3], reachesFirst(ahead) ? 0 : read.atoms.length - 1, 'reach'), next = addGroup(read.atoms, to, from.x + Math.cos(rad(ahead)) * length, from.y - Math.sin(rad(ahead)) * length); join(from, next[to], bond, bond.options[4] || defaults[4], centre); here = next; anchor = to; k++;
      }
      if (aromatic) { const m = middle(); circles.push({ x:m.x, y:m.y, r:m.r * Math.cos(Math.PI / n) - .3 * FONT, arc:arc && arc[0] !== '' && arc[1] ? [Number(arc[0]), Number(arc[1])] : null }); }
    }
    chain(text, {}); return { atoms, bonds, circles };
  }

  /* ---------- Drawing ---------- */
  class Canvas {
    constructor() { this.out = []; this.box = { l:Infinity, t:Infinity, r:-Infinity, b:-Infinity }; }
    reach(x, y, margin = 0) { const b = this.box; b.l = Math.min(b.l, x - margin); b.r = Math.max(b.r, x + margin); b.t = Math.min(b.t, y - margin); b.b = Math.max(b.b, y + margin); }
    line(x1, y1, x2, y2, { width = LINE, ink, dash, head, tail } = {}) {
      this.reach(x1, y1, width / 2); this.reach(x2, y2, width / 2); const paint = ink || 'currentColor', length = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / length, uy = (y2 - y1) / length, tip = 7;
      const ends = [[head, x2, y2, 1], [tail, x1, y1, -1]].filter(([on]) => on); if (head) { x2 -= ux * tip * .7; y2 -= uy * tip * .7; } if (tail) { x1 += ux * tip * .7; y1 += uy * tip * .7; }
      this.out.push(`<line x1="${round(x1)}" y1="${round(y1)}" x2="${round(x2)}" y2="${round(y2)}" stroke="${paint}" stroke-width="${round(width)}" stroke-linecap="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`);
      for (const [, x, y, way] of ends) this.polygon([[x, y], [x - way * ux * tip - uy * 2.8, y - way * uy * tip + ux * 2.8], [x - way * ux * tip + uy * 2.8, y - way * uy * tip - ux * 2.8]], { ink });
    }
    polygon(points, { ink, hollow, width = 1 } = {}) { points.forEach(([x, y]) => this.reach(x, y, 1)); const paint = ink || 'currentColor'; this.out.push(`<polygon points="${points.map(p => p.map(round).join(',')).join(' ')}" fill="${hollow ? 'none' : paint}" stroke="${paint}" stroke-width="${width}" stroke-linejoin="round"/>`); }
    dot(x, y, r = 1.35) { this.reach(x, y, r); this.out.push(`<circle cx="${round(x)}" cy="${round(y)}" r="${r}" fill="currentColor"/>`); }
    text(line, x, y) { this.reach(x, y - line.top); this.reach(x + line.width, y + line.bottom); for (const run of line.runs) if (run.text.trim()) this.out.push(`<text x="${round(x + run.x)}" y="${round(y + run.y)}" font-size="${round(run.size)}"${run.ink ? ` fill="${run.ink}"` : ''}>${escapeXml(run.text)}</text>`); }
  }
  const CAP = .36 * FONT; // half the height of a capital: an atom's centre above its baseline
  const extent = atom => ({ x:atom.line.width / 2, up:Math.max(CAP, atom.line.top - CAP), down:CAP + atom.line.bottom });
  /* How far along a direction a bond must start to clear the atom's letters. */
  function clearance(atom, dx, dy) { if (atom.empty) return 0; const e = extent(atom), v = dy > 0 ? e.down : e.up; return Math.min(Math.abs(dx) < 1e-6 ? Infinity : e.x / Math.abs(dx), Math.abs(dy) < 1e-6 ? Infinity : v / Math.abs(dy)) + GAP; }
  function drawMolecule(canvas, { atoms, bonds, circles }, ox, oy) {
    for (const bond of bonds) {
      if (bond.hidden) { canvas.reach(bond.to.x + ox, bond.to.y + oy); continue; } const dx = bond.to.x - bond.from.x, dy = bond.to.y - bond.from.y, length = Math.hypot(dx, dy); if (length < .5) continue; const ux = dx / length, uy = dy / length, a = clearance(bond.from, ux, uy), b = length - clearance(bond.to, -ux, -uy); if (b <= a) continue;
      const point = (along, off = 0) => [bond.from.x + ux * along + uy * off + ox, bond.from.y + uy * along - ux * off + oy], style = { width:bond.width, ink:bond.ink, dash:bond.dash, head:bond.head, tail:bond.tail }, rule = (off, from = a, to = b) => canvas.line(...point(from, off), ...point(to, off), style), apart = .17 * FONT + LINE / 2; // off > 0 is to the left of the bond
      if (bond.type === '-') rule(0);
      else if (bond.type === '~') { rule(0); rule(apart * 1.25); rule(-apart * 1.25); }
      else if (bond.type === '=') {
        let side = bond.side; if (bond.centre && !side) side = (bond.centre.x - bond.from.x) * uy - (bond.centre.y - bond.from.y) * ux > 0 ? 1 : -1;
        if (!side) { rule(apart * .75); rule(-apart * .75); } else { const trim = .28 * FONT; rule(0); rule(side * apart * 1.7, Math.max(a, bond.from.empty ? trim : a), Math.min(b, bond.to.empty ? length - trim : b)); }
      } else {
        const wide = .17 * FONT, narrow = bond.type[0] === '<' ? a : b, broad = bond.type[0] === '<' ? b : a, kind = bond.type[1];
        if (kind === ':') { const count = Math.max(4, Math.round((b - a) / 3.6)); for (let i = 0; i <= count; i++) { const along = narrow + (broad - narrow) * i / count, half = wide * Math.max(.18, i / count); canvas.line(...point(along, half), ...point(along, -half), { ink:bond.ink, width:1.1 }); } }
        else canvas.polygon([point(narrow), point(broad, wide), point(broad, -wide)], { ink:bond.ink, hollow:kind === '|', width:kind === '|' ? 1.1 : .4 });
      }
    }
    for (const c of circles) { canvas.reach(c.x + ox, c.y + oy, c.r); if (c.arc) { const [p, q] = c.arc.map(angle => [round(c.x + ox + c.r * Math.cos(rad(angle))), round(c.y + oy - c.r * Math.sin(rad(angle)))]); canvas.out.push(`<path d="M${p.join(' ')}A${round(c.r)} ${round(c.r)} 0 ${Math.abs(c.arc[1] - c.arc[0]) > 180 ? 1 : 0} ${c.arc[1] > c.arc[0] ? 0 : 1} ${q.join(' ')}" fill="none" stroke="currentColor" stroke-width="${LINE}"/>`); } else canvas.out.push(`<circle cx="${round(c.x + ox)}" cy="${round(c.y + oy)}" r="${round(c.r)}" fill="none" stroke="currentColor" stroke-width="${LINE}"/>`); }
    for (const atom of atoms) {
      const x = atom.x + ox, y = atom.y + oy; if (atom.empty) canvas.reach(x, y, LINE / 2); else canvas.text(atom.line, x - atom.line.width / 2, y + CAP);
      for (const mark of atom.marks) {
        const cx = Math.cos(rad(mark.angle)), cy = -Math.sin(rad(mark.angle)), e = extent(atom), away = Math.min(Math.abs(cx) < 1e-6 ? Infinity : e.x / Math.abs(cx), Math.abs(cy) < 1e-6 ? Infinity : CAP / Math.abs(cy)), at = Math.min(away, Math.hypot(e.x, CAP)) + 3;
        if (mark.text !== undefined) { const line = layoutText(richText(mark.text), FONT * .7), far = at + Math.abs(cx) * line.width / 2 + Math.abs(cy) * FONT * .25; canvas.text(line, x + cx * far - line.width / 2, y + cy * far + FONT * .25); continue; }
        const mx = x + cx * at, my = y + cy * at, px = -cy, py = cx, half = 2.5;
        if (mark.kind === 'dot') canvas.dot(mx, my); else if (mark.kind === 'pair') { canvas.dot(mx + px * half, my + py * half); canvas.dot(mx - px * half, my - py * half); } else if (mark.kind === 'bar') canvas.line(mx + px * 4, my + py * 4, mx - px * 4, my - py * 4, { width:1.2 }); else canvas.polygon([[mx + px * 4 - cx, my + py * 4 - cy], [mx - px * 4 - cx, my - py * 4 - cy], [mx - px * 4 + cx * 2, my - py * 4 + cy * 2], [mx + px * 4 + cx * 2, my + py * 4 + cy * 2]], { hollow:true });
      }
    }
  }

  /* ---------- Names, schemes and whole sources ---------- */
  function measure(shape) { const probe = new Canvas(); drawMolecule(probe, shape, 0, 0); return probe.box; }
  function readPiece(text, at, submols) {
    const m = /^\\(chemfig|chemname)\*?\s*/.exec(text.slice(at)); let i = at + m[0].length; while (text[i] === '[') { i = group(text, i, '[', ']').end; while (/\s/.test(text[i] || '')) i++; } const first = group(text, i);
    if (m[1] === 'chemfig') { const shape = molecule(first.body, submols); return { shape, box:measure(shape), end:first.end }; }
    const inner = first.body.trim(); if (!/^\\chemfig/.test(inner)) fail('\\chemname needs a \\chemfig first'); const piece = readPiece(inner, 0, submols), name = group(text, first.end); return { ...piece, name:layoutText(richText(name.body.replace(/\\\\/g, ' ')), FONT * .9), end:name.end };
  }
  function drawPiece(canvas, piece, ox, oy) { drawMolecule(canvas, piece.shape, ox, oy); }
  function drawName(canvas, piece, ox, y) { if (piece.name) canvas.text(piece.name, ox + (piece.box.l + piece.box.r) / 2 - piece.name.width / 2, y); }
  function drawArrow(canvas, kind, above, below, x, y) {
    const labels = [above, below].map(text => text ? layoutText(richText(text), FONT * .75) : null), length = Math.max(BOND * 1.15, ...labels.map(l => l ? l.width + 18 : 0)), end = x + length;
    if (kind === '0') { /* only space */ } else if (kind === '<=>' || kind === '<=>>' || kind === '<<=>') { const half = (from, to, dy) => { const way = Math.sign(to - from); canvas.line(from, y + dy, to, y + dy); canvas.line(to, y + dy, to - way * 6, y + dy * 2.1 + Math.sign(dy) * 1.2); }; half(x + (kind === '<<=>' ? 8 : 0), end - (kind === '<<=>' ? 8 : 0), -2.2); half(end - (kind === '<=>>' ? 8 : 0), x + (kind === '<=>>' ? 8 : 0), 2.2); }
    else if (kind === '->' || kind === '<-' || kind === '<->') canvas.line(x, y, end, y, { head:kind !== '<-', tail:kind !== '->' });
    else if (kind === '-/>') { canvas.line(x, y, end, y, { head:true }); canvas.line(x + length / 2 - 4, y + 5, x + length / 2 + 2, y - 5); canvas.line(x + length / 2 - 1, y + 5, x + length / 2 + 5, y - 5); } else fail(`Arrow “${kind}” is not supported`);
    if (labels[0]) canvas.text(labels[0], x + (length - labels[0].width) / 2, y - 6 - labels[0].bottom); if (labels[1]) canvas.text(labels[1], x + (length - labels[1].width) / 2, y + 6 + labels[1].top); return length;
  }
  function scheme(text, submols) {
    const items = []; let i = 0, words = ''; const flush = () => { if (words.trim()) items.push({ line:layoutText(richText(words.trim())) }); words = ''; };
    while (i < text.length) {
      const rest = text.slice(i); if (/^\\chem(fig|name)/.test(rest)) { flush(); const piece = readPiece(text, i, submols); items.push({ piece }); i = piece.end; continue; }
      if (rest.startsWith('\\+')) { flush(); i += 2; if (text[i] === '{') i = group(text, i).end; items.push({ plus:true }); continue; }
      const arrow = /^\\arrow\s*(?:\([^)]*\))?\s*/.exec(rest);
      if (arrow) {
        flush(); i += arrow[0].length; let kind = '->', labels = []; if (text[i] === '{') { const g = group(text, i); i = g.end; const m = /^([^[]*)([\s\S]*)$/.exec(g.body.trim()); kind = m[1].trim() || '->'; let j = 0; const options = m[2].trim(); while (options[j] === '[') { const label = group(options, j, '[', ']'); labels.push(label.body.replace(/^\s*\*\{?[^{}[\]]*\}?/, '')); j = label.end; } }
        while (/\s/.test(text[i] || '')) i++; if (text[i] === '[') { const g = group(text, i, '[', ']'); if (Number(commas(g.body)[0] || 0) !== 0) fail('Only horizontal arrows are supported. Put each line of the scheme in its own block'); i = g.end; } items.push({ kind, labels }); continue;
      }
      const command = /^\\([A-Za-z]+)/.exec(rest); if (command && ['subscheme', 'chemleft', 'chemright', 'merge', 'chemmove', 'setcharge'].includes(command[1])) fail(`\\${command[1]} is not supported`); if (command) { words += command[0]; i += command[0].length; continue; } words += text[i++];
    }
    flush(); const canvas = new Canvas(), bottom = Math.max(0, ...items.map(item => item.piece ? item.piece.box.b : 0)); let x = 0, before = null;
    for (const item of items) {
      const space = before ? (item.kind || before.kind ? 12 : 10) : 0; x += space; const names = item.piece?.name, pad = names ? Math.max(0, (names.width - (item.piece.box.r - item.piece.box.l)) / 2) : 0;
      // Each molecule is centred on the scheme's axis by its own height, so arrows meet it in the middle.
      if (item.piece) { const { box } = item.piece, oy = -(box.t + box.b) / 2; drawPiece(canvas, item.piece, x + pad - box.l, oy); item.low = box.b + oy; item.ox = x + pad - box.l; x += box.r - box.l + pad * 2; } else if (item.plus) { canvas.line(x, 0, x + 9, 0); canvas.line(x + 4.5, -4.5, x + 4.5, 4.5); x += 9; } else if (item.line) { canvas.text(item.line, x, CAP); x += item.line.width; } else x += drawArrow(canvas, item.kind, item.labels[0], item.labels[1], x, 0); before = item;
    }
    const low = Math.max(0, ...items.map(item => item.low || 0)); for (const item of items) if (item.piece) drawName(canvas, item.piece, item.ox, low + FONT * 1.35); return { canvas, baseline:CAP, wide:bottom >= 0 };
  }
  /* Draws atoms and bonds that are already placed, for the structure editor. Returns SVG markup and its bounds. */
  function draw(shape) { const canvas = new Canvas(); drawMolecule(canvas, shape, 0, 0); return { markup:canvas.out.join(''), box:canvas.box }; }
  const STRUCTURE = /^\s*\\(?:chemfig|chemname|schemestart|definesubmol|setchemfig)\b/;
  /* Returns { svg, width, height, depth } with sizes in em, or throws a ChemfigError that explains the problem. */
  function render(source) {
    const submols = new Map(); let text = source.trim(), m;
    while ((m = /^\\(definesubmol|setchemfig)\s*/.exec(text))) { if (m[1] === 'setchemfig') { text = text.slice(group(text, m[0].length).end).trim(); continue; } let at = m[0].length, name; if (text[at] === '{') { const g = group(text, at); name = g.body.trim(); at = g.end; } else { const bare = /^\\?([A-Za-z]+)/.exec(text.slice(at)); if (!bare) fail('\\definesubmol needs a name'); name = bare[1]; at += bare[0].length; } if (/^\s*[\d[]/.test(text.slice(at))) fail('\\definesubmol with arguments is not supported'); while (/\s/.test(text[at] || '')) at++; const body = group(text, at); submols.set(name.replace(/^\\/, ''), body.body); text = text.slice(body.end).trim(); }
    let drawing; if (text.startsWith('\\schemestart')) { const end = text.indexOf('\\schemestop'); if (end < 0) fail('\\schemestart needs a matching \\schemestop'); if (text.slice(end + 11).trim()) fail('Nothing may follow \\schemestop'); drawing = scheme(text.slice(12, end).replace(/^\s*\[[^\]]*\]/, ''), submols); }
    else if (/^\\chem(fig|name)/.test(text)) { const pieces = []; let at = 0; while (at < text.length) { if (/\s/.test(text[at])) { at++; continue; } if (!/^\\chem(fig|name)/.test(text.slice(at))) fail(`Unexpected “${text.slice(at, at + 12)}” after a structure`); const piece = readPiece(text, at, submols); pieces.push(piece); at = piece.end; }
      if (pieces.length === 1) { const canvas = new Canvas(), [piece] = pieces; drawPiece(canvas, piece, 0, 0); drawName(canvas, piece, 0, piece.box.b + FONT * 1.35); drawing = { canvas, baseline:CAP }; } else drawing = scheme(text.replace(/(\\chem(?:fig|name))/g, '\\arrow{0}$1').replace('\\arrow{0}', ''), submols); }
    else fail('Start with \\chemfig{…}');
    const { canvas, baseline } = drawing, b = canvas.box, pad = 1.5; if (!isFinite(b.l)) fail('There is nothing to draw'); const width = b.r - b.l + pad * 2, height = b.b - b.t + pad * 2, em = value => round(value / FONT * .95) + 'em';
    return { width:width / FONT * .95, height:height / FONT * .95, svg:`<svg class="chem" xmlns="http://www.w3.org/2000/svg" viewBox="${round(b.l - pad)} ${round(b.t - pad)} ${round(width)} ${round(height)}" width="${em(width)}" height="${em(height)}" style="vertical-align:${em(-(b.b + pad - baseline))}" role="img" aria-label="Chemical structure" font-family="Arial, Helvetica, sans-serif" fill="currentColor">${canvas.out.join('')}</svg>` };
  }
  root.Chemfig = Object.freeze({
    render, draw, placeAtoms, readAtoms, bondStyle, group, extent, LENGTH:BOND, ChemfigError, isStructure:text => STRUCTURE.test(text),
    molecule:(code, submols = {}) => molecule(code, submols instanceof Map ? submols : new Map(Object.entries(submols)))
  });
})(globalThis);
