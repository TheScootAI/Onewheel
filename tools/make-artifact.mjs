// Turns the Vite build (dist/index.html) into a body-only page for hosts that wrap
// the page in their own document skeleton:  node tools/make-artifact.mjs
import fs from 'node:fs';
const html = fs.readFileSync('dist/index.html', 'utf8');
const title = html.match(/<title>[\s\S]*?<\/title>/)[0];
const style = html.match(/<style>[\s\S]*?<\/style>/)[0].replace(':root {', ':root {\n        color-scheme: dark;');
const script = html.match(/<script type="module"[^>]*><\/script>/)[0];
const body = html.match(/<body>([\s\S]*?)<\/body>/)[1].replace(/<script type="module"[^>]*><\/script>/, '').trim();
fs.writeFileSync('dist/artifact.html', `${title}\n${style}\n${body}\n${script}\n`);
const files = fs.readdirSync('dist/assets', { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => (e.parentPath + '/' + e.name).replace(/^dist\//, ''));
fs.writeFileSync('dist/artifact-files.json', JSON.stringify(files));
console.log('artifact.html written,', files.length, 'asset files');
