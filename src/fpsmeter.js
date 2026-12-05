// The FPS readout's numbers, from the RAW requestAnimationFrame timestamps (the owner: "The fos always says 30 when i turn it
// on in the game.  And it is not true"). Not the clamped, scaled game dt: frames per real second, the worst frame in the
// window, and whether the browser itself is pacing frames (a steady ~33 ms is a 30 Hz cap: iOS Low Power Mode, some browsers).
// Pure: no DOM, no three.js (tests/fpsmeter.test.mjs).

export const FPS_WINDOW_MS = 500;
const CAP_JITTER_MS = 4; // intervals this close to each other and to 33 ms: a 30 Hz pace
const GAP_MS = 1000; // a gap this long is a hidden tab or a stall, not a frame time: it restarts the window

export class FpsMeter {
  constructor() {
    this.reset();
  }

  reset() {
    this.last = -1; // the previous callback's timestamp
    this.start = -1; // the window's first timestamp
    this.n = 0; // intervals counted in the window
    this.worst = 0;
    this.min = Infinity;
    this.callbacks = 0;
    this.drawn = 0;
    this.text = ''; // the last finished window's head: "58 fps (worst 31 ms)"
  }

  /** One rAF callback at `t` ms (the callback's own timestamp); `drawn` false when it did not render. Returns true when `text` was just refreshed. */
  frame(t, drawn = true) {
    if (!(t >= 0)) return false;
    if (this.last < 0 || t - this.last > GAP_MS || t < this.last) {
      this.last = t;
      this.start = t;
      this.n = 0;
      this.worst = 0;
      this.min = Infinity;
      this.callbacks = 0;
      this.drawn = 0;
      return false;
    }
    const gap = t - this.last;
    this.last = t;
    this.n++;
    this.callbacks++;
    if (drawn) this.drawn++;
    if (gap > this.worst) this.worst = gap;
    if (gap < this.min) this.min = gap;
    const span = t - this.start;
    if (span < FPS_WINDOW_MS) return false;
    const fps = Math.round((this.n * 1000) / span);
    // a steady ~33 ms with no frame faster than ~29 ms and none slower than ~38: the browser paces at 30 Hz
    const capped = this.min > 29 && this.worst < 38 && Math.abs(span / this.n - 33.3) < CAP_JITTER_MS;
    let s = `${fps} fps (worst ${Math.round(this.worst)} ms)`;
    if (capped) s += ' 30 Hz pace';
    if (this.drawn !== this.callbacks) s += ` ${this.callbacks} cb/${this.drawn} drawn`;
    this.text = s;
    this.start = t;
    this.n = 0;
    this.worst = 0;
    this.min = Infinity;
    this.callbacks = 0;
    this.drawn = 0;
    return true;
  }
}
