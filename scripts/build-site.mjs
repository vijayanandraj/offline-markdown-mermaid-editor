// Puts the website together in public/: the landing page at the top, and the editor under app/.
// The editor stays on the same address as before, because browsers keep saved documents separately for each address.
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { linkSamples } from './samples.mjs';

await rm('public', { recursive: true, force: true });
await mkdir('public/app', { recursive: true });
await cp('site', 'public', { recursive: true });
// The samples travel inside the links on the page, so the files themselves are not needed.
await rm('public/samples', { recursive: true });
await writeFile('public/index.html', await linkSamples(await readFile('site/index.html', 'utf8')));
for (const path of ['index.html', 'assets', 'vendor']) await cp(path, `public/app/${path}`, { recursive: true });
