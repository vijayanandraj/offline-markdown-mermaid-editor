import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Marked } from 'marked';
import '../assets/math.js';

const { extension, find } = globalThis.MathText;
const marked = new Marked(extension), html = text => marked.parse(text, { gfm:true, breaks:true }).trim();
const inline = tex => `<span class="math">${tex}</span>`, display = tex => `<div class="math math-display">${tex}</div>`;

test('inline and display formulas in every notation', () => {
  assert.equal(html('Solve $x^2=4$ now'), `<p>Solve ${inline('x^2=4')} now</p>`);
  assert.equal(html('Solve \\(x^2=4\\) now'), `<p>Solve ${inline('x^2=4')} now</p>`);
  assert.equal(html('$$\nx = 1\n$$'), display('x = 1')); assert.equal(html('\\[ x = 1 \\]'), display('x = 1'));
  assert.equal(html('Before\n$$x$$\nAfter'), `<p>Before</p>\n${display('x')}\n<p>After</p>`);
});

test('money, code and escapes are left alone', () => {
  for (const text of ['It costs $5 and $10.', 'From $5-$10', 'US$5 or A$6', 'Pay $5, then $6', 'Only $5', '`$x$`', '```\n$x$\n```', '    $x$', '\\$x\\$', 'a $ b $ c']) assert.doesNotMatch(html(text), /class="math/, text);
});

test('formulas may touch digits and punctuation', () => {
  assert.equal(html('a 3$\\times$4 grid'), `<p>a 3${inline('\\times')}4 grid</p>`); assert.equal(html('($x$, $y$).'), `<p>(${inline('x')}, ${inline('y')}).</p>`);
});

test('Markdown characters inside formulas are not formatting', () => {
  assert.equal(html('$a_1 * b_2$ and $c_3 * d_4$'), `<p>${inline('a_1 * b_2')} and ${inline('c_3 * d_4')}</p>`);
  assert.equal(html('*see $a*b$ here*'), `<p><em>see ${inline('a*b')} here</em></p>`); assert.equal(html('$x \\\\ y$'), `<p>${inline('x \\\\ y')}</p>`);
});

test('formula text is escaped', () => { assert.equal(html('$a<b>c$'), `<p>${inline('a&lt;b&gt;c')}</p>`); });

test('a stray dollar sign does not reach past a blank line', () => { assert.doesNotMatch(html('$x + 1\n\nand y$'), /math/); assert.doesNotMatch(html('$$\nx\n\ny\n$$'), /math/); });

test('formulas work in lists, tables and headings', () => {
  assert.match(html('1. Find\n   $$\n   x^2\n   $$\n2. Next $y$'), /<li>Find\s*<div class="math math-display">x\^2<\/div>[\s\S]*<span class="math">y<\/span>/);
  assert.match(html('| a |\n| --- |\n| $\\frac12$ |'), /<td><span class="math">/); assert.match(html('# Area $\\pi r^2$'), /<h1>Area <span class="math">/);
});

test('exam layout: marks, working space and page breaks', () => {
  assert.equal(html('Solve it. [3 marks]'), '<p>Solve it. <span class="marks">[3 marks]</span></p>'); assert.match(html('x [1 mark]'), /marks">\[1 mark\]/);
  assert.equal(html('A\n\\vspace{3cm}\nB'), '<p>A</p>\n<div class="working-space" style="height:3cm"></div>\n<p>B</p>'); assert.equal(html('\\newpage'), '<div class="page-break"></div>');
  for (const text of ['[3 marks](https://a.b)', '\\vspace{3cm;color:red}', '\\vspace{9999cm}', '[3 cats]']) assert.doesNotMatch(html(text), /class="(marks|working-space)"/, text);
});

test('find reports exact positions and skips code', () => {
  const text = 'Cost $5 and $6. `$no$`\n\n```\n$no$\n```\n\nSee $a$ and\n\n- item\n  $$\n  b\n  $$\n\n```math\nc\n```\n', found = find(text);
  assert.deepEqual(found.map(f => [f.tex, f.display]), [['a', false], ['b', true], ['c', true]]);
  assert.equal(text.slice(found[0].start, found[0].end), '$a$'); assert.equal(text.slice(found[1].start, found[1].end), '$$\n  b\n  $$'); assert.equal(found[1].indent, '  '); assert.equal(text.slice(found[2].start, found[2].end), '```math\nc\n```');
});

test('many dollar signs stay fast', () => { const start = performance.now(); html('$a '.repeat(4000)); find('$a '.repeat(4000)); assert.ok(performance.now() - start < 1500, `${performance.now() - start}ms`); });
