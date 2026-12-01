// Detail presets. Everything expensive scales from here: shadow map, how far real
// tree meshes are drawn before switching to impostors, vegetation density, MSAA.
// `ground` picks the ground texture set: 'lite' is a quarter of the download (see
// tools/pack_ground.py), which is what a phone on Low or Medium gets.
// `shadowCap` is how far up-sun trees may cast (m): at a sunset a tree's shadow is 6.7 times
// its height, so casters are picked by where their shadow falls (CLAUDE.md "Pop-in").

const PRESETS = {
  low: { ground: 'lite', shadowSize: 1024, shadowRadius: 30, shadowCap: 120, fogDensity: 0.0085, lod0: 15, lod1: 40, lodBand: 8, cap0: 80, cap1: 300, capImp: 12000, treeRange: 220, landmarkRange: 800, treeDensity: 0.52, coverRange: 40, coverDensity: 0.4, msaa: 0, bloom: false, rays: 0, parallax: false, maxPixelRatio: 1 },
  medium: { ground: 'lite', shadowSize: 2048, shadowRadius: 40, shadowCap: 150, fogDensity: 0.0072, lod0: 21, lod1: 56, lodBand: 9, cap0: 120, cap1: 500, capImp: 18000, treeRange: 280, landmarkRange: 900, treeDensity: 0.58, coverRange: 52, coverDensity: 0.7, msaa: 2, bloom: true, rays: 18, parallax: true, maxPixelRatio: 1.25 },
  high: { ground: 'full', shadowSize: 2048, shadowRadius: 48, shadowCap: 180, fogDensity: 0.0062, lod0: 26, lod1: 72, lodBand: 10, cap0: 160, cap1: 700, capImp: 24000, treeRange: 340, landmarkRange: 1000, treeDensity: 0.62, coverRange: 64, coverDensity: 1, msaa: 4, bloom: true, rays: 28, parallax: true, maxPixelRatio: 1.5 },
  // Ultra Lite (the owner: "I wonder if we had a few less trees and vegetagtion if I could run wiht the ultra graphics"): Ultra's shadows, anti-aliasing, rays, parallax and detail ranges, with fewer trees and plants and a lower pixel ratio
  ultralite: { ground: 'full', shadowSize: 4096, shadowRadius: 56, shadowCap: 210, fogDensity: 0.0057, lod0: 32, lod1: 88, lodBand: 12, cap0: 200, cap1: 900, capImp: 28000, treeRange: 390, landmarkRange: 1100, treeDensity: 0.5, coverRange: 72, coverDensity: 0.85, msaa: 4, bloom: true, rays: 40, parallax: true, maxPixelRatio: 1.75 },
  ultra: { ground: 'full', shadowSize: 4096, shadowRadius: 58, shadowCap: 220, fogDensity: 0.0055, lod0: 34, lod1: 92, lodBand: 12, cap0: 240, cap1: 1100, capImp: 32000, treeRange: 400, landmarkRange: 1100, treeDensity: 0.66, coverRange: 80, coverDensity: 1.3, msaa: 4, bloom: true, rays: 40, parallax: true, maxPixelRatio: 2 },
};

// Wildlife (world/fauna.js): `density` is the share of the world's animals a preset keeps (a
// lower preset's are a subset of a higher one's), `range` how far along the trail they are
// awake and drawn (m), `shadows` whether they cast into the shadow map.
const FAUNA = {
  low: { density: 0.6, range: 95, shadows: true },
  medium: { density: 0.8, range: 115, shadows: true },
  high: { density: 1, range: 135, shadows: true },
  ultralite: { density: 0.9, range: 150, shadows: true },
  ultra: { density: 1, range: 160, shadows: true },
};

// 'v2': an earlier build saved a preset from a phone-sized default; those saves are dropped so
// everyone starts on High and only a pick made from now on is remembered.
const QUALITY_KEY = 'tf-quality-v2';

export function pickQuality(params) {
  let name = params.get('q');
  if (!name) {
    try {
      name = localStorage.getItem(QUALITY_KEY);
    } catch {
      /* storage may be unavailable */
    }
  }
  if (!PRESETS[name]) {
    // High unless a player picked otherwise (the owner: "default to high quality not low"). A phone
    // that cannot hold it sheds load by itself (adapt.js), so the default can be this ambitious.
    name = 'high';
  }
  return { name, ...PRESETS[name], fauna: FAUNA[name] };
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
