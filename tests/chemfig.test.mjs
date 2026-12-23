import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../assets/chemfig.js';

const { render, molecule, isStructure } = globalThis.Chemfig, L = 45;
const near = (a, b, message) => assert.ok(Math.abs(a - b) < .6, `${message || ''} ${a} is not ${b}`);
const names = shape => shape.atoms.map(a => a.line.runs.map(r => r.text).join(''));
const angleOf = bond => Math.round((Math.atan2(bond.from.y - bond.to.y, bond.to.x - bond.from.x) * 180 / Math.PI + 360) % 360), angles = code => molecule(code).bonds.map(angleOf);

test('atoms split at capital letters, and braces and bars control it', () => {
  assert.deepEqual(names(molecule('CH_3-CH_2-OH')), ['C', 'H3', 'C', 'H2', 'O', 'H']); assert.deepEqual(names(molecule('{CH_3}-Cl')), ['CH3', 'Cl']); assert.deepEqual(names(molecule('ab|cd')), ['ab', 'cd']);
});

test('angles: steps of 45, absolute, relative, and defaults', () => {
  assert.deepEqual(angles('A-B-[1]C-[:30]D-[::60]E-[::-120]F-[2]G-F'), [0, 45, 30, 90, 330, 90, 0]); assert.deepEqual(angles('[:30]A-B-C-[2]D-E'), [30, 30, 90, 30]);
});

test('bonds have the right length and join the nearest atoms', () => {
  const [bond] = molecule('CH_3-[,2]CH_3').bonds; near(Math.hypot(bond.to.x - bond.from.x, bond.to.y - bond.from.y), 2 * L); assert.deepEqual([bond.from, bond.to].map(a => a.line.runs[0].text), ['H', 'C']);
  const [left] = molecule('CH-[4]HO').bonds; assert.deepEqual([left.from, left.to].map(a => a.line.runs[0].text), ['C', 'O']); const [chosen] = molecule('CH-[0,,1,2]OH').bonds; assert.deepEqual([chosen.from, chosen.to].map(a => a.line.runs[0].text), ['C', 'H']); const [up] = molecule('CH-[2]OH').bonds; assert.deepEqual([up.from, up.to].map(a => a.line.runs[0].text), ['C', 'O']);
});

test('branches return to their atom', () => { const shape = molecule('C(-[2]H)(-[4]H)(-[6]H)-H'); assert.equal(shape.bonds.length, 4); assert.ok(shape.bonds.every(b => b.from === shape.atoms[0])); assert.deepEqual(shape.bonds.map(angleOf), [90, 180, 270, 0]); });

test('rings close, are regular, and stand as chemfig draws them', () => {
  for (const [n, bonds] of [[3, '---'], [4, '----'], [5, '-----'], [6, '-=-=-='], [7, '-------']]) { const shape = molecule(`*${n}(${bonds})`); assert.equal(shape.bonds.length, n); assert.equal(shape.atoms.filter(a => shape.bonds.some(b => b.from === a)).length, n); const last = shape.bonds.at(-1); near(Math.hypot(last.to.x - last.from.x, last.to.y - last.from.y), L, `ring ${n}`); assert.equal(angleOf(last), 270, `ring ${n} has an upright left side`); }
});

test('a ring on a bond points along it, and its branches point outward', () => {
  const shape = molecule('R-*6(-=-=-=)'), ring = shape.bonds.slice(1), xs = ring.map(b => b.from.x), ys = ring.map(b => b.from.y); near(ys.reduce((a, b) => a + b) / 6, shape.atoms[0].y, 'centred on the bond'); near(xs.reduce((a, b) => a + b) / 6 - shape.atoms[0].x, 2 * L, 'one bond past the start');
  const phenol = molecule('*6(-=-(-OH)=-=)'), hydroxyl = phenol.bonds.find(b => b.to.line.runs[0]?.text === 'O'), others = phenol.bonds.filter(b => b !== hydroxyl), cx = others.reduce((s, b) => s + b.from.x, 0) / 6, cy = others.reduce((s, b) => s + b.from.y, 0) / 6; near(Math.hypot(hydroxyl.to.x - cx, hydroxyl.to.y - cy), 2 * L);
});

