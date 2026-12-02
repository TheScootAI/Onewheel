// Boot: wires model, viewport and panels together. DOM and three.js are allowed in this file.
// Step 2: 3D three.js viewport over the real groundHeight() strip, centre line, real game features,
// side elevation profile, and z-range selector (read-only viewer).
import { describeRange, featureCounts, realFeatures } from './world.js';
import { Viewport } from './viewport.js';

const toolbarEl = document.getElementById('toolbar');
const listEl = document.getElementById('list');
const viewEl = document.getElementById('view');
const inspectorEl = document.getElementById('inspector');
const statusEl = document.getElementById('status');

let z0 = 0;
let z1 = 600;

const viewport = new Viewport(viewEl);

function loadRange(a, b) {
  z0 = Math.max(0, Math.round(a));
  z1 = Math.max(z0 + 50, Math.round(b));
  const real = realFeatures(z0, z1);
  viewport.setRange(z0, z1, true);
  viewport.setFeatures(real, []);
  renderViewerPanels(real);
  statusEl.textContent = describeRange(z0, z1);
}

function renderViewerPanels(real) {
  toolbarEl.innerHTML = `
    <strong>Trail Float Viewer</strong>
    <span class="sep"></span>
    <label>z0 <input id="z0In" type="number" value="${z0}" step="100" style="width:76px"></label>
    <label>z1 <input id="z1In" type="number" value="${z1}" step="100" style="width:76px"></label>
    <button id="goRange">Load range</button>
    <span class="sep"></span>
    <button id="topDownBtn" class="${viewport.isTopDown ? 'active' : ''}">Top-down (T)</button>
    <button id="frameBtn">Frame (F)</button>
  `;
  document.getElementById('goRange').onclick = () => {
    loadRange(Number(document.getElementById('z0In').value), Number(document.getElementById('z1In').value));
  };
  document.getElementById('topDownBtn').onclick = () => {
    viewport.toggleTopDown();
    document.getElementById('topDownBtn').classList.toggle('active', viewport.isTopDown);
  };
  document.getElementById('frameBtn').onclick = () => viewport.frameRange();

  const nonObs = real.filter((f) => f.kind !== 'obstacle');
  listEl.innerHTML = `<h3>Real features (${nonObs.length})</h3>` +
    nonObs
      .map(
        (f) => `<div class="feat-item" data-s="${f.s}">
          <span class="feat-name">${f.label}</span>
          <span class="feat-s">${f.s.toFixed(0)}</span>
        </div>`,
      )
      .join('');
  listEl.querySelectorAll('.feat-item').forEach((el) => {
    el.onclick = () => viewport.focusS(Number(el.dataset.s), 42);
  });

  const counts = featureCounts(z0, z1);
  inspectorEl.innerHTML = `<h3>Range summary</h3>` +
    Object.entries(counts)
      .filter(([, n]) => n > 0)
      .map(([k, n]) => `<div class="row"><span>${k}</span><b>${n}</b></div>`)
      .join('');
}

window.addEventListener('keydown', (ev) => {
  if (ev.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ev.target.tagName)) return;
  if (ev.key === 't' || ev.key === 'T') {
    viewport.toggleTopDown();
    const btn = document.getElementById('topDownBtn');
    if (btn) btn.classList.toggle('active', viewport.isTopDown);
  } else if (ev.key === 'f' || ev.key === 'F') {
    viewport.frameSelection();
  }
});

viewport.onHover((info) => {
  const base = describeRange(z0, z1);
  statusEl.textContent = info ? `cursor z=${info.s.toFixed(1)} d=${info.d.toFixed(1)}m · ${base}` : base;
});

loadRange(z0, z1);
