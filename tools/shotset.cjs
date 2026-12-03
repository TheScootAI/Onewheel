// A set of headless screenshots with one dev server and one browser:
//   node tools/shotset.cjs '<json>' | views.json  [--out DIR] [--base URL] [--jobs N] [--verbose]
//   node tools/shotset.cjs --help
// The views are a JSON array (inline or a file). Each view:
//   name      required: the file is <out>/<name>.png
//   q         URL parameters, an object ({ "z": 300, "rider": "bolt", "time": "sunset" }) or a string ("z=300&q=low")
//   title     true: the title screen (no `play`); otherwise `play` is added
//   touch     true: a phone's coarse pointer (hasTouch + isMobile), for the pause button and speed picker
//   size      [w, h], default [844, 390] (the owner's phone held sideways)
//   frames    default 3 (the loop must stop or the screenshot times out)
//   workshop  true: open the Workshop from the title screen (t.workshop.open()); orbit: [yaw, pitch]
//   view      { "from": [x, y, z], "to": [x, y, z] }: one frame from a free camera (t.view)
//   js        script run after ready, before the view: an async function body with t = window.__tf
//             (e.g. "t.run(3, { speed: 7 }); return t.sim.v"); its return value is printed
//   wait      ms after the script, default 300
// Without --base it starts Vite itself on a free port (and stops it); --base http://localhost:5173/
// uses a running server. Prints only console errors / warnings, page errors, script results
// and the PNG paths. Default --out is ./shots (relative to the current directory).
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const http = require('node:http');

const ROOT = path.join(__dirname, '..');
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

/** The page URL for a view (pure; tests/shotset.test.mjs). */
function viewUrl(base, v) {
  const p = new URLSearchParams(typeof v.q === 'string' ? v.q : Object.entries(v.q || {}).map(([k, x]) => [k, x === true ? '' : String(x)]));
  if (!v.title && !v.workshop && !p.has('play')) p.set('play', ''); // (the Workshop opens from the title screen, not mid-ride)
  if (!p.has('frames')) p.set('frames', String(v.frames || 3));
  return base.replace(/\/?$/, '/') + '?' + p.toString().replace(/=(&|$)/g, '$1');
}

/** The script run in the page for a view (pure). */
function viewScript(v) {
  const parts = [];
  if (v.js) parts.push(`const r = await (async () => { ${v.js} })();`);
  else parts.push('const r = undefined;');
  if (v.workshop) parts.push('t.workshop.open();' + (v.orbit ? `t.workshop.orbit(${+v.orbit[0]}, ${+v.orbit[1]});` : ''));
  if (v.view) parts.push(`t.view(${JSON.stringify(v.view.from)}, ${JSON.stringify(v.view.to)});`);
  parts.push('return r;');
  return `(async () => { const t = window.__tf; ${parts.join(' ')} })()`;
}

function freePort() {
  return new Promise((done, fail) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => done(port));
    });
    s.on('error', fail);
  });
}

function up(url) {
  return new Promise((done) => {
    http.get(url, (r) => (r.resume(), done(r.statusCode === 200))).on('error', () => done(false));
  });
}

async function startVite() {
  const port = await freePort();
  const bin = path.join(ROOT, 'node_modules/vite/bin/vite.js');
  if (!fs.existsSync(bin)) throw new Error('no node_modules/vite: run bash tools/wt-setup.sh');
  // VITE_BYPASS_LOCK=1: start even when another Vite serves this checkout (two measuring jobs at once).
  // They share node_modules/.vite: if one re-optimises dependencies the other's pages get 504s (docs/gotchas.md).
  const lock = process.env.VITE_BYPASS_LOCK === '1' ? ['--bypass-lock'] : [];
  const proc = spawn(process.execPath, [bin, '--port', String(port), '--strictPort', '--host', '127.0.0.1', ...lock], { cwd: ROOT, stdio: ['ignore', 'ignore', 'pipe'] });
  let err = '';
  proc.stderr.on('data', (d) => (err += d));
  const base = `http://127.0.0.1:${port}/`;
  for (let i = 0; i < 120; i++) {
    if (await up(base)) return { proc, base };
    if (proc.exitCode !== null) throw new Error('vite exited: ' + err.slice(0, 500));
    await new Promise((r) => setTimeout(r, 250));
  }
  proc.kill();
  throw new Error('vite did not answer in 30 s');
}

async function shoot(browser, base, v, out, verbose) {
  const [w, h] = v.size || [844, 390];
  // touch: true emulates a phone's coarse pointer (pause button, speed picker, touch sticks show)
  const ctx = v.touch ? await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: true, isMobile: true }) : null;
  const page = ctx ? await ctx.newPage() : await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const seen = new Set();
  const say = (s) => {
    if (seen.has(s)) return;
    seen.add(s);
    console.log(`  [${v.name}] ${s}`);
  };
  page.on('console', (m) => {
    if (!verbose && /GL Driver Message|GPU stall/.test(m.text())) return; // SwiftShader noise
    if (verbose || m.type() === 'error' || m.type() === 'warning') say(`${m.type()}: ${m.text().slice(0, 300)}`);
  });
  page.on('pageerror', (e) => say('pageerror: ' + e.message));
  const url = viewUrl(base, v);
  const file = path.resolve(out, v.name + '.png');
  try {
    await page.goto(url, { waitUntil: 'load' });
    const ready = await page.waitForFunction('window.__ready === true', null, { timeout: 240000 }).then(() => true, () => false);
    if (!ready) say('ready timeout (shot taken anyway)');
    if (v.js || v.view || v.workshop) {
      const r = await page.evaluate(viewScript(v));
      if (r !== undefined) say('result: ' + JSON.stringify(r).slice(0, +process.env.SHOT_RESULT || 600)); // (SHOT_RESULT=N: a longer result)
    }
    await page.waitForTimeout(v.wait ?? 300);
    await page.screenshot({ path: file });
    console.log(`${file}   ${url}`);
  } catch (e) {
    say('FAILED: ' + e.message.split('\n')[0]);
  } finally {
    await page.close();
    if (ctx) await ctx.close();
  }
}

async function main() {
  const argv = process.argv.slice(2);
  if (!argv.length || argv.includes('--help') || argv.includes('-h')) {
    console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(0, 18).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
    return;
  }
  const opt = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
  const spec = argv[0];
  const views = JSON.parse(fs.existsSync(spec) ? fs.readFileSync(spec, 'utf8') : spec);
  if (!Array.isArray(views) || views.some((v) => !v.name)) throw new Error('views: a JSON array of { name, ... }');
  const out = opt('--out', 'shots');
  fs.mkdirSync(out, { recursive: true });
  let vite = null;
  let base = opt('--base', null);
  if (!base) {
    vite = await startVite();
    base = vite.base;
  }
  let browser = null;
  try {
    const { chromium } = require('playwright'); // (here, not at the top: the tests require this file for its pure parts)
    browser = await chromium.launch({ args: ARGS });
    const queue = [...views];
    const jobs = Math.max(1, +opt('--jobs', 1));
    await Promise.all(Array.from({ length: jobs }, async () => {
      while (queue.length) await shoot(browser, base, queue.shift(), out, argv.includes('--verbose'));
    }));
  } finally {
    if (browser) await browser.close();
    if (vite) vite.proc.kill();
  }
}

module.exports = { viewUrl, viewScript, startVite, ARGS };
if (require.main === module) main().catch((e) => (console.error(e.message), process.exit(1)));
