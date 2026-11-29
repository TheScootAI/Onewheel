// Doc drift guard: the Layout tree in CLAUDE.md must match the files, and the docs must still say
// how long `npm test` takes. Cheap: reads two text files and lists src/.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const claude = readFileSync(join(ROOT, 'CLAUDE.md'), 'utf8');
const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');

/** The paths the Layout tree names: the leading tokens of each line (before a gap of two or more
 * spaces), nested by indentation under the directories (tokens ending in `/`). */
export function layoutPaths(md) {
  const at = md.indexOf('\n## Layout');
  assert.ok(at >= 0, 'CLAUDE.md has a "## Layout" section');
  const open = md.indexOf('```', at);
  const close = md.indexOf('```', open + 3);
  assert.ok(open > 0 && close > open, 'the Layout section has a fenced tree');
  const lines = md.slice(md.indexOf('\n', open) + 1, close).split('\n');
  const stack = []; // [{ indent, dir }]
  const out = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    const indent = line.match(/^ */)[0].length;
    const head = line.trim().split(/ {2,}/)[0];
    while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
    const prefix = stack.map((s) => s.dir).join('');
    const tokens = head.split(/ +/);
    for (const t of tokens) out.push(prefix + t);
    if (tokens.length === 1 && head.endsWith('/')) stack.push({ indent, dir: head });
  }
  return out;
}

function walk(dir, out = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

test('every file the Layout tree names exists', () => {
  const missing = layoutPaths(claude).filter((p) => !existsSync(join(ROOT, p)));
  assert.deepEqual(missing, [], 'named in the CLAUDE.md Layout but not in the repository');
});

test('every src module is in the Layout tree', () => {
  const listed = new Set(layoutPaths(claude));
  const mods = walk(join(ROOT, 'src'))
    .filter((p) => p.endsWith('.js'))
    .map((p) => p.slice(ROOT.length + 1).split('\\').join('/'));
  const unlisted = mods.filter((m) => !listed.has(m));
  assert.deepEqual(unlisted, [], 'src modules missing from the CLAUDE.md Layout (add each with a one-line description)');
});

test('the docs say how long npm test takes', () => {
  for (const [name, text] of [['CLAUDE.md', claude], ['README.md', readme]]) {
    assert.match(text, /npm test[^\n]*about \d+ (seconds|minutes?)/i, `${name} states the npm test timing`);
  }
});
