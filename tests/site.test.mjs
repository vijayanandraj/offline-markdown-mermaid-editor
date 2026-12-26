import assert from 'node:assert/strict';
import { access, readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { inflateRawSync } from 'node:zlib';
import { Marked } from 'marked';
import '../assets/math.js';
import '../assets/blocks.js';
import { linkSamples, readSample, sampleNames } from '../scripts/samples.mjs';

const page = await readFile(new URL('../site/index.html', import.meta.url), 'utf8'), names = sampleNames(page);

test('every sample document is linked from the landing page once', async () => {
  const files = (await readdir(new URL('../site/samples/', import.meta.url))).map(file => file.replace(/\.md$/, ''));
  assert.deepEqual([...names].sort(), files.sort());
});

test('each link holds the whole sample, in the form the editor reads', async () => {
  const links = [...(await linkSamples(page)).matchAll(/app\/#view=([\w-]+)"/g)].map(match => JSON.parse(inflateRawSync(Buffer.from(match[1], 'base64url'))));
  assert.equal(links.length, names.length);
  for (const [i, name] of names.entries()) assert.equal(links[i].markdown, await readSample(name));
  assert.equal(links[0].name, 'Question paper');
});

test('every answer to "I\'m a…" has its words and its page', () => {
  const all = pattern => [...page.matchAll(pattern)].map(match => match[1]), who = all(/data-who="(\w+)"/g);
  assert.equal(who.length, 5); assert.deepEqual(all(/data-for="(\w+)"/g), who); assert.deepEqual(all(/data-page="(\w+)"/g), who);
});

test('links within the page lead somewhere, and its files exist', async () => {
  const ids = new Set([...page.matchAll(/\sid="([\w-]+)"/g)].map(match => match[1]));
  for (const [, id] of page.matchAll(/href="#([\w-]+)"/g)) assert.ok(ids.has(id), `#${id}`);
  for (const [, file] of page.matchAll(/(?:src|href|poster)="(media\/[^"]+)"/g)) await access(new URL(`../site/${file}`, import.meta.url));
});

test('the marks on the sample question paper add up to its total', async () => {
  const { read, leaves, outline } = globalThis.MarkdownBlocks, text = await readSample('question-paper');
  assert.equal(outline(leaves(read(text, new Marked(globalThis.MathText.extension)).blocks)).total, Number(text.match(/Total: (\d+) marks/)[1]));
});
