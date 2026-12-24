import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Marked } from 'marked';
import '../assets/math.js';
import '../assets/blocks.js';
import '../assets/templates.js';

const { read, html, leaves, toSource, sourceOffset, textOffset, offsetFor, fold, outline, setMarks } = globalThis.MarkdownBlocks, { WELCOME, DOCUMENTS } = globalThis.Templates;
const marked = new Marked(globalThis.MathText.extension), units = text => leaves(read(text, marked).blocks);
const AWKWARD = {
  'nested lists':'- a\n  - b\n    - c\n\n      more c\n  - d\n- e\n\npara',
  'loose and tight':'1. one\n\n   more one\n2. two\n   two again\n\n3. three\n   $$\n   x^2\n   $$\n   after',
  tasks:'- [ ] open\n- [x] done\n  - [ ] inner', 'empty items':'- \n- b\n-\n- d', 'odd indents':'  1. a\n\n     b\n  2. c\n      - deep\n\n   10. d',
  'lazy lines':'- first\nlazy line\n- second', tabs:'-\ta\n\n\tb\n-\tc', quote:'> a\n> b\nlazy\n\n> - list\n> - two',
  code:'```js\nlet a = 1;\n\n\nlet b;\n```\n\n    indented\n    code\n\n- x\n\n  ```\n  in a list\n\n    kept\n  ```', table:'| a | b |\n| - | - |\n| 1 | 2 |\n\n1. | a | b |\n   | - | - |\n   | 1 | 2 |',
  'html around Markdown':'<details>\n<summary>More</summary>\n\nHidden **text**\n\n- a\n\n</details>\n\nAfter', 'loose html':'<div align="center">\n\nNever closed\n\nEnd', comments:'<!-- note -->\n\ntext\n\n<br>\n\ntext',
  links:'See [this][ref] and [that].\n\n[ref]: https://example.com\n[that]: https://example.org "T"\n\nend', headings:'# A\nB\n===\n\nC\n---\n\n***\n## D ##', 'blank space':'\n\n\na\n\n\n\nb\n   \n\nc\n\n\n', entities:'a &amp; b &lt; c\\*d',
  'formula forms':'\\[ x \\]\n\n```math\ny\n```\n\n```chemfig\nH-H\n```\n\nText $$z$$ more\n\n\\ce{H2O}\n\n\\newpage\n\n\\vspace{2cm}\n\n\\vspace{bad}', 'empty last item':'- a\n- ', 'empty nested':'1. a\n   - b\n   - \n\nend', 'empty number':'1. a\n2. \n\nnext', 'several markers':'* a\n+ b\n1) c\n2. d'
};
const samples = { ...Object.fromEntries(Object.entries(DOCUMENTS).map(([id, { markdown }]) => [id, markdown])), welcome:WELCOME, ...AWKWARD };

