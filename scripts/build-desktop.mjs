// Collects only the files the Windows app needs into dist/, which Tauri embeds in the executable.
import { cp, mkdir, rm } from 'node:fs/promises';

await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
for (const path of ['index.html', 'assets', 'vendor']) await cp(path, `dist/${path}`, { recursive: true });
