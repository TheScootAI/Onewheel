// Art style: which look the world is drawn in. A style is a LOOK ONLY: nothing in land.js, physics.js, the
// pickers, the colliders or the placement reads it. It is decided once at boot from the URL (?style=) and is
// built into geometry and shader text, so a change is a reload, like a detail preset or the time of day.
//   ?style=lowpoly (or nothing, on this branch)  the low-poly / papercraft diorama (docs/features/art-styles2.md)
//   ?style=default                                the classic look, byte for byte as before
// No three.js and no DOM beyond `location`: tested headless (tests/style.test.mjs). In Node there is no page,
// so the module is on the classic look: the tests and the headless core see exactly what they always saw.

export const STYLE_NAMES = { default: 'Classic', lowpoly: 'Low-poly papercraft' };
export const STYLE_DEFAULT = 'lowpoly'; // this branch's default in a browser

/** The style's name for a query string: `default` only when asked for; anything unknown is the branch default. */
export function pickStyle(params) {
  if (!params) return 'default'; // (Node: no page)
  const s = params.get('style');
  if (s === 'default' || s === 'classic') return 'default';
  return Object.hasOwn(STYLE_NAMES, s) ? s : STYLE_DEFAULT;
}

// sRGB hex -> linear [r, g, b] (the working space every colour in the renderers is in)
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export function hex(h) {
  return [lin(((h >> 16) & 255) / 255), lin(((h >> 8) & 255) / 255), lin((h & 255) / 255)];
}

/**
 * The papercraft palette: a small, warm set of flat colours (sRGB hex). Everything the style draws takes its
 * colour from here, so the whole world can be re-keyed in one place. Lists run dark to light: a facet picks
 * by which way it faces and how high it is (lowpoly.js `shade`).
 */
export const PAPER = {
  conifer: [0x1f5a4a, 0x2c7256, 0x3f8a5e, 0x5aa56a],
  conifer2: [0x2a5f3a, 0x3a7a43, 0x52934e, 0x74ad5c],
  oak: [0x4e8a3a, 0x6aa343, 0x8aba4c, 0xb0d060],
  ash: [0x3f8050, 0x56995a, 0x74b064, 0x9ac877],
  aspen: [0xc98a2a, 0xe0a936, 0xf0c64e, 0xf8dd78],
  bush: [0x4a8244, 0x639a48, 0x80b04e, 0xa3c65e],
  bush2: [0x9a4a34, 0xc0603c, 0xdc7c48, 0xeea066], // an autumn shrub: the palette's warm accent
  brush: [0x5a8a52, 0x73a058, 0x8fb662, 0xb0cc78],
  trunkRed: [0x6e3a2a, 0x8c4c34, 0xa8623f],
  trunkBrown: [0x4f382a, 0x6b4c38, 0x86644a],
  trunkPale: [0xcfc3a4, 0xe6dcc0, 0xf4eeda],
  char: [0x1c1a1a, 0x2a2625, 0x3a3432],
  rock: [0x6d6661, 0x8c837b, 0xaaa096, 0xc8beb2],
  wood: [0x7a5236, 0x9a6c46, 0xb98a5c, 0xe2c08c], // (the last: a fresh cut end)
  timber: [0x8a5a3a, 0xa87248, 0xc48e5c],
  roof: [0x9c3f34, 0xbe5340, 0xd96c4c],
  grass: [0x6f9e3c, 0x8cb648, 0xa9cc56, 0xc6dd6c],
  fern: [0x3d7a3e, 0x57964a, 0x78b254],
  flower: [0xffffff, 0xffd257, 0xf07a6a, 0xb98ae8, 0xff9ac0],
  // the ground's flat colours
  ground: { needles: 0xa87a4c, leaves: 0xc09448, grass: 0x8fb84c, meadow: 0xa6c852, trail: 0xecc890, trailEdge: 0xc79a62, granite: 0xcfc6b8, char: 0x2e2a29, ash: 0x5e5856 },
  water: { shallow: 0x58c4c4, deep: 0x2a8fb0, bank: 0x2f6f6a },
};

// What the style changes of a time of day's own preset (timeofday.js TIME_PRESETS). Where the sun stands, the
// caster set and the shadow biases stay the time of day's: the pop-in rules were tuned to them.
const TIME_OVERLAY = {
  day: {
    sun: [1.0, 0.93, 0.8],
    sunIntensity: 3.7,
    fog: hex(0xf3cfa4), // a warm paper haze: the far forest melts into peach, then lavender ranges
    fogSun: hex(0xffe9c4),
    scatter: [5, 0.5],
    ranges: hex(0x7d7fc0),
    zenith: hex(0x2f8fd8),
    skyMid: hex(0xbfe6f2), // the sky a third of the way up: peach haze, pale aqua, then blue (a straight blend of peach and blue is mud)
    clouds: [hex(0xf6e4d8), [1.3, 1.26, 1.2]],
    hemiSky: [0.62, 0.68, 0.98], // lavender-blue shade against the warm sun
    hemiGround: [0.52, 0.4, 0.3],
    hemiIntensity: 2.3,
    fogScale: 1.05,
    bloom: 0.1,
    rays: 0.7,
    grade: [[0.94, 0.97, 1.1], [1.06, 1.0, 0.92], 1.12, 0.04],
  },
  sunset: {
    fog: hex(0x8a4a68),
    fogSun: hex(0xff8a3c),
    ranges: hex(0x3a2458),
    zenith: hex(0x221a52),
    skyMid: hex(0xc2527c),
    band: hex(0xff6a4a),
    clouds: [hex(0x5a2f5c), [1.3, 0.55, 0.28]],
    hemiSky: [0.4, 0.42, 0.9],
    hemiIntensity: 1.9,
    fogScale: 1.2,
    bloom: 0.14,
  },
};

const LOWPOLY = {
  name: 'lowpoly',
  paper: PAPER,
  time: TIME_OVERLAY,
  fogSteps: 5, // the haze comes in steps: tree lines read as cut-out layers
  fogStepMix: 0.7, // how much of the stepped haze (the rest smooth, so the ground shows no hard rings)
  facet: 1.4, // m: the size of the ground's paper facets near the camera
  shadowRadius: 1.0, // crisp shadow edges (classic 2.2)
  cluster: { rider: 0.055, folk: 0.06 }, // m: vertex clustering cell for the meshes the style simplifies (lowpoly.js decimate)
};

export const STYLE_NAME = pickStyle(typeof location !== 'undefined' ? new URLSearchParams(location.search) : null);
/** The style's numbers, or null on the classic look (every renderer branches on this once, at boot). */
export const STYLE = STYLE_NAME === 'lowpoly' ? LOWPOLY : null;

/** A time of day's preset as this style lights it: the preset itself (the same object) on the classic look. */
export function styleTime(name, preset, style = STYLE) {
  return style && style.time[name] ? { ...preset, ...style.time[name] } : preset;
}
