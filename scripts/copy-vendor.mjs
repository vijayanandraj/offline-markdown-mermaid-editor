import { cp, mkdir } from 'node:fs/promises';

await mkdir('vendor', { recursive: true });
await cp('node_modules/marked/lib/marked.umd.js', 'vendor/marked.umd.js');
await cp('node_modules/dompurify/dist/purify.min.js', 'vendor/purify.min.js');
await cp('node_modules/mermaid/dist/mermaid.min.js', 'vendor/mermaid.min.js');
await cp('node_modules/docx/dist/index.iife.js', 'vendor/docx.iife.js');
await cp('node_modules/katex/dist/katex.min.js', 'vendor/katex/katex.min.js');
await cp('node_modules/katex/dist/contrib/mhchem.min.js', 'vendor/katex/mhchem.min.js');
await cp('node_modules/katex/dist/katex.min.css', 'vendor/katex/katex.min.css');
// Every supported browser reads WOFF2, so the older WOFF and TTF copies are left out.
await cp('node_modules/katex/dist/fonts', 'vendor/katex/fonts', { recursive: true, filter: path => !/\.(woff|ttf)$/.test(path) });
