// Time of day: the day the game has always had (the default), or a sunset. The light is built
// into shader text at boot (env.js turns the preset into the sun direction, the colours and the
// GLSL constants every material shares), so a change reloads the page, like a detail preset or
// the course. No three.js and no DOM beyond localStorage and location: tested headless.
//
// Colours are linear-sRGB working-space [r, g, b]; angles in degrees. Azimuth is measured from
// +z (the way the trail runs) toward +x (the rider's LEFT when heading +z).
export const TIME_KEY = 'tf-time';
export const TIME_NAMES = { day: 'Day', sunset: 'Sunset' };

export const TIME_PRESETS = {
  // Exactly the numbers the game had before there was a choice: day must not change at all.
  day: {
    sunElevation: 35,
    sunAzimuth: 28,
    sun: [1.0, 0.9, 0.74],
    sunIntensity: 4.2,
    fog: [0.52, 0.64, 0.68], // the haze, and the sky at the horizon away from the sun
    fogSun: [1.0, 0.86, 0.62], // the haze toward the sun
    scatter: [6, 0.55], // the sun's glow in the haze: exponent (lower is wider), strength
    ranges: [0.2, 0.33, 0.4], // far hills in the sky, before the haze pales them
    zenith: [0.16, 0.36, 0.72],
    band: null, // a glow above the horizon (sky and water only; nothing at the horizon itself)
    clouds: [
      [0.72, 0.76, 0.82], // shaded
      [1.25, 1.18, 1.05], // lit
    ],
    disc: [14, 1.6, 0.22], // sun disc, tight glow, broad glow
    discBehindHills: false, // draw the disc before the far ranges, so they can hide it
    hemiSky: [0.52, 0.66, 0.82],
    hemiGround: [0.3, 0.3, 0.16],
    hemiIntensity: 1.9,
    envIntensity: 0.4,
    fogScale: 1, // times the preset's fog density
    exposure: 1.0,
    bloom: 0.22,
    rays: 1.5, // light shafts at their strongest (riding straight at the sun)
    rayLum: [1.15, 2.6], // how bright a pixel must be to feed the shafts (luminance, eased between)
    glint: [9, 2.2], // the sun's glint on water, and a great lake's glitter path
    rayTint: [1.0, 0.9, 0.72],
    rayFade: false, // fade the shafts out before the march's reach (0.85 of the screen from the sun) ends in a visible ring
    shadowBias: -0.0002,
    shadowNormalBias: 0.05,
    led: 1, // board LED bar brightness, times
    shadeGlow: 1, // wildlife's and passers-by's unlit share of their own colour, times
    // What makes a low sun dramatic (docs/features/time-of-day.md, "Golden hour"). All nothing by
    // day: each line of GLSL they stand for is left out of the day's shader text.
    groundLift: 0, // how much more of a grazing sun level ground takes than Lambert gives it (terrain only)
    hazeSun: 0, // how much thicker the haze is toward the sun (it glows there: trunks stand in it in layers)
    leaf: [0.6, 0.75, [0.95, 1.05, 0.42]], // light through a leaf: from a back-lit face, straight at the sun, its colour
    rim: 0, // a back-light edge on everything but the ground (riders, boards, trunks, rocks), times the sun
    crownShadow: 1, // how wide a crown is to the sun in the shadow pass (under 1 lets light between the trees)
    casterCap: 1, // times the preset's shadowCap: with light between the trees, far casters thinning away show
    dappleSun: 0, // how much sunnier the dapple beyond the real shadows is (it must match them)
    grade: null, // the final grade: [shadow tint, highlight tint, saturation, contrast]
    raySun: 0, // light shafts fed only from near the sun on screen: the reach (0 = any bright pixel feeds them)
    motes: 0, // dust in the low light: how many
    beams: 0, // sun fans: sheets of lit haze hung between the camera and the sun, how many
  },
  // Golden hour: a low sun ahead and to the left of the way the trail runs, so the ride heads
  // into the glow. Warm light, long shadows, blue-violet shade, peach haze, dusky far hills.
  sunset: {
    sunElevation: 10,
    sunAzimuth: 25,
    sun: [1.0, 0.5, 0.2],
    sunIntensity: 5.6,
    fog: [0.22, 0.14, 0.24],
    fogSun: [1.0, 0.36, 0.1],
    scatter: [4, 0.7],
    ranges: [0.05, 0.03, 0.08],
    zenith: [0.015, 0.035, 0.14],
    band: [1.0, 0.3, 0.12], // rose, fading up into the blue
    clouds: [
      [0.14, 0.07, 0.14],
      [1.1, 0.4, 0.15],
    ],
    disc: [9, 2.4, 0.5],
    discBehindHills: true,
    hemiSky: [0.3, 0.38, 0.75],
    hemiGround: [0.26, 0.17, 0.14],
    hemiIntensity: 1.65,
    envIntensity: 0.4,
    fogScale: 1.08,
    exposure: 1.05,
    bloom: 0.24,
    rays: 0.85,
    rayLum: [1.5, 3.2], // (the whole low sky is bright: raySun keeps the shafts' source to the sky round the sun, or they wash the picture out)
    glint: [3, 1.1], // lower, so the orange sun stays orange on the water instead of clipping to white
    rayTint: [1.0, 0.7, 0.4],
    rayFade: true, // a low sun is on screen at the edge of the picture: the ring showed
    shadowBias: -0.0004,
    shadowNormalBias: 0.09,
    led: 1.6,
    shadeGlow: 1.4,
    groundLift: 4,
    hazeSun: 5,
    leaf: [0.75, 1.15, [1.0, 0.8, 0.25]],
    rim: 0.9,
    crownShadow: 0.42,
    casterCap: 1.5,
    dappleSun: 0.1,
    grade: [[0.88, 0.98, 1.14], [1.1, 1.0, 0.86], 1.14, 0.05],
    raySun: 0.4,
    motes: 260,
    beams: 3,
  },
};