test('blocks joined back together are the document, character for character', () => {
  for (const [name, text] of Object.entries(samples)) { const { blocks, exact } = read(text, marked); assert.ok(exact, name); let at = 0, out = ''; for (const { start, raw } of blocks) { assert.match(text.slice(at, start), /^\s*$/, name); out += text.slice(at, start) + raw; at = start + raw.length; } assert.equal(out + text.slice(at), text, name); }
});
test('drawing block by block gives the same page as drawing it all at once', () => {
  const tidy = text => text.replace(/\s*\n\s*/g, '\n').trim();
  for (const [name, text] of Object.entries(samples)) { const { blocks, links } = read(text, marked); assert.equal(tidy(blocks.map(block => html(block, links, marked)).join('')), tidy(marked.parse(text, { gfm:true, breaks:true })), name); }
});
test('every unit knows exactly where it is in the source', () => {
  for (const [name, text] of Object.entries(samples)) { let last = 0; for (const unit of units(text)) { const lines = value => value.split('\n').map(line => line.trim()).join('\n'); assert.equal(lines(text.slice(unit.start, unit.end)), lines(unit.text), `${name}: ${unit.text}`); assert.ok(unit.start >= last, name); last = unit.end; } }
});
test('writing a unit back unchanged does not change a template', () => {
  for (const [name, { markdown }] of Object.entries(DOCUMENTS)) for (const unit of units(markdown)) assert.equal(markdown.slice(0, unit.start) + toSource(unit.text, unit.indent) + markdown.slice(unit.end), markdown, `${name}: ${unit.text}`);
});
test('editing one unit leaves all the others as they were', () => {
  for (const [name, text] of Object.entries(samples)) {
    const before = units(text); if (/loose html/.test(name)) continue;
    before.forEach((unit, i) => { if (!/^(text|heading)$/.test(unit.kind) || !unit.text) return; const edited = text.slice(0, unit.start) + toSource(unit.text + 'Q', unit.indent) + text.slice(unit.end), after = units(edited);
      assert.equal(after.length, before.length, `${name}: ${unit.text}`); after.forEach((other, j) => { if (j !== i) assert.equal(other.text, before[j].text, `${name}: ${unit.text}`); else assert.equal(other.text, unit.text + 'Q'); }); });
  }
});
test('questions, parts and working space in an exam paper are separate units', () => {
  const list = units(DOCUMENTS.exam.markdown), kinds = kind => list.filter(unit => unit.kind === kind).length; assert.equal(kinds('space'), 5); assert.equal(kinds('break'), 2);
  const part = list.find(unit => unit.text.startsWith('Factorise')); assert.equal(part.indent, '      '); assert.equal(part.item.number, 1); assert.equal(part.question.item.number, 3);
});
test('new lines written into a unit stay inside its list item', () => {
  const text = '1. one\n\n   two\n\n2. three', unit = units(text)[1], edited = text.slice(0, unit.start) + toSource('two\n\n$$\nx\n$$', unit.indent) + text.slice(unit.end), after = units(edited);
  assert.deepEqual(after.map(u => [u.kind, u.item.index]), [['text', 0], ['text', 0], ['math', 0], ['text', 1]]);
});
test('positions in a unit and in its source agree both ways', () => {
  const text = 'ab\n\ncd\ne', indent = '   ', source = toSource(text, indent); assert.equal(source, 'ab\n\n   cd\n   e');
  for (let i = 0; i <= text.length; i++) { const at = sourceOffset(text, i, indent); assert.equal(source.slice(0, at).replace(/^ {3}/gm, ''), text.slice(0, i)); assert.equal(textOffset(text, at, indent), i); }
});
test('a click on the page lands at the right place in the source', () => {
  const at = (source, seen) => { const formulas = globalThis.MathText.find(source); const i = offsetFor(source, seen, formulas); return source.slice(0, i) + '|' + source.slice(i); };
  assert.equal(at('Some **bold** text', 'Some bold te'), 'Some **bold** te|xt'); assert.equal(at('## Title here', 'Title'), '## Title| here'); assert.equal(at('- [link](https://a.b) end', 'link e'), '- [link](https://a.b) e|nd');
  assert.equal(at('Use $x + to$ to find', 'Use \ufffc to'), 'Use $x + to$ to| find'); assert.equal(at('Use $to$ to find', 'Use '), 'Use |$to$ to find'); assert.equal(at('a\nb', 'a b'), 'a\nb|'); assert.equal(at('word', ''), '|word');
});
test('embedded pictures are folded away while text is edited', () => {
  const data = 'data:image/png;base64,' + 'A'.repeat(5000), source = `Text ![one](${data}) and ![two](${data}B)`, { shown, unfold } = fold(source); assert.equal(shown, 'Text ![one](embedded-picture-1) and ![two](embedded-picture-2)'); assert.equal(unfold(shown), source); assert.equal(unfold(shown.replace('Text', 'More')), source.replace('Text', 'More')); assert.equal(unfold('gone'), 'gone');
});
test('the outline lists questions with their marks', () => {
  const { exam, total, entries } = outline(units(DOCUMENTS.exam.markdown)); assert.ok(exam); assert.equal(total, 21); assert.deepEqual(entries.filter(e => e.kind === 'question').map(e => [e.number, e.marks]), [[1, 2], [2, 4], [3, 6], [4, 4], [5, 5]]);
  assert.equal(outline(units(DOCUMENTS.paper.markdown)).exam, false); assert.deepEqual(outline(units('# A *b*\n\ntext\n\n## C')).entries.map(e => [e.depth, e.text]), [[1, 'A b'], [2, 'C']]);
});
test('marks can be added, changed and taken away', () => {
  assert.equal(setMarks('Solve it.', 3), 'Solve it. [3 marks]'); assert.equal(setMarks('Solve it. [3 marks]', 1), 'Solve it. [1 mark]'); assert.equal(setMarks('Solve [2 marks] it', 4), 'Solve [4 marks] it'); assert.equal(setMarks('Solve it. [3 marks]', 0), 'Solve it.'); assert.equal(setMarks('', 2), '[2 marks]');
});
test('adding a question numbers the ones after it again', () => {
  const { shiftQuestions } = globalThis.MarkdownBlocks, text = DOCUMENTS.exam.markdown, at = text.indexOf('2. Solve'), added = text.slice(0, at) + '2. New [2 marks]\n\n' + text.slice(at), out = shiftQuestions(added, at + 3, marked), numbers = outline(units(out)).entries.filter(e => e.kind === 'question').map(e => e.number);
  assert.deepEqual(numbers, [1, 2, 3, 4, 5, 6]); assert.match(out, /\n1\. \$x \+ 2\$\n2\. \$x = 3/, 'the answers are left alone'); assert.equal(out.length, added.length);
  const long = Array.from({ length:9 }, (_, i) => `${i + 1}. Q${i + 1} [1 mark]\n\n   more\n\n   1. part`).join('\n\n'), wide = shiftQuestions('1. New [1 mark]\n\n' + long, 3, marked); assert.match(wide, /\n10\. Q9 \[1 mark\]\n\n    more\n\n    1\. part$/); assert.equal(units(wide).length, units(long).length + 1);
});
test('an empty last item is written in after its marker', () => { for (const [text, at] of [['- a\n- ', 6], ['1. a\n   - b\n   - \n\nend', 17], ['1. a\n2. \n\nnext', 8]]) { const unit = units(text).find(unit => !unit.text); assert.equal(unit.start, at, JSON.stringify(text)); } });
/* The caret is shown as | in these. */
const leave = (shown, mark) => { const at = shown.indexOf('|'), out = globalThis.MarkdownBlocks.leaveMark(shown.replace('|', ''), at, mark); return out && out.text.slice(0, out.at) + '|' + out.text.slice(out.at); };
test('ending bold, italic, strikethrough and code steps past the closing mark', () => {
  for (const [mark, from, to] of [['**', 'one **two|**', 'one **two**|'], ['**', 'one **two|** three', 'one **two**| three'], ['*', '*two|*', '*two*|'], ['~~', '~~two|~~', '~~two~~|'], ['`', '`two|`', '`two`|'],
    ['*', '***two|***', '***two*|**'], ['**', '***two|***', '***two**|*'], ['**', '**a** and **b|**', '**a** and **b**|'], ['**', '* **two|**', '* **two**|'], ['**', '`a**b` **two|**', '`a**b` **two**|'], ['*', '$a*b$ *two|*', '$a*b$ *two*|']]) assert.equal(leave(from, mark), to);
});
test('spaces typed before ending bold move outside it, and an empty pair goes away', () => {
  assert.equal(leave('one **two |**', '**'), 'one **two** |'); assert.equal(leave('one **|**', '**'), 'one |'); assert.equal(leave('one ** |** x', '**'), 'one  | x'); assert.equal(leave('***|***', '**'), '*|*'); assert.equal(leave('**a *b* |**', '**'), '**a *b*** |');
});
test('bold is only ended where it closes', () => {
  for (const [mark, text] of [['**', 'one | two'], ['**', 'one |**two**'], ['**', '**tw|o**'], ['*', '**two|**'], ['**', '*two|*'], ['**', '**a**|'], ['**', 'a \\** b|**c**'], ['*', '2 * 3 |*x*']]) assert.equal(leave(text, mark), null, text);
});