test('fused rings share a side', () => {
  const shape = molecule('*6(=-*6(-=-=-)=-=-)'); assert.equal(shape.bonds.length, 11); const spots = new Set(shape.bonds.flatMap(b => [b.from, b.to]).map(a => `${Math.round(a.x)},${Math.round(a.y)}`)); assert.equal(spots.size, 10, 'naphthalene has ten carbons');
  assert.equal(new Set(molecule('A*6(-B*5(----)=-=-=)').bonds.flatMap(b => [b.from, b.to]).map(a => `${Math.round(a.x)},${Math.round(a.y)}`)).size, 9);
});

test('hooks join distant atoms', () => { const shape = molecule('A?-B-[2]C?'); assert.equal(shape.bonds.length, 3); assert.equal(shape.bonds[2].to, shape.atoms[2]); assert.equal(molecule('A?[x]-B-[2]C?[x,2]').bonds[2].type, '='); });

test('every bond type, named parts, charges, names and schemes draw', () => {
  for (const code of ['A-B', 'A=B', 'A~B', 'A>B', 'A<B', 'A>:B', 'A<:B', 'A>|B', 'A<|B', 'A=^B', 'A=_B', '**6(------)', '**[0,270]6(------)', 'A-[,,,,red]B', 'A-[,,,,line width=2pt]B', 'A-[,,,,dash pattern=on 2pt off 2pt]B', 'A-[,,,,->]B', '\\charge{90=\\:,45=$\\scriptstyle+$}{N}H_4', '\\lewis{0:2:4:6:,O}', '\\chemabove{N}{\\scriptstyle\\oplus}-H', '\\textcolor{red}{O}=C']) assert.match(render(`\\chemfig{${code}}`).svg, /^<svg class="chem"[\s\S]*<\/svg>$/, code);
  assert.match(render('\\definesubmol{Me}{CH_3}\\chemfig{!{Me}-[:30]-[:-30]!{Me}}').svg, />C</); assert.match(render('\\chemname{\\chemfig{*6(-=-=-=)}}{Benzene}').svg, />Benzene</);
  const scheme = render('\\schemestart\\chemfig{A-B}\\+ 2 H_2O\\arrow{->[Ni][\\Delta]}\\chemfig{C-D}\\arrow{<=>}\\chemfig{E}\\schemestop').svg; for (const word of ['A', 'D', 'E', 'Ni', 'Δ']) assert.ok(scheme.includes(`>${word}<`), word);
});

test('mistakes are explained, never drawn wrongly', () => {
  for (const [code, message] of [['A-[x]B', /not an angle/], ['A(-B', /never closed/], ['*6(-------)', /more than 6/], ['!{no}', /not been defined/], ['A\\foo B', /not supported/], ['A-[,,9]B', /no atom 9/], ['A-[,,,,decorate]B', /not supported/], ['A(-B)C', /Unexpected/], ['*2(--)', /size from 3/]]) assert.throws(() => render(`\\chemfig{${code}}`), message, code);
  assert.throws(() => render('\\definesubmol{a}{!{a}}\\chemfig{!{a}}'), /loop/); assert.throws(() => render('\\schemestart\\chemfig{A}\\arrow{->}[-90]\\chemfig{B}\\schemestop'), /horizontal/); assert.throws(() => render('\\schemestart A'), /schemestop/);
});

test('text cannot smuggle in markup', () => {
  const { svg } = render('\\chemfig{{<img src=x onerror=1>}-B}'); assert.doesNotMatch(svg, /<img/); assert.throws(() => render('\\chemfig{\\color{red" onload="x}A}'), /Unknown colour/); assert.throws(() => render('\\chemfig{A-[,,,,draw=url(x)]B}'), /not supported/);
});

test('structures are recognised', () => { assert.ok(isStructure(' \\chemfig{A}')); assert.ok(isStructure('\\schemestart')); assert.ok(!isStructure('\\ce{H2O}')); assert.ok(!isStructure('x^2')); });
