// Sierra Sidewinder: a real downhill flow trail near South Lake Tahoe (about 1.4 km, 91 m of
// descent, stacked switchbacks), rebuilt from its GPX track. What is in this file is what was
// taken from the track and the numbers the zone is laid out with; land.js builds the ground.
//
// The game's trail is x = f(z) and cannot double back, so the track's plan is NOT copied turn
// for turn. What is copied is its elevation against distance along the track (REAL below, made
// by tools/sidewinder_profile.mjs from tools/data/sidewinder.json), stretched to the length of
// the game's trail through the zone, and how often it turns: the zone is a mountain's zigzag
// (land.js "Mountains") with a tighter pitch, descending all the way. See CLAUDE.md, "Sidewinder".
// No imports from land.js: land.js imports this.

// metres above the start, every 20 m of the real track (1416 m long); the last entry is its end
export const REAL_STEP = 20;
export const REAL_LENGTH = 1416;
export const REAL = [0.0, 1.2, 1.7, 2.7, 3.3, 3.4, 3.5, 3.3, 3.3, 3.7, 3.9, 4.4, 4.5, 4.4, 4.1, 3.5, 2.0, -0.3, -2.5, -4.2, -5.1, -5.8, -6.4, -8.1, -9.1, -9.8, -10.4, -11.7, -12.8, -13.6, -14.7, -18.1, -19.8, -21.8, -24.9, -26.7, -27.4, -28.8, -32.2, -32.8, -33.4, -34.1, -34.9, -35.8, -39.8, -41.7, -42.7, -43.9, -46.5, -50.0, -53.3, -55.1, -56.0, -56.6, -56.6, -56.4, -56.2, -55.8, -55.9, -58.2, -59.8, -61.9, -65.1, -68.3, -71.5, -73.2, -74.5, -77.8, -81.9, -85.0, -87.7, -90.9];
export const SW_DROP = 90.9; // m from the start of the track to its end

// The zone: two slots of the place rotation, its middle on the boundary between them.
export const SW_HALF = 420; // m of z either side of the middle that the zone shapes anything
export const SW_CORE = 360; // the descent is inside this; the ring beyond is level, easing back to the lie of the land
export const SW_A = 58; // half width of the zigzag
export const SW_P = 142; // z-length of one full zig and zag: hairpins 71 m of z apart, radius P^2 / (4 pi^2 A) = 8.8 m
export const SW_ZIG = [300, 420]; // the zigzag is whole inside the first radius and gone by the second
export const SW_LINE = [320, 420]; // likewise the ironing of the line it swings about
export const SW_GRADE_MAX = 0.22; // the steepest the tread is built, per metre of trail (see CLAUDE.md for why)
export const SW_IN = 30; // m of trail at the top over which the real grade eases in from level...
export const SW_OUT = 70; // ...and at the bottom over which it eases out to level (the real track ends on a 17% chute)

const N = 1024;
/**
 * The real elevation profile against the fraction of the way down, 0..1, as a table of N + 1
 * heights relative to the start (m; the last is -SW_DROP). `length` is how many metres of the
 * game's trail the profile is stretched over: grades scale by REAL_LENGTH / length, are eased to
 * nothing at both ends and capped at SW_GRADE_MAX, and whatever that takes away is given back by
 * scaling the rest of the descent, so the whole drop is always SW_DROP.
 */
export function sidewinderProfile(length) {
  const real = (d) => {
    const u = Math.min(REAL.length - 1.0001, Math.max(0, d / REAL_STEP));
    const i = Math.floor(u);
    // (the last step of the table is 16 m, not 20)
    const span = i === REAL.length - 2 ? REAL_LENGTH - i * REAL_STEP : REAL_STEP;
    return REAL[i] + (REAL[i + 1] - REAL[i]) * Math.min(1, ((u - i) * REAL_STEP) / span);
  };
  // the real grade per metre of built trail, smoothed over 30 m of the real track (its 79 points are 18 m apart)
  const g = new Float64Array(N);
  const stretch = length / REAL_LENGTH;
  for (let i = 0; i < N; i++) {
    const d = ((i + 0.5) / N) * REAL_LENGTH;
    const l = ((i + 0.5) / N) * length;
    const w = Math.min(1, l / SW_IN, (length - l) / SW_OUT);
    g[i] = ((real(d + 15) - real(d - 15)) / (Math.min(REAL_LENGTH, d + 15) - Math.max(0, d - 15)) / stretch) * w * w * (3 - 2 * w);
  }
  // cap the descent, and scale what is under the cap until the drop is right
  const step = length / N;
  let k = 1;
  for (let pass = 0; pass < 12; pass++) {
    let fixed = 0; // what the capped and the climbing parts come to
    let free = 0;
    for (let i = 0; i < N; i++) {
      if (g[i] >= 0) fixed += g[i] * step;
      else if (-g[i] * k >= SW_GRADE_MAX) fixed -= SW_GRADE_MAX * step;
      else free += g[i] * step;
    }
    k = (-SW_DROP - fixed) / free;
  }
  const H = new Float32Array(N + 1);
  for (let i = 0; i < N; i++) H[i + 1] = H[i] + (g[i] >= 0 ? g[i] : Math.max(g[i] * k, -SW_GRADE_MAX)) * step;
  return H;
}
/** Height from a sidewinderProfile table at fraction u of the way down. */
export function profileAt(H, u) {
  const t = Math.min(1, Math.max(0, u)) * N;
  const i = Math.min(N - 1, Math.floor(t));
  return H[i] + (H[i + 1] - H[i]) * (t - i);
}
