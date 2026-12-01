// Bake the Valley meadow plants (valley.kogus.dev/catalog, made with Kusabana) into one small card
// atlas the ground cover draws on its flower cards (docs/features/valley-cards.md):
//
//   node tools/bake_valley_cards.mjs <dir of <name>-1.glb files> public/assets [--tiles DIR]
//
// Each source plant is 4 to 17 MB, 21k to 44k triangles and five 1k textures: far too heavy to draw.
// This renders each one (or a small clump of it) from the side with an orthographic camera into a
// transparent tile, in headless Chromium with the three.js in node_modules, then packs the tiles into
//   valley_cards.webp    COLS x ROWS tiles of TW x TH px, albedo (soft form shading only: the game
//                        lights the card again), alpha cut-out, colour bled into the clear texels
//   valley_cards.json    per tile: name, kind (flower | grass), uv rect [u0, v0, u1, v1] of the plant's
//                        bounds (v up, three's flipY) and its size in metres [width, height]
// The raw GLBs are never committed (no licence was found for them; see the doc). `--tiles DIR` also
// writes each tile as a PNG for looking at.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import sharp from 'sharp';

const { chromium } = createRequire(import.meta.url)('playwright'); // (preinstalled globally: only `require` finds it, docs/gotchas.md)

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const [src, out] = argv;
if (!src || !out) throw new Error('usage: node tools/bake_valley_cards.mjs <glb dir> <out dir> [--tiles DIR]');
const tilesDir = argv.includes('--tiles') ? argv[argv.indexOf('--tiles') + 1] : null;

// The species baked, in atlas order. kind: flower (a coloured head) or grass (green / straw).
// clump: copies of the plant in the tile, turned and spread (one stem alone vanishes at 20 m);
// spread: how far apart, as a share of the plant's own width.
export const SPECIES = [
  // flowers
  ['oxeye', 'flower', 7, 0.6], ['buttercup', 'flower', 5, 0.5], ['knapweed', 'flower', 5, 0.45], ['scabious', 'flower', 5, 0.45],
  ['harebell', 'flower', 7, 0.5], ['campion', 'flower', 5, 0.5], ['red-clover', 'flower', 6, 0.55], ['yarrow', 'flower', 5, 0.5],
  ['hawkbit', 'flower', 6, 0.55], ['vetch', 'flower', 4, 0.45], ['rattle', 'flower', 7, 0.6], ['bedstraw', 'flower', 6, 0.5],
  ['selfheal', 'flower', 7, 0.6], ['speedwell', 'flower', 7, 0.6], ['white-clover', 'flower', 6, 0.55], ['birdsfoot', 'flower', 6, 0.55],
  ['burnet', 'flower', 5, 0.5], ['sorrel', 'flower', 4, 0.4], ['ribwort', 'flower', 6, 0.55],
  // grasses and the sedge
  ['red-fescue', 'grass', 2, 0.3], ['bent', 'grass', 2, 0.3], ['meadow-grass', 'grass', 3, 0.4], ['vernal', 'grass', 3, 0.4],
  ['dogstail', 'grass', 3, 0.4], ['quaking', 'grass', 3, 0.4], ['cocksfoot', 'grass', 2, 0.3], ['yorkshire-fog', 'grass', 2, 0.3], ['sedge', 'grass', 2, 0.3],
];
export const COLS = 4;
export const ROWS = 8;
const TW = 256;
const TH = 128;
const SS = 4; // supersampling of the render
const PAD = 3; // clear texels round each tile's plant (mip bleed)
const ALPHA_BOOST = 2.2;
const HEAD_GROW = 3; // texels a flower head grows by (growHeads)
const HEAD_SAT = 1.35; // and how much more saturated it is made

