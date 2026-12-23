import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Marked } from 'marked';
import '../assets/chemfig.js';
import '../assets/math.js';
import '../assets/tables.js';

const { extension, find, write, isChemistry } = globalThis.MathText, { parse, serialize } = globalThis.MarkdownTables;
const marked = new Marked(extension), html = text => marked.parse(text, { gfm:true, breaks:true }).trim(), charged = '\\chemfig{\\charge{45=$+$}{N}H_4}';

test('chemistry is read with or without dollar signs', () => {
  for (const tex of ['\\ce{H2O}', '\\ce{SO4^2-}', '\\ce{Fe^{3+} + e- -> Fe^2+}', '\\pu{25 cm3}', '\\chemfig{*6(-=-(-OH)=-=)}', '\\chemname{\\chemfig{A-B}}{Name}', '\\schemestart\\chemfig{A}\\arrow{->}\\chemfig{B}\\schemestop', '\\definesubmol{Me}{CH_3}\\chemfig{!{Me}-OH}', charged]) {
    const safe = tex.replace(/>/g, '&gt;').replace(/</g, '&lt;');
    assert.equal(html(`See ${tex} here`), `<p>See <span class="math">${safe}</span> here</p>`, tex); assert.equal(html(`See $${tex}$ here`), `<p>See <span class="math">${safe}</span> here</p>`, tex);
    assert.equal(html(`$$\n${tex}\n$$`), `<div class="math math-display">${safe}</div>`, tex);
  }
});

test('look-alikes and unfinished commands stay as text', () => {
  for (const text of ['\\cedilla{x}', '\\ce H2O', '\\ce{H2O', '`\\ce{H2O}`', '\\chemfig{A-(B\n\nnext }', 'C:\\pub\\{a}', '\\\\ce{x}']) assert.doesNotMatch(html(text), /class="math/, text);
});

test('chemistry mixes with maths and text', () => {
  assert.deepEqual(find('$K = [\\ce{A}]$ and \\ce{B} and `\\ce{no}`\n\n```chemfig\n\\chemfig{A-B}\n```').map(f => [f.tex, f.display]), [['K = [\\ce{A}]', false], ['\\ce{B}', false], ['\\chemfig{A-B}', true]]);
  assert.match(html('**Bond** \\chemfig{A*6(-*5(----)=-=)} *ring*'), /<strong>Bond<\/strong> <span class="math">\\chemfig\{A\*6\(-\*5\(----\)=-=\)\}<\/span> <em>ring<\/em>/);
});

test('write produces source that reads back, keeping the existing style', () => {
  assert.equal(write('\\ce{H2O}', false), '$\\ce{H2O}$'); assert.equal(write('\\ce{H2O}', false, { previous:{ bare:true } }), '\\ce{H2O}'); assert.equal(write(charged, false), `$${charged}$`); assert.equal(write('x^2', false, { previous:{ bare:true } }), '$x^2$');
  assert.equal(write('\\ce{H2O}', true, { indent:'  ' }), '$$\n  \\ce{H2O}\n  $$'); assert.equal(write('\\chemfig{A}', true, { previous:{ fence:'```' } }), '```chemfig\n\\chemfig{A}\n```');
  assert.equal(write('a $ b', false), null); assert.equal(write('a $ b', true), null);
});

test('chemistry survives in table cells', () => {
  for (const cell of ['\\chemfig{A|B-C}', '$\\ce{H2O}$', '\\ce{A ->[x] B}']) {
    const table = { header:true, align:['', ''], rows:[['h', 'k'], [cell, 'next']] }; assert.deepEqual(parse(serialize(table)), table, cell); assert.match(html(serialize(table)), /class="math"/);
  }
});

test('isChemistry', () => { assert.ok(isChemistry(' \\ce{A}')); assert.ok(isChemistry('\\chemfig{A}')); assert.ok(!isChemistry('x + \\ce{A}')); assert.ok(!isChemistry('\\centering')); });
