/* Undo and redo for the whole document. The browser forgets its own undo steps whenever a script changes a text box, so
   every change is recorded here instead: typing, toolbar buttons, the visual editors, templates and Clear. */
(function (root) {
  'use strict';
  const PAUSE = 1000, MOST_STEPS = 400, MOST_TEXT = 24e6; // characters kept, so large embedded images cannot fill the memory

  /* The one stretch that differs between two texts. */
  function difference(from, to) {
    const most = Math.min(from.length, to.length); let start = 0, same = 0;
    while (start < most && from.charCodeAt(start) === to.charCodeAt(start)) start++;
    while (same < most - start && from.charCodeAt(from.length - 1 - same) === to.charCodeAt(to.length - 1 - same)) same++;
    return { at:start, removed:from.slice(start, from.length - same), added:to.slice(start, to.length - same) };
  }
  const forward = (text, { at, removed, added }) => text.slice(0, at) + added + text.slice(at + removed.length);
  const backward = (text, { at, removed, added }) => text.slice(0, at) + removed + text.slice(at + added.length);
  const size = step => step.removed.length + step.added.length;

  class TextHistory {
    constructor(text = '') { this.reset(text); }
    reset(text) { this.text = text; this.steps = []; this.at = 0; this.held = 0; }
    get canUndo() { return this.at > 0; }
    get canRedo() { return this.at < this.steps.length; }
    /* Records a new text. Selections are [start, end]. Changes that share a group become one step: 'typing' joins up until
       there is a pause or a new line; any other group, such as one drawing session, always joins up. */
    record(text, { before = null, after = null, group = null, time = Date.now() } = {}) {
      if (text === this.text) return false;
      const last = this.at === this.steps.length ? this.steps[this.at - 1] : null; let change = difference(this.text, text);
      const joins = last && group && last.group === group && (group !== 'typing' || (time - last.time < PAUSE && !change.added.includes('\n') && (change.at === last.at + last.added.length || change.at + change.removed.length === last.at + last.added.length)));
      for (const dropped of this.steps.splice(this.at)) this.held -= size(dropped);
      if (joins) {
        const original = backward(this.text, last); this.steps.pop(); this.at--; this.held -= size(last); this.text = text;
        if (original === text) return true; // back where it started, so there is nothing to undo
        change = difference(original, text); before = last.before;
      }
      const step = { ...change, before, after, group, time }; this.steps.push(step); this.at++; this.held += size(step); this.text = text;
      while (this.steps.length > 1 && (this.steps.length > MOST_STEPS || this.held > MOST_TEXT)) { this.held -= size(this.steps.shift()); this.at--; }
      return true;
    }
    /* The next change starts a step of its own. */
    pause() { const last = this.steps[this.at - 1]; if (last) last.group = null; }
    undo() {
      if (!this.canUndo) return null; const step = this.steps[--this.at]; this.text = backward(this.text, step);
      return { text:this.text, selection:step.before || [step.at, step.at + step.removed.length], at:step.at };
    }
    redo() {
      if (!this.canRedo) return null; const step = this.steps[this.at++]; this.text = forward(this.text, step);
      return { text:this.text, selection:step.after || [step.at + step.added.length, step.at + step.added.length], at:step.at };
    }
    /* Takes back the latest step as if it never happened, if it belongs to a group. Used when something new is left empty. */
    discard(group) {
      const last = this.steps[this.at - 1]; if (!last || last.group !== group || this.at !== this.steps.length) return false;
      this.steps.pop(); this.at--; this.held -= size(last); this.text = backward(this.text, last); return true;
    }
  }
  root.TextHistory = TextHistory;
})(globalThis);