const MIME = { '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.html': 'text/html' };
function serve() {
  const page = `<!doctype html><html><body style="margin:0;background:transparent">
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const W = ${TW * SS}, H = ${TH * SS};
const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true, premultipliedAlpha: false });
renderer.setSize(W, H);
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);
const loader = new GLTFLoader();
// albedo with soft form shading: a light from the front and above, mostly ambient
const shade = (map) => {
  const m = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide });
  return m;
};
window.bake = async (url, clump, spread) => {
  const gltf = await loader.loadAsync(url);
  const proto = gltf.scene;
  const meshes = [];
  proto.traverse((o) => { if (o.isMesh) meshes.push(o.name); });
  // keep the full-detail mesh only (MSFT_lod's "LOD 1" must not be drawn over it)
  proto.traverse((o) => { if (o.isMesh && /LOD/.test(o.name)) o.visible = false; });
  proto.traverse((o) => { if (o.isMesh) { o.material = shade(o.material.map); o.morphTargetInfluences && o.morphTargetInfluences.fill(0); } });
  proto.updateMatrixWorld(true);
  const one = new THREE.Box3();
  proto.traverse((o) => { if (o.isMesh && o.visible) one.expandByObject(o); });
  const size1 = one.getSize(new THREE.Vector3());
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, 2.4));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(0.4, 1, 1.2);
  scene.add(sun);
  // a clump: copies turned and spread across the view (deterministic)
  const w1 = Math.max(size1.x, size1.z);
  for (let i = 0; i < clump; i++) {
    const c = proto.clone();
    // a sunflower spiral: wider than deep, so the copies stand side by side in the view
    const a = i * 2.39996, rr = Math.sqrt(i / clump) * 1.6;
    const ox = Math.cos(a) * rr, oz = Math.sin(a) * rr * 0.6;
    c.rotation.y = i * 1.7;
    c.position.set(ox * spread * w1 - one.getCenter(new THREE.Vector3()).x, -one.min.y, oz * spread * w1);
    c.scale.setScalar(1 - 0.25 * Math.sqrt(i / clump));
    scene.add(c);
  }
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3();
  scene.traverse((o) => { if (o.isMesh && o.visible) box.expandByObject(o); });
  const size = box.getSize(new THREE.Vector3());
  const cx = (box.min.x + box.max.x) / 2;
  // fit the plant in the tile: metres per pixel from the tighter of width and height
  const pad = ${PAD * SS};
  const mpp = Math.max(size.x / (W - 2 * pad), size.y / (H - 2 * pad));
  const halfW = (W / 2) * mpp;
  const cam = new THREE.OrthographicCamera(cx - halfW, cx + halfW, box.min.y + (H - pad) * mpp, box.min.y - pad * mpp, 0.01, 50);
  cam.position.set(0, 0, 20); // (looking down -z: the frustum's sides are world x and y)
  cam.updateProjectionMatrix();
  renderer.render(scene, cam);
  const png = renderer.domElement.toDataURL('image/png');
  // the plant's rect in the tile (pixels from the left / bottom of the tile, before downsampling)
  const px0 = (box.min.x - (cx - halfW)) / mpp, px1 = (box.max.x - (cx - halfW)) / mpp;
  const py0 = pad, py1 = pad + size.y / mpp;
  return { png, rect: [px0 / W, py0 / H, px1 / W, py1 / H], size: [size.x, size.y], one: [size1.x, size1.y, size1.z], meshes };
};
// The old procedural daisies (groundcover.js flowerTexture), redrawn wider than tall with bolder heads:
// white petals and a pale centre, tinted per instance in the game (the old palette), kept as a share of the mix.
window.daisy = () => {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  let seed = 5;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const k = H / 256;
  for (let i = 0; i < 13; i++) {
    const x = W * (0.08 + 0.84 * (i / 12)) + (rng() - 0.5) * 30 * k;
    const top = H * (0.18 + rng() * 0.45);
    g.strokeStyle = 'hsl(' + (95 + rng() * 20) + ', 45%, ' + (26 + rng() * 10) + '%)';
    g.lineWidth = 4 * k;
    g.beginPath();
    g.moveTo(W / 2 + (x - W / 2) * 0.55, H);
    g.quadraticCurveTo(x - 10 * k + rng() * 20 * k, H * 0.7, x, top);
    g.stroke();
    for (let j = 0; j < 3; j++) {
      const ly = top + (H - top) * (0.3 + rng() * 0.6);
      g.fillStyle = 'hsl(' + (100 + rng() * 15) + ', 45%, ' + (24 + rng() * 10) + '%)';
      g.beginPath();
      g.ellipse(W / 2 + (x - W / 2) * (0.55 + 0.45 * (1 - (ly - top) / (H - top))) + (rng() - 0.5) * 22 * k, ly, 15 * k, 5 * k, rng() * 3, 0, 7);
      g.fill();
    }
    const r = (13 + rng() * 8) * k;
    for (let p = 0; p < 10; p++) {
      const a = (p / 10) * Math.PI * 2;
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(x + Math.cos(a) * r * 0.62, top + Math.sin(a) * r * 0.62, r * 0.58, r * 0.27, a, 0, 7);
      g.fill();
    }
    g.fillStyle = '#ffd24a';
    g.beginPath();
    g.arc(x, top, r * 0.32, 0, 7);
    g.fill();
  }
  return { png: c.toDataURL('image/png'), rect: [0, 0, 1, 1], size: [1, 0.5], one: [1, 0.5, 0], meshes: ['(procedural daisies)'] };
};
window.ready = true;
</script></body></html>`;
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split('?')[0]);
    let file = null;
    if (u === '/') return res.writeHead(200, { 'content-type': 'text/html' }), res.end(page);
    if (u.startsWith('/three/')) file = path.join(ROOT, 'node_modules', u.slice(1));
    else if (u.startsWith('/glb/')) file = path.join(path.resolve(src), path.basename(u));
    if (!file || !fs.existsSync(file)) return res.writeHead(404), res.end();
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((done) => srv.listen(0, '127.0.0.1', () => done(srv)));
}

