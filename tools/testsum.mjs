#!/usr/bin/env node
// Token-light test run: every tests/*.test.mjs file as its own `node --test` child (in parallel),
// then one line per failing file with its failing test names and first error line, and a total.
//   node tools/testsum.mjs [pattern ...]     (a pattern picks files by substring: `buddy steep`)
//   node tools/testsum.mjs --help
// Exit code 0 when all pass, 1 otherwise. The full output of a failing file is saved under
// $TMPDIR (path printed) so nothing has to be re-run to read it.
import { spawn } from 'node:child_process';
import { readdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir, availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';

/** Parse `node --test` TAP output: { pass, fail, failures: [{ name, error }] }. Pure; tested. */
export function parseTap(text) {
  const lines = text.split('\n');
  let pass = 0;
  let fail = 0;
  const failures = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^# (pass|fail) (\d+)$/);
    if (m) m[1] === 'pass' ? (pass = +m[2]) : (fail = +m[2]);
    const f = lines[i].match(/^(\s*)not ok \d+ - (.*)$/);
    if (!f) continue;
    const next = lines.slice(i + 1, i + 60);
    let error = '';
    for (let k = 0; k < next.length && !error; k++) {
      if (/^\s*(not )?ok \d+ /.test(next[k])) break;
      const e = next[k].match(/^\s*error:\s*(.*)$/);
      if (!e) continue;
      // YAML block scalar (`error: |-`): the message is on the next line
      error = (/^[|>][-+]?$/.test(e[1].trim()) ? next[k + 1] || '' : e[1]).trim().replace(/^'(.*)'$/, '$1');
    }
    failures.push({ name: f[2].trim(), error });
  }
  // a subtest's failure also fails its parent: report the innermost only
  const out = failures.filter((x) => !/^\d+ subtests? failed$/.test(x.error));
  // `# fail` counts a parent of a failed subtest too: count the real failures
  return { pass, fail: out.length || fail, failures: out };
}

function runFile(file, cwd) {
  return new Promise((done) => {
    const p = spawn(process.execPath, ['--test', '--test-reporter=tap', file], { cwd });
    let text = '';
    p.stdout.on('data', (d) => (text += d));
    p.stderr.on('data', (d) => (text += d));
    p.on('close', (code) => done({ file, code, text }));
  });
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    console.log('usage: node tools/testsum.mjs [pattern ...]  - run tests/*.test.mjs, print a short summary (exit 1 on failure)');
    return;
  }
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  let files = readdirSync(join(root, 'tests')).filter((f) => f.endsWith('.test.mjs')).sort();
  if (args.length) files = files.filter((f) => args.some((a) => f.includes(a)));
  if (!files.length) {
    console.log('no test files match');
    process.exit(1);
  }
  const t0 = Date.now();
  const queue = files.map((f) => join('tests', f));
  const results = [];
  const workers = Array.from({ length: Math.min(queue.length, Math.max(2, availableParallelism())) }, async () => {
    while (queue.length) results.push(await runFile(queue.shift(), root));
  });
  await Promise.all(workers);
  results.sort((a, b) => a.file.localeCompare(b.file));
  let pass = 0;
  let fail = 0;
  let logDir = null;
  for (const r of results) {
    const s = parseTap(r.text);
    pass += s.pass;
    fail += s.fail;
    if (r.code === 0 && !s.fail) continue;
    logDir ||= mkdtempSync(join(tmpdir(), 'testsum-'));
    const log = join(logDir, r.file.replace(/\W+/g, '_') + '.log');
    writeFileSync(log, r.text);
    if (!s.fail) fail++; // crashed before reporting (syntax error, import failure)
    console.log(`FAIL ${r.file}  (${s.fail || 'crashed'}; full output ${log})`);
    for (const f of s.failures.slice(0, 8)) console.log(`  not ok - ${f.name}${f.error ? '\n      ' + f.error.slice(0, 200) : ''}`);
    if (!s.failures.length) console.log('  ' + (r.text.split('\n').find((l) => /Error/.test(l)) || r.text.trim().split('\n').pop() || '').slice(0, 200));
  }
  console.log(`${fail ? 'FAILED' : 'ok'}: ${pass} passed, ${fail} failed, ${results.length} files, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  process.exit(fail ? 1 : 0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
