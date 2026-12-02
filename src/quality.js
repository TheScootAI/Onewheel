// Detail presets. Everything expensive scales from here: shadow map, how far real
// tree meshes are drawn before switching to impostors, vegetation density, MSAA.
// `ground` picks the ground texture set: 'lite' is a quarter of the download (see
// tools/pack_ground.py), which is what a phone on Low or Medium gets.
// `shadowCap` is how far up-sun trees may cast (m): at a sunset a tree's shadow is 6.7 times
// its height, so casters are picked by where their shadow falls (CLAUDE.md "Pop-in").
// `grassKeep` is the share of grass and flower cards, grass clumps and ferns kept away from the trail
// (groundcover.js GRASS_THIN; ?grass=1 the old amount; docs/features/graphics-pass.md "Half the grass"). Low,
// already at 0.4 of High's density, keeps 0.7: at 0.5 its meadows showed bare ground.

const PRESETS = {
  low: { ground: 'lite', shadowSize: 1024, shadowRadius: 30, shadowCap: 120, fogDensity: 0.0085, lod0: 15, lod1: 40, lodBand: 8, cap0: 80, cap1: 300, capImp: 12000, treeRange: 220, landmarkRange: 800, treeDensity: 0.52, coverRange: 40, coverDensity: 0.4, grassKeep: 0.7, msaa: 0, bloom: false, rays: 0, parallax: false, maxPixelRatio: 1 },
  medium: { ground: 'lite', shadowSize: 2048, shadowRadius: 40, shadowCap: 150, fogDensity: 0.0072, lod0: 21, lod1: 56, lodBand: 9, cap0: 120, cap1: 500, capImp: 18000, treeRange: 280, landmarkRange: 900, treeDensity: 0.58, coverRange: 52, coverDensity: 0.7, grassKeep: 0.5, msaa: 2, bloom: true, rays: 18, parallax: true, maxPixelRatio: 1.25 },
  high: { ground: 'full', shadowSize: 2048, shadowRadius: 48, shadowCap: 180, fogDensity: 0.0062, lod0: 26, lod1: 72, lodBand: 10, cap0: 160, cap1: 700, capImp: 24000, treeRange: 340, landmarkRange: 1000, treeDensity: 0.62, coverRange: 64, coverDensity: 1, grassKeep: 0.5, msaa: 4, bloom: true, rays: 28, parallax: true, maxPixelRatio: 1.5 },
  ultra: { ground: 'full', shadowSize: 4096, shadowRadius: 58, shadowCap: 220, fogDensity: 0.0055, lod0: 34, lod1: 92, lodBand: 12, cap0: 240, cap1: 1100, capImp: 32000, treeRange: 400, landmarkRange: 1100, treeDensity: 0.66, coverRange: 80, coverDensity: 1.3, grassKeep: 0.5, msaa: 4, bloom: true, rays: 40, parallax: true, maxPixelRatio: 2 },
};

// Wildlife (world/fauna.js): `density` is the share of the world's animals a preset keeps (a
// lower preset's are a subset of a higher one's), `range` how far along the trail they are
// awake and drawn (m), `shadows` whether they cast into the shadow map.
const FAUNA = {
  low: { density: 0.6, range: 95, shadows: true },
  medium: { density: 0.8, range: 115, shadows: true },
  high: { density: 1, range: 135, shadows: true },
  ultra: { density: 1, range: 160, shadows: true },
};

// Ultra on a touch screen (the owner: "Performance is fine on High, still unplayable on my iPad at
// Ultra"; Ultra runs fine on their MacBook). An iPad held sideways is 1180 x 820 CSS px at device ratio 2:
// Ultra's ratio 2 asked for 2360 x 1640 (3.87M pixels, 1.78 times High's 2.18M on the same screen) with
// 4x MSAA on a half-float target, and a 4096 shadow map (four times High's texels). Ultra Lite (ratio
// 1.75, fewer trees and plants, the same shadow map) was "still unplayable" too. So on a touch screen
// Ultra draws at most TOUCH.pixels (about High's on that iPad; never under High's own ratio, and a phone,
// 1.32M at ratio 2, is under it anyway) and its shadow map is TOUCH.shadowSize (texels still 1.24 times
// finer than High's). Its ground cover reaches High's 64 m, not 80 (its density near stays 1.3): on this
// container's CPU the ground cover took 2.1 ms a frame on Ultra against 0.6 on High, and a tablet's CPU is
// 3 to 5 times slower, which no rung of the adapt ladder can shed. A laptop or desktop keeps the whole
// recipe. (docs/features/graphics-pass.md, "Second pass")
const TOUCH = { ultra: { pixels: 2.2e6, shadowSize: 3072, coverRange: 64 } };

/**
 * The pixel ratio to render at (before the adapt ladder's scale): the preset's cap, and on a touch screen
 * the preset's pixel budget, but never below High's ratio (or the screen's own).
 */
export function renderRatio(q, cssW, cssH, dpr = 1, touch = false) {
  const r = Math.min(dpr || 1, q.maxPixelRatio);
  if (!touch || !q.touchPixels) return r;
  const fit = Math.sqrt(q.touchPixels / Math.max(1, cssW * cssH));
  return Math.min(r, Math.max(fit, Math.min(dpr || 1, PRESETS.high.maxPixelRatio)));
}

// 'v2': an earlier build saved a preset from a phone-sized default; those saves are dropped so
// everyone starts on High and only a pick made from now on is remembered.
const QUALITY_KEY = 'tf-quality-v2';

/** @param device `{ touch }`: a touch screen (an iPad, a phone) takes the TOUCH changes; `?touch=1` / `?touch=0` forces it */
export function pickQuality(params, device = {}) {
  let name = params.get('q');
  if (!name) {
    try {
      name = localStorage.getItem(QUALITY_KEY);
    } catch {
      /* storage may be unavailable */
    }
  }
  if (!Object.hasOwn(PRESETS, name)) {
    // (own keys only: ?q=constructor or a stored 'toString' is not a preset)
    // High unless a player picked otherwise (the owner: "default to high quality not low"). A phone
    // that cannot hold it sheds load by itself (adapt.js), so the default can be this ambitious.
    name = 'high';
  }
  const touch = params.has('touch') ? params.get('touch') === '1' : !!device.touch;
  const t = touch && TOUCH[name];
  return { name, ...PRESETS[name], ...(t ? { shadowSize: t.shadowSize, coverRange: t.coverRange, touchPixels: t.pixels } : {}), touch, fauna: FAUNA[name] };
}

/** Remember the chosen preset. Returns false if storage is unavailable. */
export function saveQuality(name) {
  try {
    localStorage.setItem(QUALITY_KEY, name);
    return localStorage.getItem(QUALITY_KEY) === name;
  } catch {
    return false;
  }
}
