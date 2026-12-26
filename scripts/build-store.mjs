// Packs the built Windows app for the Microsoft Store, in src-tauri/target/release/bundle/msix/. Run "tauri build --no-bundle" first.
// The Store signs the package itself. --trial packs it under a made-up name, to try it on this computer before uploading.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const trial = process.argv.includes('--trial'), release = 'src-tauri/target/release', out = `${release}/bundle/msix`, files = `${out}/files`;
const { version } = JSON.parse(await readFile('package.json', 'utf8'));
// These come from Partner Center, under Product identity. They are public: every installed copy contains them.
const identity = trial
  ? { name: 'SciePad.Trial', publisher: 'CN=SciePad Trial', publisherDisplayName: 'SciePad Trial' }
  : JSON.parse(await readFile('src-tauri/store/identity.json', 'utf8'));

const kits = join(process.env['ProgramFiles(x86)'], 'Windows Kits/10/bin');
const byNumber = new Intl.Collator('en', { numeric: true }).compare;
const kit = (await readdir(kits)).sort(byNumber).reverse().map(name => join(kits, name, 'x64')).find(path => existsSync(join(path, 'makeappx.exe')));
if (!kit) throw new Error('Install the Windows SDK, which has makeappx.exe and makepri.exe');
const run = (tool, ...args) => execFileSync(join(kit, tool), args, { stdio: ['ignore', 'ignore', 'inherit'] });

await rm(out, { recursive: true, force: true });
await mkdir(files, { recursive: true });
await cp(`${release}/sciepad.exe`, `${files}/sciepad.exe`);
await cp('src-tauri/store/Assets', `${files}/Assets`, { recursive: true });
const escape = text => text.replace(/[&<>"]/g, char => `&#${char.charCodeAt()};`);
const values = { ...identity, version: `${version}.0` }; // the Store keeps the fourth number for itself
const manifest = (await readFile('src-tauri/store/AppxManifest.xml', 'utf8')).replace(/"\{(\w+)\}"|>\{(\w+)\}</g, (match, inQuotes, inTag) => {
  const value = values[inQuotes ?? inTag];
  if (!value) throw new Error(`src-tauri/store/identity.json has no ${inQuotes ?? inTag}`);
  return match[0] + escape(value) + match.at(-1);
});
await writeFile(`${files}/AppxManifest.xml`, manifest);

// The index of icon sizes. By default it is split into a part for each screen scale, which only suits a bundle of packages.
const config = `${out}/priconfig.xml`;
run('makepri.exe', 'createconfig', '/cf', config, '/dq', 'en-US', '/o');
await writeFile(config, (await readFile(config, 'utf8')).replace(/<packaging>[\s\S]*?<\/packaging>/, ''));
run('makepri.exe', 'new', '/pr', files, '/cf', config, '/mn', `${files}/AppxManifest.xml`, '/of', `${files}/resources.pri`, '/o');
await rm(config);

const name = `${out}/SciePad_${version}_x64${trial ? '_trial' : ''}.msix`;
run('makeappx.exe', 'pack', '/d', files, '/p', name, '/o');
console.log(name);
