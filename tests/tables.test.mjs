import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Marked } from 'marked';
import '../assets/math.js';
import '../assets/tables.js';

const { parse, serialize, find, readClipboard, sortRows } = globalThis.MarkdownTables;
const marked = new Marked(globalThis.MathText.extension);
/* What Markdown itself makes of a table: the text of each cell. */
const drawn = source => [...marked.parse(source).matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(row => [...row[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map(cell => cell[1]));

test('a table survives a round trip, lined up', () => {
  const text = '| Name | Marks | Note |\n| --- | ---: | :-: |\n| Asha | 9 | ok |', table = parse(text);
  assert.deepEqual(table, { header:true, align:['', 'right', 'center'], rows:[['Name', 'Marks', 'Note'], ['Asha', '9', 'ok']] });
  assert.equal(serialize(table), '| Name | Marks | Note |\n| ---- | ----: | :--: |\n| Asha |     9 | ok   |'); assert.deepEqual(parse(serialize(table)), table);
});

test('loose source is understood: no outer pipes, missing and extra cells', () => {
  assert.deepEqual(parse('a | b\n--|--\n1\n1 | 2 | 3').rows, [['a', 'b'], ['1', ''], ['1', '2']]);
});

test('awkward cells come back exactly and never break the table', () => {
  for (const cell of ['a | b', '$|x|$', '`a|b`', 'two\nlines', 'ends with \\\\', '$\\begin{pmatrix} 1 \\\\ 2 \\end{pmatrix}$', '**bold** [l](https://a.b)', '', '$\\frac{a}{b}$']) {
    const table = { header:true, align:['', ''], rows:[['h', 'k'], [cell, 'next']] }, text = serialize(table);
    assert.deepEqual(parse(text), table, text); const rows = drawn(text); assert.equal(rows.length, 2, text); assert.equal(rows[1].length, 2, text); assert.equal(rows[1][1], 'next', text);
  }
  assert.match(serialize({ header:true, align:[''], rows:[['h'], ['$\\|v\\|$']] }), /\$\\Vert v\\Vert \$/);
  const odd = serialize({ header:true, align:['', ''], rows:[['h', 'k'], ['odd \\', 'next']] }); assert.equal(drawn(odd)[1][1], 'next');
});

test('a table without a heading row uses a blank one', () => {
  const table = { header:false, align:['', ''], rows:[['Name:', ''], ['Date:', '']] }, text = serialize(table);
  assert.match(text, /^\| {2,}\|/); assert.deepEqual(parse(text), table);
});

test('find reports exact positions, skips code, and respects indents', () => {
  const text = 'Intro\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```\n| no | no |\n|---|---|\n```\n\n1. Item\n\n   | c |\n   | - |\n   | 3 |\n2. Next\n\nnot | a\ntable | here\n\nTitle\n---\n\n    | code | x |\n    |---|---|\n', found = find(text);
  assert.equal(found.length, 2); assert.equal(text.slice(found[0].start, found[0].end), '| a | b |\n|---|---|\n| 1 | 2 |');
  assert.equal(found[1].indent, '   '); assert.equal(found[1].source, '| c |\n| - |\n| 3 |'); assert.equal(text.slice(found[1].start, found[1].end), '| c |\n   | - |\n   | 3 |');
});

test('find agrees with Markdown on where tables end', () => {
  for (const tail of ['\n# Heading', '\n> quote', '\n- item', '\n---', '\n```\nx\n```', '\nplain text', '\n\nafter', '']) {
    const text = '| a |\n| - |\n| 1 |' + tail, [table] = find(text); assert.equal(parse(table.source).rows.length, drawn(text).length, JSON.stringify(tail));
  }
});

test('cells pasted from a spreadsheet', () => {
  assert.deepEqual(readClipboard('a\tb\r\n1\t2\r\n'), [['a', 'b'], ['1', '2']]); assert.deepEqual(readClipboard('"two\nlines"\t"say ""hi"""\n3\t4'), [['two\nlines', 'say "hi"'], ['3', '4']]);
  assert.deepEqual(readClipboard('5"\t6"'), [['5"', '6"']]); assert.equal(readClipboard('just text'), null); assert.deepEqual(readClipboard('| a | b |\n|--|--|\n| 1 | 2 |'), [['a', 'b'], ['1', '2']]);
});

test('sorting: numbers by value, text naturally, blanks last', () => {
  const by = (values, down) => sortRows(values.map(v => [v]), 0, down).map(r => r[0]);
  assert.deepEqual(by(['10', '9', '', '1,200']), ['9', '10', '1,200', '']); assert.deepEqual(by(['10', '9', ''], true), ['10', '9', '']); assert.deepEqual(by(['Q10', 'q2', 'Q1']), ['Q1', 'q2', 'Q10']); assert.deepEqual(by(['£5', '£40', '£12.50']), ['£5', '£12.50', '£40']);
});