/** ?time=sunset forces it; otherwise the last pick; otherwise day. Anything unknown is day. */
export function pickTime(params, storage) {
  let name = params && params.get('time');
  if (!name) {
    try {
      storage = storage || globalThis.localStorage;
      name = storage && storage.getItem(TIME_KEY);
    } catch {
      /* storage may be unavailable */
    }
  }
  return Object.hasOwn(TIME_NAMES, name) ? name : 'day';
}

/** Remember the pick. Returns false if it could not be stored (the caller then puts it in the URL). */
export function saveTime(name, storage) {
  try {
    storage = storage || globalThis.localStorage;
    storage.setItem(TIME_KEY, name);
    return storage.getItem(TIME_KEY) === name;
  } catch {
    return false;
  }
}

// --- Art style (docs/features/art-styles.md). The owner: "try a different art style that is a bit more
// cartoony.  Rounded and smooth.  Bright and colorful.  Same game, same layout, just different style.";
// "for cartoony i an thinking pixarish?". A style is a look only: it overlays the time of day's light
// (below) and hands the renderers a few numbers (ART); nothing in the world, the physics or the menus
// reads it. Like the time of day it is built into shader text at boot, so a change is a reload.
// `?style=default` is the look the game had; anything else in a browser is the cartoon (this branch's
// default). In Node there is no location: the module is on the look the game had (TIME is the preset).
export const STYLE_NAMES = { pixar: 'Pixar', cartoon: 'Cartoon', default: 'Classic' };

/** @param params the page's URLSearchParams, or null (Node: the classic look) */
export function pickStyle(params) {
  if (!params) return 'default';
  const name = params.get('style');
  return name === 'default' || name === 'cartoon' ? name : 'pixar'; // (pixar: every object rebuilt, docs/features/art-styles2.md)
}

