import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../assets/chemfig.js';
import '../assets/structure-model.js';

const { Molecule, read, usual, angleTo, distance, LENGTH:L } = globalThis.StructureModel, { render, molecule } = globalThis.Chemfig;
const written = code => read(code).toChemfig();

/* Compares two molecules by where their atoms are, what they say, and how they are joined. */
function same(a, b, message, reach = 2) {
  assert.equal(b.atoms.length, a.atoms.length, `${message}: atoms`); assert.equal(b.bonds.length, a.bonds.length, `${message}: bonds`); assert.equal(b.circles.length, a.circles.length, `${message}: circles`);
  const corner = m => [Math.min(...m.atoms.map(p => p.x)), Math.min(...m.atoms.map(p => p.y))], [ax, ay] = corner(a), [bx, by] = corner(b), pair = new Map();
  for (const atom of a.atoms) { const match = b.atoms.find(o => Math.hypot(o.x - bx - atom.x + ax, o.y - by - atom.y + ay) < reach && ![...pair.values()].includes(o.id)); assert.ok(match, `${message}: atom ${atom.text || '(corner)'} moved`); assert.equal(usual(match.text), usual(atom.text), message); assert.equal(match.marks.length, atom.marks.length, `${message}: marks`); pair.set(atom.id, match.id); }
  for (const bond of a.bonds) { const match = b.between(pair.get(bond.a), pair.get(bond.b)); assert.ok(match, `${message}: bond missing`); const forward = match.a === pair.get(bond.a), flip = { '>':'<', '<':'>', '>:':'<:', '<:':'>:', '>|':'<|', '<|':'>|' }; assert.equal(forward ? match.type : flip[match.type] || match.type, bond.type, `${message}: bond type`); }
}
const roundTrip = (m, message, reach) => { const code = m.toChemfig(); render(`\\chemfig{${code}}`); same(m, read(code), `${message} → ${code}`, reach); return code; };

test('common structures keep their simple code', () => {
  for (const code of ['*6(-=-=-=)', '**6(------)', '*6(------)', '*5(-----)', '*6(-=-(-OH)=-=)', 'H-O-H', 'C(-[2]H)(-[4]H)(-[6]H)-H', 'H-C~C-H', 'O=C=O']) assert.equal(read(written(code)).toChemfig(), written(code), code);
  assert.equal(written('**6(------)'), '**6(------)'); assert.match(written('*6(-=-(-OH)=-=)'), /^\*6\([-=]+\(-OH\)[-=]+\)$/); assert.match(written('*6(=-*6(-=-=-)=-=-)'), /^\*6\([-=]+\*6\([-=]{5}\)[-=]+\)$/);
});

test('real molecules survive reading and writing', () => {
  for (const code of ['H-C(-[2]H)(-[6]H)-C(-[2]H)(-[6]H)-O-H', 'H_3C-C(=[1]O)-[7]OH', '*6(-=-(-O-[::-60](=[::-60]O)-[::60])=(-(=[::60]O)-[::-60]OH)-=)', '*6((=O)-N(-CH_3)-*5(-N=-N(-CH_3)-=)--(=O)-N(-H_3C)-)', 'HO-[2,0.5,2]?<[7,0.7](-[2,0.5]OH)-[,,,,line width=2pt](-[6,0.5]OH)>[1,0.7](-[6,0.5]OH)-[3,0.7]O-[4]?(-[2,0.3]-[3,0.5]OH)', 'R-*6(-=-=-=)', '**6(----(-CH_3)--)', '\\charge{45=+}{N}(-[2]H)(-[4]H)(-[6]H)-H', 'H-[:52.24]\\charge{45=\\:,135=\\:}{O}-[::-104.48]H', '*6(-*6(-*6(----=-)=-=-)=-=-=)', 'A>B', 'A<:B', 'A-[,,,,red]B', '[:20]*5(-----)', 'CH_3-CH_2-CH_2-OH', '*3(---)-[:0]*4(----)', 'HCl'])
    roundTrip(read(code), code, 2.5);
});

test('separate molecules and turned rings are kept apart and in place', () => {
  const m = new Molecule(); m.addRing(0, 0, 6, { circle:true }); m.addAtom(150, 20, 'O'); m.addRing(260, 90, 5); roundTrip(m, 'separate');
  const biphenyl = new Molecule(); const ring = biphenyl.addRing(0, 0, 6, { circle:true }); biphenyl.attachRing(ring[3], 6, { circle:true }); assert.equal(biphenyl.circles.length, 2); roundTrip(biphenyl, 'two circled rings');
  const odd = read('**6(------)'); const spoke = odd.grow(odd.atoms[2].id, '-', '', 47); odd.ringFrom(spoke.id, 10, 6, { circle:true }); roundTrip(odd, 'a ring at an odd angle');
});

test('hundreds of random molecules survive', () => {
  let seed = 7; const random = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n, labels = ['', '', '', '', 'O', 'N', 'OH', 'CH_3', 'NH_2', 'COOH', 'Cl', 'NH'], types = ['-', '-', '-', '=', '~', '>', '<', '>:', '<:'];
  for (let round = 0; round < 400; round++) {
    const m = new Molecule(); if (random(2)) m.addRing(0, 0, 3 + random(5), [{}, { alternate:true }, { circle:true }][random(3)]); else m.addAtom(0, 0, labels[random(labels.length)]);
    for (let i = 0; i < 2 + random(9); i++) {
      const atom = m.atoms[random(m.atoms.length)], before = m.copy(); const kind = random(6);
      if (kind < 4) m.grow(atom.id, types[random(types.length)], labels[random(labels.length)], random(3) ? undefined : random(24) * 15); else if (kind === 4) m.attachRing(atom.id, 3 + random(5), [{}, { alternate:true }, { circle:true }][random(3)]); else if (m.bonds.length) m.fuseRing(m.bonds[random(m.bonds.length)].id, 5 + random(2), random(2) ? { alternate:true } : {});
      // Skip steps that pile atoms on top of each other or beyond their bonds: nobody could draw those on purpose.
      const crowded = m.atoms.some((a, k) => m.atoms.some((b, j) => j > k && distance(a, b) < 14)) || m.atoms.some(a => m.bondsOf(a.id).length > 4); if (crowded) Object.assign(m, before);
    }
    if (random(3) === 0) m.turn(m.atoms.map(a => a.id), random(24) * 15); roundTrip(m, `molecule ${round}`, 3.5);
  }
});

