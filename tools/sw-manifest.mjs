// Writes dist/sw-manifest.json: every file the service worker (public/sw.js) may serve,
// with a short content hash and its size. The worker keeps a file for as long as its hash
// is unchanged, so after a publish a phone downloads only the files whose bytes changed.
//
// Called by the Vite build (closeBundle in vite.config.js) and again by
// tools/make-artifact.mjs after it renames the rider .glb files. The hash is the first ten
// hex digits of SHA-1, the same as the ?v= on the entry script in index.html.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export const SW_MANIFEST = 'sw-manifest.json';
const SKIP = new Set(['sw.js', SW_MANIFEST, 'artifact.html', 'artifact-files.json']);

export const shortHash = (buf) => createHash('sha1').update(buf).digest('hex').slice(0, 10);

export function writeSwManifest(dir, build = '') {
  const files = {};
  for (const e of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!e.isFile()) continue;
    const rel = path.relative(dir, path.join(e.parentPath, e.name)).replace(/\\/g, '/');
    if (SKIP.has(rel)) continue;
    const buf = fs.readFileSync(path.join(dir, rel));
    files[rel] = [shortHash(buf), buf.length];
  }
  fs.writeFileSync(path.join(dir, SW_MANIFEST), JSON.stringify({ build, files }));
  return files;
}
