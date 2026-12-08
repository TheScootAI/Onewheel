// The focus ring and the button hints for menus driven by a controller or the arrow keys
// (docs/features/controller.md). The logic is padnav.js; main.js decides what a press does.
//
// The ring is a class (`.nf`), not DOM focus: the menus' click handlers blur their buttons on purpose
// (so Enter / Space never press one again), and a ring must not appear for touch or mouse. It shows
// only while `body.navring` is set: by a pad or an arrow key, cleared by any pointer press. The hint
// bars (`#padHints` on the title screen, `#roHints` on Ride over, the Workshop's `#wsHint` line) show
// only while a gamepad is connected (`body.gamepad`).

import { nearest, hints } from './padnav.js';

/** Buttons (and the volume slider: left / right on it change it, main.js navMove) that are on screen now (not hidden, not in a step that is not showing). */
function shown(root) {
  if (!root) return [];
  return [...root.querySelectorAll('button, input[type=range]')].filter((b) => !b.hidden && b.getClientRects().length > 0 && getComputedStyle(b).visibility !== 'hidden');
}

export class PadUI {
  constructor() {
    this.focus = null;
    this.ring = false;
    this.bar = { menu: document.getElementById('padHints'), over: document.getElementById('roHints'), times: document.getElementById('tmHints') };
    this.shopHint = null; // the Workshop's line (built by workshop.js), and its touch / mouse words
    this.shopWords = '';
    addEventListener('pointerdown', () => this.showRing(false), true);
  }

  showRing(on) {
    this.ring = on;
    document.body.classList.toggle('navring', on);
  }

  setFocus(el) {
    if (this.focus === el) return;
    if (this.focus) this.focus.classList.remove('nf');
    this.focus = el || null;
    if (!el) return;
    el.classList.add('nf');
    // the Workshop's panel scrolls on a short screen: keep the ringed swatch in view (nothing else scrolls)
    if (el.closest('#wsPanel') && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
  }

  /** Keep the ring on something in `root`: the current button if still shown, else the first shown of `preferred()` (a button or a list), else the first. */
  ensure(root, preferred) {
    const list = shown(root);
    if (this.focus && list.includes(this.focus)) return this.focus;
    const want = [].concat(preferred ? preferred() : []);
    this.setFocus(want.find((b) => b && list.includes(b)) || list[0]);
    return this.focus;
  }

  /** Move the ring the way `dir` points. Returns whether it moved. */
  move(root, dir, preferred) {
    const before = this.focus;
    this.ensure(root, preferred);
    if (this.focus !== before) return true; // (the first press puts the ring on the obvious button)
    const list = shown(root);
    const rects = list.map((b) => {
      const r = b.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    });
    const j = nearest(rects, list.indexOf(this.focus), dir);
    if (j < 0) return false;
    this.setFocus(list[j]);
    return true;
  }

  /** Press the ringed button, as a tap would. Returns whether there was one to press. */
  activate(root) {
    const el = this.focus;
    if (!el || !shown(root).includes(el) || el.disabled) return false;
    el.click();
    return true;
  }

  /** Fill the hint bars for this family of pad (`on` false: none is connected). */
  hints(fam, on, ctx = {}) {
    document.body.classList.toggle('gamepad', on);
    const html = (screen) =>
      hints(screen, fam, ctx)
        .map(([b, what]) => `<span><b>${b}</b>${what}</span>`)
        .join('');
    // (a browser hands out gamepads only to a page that has focus: in the claude.ai frame that is after the first click or tap)
    const ask = !on && ctx.unfocused ? '<span>Using a controller? Click or tap the game once, then press a button.</span>' : '';
    document.body.classList.toggle('padask', !!ask);
    for (const [screen, el] of Object.entries(this.bar)) if (el) el.innerHTML = on ? html(screen) : screen === 'menu' ? ask : '';
    if (!this.shopHint) {
      this.shopHint = document.getElementById('wsHint');
      if (this.shopHint) this.shopWords = this.shopHint.textContent;
    }
    if (this.shopHint) {
      if (on) this.shopHint.innerHTML = `<span class="padhints">${html('workshop')}</span>`;
      else this.shopHint.textContent = this.shopWords;
    }
  }

  /** For the headless drive (__tf.pad.reach): the buttons in `root` from which the four directions cannot reach every other one (none: no trap, nothing out of reach). */
  unreachable(root) {
    const list = shown(root);
    const rects = list.map((b) => {
      const r = b.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height };
    });
    const from = (start) => {
      const seen = new Set([start]);
      const queue = [start];
      while (queue.length) {
        const i = queue.shift();
        for (const d of ['up', 'down', 'left', 'right']) {
          const j = nearest(rects, i, d);
          if (j >= 0 && !seen.has(j)) {
            seen.add(j);
            queue.push(j);
          }
        }
      }
      return seen.size;
    };
    const name = (b) => b.id || b.title || b.textContent.trim();
    return { count: list.length, missing: list.filter((_, i) => from(i) < list.length).map(name) };
  }
}
