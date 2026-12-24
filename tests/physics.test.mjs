import assert from 'node:assert/strict';
import { test } from 'node:test';
import katex from 'katex';
import 'katex/contrib/mhchem';
import { Marked } from 'marked';
import '../assets/chemfig.js';
import '../assets/math.js';
import '../assets/math-parts.js';
import '../assets/templates.js';
globalThis.katex = katex; await import('../assets/physics.js');

const T = String.raw, { parts } = globalThis.MathParts, { isPhysics } = globalThis.Physics, texts = tex => parts(tex)?.map(({ start, end }) => tex.slice(start, end));
const draw = tex => katex.renderToString(tex, { throwOnError:true, strict:'ignore', output:'mathml' }).replace(/<annotation.*?<\/annotation>/, ''), same = (short, long) => assert.equal(draw(short), draw(long), short);

test('derivatives, in every form', () => {
  same(T`\dv{x}{t}`, T`\frac{\mathrm{d} x}{\mathrm{d} t}`); same(T`\dv{t}`, T`\frac{\mathrm{d} }{\mathrm{d} t}`); same(T`\dv[2]{x}{t}`, T`\frac{\mathrm{d}^{2} x}{\mathrm{d} t^{2}}`); same(T`\dv[n]{t}`, T`\frac{\mathrm{d}^{n} }{\mathrm{d} t^{n}}`);
  same(T`\pdv{f}{x}`, T`\frac{\partial f}{\partial x}`); same(T`\pdv{f}{x}{y}`, T`\frac{\partial^2 f}{\partial x\,\partial y}`); same(T`\pdv[2]{\psi}{x} = 0`, T`\frac{\partial^{2} \psi}{\partial x^{2}} = 0`);
  same(T`\dv{\pi x \text{ at a}}{\theta}`, T`\frac{\mathrm{d} \pi x \text{ at a}}{\mathrm{d} \theta}`); same(T`\dv{\frac{a}{b}}{t}`, T`\frac{\mathrm{d} \frac{a}{b}}{\mathrm{d} t}`); same(T`\dv{\dv{x}{t}}{t}`, T`\frac{\mathrm{d} \frac{\mathrm{d} x}{\mathrm{d} t}}{\mathrm{d} t}`);
  for (const tex of [T`\dv`, T`\dv[2`, T`\dv{x`]) assert.throws(() => draw(tex), tex);
});
test('vectors, sizes and quantum notation', () => {
  same(T`\vb{F}`, T`\mathbf{F}`); same(T`\vu{n}`, T`\hat{\mathbf{n}}`); same(T`\curl \vb{B}`, T`\nabla\times \mathbf{B}`); same(T`\abs{\frac{a}{b}}`, T`\left\lvert \frac{a}{b} \right\rvert`); same(T`\ev{A}`, T`\left\langle A \right\rangle`); same(T`\comm{x}{p}`, T`\left[ x, p \right]`); draw(T`\mel{a}{H}{b} + \bra{a} + \ket{b} + \braket{a|b} + \order{x^2} + \norm{v} + \acomm{a}{b}`);
});
test('shorthand splits into parts and opens with the physics buttons', () => {
  assert.deepEqual(texts(T`\dv[2]{x}{t}`), ['2', 'x', 't']); assert.deepEqual(texts(T`\mel{a}{H}{b}`), ['a', 'H', 'b']);
  assert.ok(isPhysics(T`\vb{E}`) && isPhysics(T`i\hbar`)); assert.ok(!isPhysics(T`\div`) && !isPhysics(T`\vbx`) && !isPhysics('x^2'));
});
test('every formula in the physics exam paper is drawn, and its marks add up', () => {
  const { markdown } = globalThis.Templates.DOCUMENTS.physics, found = globalThis.MathText.find(markdown); assert.ok(found.length > 40); for (const { tex } of found) draw(tex);
  const total = [...markdown.matchAll(/\[(\d+) marks?\]/g)].reduce((sum, [, n]) => sum + Number(n), 0); assert.equal(total, Number(/Total: (\d+)/.exec(markdown)[1]));
  assert.doesNotMatch(new Marked(globalThis.MathText.extension).parse(markdown), /\$/);
});