/** Bleed colour into the clear texels (a few rings), so filtering and mips never pull in black. */
function bleed(px, w, h, rings = 6) {
  const a = (i) => px[i * 4 + 3];
  let filled = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) filled[i] = a(i) > 0 ? 1 : 0;
  for (let r = 0; r < rings; r++) {
    const next = filled.slice();
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (filled[i]) continue;
        let n = 0, R = 0, G = 0, B = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const j = yy * w + xx;
          if (!filled[j]) continue;
          n++;
          R += px[j * 4]; G += px[j * 4 + 1]; B += px[j * 4 + 2];
        }
        if (n) {
          px[i * 4] = R / n; px[i * 4 + 1] = G / n; px[i * 4 + 2] = B / n;
          next[i] = 1;
        }
      }
    }
    filled = next;
  }
}

/**
 * True to life, a flower head is 1 to 3 cm: 2 or 3 texels here, and at 10 m less than a pixel, so the
 * meadow read as plain green. Grow every texel that is not leaf green (petals, florets: white, yellow,
 * pink, purple, blue) into a disc of HEAD_GROW texels, as the old daisy card's big blossoms did.
 */
function growHeads(px, w, h) {
  const head = (i) => {
    const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
    if (px[i * 4 + 3] < 128) return false;
    return (g - Math.max(r, b) < 4 && Math.max(r, g, b) > 70 && Math.max(r, g, b) - Math.min(r, g, b) > 40) || Math.min(r, g, b) > 165;
  };
  const src = px.slice();
  for (let i = 0; i < w * h; i++) {
    if (!head(i)) continue;
    const l = 0.3 * src[i * 4] + 0.59 * src[i * 4 + 1] + 0.11 * src[i * 4 + 2];
    for (let c = 0; c < 3; c++) src[i * 4 + c] = Math.max(0, Math.min(255, l + (src[i * 4 + c] - l) * HEAD_SAT));
  }
  const seeds = [];
  for (let i = 0; i < w * h; i++) if (head(i)) seeds.push(i);
  const R = HEAD_GROW;
  for (const i of seeds) {
    const x = i % w, y = (i / w) | 0;
    for (let dy = -Math.ceil(R); dy <= Math.ceil(R); dy++) {
      for (let dx = -Math.ceil(R); dx <= Math.ceil(R); dx++) {
        if (dx * dx + dy * dy > R * R) continue;
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const j = (yy * w + xx) * 4;
        px[j] = src[i * 4]; px[j + 1] = src[i * 4 + 1]; px[j + 2] = src[i * 4 + 2]; px[j + 3] = 255;
      }
    }
  }
}

