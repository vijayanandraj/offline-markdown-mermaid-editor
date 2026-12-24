import assert from 'node:assert/strict';
import { test } from 'node:test';
import katex from 'katex';
import 'katex/contrib/mhchem';
globalThis.katex = katex; await import('../assets/physics.js');
import '../assets/math.js';
import '../assets/math-parts.js';
globalThis.Icons = { create() {} }; await import('../assets/math-editor.js');
const { parts, marked, toPlain, toTex } = globalThis.MathParts, texts = tex => parts(tex)?.map(({ start, end }) => tex.slice(start, end)), T = String.raw;

test('a formula splits into the parts a person would change', () => {
  assert.deepEqual(texts(T`x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}`), ['x =', T`-b \pm`, 'b^2 - 4ac', '2a']);
  assert.deepEqual(texts('x^2 + y_{12} = 1'), ['x^2 + y_{12} = 1']); assert.deepEqual(texts(T`\sum_{i=1}^{n} i`), ['i=1', 'n', 'i']); assert.deepEqual(texts(T`\sqrt[3]{x}`), ['3', 'x']);
  assert.deepEqual(texts(T`\begin{pmatrix} a & b \\ c & d \end{pmatrix}`), ['a', 'b', 'c', 'd']); assert.deepEqual(texts(T`\left[ x^2 \right]_{0}^{1}`), ['x^2', '0', '1']);
  assert.deepEqual(texts(T`\ce{2H2 + O2 -> 2H2O}`), ['2H2 + O2 -> 2H2O']); assert.deepEqual(texts(T`\frac{}{}`), ['', '']); assert.deepEqual(texts(T`\text{yield} = \pu{25.0 cm3}`), ['yield', '=', '25.0 cm3']);
});
test('a power without braces can be marked', () => { for (const tex of [T`\frac{a}{b}^2`, T`\sum_i^n x`, T`\abs{x}^\pi`]) katex.renderToString(marked(tex, parts(tex)), { throwOnError:true, strict:'ignore', trust:true }); });
test('unfinished or structural source has no parts', () => { for (const tex of [T`\frac{a`, 'x^', T`\chemfig{H-H}`, 'a}', T`\begin{cases} x`]) assert.equal(parts(tex), null, tex); });
test('every tile in each palette can be marked and still drawn', () => {
  for (const [, tiles] of [...globalThis.MathEditor.groups, ...globalThis.MathEditor.physics, ...globalThis.MathEditor.chemistry]) for (const tex of tiles) {
    const list = parts(tex); if (!list) { assert.match(tex, /chemfig|scheme/, tex); continue; } let at = 0; for (const { start, end } of list) { assert.ok(start >= at && end >= start, tex); at = end; }
    katex.renderToString(marked(tex, list), { throwOnError:true, strict:'ignore', trust:({ command }) => command === '\\htmlData' });
  }
});
test('parts read as plain text and turn back into the same formula', () => {
  assert.equal(toPlain(T`2\pi r`), '2πr'); assert.equal(toTex('2πr'), T`2\pi r`); assert.equal(toPlain('x^{10}'), 'x^10'); assert.equal(toTex('x^10 + y_1'), 'x^{10} + y_1'); assert.equal(toTex('50%'), T`50\%`); assert.equal(toTex('a ≤ b×c'), T`a \le b\times c`);
  assert.equal(toPlain('50% of Tom_1 & co', 'words'), '50% of Tom_1 & co'); assert.equal(toTex('50% & co', 'words'), T`50\% \& co`); assert.equal(toTex('A → B', 'chemistry'), 'A -> B'); assert.equal(toTex(toPlain('x^{2b}')), 'x^{2b}');
  const draw = tex => katex.renderToString(tex, { throwOnError:true, strict:'ignore', output:'mathml' }).replace(/<annotation.*?<\/annotation>|<\/?mrow>/g, '');
  for (const [, tiles] of [...globalThis.MathEditor.groups, ...globalThis.MathEditor.physics]) for (const tex of tiles) for (const { start, end, kind } of parts(tex)) { const body = tex.slice(start, end); assert.equal(draw(toTex(toPlain(body, kind), kind)), draw(body), body); }
});
