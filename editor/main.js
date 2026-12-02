// Boot: wires model, viewport and panels together. DOM and three.js are allowed in this file.
// Step 1: reads the real world (world.js), draws a flat top-down strip of the real trail
// (centre line + ~2 m tread width), and prints the z range and real feature counts.
import { centreLine, describeRange, featureCounts, realFeatures, TRAIL_HALF_WIDTH } from './world.js';

const viewEl = document.getElementById('view');
const listEl = document.getElementById('list');
const inspectorEl = document.getElementById('inspector');
const statusEl = document.getElementById('status');

let z0 = 0;
let z1 = 600;

// Build a minimal flat top-down canvas strip for step 1.
const canvas = document.createElement('canvas');
canvas.style.width = '100%';
canvas.style.height = '100%';
canvas.style.display = 'block';
viewEl.appendChild(canvas);

function renderStrip() {
  const rect = viewEl.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.round(rect.width * dpr));
  canvas.height = Math.max(1, Math.round(rect.height * dpr));
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const W = rect.width;
  const H = rect.height;

  ctx.fillStyle = '#14181c';
  ctx.fillRect(0, 0, W, H);

  const pts = centreLine(z0, z1, 2);
  if (pts.length < 2) return;

  let minX = Infinity;
  let maxX = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
  }
  const pad = 28;
  const spanZ = Math.max(1, z1 - z0);
  const spanX = Math.max(20, maxX - minX + 16);
  const scale = Math.min((H - pad * 2) / spanZ, (W - pad * 2) / spanX);
  const midX = (minX + maxX) * 0.5;
  const midZ = (z0 + z1) * 0.5;

  // Map world (x, z) -> screen (sx, sy) with +z going UP and +x going LEFT
  // (matches physics.js: facing +z, +x is left).
  const toScreen = (x, z) => [
    W * 0.5 - (x - midX) * scale,
    H * 0.5 - (z - midZ) * scale,
  ];

  // Tread strip (~2 m wide; TRAIL_HALF_WIDTH = 0.8 m, drawn with a minimum visible width).
  const treadPx = Math.max(4, TRAIL_HALF_WIDTH * 2.5 * scale);
  ctx.strokeStyle = '#6a5844';
  ctx.lineWidth = treadPx;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => {
    const [sx, sy] = toScreen(p.x, p.z);
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  });
  ctx.stroke();

  // Centre line.
  ctx.strokeStyle = '#f2d08b';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  pts.forEach((p, i) => {
    const [sx, sy] = toScreen(p.x, p.z);
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  });
  ctx.stroke();

  // Real features along the strip.
  const feats = realFeatures(z0, z1);
  ctx.fillStyle = '#58b4ff';
  for (const f of feats) {
    if (f.kind === 'obstacle') continue;
    const p = pts[Math.min(pts.length - 1, Math.max(0, Math.round((f.s - z0) / 2)))];
    const [sx, sy] = toScreen(p.x, f.s);
    ctx.beginPath();
    ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Labels for start / end.
  ctx.fillStyle = '#9aa8b6';
  ctx.font = '12px monospace';
  ctx.fillText(`z=${z1} (+z ahead, +x left)`, 10, 18);
  ctx.fillText(`z=${z0}`, 10, H - 10);

  // Feature counts in left panel and summary in status bar.
  const counts = featureCounts(z0, z1);
  listEl.innerHTML = `<h3 style="margin:0 0 8px">Real features (${z0}..${z1})</h3>` +
    Object.entries(counts)
      .filter(([, n]) => n > 0)
      .map(([k, n]) => `<div>${k}: <b>${n}</b></div>`)
      .join('');

  inspectorEl.innerHTML = `<h3 style="margin:0 0 8px">Z Range</h3>
    <label>From <input id="z0" type="number" value="${z0}" step="100" style="width:80px"></label><br><br>
    <label>To <input id="z1" type="number" value="${z1}" step="100" style="width:80px"></label><br><br>
    <button id="applyRange">Apply</button>`;
  document.getElementById('applyRange').onclick = () => {
    const a = Number(document.getElementById('z0').value);
    const b = Number(document.getElementById('z1').value);
    if (Number.isFinite(a) && Number.isFinite(b) && b > a) {
      z0 = a;
      z1 = b;
      renderStrip();
    }
  };

  statusEl.textContent = describeRange(z0, z1);
}

window.addEventListener('resize', renderStrip);
renderStrip();
