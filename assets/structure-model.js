/* The molecule behind the structure editor: atoms with positions, joined by bonds. It reads chemfig code and writes it back.
   Regular rings are written as rings (*6(-=-=-=)), everything else as bonds with angles, and leftover ring bonds as hooks.
   Angles are in degrees anticlockwise from the right, as in chemfig; y grows downwards, as on screen. */
(function (root) {
  'use strict';
  const C = root.Chemfig, L = C.LENGTH, deg = 180 / Math.PI, norm = angle => ((angle % 360) + 360) % 360, gap = (a, b) => Math.abs(norm(a - b + 180) - 180);
  const NUMBERED = ['-', '=', '~', '>', '<', '>:', '<:', '>|', '<|'], ORDER = { '=':2, '~':3 }, MIRROR = { '>':'<', '<':'>', '>:':'<:', '<:':'>:', '>|':'<|', '<|':'>|' };
  const angleTo = (a, b) => norm(Math.atan2(a.y - b.y, b.x - a.x) * deg), distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), step = (p, angle, length = L) => ({ x:p.x + Math.cos(angle / deg) * length, y:p.y - Math.sin(angle / deg) * length });
  const reverseType = type => MIRROR[type] || type;

  /* ---------- Labels ---------- */
  // How common groups are written when their bond is on the right. Hydrides such as CH_3 are turned round by rule.
  const TURNED = { COOH:'HOOC', CHO:'OHC', 'NO_2':'O_2N', CN:'NC', 'OCH_3':'H_3CO', 'CH_2OH':'HOH_2C', 'SO_3H':'HO_3S', 'COO^{-}':'^{-}OOC', 'CO_2H':'HO_2C', 'NHCH_3':'H_3CHN' };
  const FACING = Object.fromEntries(Object.entries(TURNED).map(([a, b]) => [b, a])), HYDRIDE = /^([A-Z][a-z]?)(H(?:_\d|_\{\d+\})?)$/, TURNED_HYDRIDE = /^(H(?:_\d|_\{\d+\})?)([A-Z][a-z]?)$/;
  const usual = text => { if (FACING[text]) return FACING[text]; const m = TURNED_HYDRIDE.exec(text); return m && m[2] !== 'H' ? m[2] + m[1] : text; };
  const turned = text => { if (TURNED[text]) return TURNED[text]; const m = HYDRIDE.exec(text); return m && m[1] !== 'H' ? m[2] + m[1] : null; };
  const split = text => C.readAtoms(text, 0).atoms.map(atom => atom.source);

  class Molecule {
    constructor() { this.atoms = []; this.bonds = []; this.circles = []; this.count = 0; }
    copy() { const m = new Molecule(); m.atoms = this.atoms.map(a => ({ ...a, marks:a.marks.map(k => ({ ...k })) })); m.bonds = this.bonds.map(b => ({ ...b })); m.circles = this.circles.map(c => [...c]); m.count = this.count; return m; }
    atom(id) { return this.atoms.find(a => a.id === id); }
    bond(id) { return this.bonds.find(b => b.id === id); }
    bondsOf(id) { return this.bonds.filter(b => b.a === id || b.b === id); }
    other(bond, id) { return this.atom(bond.a === id ? bond.b : bond.a); }
    between(a, b) { return this.bonds.find(x => (x.a === a && x.b === b) || (x.a === b && x.b === a)); }
    addAtom(x, y, text = '') { const atom = { id:++this.count, x, y, text, marks:[] }; this.atoms.push(atom); return atom; }
    addBond(a, b, type = '-', props = {}) { if (a === b) return null; const known = this.between(a, b); if (known) return known; const bond = { id:++this.count, a, b, type, ...props }; this.bonds.push(bond); return bond; }
    remove(ids) {
      const gone = new Set(ids); this.bonds = this.bonds.filter(b => !gone.has(b.id) && !gone.has(b.a) && !gone.has(b.b)); this.atoms = this.atoms.filter(a => !gone.has(a.id));
      this.circles = this.circles.filter(ring => ring.every((id, i) => this.between(id, ring[(i + 1) % ring.length])));
    }
    /* Joins atoms that sit on top of each other. Labels and higher bond orders win. */
    merge(reach = 5) {
      for (let i = 0; i < this.atoms.length; i++) for (let j = this.atoms.length - 1; j > i; j--) {
        const keep = this.atoms[i], drop = this.atoms[j]; if (distance(keep, drop) > reach) continue; if (!keep.text) keep.text = drop.text; if (!keep.marks.length) keep.marks = drop.marks;
        for (const bond of this.bonds) { if (bond.a === drop.id) bond.a = keep.id; if (bond.b === drop.id) bond.b = keep.id; } this.circles = this.circles.map(ring => ring.map(id => id === drop.id ? keep.id : id)); this.atoms.splice(j, 1);
      }
      const seen = new Map(); this.bonds = this.bonds.filter(bond => { if (bond.a === bond.b) return false; const key = [bond.a, bond.b].sort((x, y) => x - y).join(), first = seen.get(key); if (!first) { seen.set(key, bond); return true; } if ((ORDER[bond.type] || 1) > (ORDER[first.type] || 1)) first.type = bond.type; return false; });
      const rings = new Set(); this.circles = this.circles.filter(ring => { const key = [...ring].sort((x, y) => x - y).join(); return !rings.has(key) && rings.add(key); });
    }

    /* ---------- Shape on the page ---------- */
    /* The label as drawn, turned round when every bond is on its right, and which of its atoms carries the bonds. */
    label(atom, hooked = false) {
      const sides = this.bondsOf(atom.id).map(b => this.other(b, atom.id).x - atom.x), back = turned(atom.text), text = back && ((sides.length && sides.every(dx => dx > 12)) || hooked) ? back : atom.text, parts = split(text), heavy = parts.findIndex(part => /[A-Z]/.test(part.replace(/\\[a-z]+/gi, '')) && !/^\{?H(?![a-z])/.test(part));
      return { text, parts, anchor:Math.max(0, heavy) };
    }
    /* Which atom of a label a bond should touch: the main one, unless the bond would run through its neighbours. */
    touch(placed, anchor, towards) {
      const from = placed[anchor], dx = towards.x - from.x, dy = towards.y - from.y, way = Math.sign(dx); if (!way || placed.length < 2) return anchor; let pick = anchor;
      for (let i = anchor + way; placed[i]; i += way) { const e = C.extent(placed[i]), edge = Math.abs(placed[i].x - from.x) - e.x, y = Math.abs(dx) < 1 ? Infinity : dy / Math.abs(dx) * edge; if (y > -(e.up + 1) && y < e.down + 1 && Math.abs(dx) > edge) pick = i; else break; }
      return pick;
    }
    shape(hooked = new Set()) {
      const placed = new Map(), rings = this.rings(), atoms = []; for (const atom of this.atoms) { const label = this.label(atom, hooked.has(atom.id)), group = C.placeAtoms(label.parts.map((source, i) => ({ source, marks:i === label.anchor ? atom.marks : [] })), label.anchor, atom.x, atom.y); placed.set(atom.id, { group, ...label }); atoms.push(...group); }
      const inRing = bond => rings.find(ring => ring.regular && ring.bonds.includes(bond)) || rings.find(ring => ring.bonds.includes(bond));
      const bonds = this.bonds.map(bond => {
        const a = placed.get(bond.a), b = placed.get(bond.b), ring = inRing(bond), fixed = ring?.regular, from = fixed ? a.anchor : this.touch(a.group, a.anchor, b.group[b.anchor]), to = fixed ? b.anchor : this.touch(b.group, b.anchor, a.group[a.anchor]);
        return { bond, from:a.group[from], to:b.group[to], fromIndex:from, toIndex:to, type:bond.type, side:bond.side || 0, centre:ring ? ring.centre : null, ...C.bondStyle(bond.style) };
      });
      const circles = this.circles.map(ids => { const list = ids.map(id => this.atom(id)), centre = middle(list); return { ...centre, r:distance(centre, list[0]) * Math.cos(Math.PI / list.length) - 4.5, arc:null }; }); return { atoms, bonds, circles, placed };
    }
    /* Smallest rings, each with its atoms anticlockwise on screen. */
    rings() {
      const found = new Map();
      for (const bond of this.bonds) {
        const back = new Map([[bond.a, null]]), queue = [bond.a]; while (queue.length && !back.has(bond.b)) { const id = queue.shift(); for (const next of this.bondsOf(id)) { if (next === bond) continue; const to = next.a === id ? next.b : next.a; if (!back.has(to)) { back.set(to, id); queue.push(to); } } } if (!back.has(bond.b)) continue;
        let ids = []; for (let id = bond.b; id !== null; id = back.get(id)) ids.push(id); if (ids.length > 12) continue; const key = [...ids].sort((a, b) => a - b).join(); if (found.has(key)) continue;
        const list = ids.map(id => this.atom(id)), area = list.reduce((sum, p, i) => { const q = list[(i + 1) % list.length]; return sum + p.x * q.y - q.x * p.y; }, 0); if (area > 0) { ids = ids.reverse(); list.reverse(); }
        const centre = middle(list), radii = list.map(p => distance(p, centre)), sides = list.map((p, i) => distance(p, list[(i + 1) % list.length])), even = values => Math.max(...values) - Math.min(...values) < .03 * Math.max(...values) + .4, n = ids.length;
        found.set(key, { ids, n, centre, bonds:ids.map((id, i) => this.between(id, ids[(i + 1) % n])), side:sides[0], regular:n >= 3 && n <= 8 && even(radii) && even(sides) && Math.abs(radii[0] - sides[0] / (2 * Math.sin(Math.PI / n))) < 1.5 });
      }
      return [...found.values()];
    }

    /* ---------- Building ---------- */
    /* The direction with most room for another bond, keeping the 120° and 90° angles chemists expect. */
    freeAngle(id) {
      const atom = this.atom(id), bonds = this.bondsOf(id), used = bonds.map(b => angleTo(atom, this.other(b, id))).sort((a, b) => a - b); if (!used.length) return atom.text ? 0 : 30; // written-out atoms start square, corners start as a zigzag
      const square = used.every(a => gap(a, Math.round(a / 90) * 90) < 2) && atom.text; if (square) { const free = [0, 90, 270, 180].filter(a => used.every(u => gap(a, u) > 45)); if (free.length) return used.length === 1 && free.includes(norm(used[0] + 180)) ? norm(used[0] + 180) : free[0]; }
      if (used.length === 1) { if (bonds[0].type === '~' || (bonds[0].type === '=' && atom.text === '')) { if (bonds[0].type === '~') return norm(used[0] + 180); } const from = this.other(bonds[0], id), others = this.atoms.filter(a => a.id !== id && a.id !== from.id), room = angle => { const p = step(atom, angle); return Math.min(...others.map(o => distance(o, p)), 200); }, [a, b] = [norm(used[0] + 120), norm(used[0] - 120)]; return Math.abs(room(a) - room(b)) < 1 ? (gap(a, 0) <= gap(b, 0) ? a : b) : room(a) > room(b) ? a : b; }
      let best = 0, widest = -1; used.forEach((a, i) => { const span = norm(used[(i + 1) % used.length] - a) || 360; if (span > widest + .5) { widest = span; best = norm(a + span / 2); } }); return best;
    }
    /* A free spot for a charge or lone pair: away from bonds, other marks and the rest of the label. */
    freeMarkAngle(id, prefer) {
      const atom = this.atom(id), { parts, anchor } = this.label(atom), busy = [...this.bondsOf(id).map(b => angleTo(atom, this.other(b, id))), ...atom.marks.map(m => m.angle), ...(parts[anchor + 1] ? [0] : []), ...(parts[anchor - 1] ? [180] : [])];
      const room = angle => Math.min(180, ...busy.map(b => gap(angle, b))), all = [...prefer, 90, 270, 0, 180, 45, 135, 225, 315]; return all.find(a => room(a) > 50) ?? all.reduce((best, a) => room(a) > room(best) ? a : best);
    }
    grow(id, type = '-', text = '', angle = this.freeAngle(id)) { const p = step(this.atom(id), angle), atom = this.addAtom(p.x, p.y, text); this.addBond(id, atom.id, type); return atom; }
    /* Adds a regular ring from its first corner and the direction of its first side, reusing any atoms already there. */
    ringFrom(first, angle, n, { alternate = false, circle = false } = {}) {
      const ids = [first]; let at = this.atom(first); for (let i = 1; i < n; i++) { const p = step(at, angle + (i - 1) * 360 / n), there = this.atoms.find(a => distance(a, p) < 6); at = there || this.addAtom(p.x, p.y); ids.push(at.id); }
      const fresh = []; ids.forEach((id, i) => { const next = ids[(i + 1) % n]; if (!this.between(id, next)) fresh.push(this.addBond(id, next)); });
      if (alternate) { const full = id => this.bondsOf(id).some(b => b.type === '='); for (const bond of fresh) if (!full(bond.a) && !full(bond.b)) bond.type = '='; } if (circle) this.circles.push(ids); return ids;
    }
    addRing(x, y, n, options) { const angle = -90 + 360 / n, radius = L / (2 * Math.sin(Math.PI / n)), start = step({ x, y }, angle + 270 - 180 / n, radius); return this.ringFrom(this.addAtom(start.x, start.y).id, angle, n, options); }
    attachRing(id, n, options) { const angle = this.freeAngle(id), corner = this.grow(id, '-', '', angle); return this.ringFrom(corner.id, angle - 90 + 180 / n, n, options); }
    /* Builds a ring on the emptier side of a bond. */
    fuseRing(bondId, n, options) {
      const bond = this.bond(bondId), a = this.atom(bond.a), b = this.atom(bond.b), centre = (from, to) => step(step(from, angleTo(from, to), distance(from, to) / 2), angleTo(from, to) + 90, distance(from, to) / (2 * Math.tan(Math.PI / n))), room = p => Math.min(200, ...this.atoms.filter(o => o !== a && o !== b).map(o => distance(o, p)));
      const [from, to] = room(centre(a, b)) >= room(centre(b, a)) ? [a, b] : [b, a], angle = angleTo(from, to), side = distance(from, to); if (Math.abs(side - L) > 2) { const s = L / side; this.atoms.forEach(o => { o.x *= s; o.y *= s; }); } return this.ringFrom(from.id, angle, n, options);
    }
    turn(ids, angle) { const list = this.atoms.filter(a => ids.includes(a.id)), c = middle(list); for (const a of list) { const d = distance(c, a), p = d < .01 ? c : step(c, angleTo(c, a) + angle, d); a.x = p.x; a.y = p.y; for (const m of a.marks) m.angle = norm(m.angle + angle); } }
    flip(ids, across) { const list = this.atoms.filter(a => ids.includes(a.id)), c = middle(list); for (const a of list) { if (across) a.x = 2 * c.x - a.x; else a.y = 2 * c.y - a.y; for (const m of a.marks) m.angle = norm(across ? 180 - m.angle : -m.angle); } for (const b of this.bonds) if (b.side && ids.includes(b.a) && ids.includes(b.b)) b.side = -b.side; }

    /* ---------- Chemistry ---------- */
    /* Bond orders at an atom; an aromatic circle counts as one more. */
    order(id) { return this.bondsOf(id).reduce((sum, b) => sum + (ORDER[b.type] || 1), 0) + (this.circles.some(ring => ring.includes(id)) ? 1 : 0); }
    composition() {
      const total = {}; let charge = 0; const add = (el, n) => { total[el] = (total[el] || 0) + n; };
      for (const atom of this.atoms) {
        for (const mark of atom.marks) if (mark.text !== undefined) { const m = /^\$?\\?(?:scriptstyle)?\s*\{?(\d*)\s*([+-]|\\oplus|\\ominus)\}?\$?$/.exec(mark.text.trim()); if (m) charge += (Number(m[1]) || 1) * (/[-]|minus/.test(m[2]) ? -1 : 1); }
        if (!atom.text) { add('C', 1); const h = 4 - this.order(atom.id); if (h > 0) add('H', h); continue; }
        const plain = atom.text.replace(/\^\{?(\d*)([+-])\}?/g, (_, n, sign) => { charge += (Number(n) || 1) * (sign === '-' ? -1 : 1); return ''; }).replace(/[{}_|]/g, ''); if (!/^(?:[A-Z][a-z]?\d*)+$/.test(plain)) return null;
        for (const [, el, n] of plain.matchAll(/([A-Z][a-z]?)(\d*)/g)) { if (!(el in MASS)) return null; add(el, Number(n) || 1); }
      }
      if (!this.atoms.length) return null; const rank = el => total.C ? (el === 'C' ? '0' : el === 'H' ? '1' : '2' + el) : '2' + el, order = Object.keys(total).sort((a, b) => rank(a) < rank(b) ? -1 : 1);
      return { formula:order.map(el => el + (total[el] > 1 ? total[el] : '')).join('') + (charge ? `^${Math.abs(charge) > 1 ? Math.abs(charge) : ''}${charge > 0 ? '+' : '-'}` : ''), mass:order.reduce((sum, el) => sum + MASS[el] * total[el], 0), charge };
    }
    /* Atoms with more bonds than they can form, as a hint rather than a rule. */
    overfull() {
      return this.atoms.filter(atom => { const parts = atom.text ? split(atom.text) : ['C'], plain = (atom.text || 'C').replace(/[{}_|]/g, ''), m = /^(C|N|O|F|Cl|Br|I|H|B)(?:H(\d?))?$/.exec(plain); if (!m || !parts.length) return false; const charged = atom.marks.some(k => k.text !== undefined), limit = LIMIT[m[1]] + (charged ? 1 : 0), hydrogens = /H/.test(plain.slice(m[1].length)) ? Number(m[2]) || 1 : 0; return this.order(atom.id) + hydrogens > limit; });
    }

    /* Written-out atoms with bonds to spare and nothing to explain it, with the hydrogens that would fill them. */
    unfilled() {
      return this.atoms.map(atom => { const m = /^(C|N|O|S)(?:H(?:_(\d))?)?$/.exec(atom.text); if (!m || atom.marks.some(k => k.text !== undefined || k.kind === 'dot') || this.circles.some(ring => ring.includes(atom.id))) return null; const has = atom.text === m[1] ? 0 : Number(m[2]) || 1, spare = (m[1] === 'S' ? 2 : LIMIT[m[1]]) - this.order(atom.id) - has; return spare > 0 ? { atom, text:m[1] + 'H' + (has + spare > 1 ? '_' + (has + spare) : '') } : null; }).filter(Boolean);
    }

    toChemfig() { return write(this); }
  }
  const middle = list => ({ x:list.reduce((sum, p) => sum + p.x, 0) / list.length, y:list.reduce((sum, p) => sum + p.y, 0) / list.length });
  const LIMIT = { C:4, N:3, O:2, F:1, Cl:1, Br:1, I:1, H:1, B:3 };
  const MASS = { H:1.008, He:4.003, Li:6.94, Be:9.012, B:10.81, C:12.011, N:14.007, O:15.999, F:18.998, Ne:20.18, Na:22.99, Mg:24.305, Al:26.982, Si:28.085, P:30.974, S:32.06, Cl:35.45, Ar:39.95, K:39.098, Ca:40.078, Sc:44.956, Ti:47.867, V:50.942, Cr:51.996, Mn:54.938, Fe:55.845, Co:58.933, Ni:58.693, Cu:63.546, Zn:65.38, Ga:69.723, Ge:72.63, As:74.922, Se:78.971, Br:79.904, Kr:83.798, Rb:85.468, Sr:87.62, Ag:107.868, Cd:112.414, Sn:118.71, Sb:121.76, I:126.904, Xe:131.293, Cs:132.905, Ba:137.327, Pt:195.084, Au:196.967, Hg:200.592, Pb:207.2 };

  /* ---------- Reading chemfig ---------- */
  function read(code, submols) {
    const shape = C.molecule(code, submols), m = new Molecule(), nodes = new Map(); if (shape.circles.some(c => c.arc)) throw new C.ChemfigError('Partial ring circles can only be edited as code');
    for (const first of new Set(shape.atoms.map(a => a.group))) {
      const sources = first.map(a => { const inner = a.marks.length && /^\{([\s\S]*)\}$/.exec(a.source); return inner && split(inner[1]).length === 1 ? inner[1] : a.source; }), joined = sources.join(''), again = split(joined), whole = again.length === sources.length && again.every((s, i) => s === sources[i]) ? joined : sources.join('|'), probe = m.addAtom(0, 0, whole), { anchor } = m.label(probe), at = first[anchor];
      probe.x = at.x; probe.y = at.y; probe.marks = at.marks.map(k => ({ ...k })); if (first.some((a, i) => i !== anchor && a.marks.length)) throw new C.ChemfigError('Marks on several atoms of one label can only be edited as code'); for (const atom of first) nodes.set(atom, probe.id);
    }
    for (const bond of shape.bonds) { if (bond.hidden) continue; m.addBond(nodes.get(bond.from), nodes.get(bond.to), bond.type, { ...(bond.side ? { side:bond.side } : {}), ...(bond.style ? { style:bond.style } : {}) }); }
    m.merge(2.5); const rings = m.rings(); for (const c of shape.circles) { const ring = rings.find(r => distance(r.centre, c) < 3); if (ring) m.circles.push(ring.ids); }
    for (const bond of m.bonds) if (bond.side && rings.some(r => r.bonds.includes(bond))) delete bond.side; // drawn inside its ring anyway
    // A label written back to front only because of its bond, such as H_3C-, goes back to its usual form.
    for (const atom of m.atoms) { const plain = usual(atom.text); if (plain !== atom.text && turned(plain) === atom.text) { const kept = atom.text; atom.text = plain; if (m.label(atom).text !== kept) atom.text = kept; } }
    return m;
  }

  /* ---------- Writing chemfig ---------- */
  const tidy = value => String(Math.round(value * 100) / 100).replace(/^(-?)0\./, '$10.').replace(/^-0$/, '0');
  function write(m) {
    if (!m.atoms.length) return ''; let hooked = new Set();
    for (let attempt = 0; ; attempt++) { const result = attemptWrite(m, hooked); const awkward = result.hooked.filter(id => !hooked.has(id) && turned(m.atom(id).text)); if (!awkward.length || attempt > 3) return result.code; hooked = new Set([...hooked, ...awkward]); }
  }
  function attemptWrite(m, hookedLabels) {
    const shape = m.shape(hookedLabels), lines = new Map(shape.bonds.map(b => [b.bond, b])), all = m.rings(), circled = ring => m.circles.some(c => c.length === ring.n && c.every(id => ring.ids.includes(id))), rings = all.filter(r => r.regular);
    const visited = new Set(), written = new Set(), hooks = [], mark = id => `\u0001${id}\u0002`;
    const markText = k => k.text !== undefined ? `${tidy(k.angle)}=${k.text}` : `${tidy(k.angle)}=\\${{ dot:'.', pair:':', bar:'|', box:'"' }[k.kind]}`;
    function label(id) { const { parts, text, anchor } = shape.placed.get(id), atom = m.atom(id); if (!atom.marks.length) return text; const charged = `\\charge{${atom.marks.map(markText).join(',')}}{${parts[anchor]}}`; return parts.slice(0, anchor).join('') + charged + parts.slice(anchor + 1).join(''); }
    const count = id => shape.placed.get(id).parts.length;
    /* Bond options are written only where they differ from what chemfig would assume. */
    function options({ angle, assumed, length, from, to, style }) {
      const first = angle === null || (assumed !== null && gap(angle, assumed) < .06) ? '' : gap(angle % 45, 0) < .06 || gap(angle % 45, 45) < .06 ? String(Math.round(norm(angle) / 45) % 8) : ':' + tidy(norm(angle) > 180 ? norm(angle) - 360 : norm(angle)), size = Math.abs(length / L - 1) < .004 ? '' : String(Math.round(length / L * 1000) / 1000), list = [first, size, from, to, style || '']; while (list.length && !list.at(-1)) list.pop(); return list.length ? `[${list.join(',')}]` : '';
    }
    /* The atoms chemfig picks when none are named. Next to vertical, rounding could tip that choice, so then none counts. */
    function defaults(angle, here, there, unwritten) {
      const upright = Math.min(gap(angle, 90), gap(angle, 270)); if (upright < .6 && (unwritten || upright >= .06)) return [here > 1 ? -1 : 0, there > 1 ? -1 : 0];
      return [upright >= .06 && (angle < 90 || angle > 270) ? here - 1 : 0, upright < .06 || angle < 90 || angle > 270 ? 0 : there - 1];
    }
    const ends = (line, from, forward) => forward ? [line.fromIndex, line.toIndex] : [line.toIndex, line.fromIndex];
    function bondCode(bond, from, assumed, ring = null) {
      const line = lines.get(bond), forward = bond.a === from, to = forward ? bond.b : bond.a, [i, j] = ends(line, from, forward), p = forward ? line.from : line.to, q = forward ? line.to : line.from, angle = angleTo(p, q), [leave, reach] = defaults(angle, count(from), count(to), ring !== null || (assumed !== null && gap(angle, assumed) < .06));
      let type = forward ? bond.type : reverseType(bond.type); if (type === '=' && !ring) { let side = bond.side ? (forward ? bond.side : -bond.side) : 0; if (!side && line.centre) side = (line.centre.x - p.x) * (q.y - p.y) - (line.centre.y - p.y) * (q.x - p.x) > 0 ? 1 : -1; if (side) type += side > 0 ? '^' : '_'; }
      return type + options({ angle:ring ? null : angle, assumed, length:ring ? ring.side : distance(p, q), from:i === leave ? '' : String(i + 1), to:j === reach ? '' : String(j + 1), style:bond.style ? (bond.style.includes(',') && !bond.style.startsWith('{') ? `{${bond.style}}` : bond.style) : '' });
    }
    const available = (ring, shared = [], start = null) => !ring.bonds.some(b => written.has(b) && !shared.includes(b)) && ring.bonds.every(b => !b.side) && ring.ids.every(id => !visited.has(id) || id === start || shared.some(b => b.a === id || b.b === id));
    function ringCode(ring, start, open = null) {
      const n = ring.n, at = ring.ids.indexOf(start), ids = ring.ids.map((_, i) => ring.ids[(at + i) % n]), turn = 360 / n, first = angleTo(m.atom(ids[0]), m.atom(ids[1])); ids.forEach(id => visited.add(id)); const sides = ids.map((id, i) => m.between(id, ids[(i + 1) % n])); sides.forEach(b => written.add(b));
      let out = ''; const last = open ? n - 1 : n;
      for (let i = 0; i < last; i++) {
        const id = ids[i];
        if (i) { // a fused ring is worked out first, so that side branches leave its bonds alone, but is written after them
          const next = sides[i], inner = rings.find(r => r !== ring && r.bonds.includes(next) && available(r, [next])), fused = inner ? (circled(inner) ? '**' : '*') + inner.n + `(${ringCode(inner, id, next)})` : ''; out += branches(id, first + i * turn - 90 - turn / 2) + fused;
        }
        out += bondCode(sides[i], id, null, ring); if (i < n - 1) out += label(ids[i + 1]) + (open && i === n - 2 ? '' : mark(ids[i + 1])); // the outer ring marks the shared corner
      }
      return out;
    }
    /* Everything still hanging off an atom, each in brackets. */
    function branches(id, assumed) {
      let out = ''; for (const bond of m.bondsOf(id)) { if (written.has(bond)) continue; written.add(bond); const to = bond.a === id ? bond.b : bond.a; if (visited.has(to)) { hooks.push({ a:id, b:to, bond }); continue; } out += `(${bondCode(bond, id, assumed)}${walk(to, angleTo(ofLine(bond, id), ofLine(bond, to)), assumed)})`; } return out;
    }
    const ofLine = (bond, id) => { const line = lines.get(bond); return bond.a === id ? line.from : line.to; };
    /* Writes an atom and all that follows. "into" is the direction of the bond that reached it. */
    function walk(id, into, assumed) {
      visited.add(id); let out = label(id) + mark(id); const own = rings.filter(r => r.ids.includes(id) && available(r, [], id)).sort((a, b) => circled(b) - circled(a) || b.n - a.n)[0]; let tail = '';
      if (own) {
        const next = own.ids[(own.ids.indexOf(id) + 1) % own.n], first = angleTo(m.atom(id), m.atom(next)), wanted = first + 90 - 180 / own.n, star = circled(own) ? '**' : '*';
        if (into === null || gap(wanted, into) < 1) tail = star + own.n + `(${ringCode(own, id)})`;
        else if (!m.atom(id).text && !m.atom(id).marks.length) tail = `-[:${tidy(wanted)},0,,,draw=none]${star}${own.n}(${ringCode(own, id)})`; // turns the ring without drawing anything
      }
      const rest = branches(id, assumed); if (tail && !tail.startsWith('-[')) return out + tail + rest; if (tail) return out + rest + tail;
      const list = pieces(rest); if (list.length) { const last = list.pop(); return out + list.join('') + last.slice(1, -1); } return out;
    }
    function pieces(text) { const list = []; for (let i = 0; i < text.length;) { const g = C.group(text, i, '(', ')'); list.push(text.slice(i, g.end)); i = g.end; } return list; }

    /* Where to begin: on a ring that then needs no turning, or else at a loose end on the left. */
    function begin(component) {
      let best = null; for (const ring of rings.filter(r => component.has(r.ids[0]) && available(r))) ring.ids.forEach((id, i) => {
        const next = ring.ids[(i + 1) % ring.n], turn = norm(angleTo(m.atom(id), m.atom(next)) + 90 - 360 / ring.n), fused = rings.some(r => r !== ring && r.bonds.includes(ring.bonds[i])), cost = (turn > .06 && turn < 359.94 ? 4 : 0) + (fused ? 8 : 0) + m.bondsOf(id).length + (m.atom(id).text ? 2 : 0) - (circled(ring) ? 20 : 0) - ring.n / 10 - (ring.bonds[i].type === '-' ? .5 : 0); if (!best || cost < best.cost) best = { cost, id, turn };
      });
      if (best) return best; const list = m.atoms.filter(a => component.has(a.id)), ends = list.filter(a => m.bondsOf(a.id).length <= 1), pool = ends.length ? ends : list; return { id:pool.reduce((a, b) => b.x < a.x - .5 || (Math.abs(b.x - a.x) <= .5 && b.y < a.y) ? b : a).id, turn:0 };
    }
    let code = '', before = null, lean = 0;
    while (visited.size < m.atoms.length) {
      const seed = m.atoms.find(a => !visited.has(a.id)), component = new Set([seed.id]); for (const id of component) for (const b of m.bondsOf(id)) component.add(b.a === id ? b.b : b.a);
      const { id, turn } = begin(component), turning = turn > .06 && turn < 359.94;
      if (before === null) { lean = turning ? turn : 0; code = (turning ? `[:${tidy(turn > 180 ? turn - 360 : turn)}]` : '') + walk(id, null, lean); before = id; continue; }
      // Separate molecules are linked by an undrawn bond, branched off the very first atom.
      const from = m.atom(before), to = m.atom(id), angle = angleTo(from, to), length = distance(from, to), a = shape.placed.get(before), b = shape.placed.get(id), [leave, reach] = defaults(angle, count(before), count(id), gap(angle, lean) < .06);
      const link = `(-${options({ angle, assumed:lean, length, from:a.anchor === leave ? '' : String(a.anchor + 1), to:b.anchor === reach ? '' : String(b.anchor + 1), style:'draw=none' })}${walk(id, angle, lean)})`; const spot = code.indexOf(mark(before)) + mark(before).length; code = code.slice(0, spot) + link + code.slice(spot);
    }
    const names = 'abcdefghijklmnopqrstuvwxyz', notes = new Map(); // hooks are defined at their first atom in the text and drawn at the second
    hooks.forEach(({ a, b, bond }, i) => { const [first, second] = code.indexOf(mark(a)) < code.indexOf(mark(b)) ? [a, b] : [b, a], name = names[i % 26] + (i > 25 ? Math.floor(i / 26) : ''), type = NUMBERED.indexOf(bond.a === first ? bond.type : reverseType(bond.type)) + 1, add = (id, text) => notes.set(id, (notes.get(id) || '') + text); add(first, `?[${name}]`); add(second, type === 1 && !bond.style ? `?[${name}]` : `?[${name},${type}${bond.style ? `,{${bond.style}}` : ''}]`); });
    code = code.replace(/\u0001(\d+)\u0002/g, (_, id) => notes.get(Number(id)) || ''); return { code, hooked:hooks.flatMap(h => [h.a, h.b]) };
  }
  root.StructureModel = Object.freeze({ Molecule, read, usual, step, distance, angleTo, gap, LENGTH:L });
})(globalThis);
