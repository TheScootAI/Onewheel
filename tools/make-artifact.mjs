// Build the game for hosts that wrap the page in their own document skeleton and only
// serve a fixed list of file types:  node tools/make-artifact.mjs  (npm run build:artifact)
//
// Runs the Vite build, writes dist/artifact.html (title, styles, body and the module
// script, without <html>/<head>/<body>) and dist/artifact-files.json (every asset path).
// Such hosts do not serve .glb, so the rider characters are shipped as .glb.wasm and the
// bundle is built to ask for that name.
import fs from 'node:fs';
import { execSync } from 'node:child_process';

const GLB_SUFFIX = '.wasm';
execSync('npx vite build', { stdio: 'inherit', env: { ...process.env, VITE_GLB_SUFFIX: GLB_SUFFIX } });
for (const f of fs.existsSync('dist/assets/rider') ? fs.readdirSync('dist/assets/rider') : []) {
  if (f.endsWith('.glb')) fs.renameSync(`dist/assets/rider/${f}`, `dist/assets/rider/${f}${GLB_SUFFIX}`);
}

const html = fs.readFileSync('dist/index.html', 'utf8');
const title = html.match(/<title>[\s\S]*?<\/title>/)[0];
const style = html.match(/<style>[\s\S]*?<\/style>/)[0].replace(':root {', ':root {\n        color-scheme: dark;');
// the ?v= cache-buster is for GitHub Pages; this host publishes page and files as one version
const script = html.match(/<script type="module"[^>]*><\/script>/)[0].replace(/\?v=[0-9a-f]+/, '');
const body = html.match(/<body>([\s\S]*?)<\/body>/)[1].replace(/<script type="module"[^>]*><\/script>/, '').trim();
fs.writeFileSync('dist/artifact.html', `${title}\n${style}\n${body}\n${script}\n`);
const files = fs
  .readdirSync('dist/assets', { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile())
  .map((e) => `${e.parentPath}/${e.name}`.replace(/\\/g, '/').replace(/^dist\//, ''));
fs.writeFileSync('dist/artifact-files.json', JSON.stringify(files));
console.log('artifact.html written,', files.length, 'asset files');