export const STYLES = {
  default: null,
  // Pixar-ish: a warm key light, teal-blue shade, clean saturated colour, soft materials, a rim of light.
  cartoon: {
    time: {
      day: {
        sun: [1.0, 0.86, 0.6],
        sunIntensity: 4.5,
        fog: [0.44, 0.63, 0.92], // a clean blue haze (the sky at the horizon is this colour too)
        fogSun: [1.0, 0.9, 0.7],
        scatter: [8, 0.38], // (a cleaner sky toward the sun)
        ranges: [0.3, 0.3, 0.56], // pale violet far hills
        zenith: [0.07, 0.27, 0.8],
        clouds: [
          [0.8, 0.85, 1.0],
          [1.3, 1.28, 1.24],
        ],
        hemiSky: [0.38, 0.68, 1.0], // what fills the shade: teal-blue
        hemiGround: [0.36, 0.4, 0.24],
        hemiIntensity: 2.5,
        leaf: [0.8, 1.2, [1.0, 1.08, 0.38]],
        rim: 0.6,
        bloom: 0.26,
        glint: [5, 2.2], // (the water is brighter: a softer glint, or its bloom hides the stepping stones)
        grade: [[0.84, 1.0, 1.14], [1.07, 1.0, 0.9], 1.3, 0.03],
      },
      sunset: {
        hemiSky: [0.26, 0.42, 0.8],
        hemiIntensity: 1.8,
        leaf: [0.85, 1.3, [1.0, 0.8, 0.25]],
        rim: 1.1,
        grade: [[0.84, 0.98, 1.18], [1.1, 1.0, 0.86], 1.3, 0.05],
      },
    },
    cloud: [0.54, 0.66], // the sky's cloud cover: noise from, to (0.5, 0.78 in the classic look): bigger, rounder, whiter
    vignette: 0.2, // (0.34)
    // plants and props (groundcover.js): [saturation, gain] for the grass cards, the flower cards and the scanned plants; rocks,
    // stumps and logs read from a coarser mip (`bias`), bumps at `normal`, `mossy` of the way to `moss` on what faces up
    cover: {
      grass: [1.35, [0.72, 1.18, 0.62]],
      flower: [1.5, [1.12, 1.12, 1.12]],
      plant: [1.4, [0.85, 1.25, 0.7]],
      rock: { bias: 2.5, sat: 0.7, gain: [1.05, 1.02, 1.2], normal: 0.45, moss: [0.13, 0.25, 0.045], mossy: 0.7 },
    },
    // water (water.js): the shallows, the deep, the dark line of the far bank in the mirror
    water: { shallow: [0.08, 0.34, 0.42], deep: [0.015, 0.13, 0.33], bank: [0.04, 0.16, 0.08] },
    // trees (trees.js): a leaf card is a drawn rounded clump, [light, mid, shade, a lobe's edge] per leaf type; `thin` is [every n-th card,
    // grown by] for the full mesh, the mid level and the shadow casters (all cards, then 2 x 1.38 and 6 x 2.35 in the classic look)
    foliage: {
      leaf: { oak: ['#9ad63a', '#4c9c2a', '#226a3c', '#3a8830'], ash: ['#b2e04a', '#5eae30', '#2a7844', '#489a36'], aspen: ['#ffe95e', '#f2bd2c', '#b4741c', '#dc9f24'], pine: ['#7cc848', '#2c8a3c', '#17584a', '#237a42'] },
      thin: [[2, 1.12], [3, 1.36], [8, 2.5]],
      near: [1.8, 4.5], // leaves dither away between these distances from the camera (m): a solid clump must not hide the rider
    },
    // bark: `flat` of the way to `color` (times the photo's own light and dark), bumps at `normal` (1.4), trunks `flare` wider at the root
    bark: { color: [0.36, 0.13, 0.065], aspen: [0.5, 0.48, 0.42], flat: 0.75, normal: 0.6, flare: 0.5 },
    // the ground (terrain.js): the photos read from a coarser mip (`blur` times the footprint), their bumps flattened
    // (`normal`, 1.25 in the classic look), each layer `flat` of the way to its own clean colour, more of the floor grass
    ground: { blur: 4, normal: 0.4, flat: 0.55, grassy: 0.08, needles: [0.2, 0.115, 0.05], leaves: [0.27, 0.18, 0.06], grass: [0.115, 0.28, 0.036], trail: [0.7, 0.28, 0.075] },
  },
};

// Pixar: the cartoon look's light and colour, and every object drawn is a new, simple, rounded shape built in
// code (src/toon/; docs/features/art-styles2.md). `objects` is the switch the renderers read.
{
  const c = STYLES.cartoon;
  STYLES.pixar = {
    ...c,
    objects: true,
    time: {
      day: { ...c.time.day, sun: [1.0, 0.84, 0.56], sunIntensity: 4.8, hemiSky: [0.3, 0.62, 1.0], hemiGround: [0.36, 0.4, 0.2], hemiIntensity: 2.0, rim: 1.0, grade: [[0.84, 1.0, 1.16], [1.08, 1.0, 0.88], 1.34, 0.03] },
      sunset: { ...c.time.sunset, rim: 1.5 },
    },
    cloud: [0.6, 0.64],
    bark: { ...c.bark, flare: 0 }, // (the new trunks carry their own flare in the model: src/toon/trees.js)
    vignette: 0.16,
    // the ground is painted, not photographed (terrain.js): clean colours, soft blotches, an orange ribbon of trail
    ground: { ...c.ground, paint: true, flat: 1, needles: [0.19, 0.2, 0.06], leaves: [0.3, 0.27, 0.07], grass: [0.085, 0.27, 0.035], trail: [0.62, 0.24, 0.08] },
  };
}

/** The time of day and the art style for this page, decided once when the module loads (before any shader is built). */
const PARAMS = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
export const TIME_NAME = pickTime(PARAMS);
export const STYLE_NAME = pickStyle(PARAMS);
/** The style's numbers for the renderers, or null in the classic look (every line of GLSL they stand for is then left out). */
export const ART = STYLES[STYLE_NAME];
export const TIME = ART ? { ...TIME_PRESETS[TIME_NAME], ...ART.time[TIME_NAME] } : TIME_PRESETS[TIME_NAME];
/** True when every object is the style's own geometry (src/toon/), not the scans and the grown trees. */
export const OBJECTS = !!(ART && ART.objects);
