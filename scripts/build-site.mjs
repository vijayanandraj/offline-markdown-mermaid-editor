// Puts the website together in public/: the landing page at the top, and the editor under app/.
// The editor stays on the same address as before, because browsers keep saved documents separately for each address.
import { cp, mkdir, rm } from 'node:fs/promises';

await rm('public', { recursive: true, force: true });
await mkdir('public/app', { recursive: true });
await cp('site', 'public', { recursive: true });
await cp('docs/images/exam-paper.png', 'public/media/exam-paper.png');
for (const path of ['index.html', 'assets', 'vendor']) await cp(path, `public/app/${path}`, { recursive: true });
