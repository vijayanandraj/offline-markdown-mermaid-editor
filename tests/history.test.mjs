import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../assets/history.js';
const { TextHistory } = globalThis;

test('undo and redo go back and forth through every change', () => {
  const h = new TextHistory('one'); h.record('one two', { before:[3, 3], after:[7, 7] }); h.record('ONE two');
  assert.equal(h.undo().text, 'one two'); assert.deepEqual(h.undo(), { text:'one', selection:[3, 3], at:3 }); assert.equal(h.undo(), null);
  assert.deepEqual(h.redo().selection, [7, 7]); assert.equal(h.redo().text, 'ONE two'); assert.equal(h.redo(), null);
});
test('typing joins into one step until a pause, a new line or a jump', () => {
  const h = new TextHistory(''); let time = 0; const type = (text, wait = 100) => h.record(text, { group:'typing', time:time += wait });
  type('a'); type('ab'); type('abc'); assert.equal(h.steps.length, 1); type('abc d', 3000); assert.equal(h.steps.length, 2); type('abc d\n'); assert.equal(h.steps.length, 3); type('Xabc d\n'); assert.equal(h.steps.length, 4);
  assert.equal(h.undo().text, 'abc d\n'); h.undo(); h.undo(); assert.equal(h.undo().text, '');
});
test('deleting backwards joins up too', () => { const h = new TextHistory('abcd'); let time = 0; for (const text of ['abc', 'ab', 'a']) h.record(text, { group:'typing', time:time += 50 }); assert.equal(h.steps.length, 1); assert.equal(h.undo().text, 'abcd'); });
test('one drawing session is one step, however long it takes', () => {
  const h = new TextHistory('x'); h.record('xA', { group:'draw-1', time:0 }); h.record('xAB\nC', { group:'draw-1', time:99999 }); h.record('xAB\nCD', { group:'draw-2', time:99999 });
  assert.equal(h.undo().text, 'xAB\nC'); assert.equal(h.undo().text, 'x');
});
test('a group that ends where it began leaves nothing to undo', () => { const h = new TextHistory('x'); h.record('xy', { group:'g' }); h.record('x', { group:'g' }); assert.equal(h.canUndo, false); assert.equal(h.text, 'x'); });
test('a new change after undo drops the redo steps', () => { const h = new TextHistory('a'); h.record('ab'); h.undo(); h.record('ac'); assert.equal(h.canRedo, false); assert.equal(h.undo().text, 'a'); });
test('pause keeps the next change separate', () => { const h = new TextHistory(''); h.record('a', { group:'typing', time:1 }); h.pause(); h.record('ab', { group:'typing', time:2 }); assert.equal(h.undo().text, 'a'); });
test('something left empty can be taken back without a trace', () => { const h = new TextHistory('x'); h.record('xy'); h.record('xy\n\n', { group:'blank-1' }); assert.equal(h.discard('other'), false); assert.ok(h.discard('blank-1')); assert.equal(h.text, 'xy'); assert.equal(h.canRedo, false); assert.equal(h.undo().text, 'x'); });
test('memory stays bounded, and the text is never lost', () => {
  const h = new TextHistory(''); let text = ''; for (let i = 0; i < 900; i++) h.record(text += i + ' '); assert.ok(h.steps.length <= 400); while (h.canUndo) h.undo(); while (h.canRedo) h.redo(); assert.equal(h.text, text);
  const big = new TextHistory(''); for (let i = 0; i < 6; i++) big.record(String(i).repeat(6e6)); assert.ok(big.held <= 36e6); assert.ok(big.canUndo);
});
test('random edits always undo to the exact start', () => {
  let seed = 7; const random = n => (seed = seed * 1103515245 + 12345 & 0x7fffffff) % n; const h = new TextHistory('The quick\n\nbrown fox'), start = h.text, seen = [start]; let text = start;
  for (let i = 0; i < 200; i++) { const a = random(text.length + 1), b = Math.min(text.length, a + random(6)); text = text.slice(0, a) + 'xyz\n $'.slice(0, random(7)) + text.slice(b); h.record(text); if (seen.at(-1) !== text) seen.push(text); }
  for (let i = seen.length - 2; i >= 0; i--) assert.equal(h.undo().text, seen[i]); assert.equal(h.canUndo, false); for (let i = 1; i < seen.length; i++) assert.equal(h.redo().text, seen[i]);
});
