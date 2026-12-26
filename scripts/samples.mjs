// Turns "app/#sample=name" in the landing page into a read-only link that holds site/samples/name.md, in the form the editor's own share links have.
import { readFile } from 'node:fs/promises';
import { deflateRawSync } from 'node:zlib';

const LINK = /app\/#sample=([a-z-]+)/g;
export const sampleNames = html => [...html.matchAll(LINK)].map(match => match[1]);
export const readSample = async name => (await readFile(new URL(`../site/samples/${name}.md`, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
const titled = name => name[0].toUpperCase() + name.slice(1).replaceAll('-', ' ');

export async function linkSamples(html) {
  const links = new Map();
  for (const name of new Set(sampleNames(html))) links.set(name, 'app/#view=' + deflateRawSync(JSON.stringify({ name:titled(name), markdown:await readSample(name) })).toString('base64url'));
  return html.replace(LINK, (_, name) => links.get(name));
}