test('bonds grow at the angles chemists use', () => {
  const m = new Molecule(), a = m.addAtom(0, 0), b = m.grow(a.id), c = m.grow(b.id); assert.equal(Math.round(angleTo(a, b)), 30); assert.equal(Math.round(angleTo(b, c)), 330);
  const ring = new Molecule(), ids = ring.addRing(0, 0, 6), oh = ring.grow(ids[2], '-', 'OH'); assert.ok(Math.abs(distance(oh, { x:0, y:0 }) - 2 * L) < 1, 'straight out from the ring');
  const methane = new Molecule(), carbon = methane.addAtom(0, 0, 'C'); methane.grow(carbon.id, '-', 'H', 0); for (let i = 0; i < 3; i++) methane.grow(carbon.id, '-', 'H'); assert.deepEqual(methane.bonds.map(x => Math.round(angleTo(carbon, methane.other(x, carbon.id)))).sort((p, q) => p - q), [0, 90, 180, 270]);
});

test('labels turn to face their bond', () => {
  const m = new Molecule(), a = m.addAtom(0, 0, 'CH_3'), b = m.addAtom(45, 0, 'COOH'); m.addBond(a.id, b.id); assert.equal(m.label(a).text, 'H_3C'); assert.equal(m.label(b).text, 'COOH'); assert.equal(m.toChemfig(), 'H_3C-COOH');
  const plain = new Molecule(); plain.addAtom(0, 0, 'CH_3'); assert.equal(plain.toChemfig(), 'CH_3');
});

test('formula and relative mass, with hidden hydrogens', () => {
  const of = code => { const { formula, mass } = read(code).composition(); return [formula, Math.round(mass * 10) / 10]; };
  assert.deepEqual(of('*6(-=-=-=)'), ['C6H6', 78.1]); assert.deepEqual(of('**6(------)'), ['C6H6', 78.1]); assert.deepEqual(of('*6(-=-(-OH)=-=)'), ['C6H6O', 94.1]); assert.deepEqual(of('H_3C-C(=[1]O)-[7]OH'), ['C2H4O2', 60.1]);
  assert.deepEqual(of('*6(-=-(-O-[::-60](=[::-60]O)-[::60])=(-(=[::60]O)-[::-60]OH)-=)'), ['C9H8O4', 180.2]); assert.deepEqual(of('*6((=O)-N(-CH_3)-*5(-N=-N(-CH_3)-=)--(=O)-N(-H_3C)-)'), ['C8H10N4O2', 194.2]);
  assert.equal(read('\\charge{45=+}{N}(-[2]H)(-[4]H)(-[6]H)-H').composition().formula, 'H4N^+'); assert.equal(read('R-OH').composition(), null);
});

test('too many bonds are noticed', () => {
  const over = code => read(code).overfull().length; assert.equal(over('C(-[2]H)(-[4]H)(-[6]H)-H'), 0); assert.equal(over('C(-[1]H)(-[2]H)(-[4]H)(-[6]H)-H'), 1); assert.equal(over('*6(-=-=-=)'), 0); assert.equal(over('N(-[2]H)(-[4]H)(-[6]H)-H'), 1); assert.equal(over('\\charge{45=+}{N}(-[2]H)(-[4]H)(-[6]H)-H'), 0); assert.equal(over('H_3C-O-CH_3'), 0);
});

test('missing hydrogens are offered, unless a charge or lone electron explains them', () => {
  const fill = code => read(code).unfilled().map(u => u.text); assert.deepEqual(fill('*6(-=-(-N)=-=)'), ['NH_2']); assert.deepEqual(fill('H_3C-O'), ['OH']); assert.deepEqual(fill('*6(-=-(-NH_2)=-=)'), []); assert.deepEqual(fill('C(-[2]H)(-[4]H)(-[6]H)-H'), []); assert.deepEqual(fill('H-\\charge{0=\\.}{O}'), []); assert.deepEqual(fill('O'), ['OH_2']); assert.deepEqual(fill('**6(----(-N(-H))--)'), ['NH']);
});

test('editing helpers', () => {
  const m = read('*6(-=-=-=)'); m.fuseRing(m.bonds[1].id, 6, { alternate:true }); assert.equal(m.atoms.length, 10); assert.equal(m.composition().formula, 'C10H8');
  const p = new Molecule(), a = p.addAtom(0, 0), b = p.grow(a.id), c = p.addAtom(b.x + 2, b.y); p.addBond(c.id, p.addAtom(120, 0, 'O').id); p.merge(); assert.equal(p.atoms.length, 3); assert.equal(p.bonds.length, 2); p.remove([b.id]); assert.equal(p.bonds.length, 0);
  const q = read('**6(------)'); q.remove([q.bonds[0].id]); assert.equal(q.circles.length, 0); const f = read('A-[1]B'); f.flip(f.atoms.map(x => x.id), true); assert.equal(Math.round(angleTo(f.atoms[0], f.atoms[1])), 135);
});