const srv = await serve();
const base = `http://127.0.0.1:${srv.address().port}/`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: TW * SS, height: TH * SS } });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
page.on('console', (m) => m.type() === 'error' && console.log('[console]', m.text().slice(0, 300)));
await page.goto(base);
await page.waitForFunction('window.ready === true');
if (tilesDir) fs.mkdirSync(tilesDir, { recursive: true });
fs.mkdirSync(out, { recursive: true });

const atlas = Buffer.alloc(COLS * TW * ROWS * TH * 4);
const tiles = [];
for (const [i, [name, kind, clump, spread]] of [...SPECIES, ['daisy', 'daisy', 0, 0]].entries()) {
  const file = `${name}-1.glb`;
  if (kind !== 'daisy' && !fs.existsSync(path.join(src, file))) throw new Error('missing ' + file);
  const r = kind === 'daisy' ? await page.evaluate(() => window.daisy()) : await page.evaluate(([u, c, s]) => window.bake(u, c, s), [base + 'glb/' + file, clump, spread]);
  const img = Buffer.from(r.png.split(',')[1], 'base64');
  // downsample the supersampled render (premultiplied, so edges do not darken), then bleed colour
  const { data } = await sharp(img).resize(TW, TH, { kernel: 'lanczos3', fit: 'fill' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const px = new Uint8ClampedArray(data);
  // thin stems come out of the downsampling as faint alpha that the cut-out (alphaTest) would drop:
  // boost it, so a stalk stays a line and a clump stays a clump down the mips
  for (let k = 0; k < TW * TH; k++) px[k * 4 + 3] = px[k * 4 + 3] < 10 ? 0 : Math.min(255, px[k * 4 + 3] * ALPHA_BOOST);
  if (kind === 'flower') growHeads(px, TW, TH);
  if (kind === 'daisy') for (let k = 0; k < TW * TH; k++) px[k * 4 + 3] = px[k * 4 + 3] < 128 ? 0 : 255; // (canvas: already crisp)
  bleed(px, TW, TH);
  const col = i % COLS;
  const row = Math.floor(i / COLS);
  for (let y = 0; y < TH; y++) Buffer.from(px.buffer, y * TW * 4, TW * 4).copy(atlas, ((row * TH + y) * COLS * TW + col * TW) * 4);
  if (tilesDir) await sharp(Buffer.from(px.buffer), { raw: { width: TW, height: TH, channels: 4 } }).png().toFile(path.join(tilesDir, `${name}.png`));
  // uv of the plant's bounds in the atlas (v up: texture row 0 is the top of the image, three flips it)
  const [rx0, ry0, rx1, ry1] = r.rect;
  const u0 = (col + rx0) / COLS, u1 = (col + rx1) / COLS;
  const v0 = (ROWS - 1 - row + ry0) / ROWS, v1 = (ROWS - 1 - row + ry1) / ROWS;
  const round = (x) => Math.round(x * 1e4) / 1e4;
  tiles.push({ name, kind, uv: [u0, v0, u1, v1].map(round), size: r.size.map((x) => Math.round(x * 1000) / 1000) });
  console.log(`${name.padEnd(14)} ${kind.padEnd(6)} clump ${clump}  ${r.size.map((x) => x.toFixed(2)).join(' x ')} m  (one plant ${r.one.map((x) => x.toFixed(2)).join(' x ')})  meshes ${r.meshes.join(' | ')}`);
}
await browser.close();
srv.close();

const webp = path.join(out, 'valley_cards.webp');
await sharp(atlas, { raw: { width: COLS * TW, height: ROWS * TH, channels: 4 } }).webp({ quality: 82, alphaQuality: 90, effort: 6, smartSubsample: true }).toFile(webp);
const manifest = { source: 'valley.kogus.dev/catalog (Kusabana), individual 1 of each species', cols: COLS, rows: ROWS, tile: [TW, TH], tiles };
fs.writeFileSync(path.join(out, 'valley_cards.json'), JSON.stringify(manifest, null, 1) + '\n');
console.log(`${webp}: ${fs.statSync(webp).size} bytes, ${tiles.length} tiles`);
