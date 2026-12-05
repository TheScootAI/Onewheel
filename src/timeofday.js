// Time of day: the day the game has always had (the default), or a sunset. The light is built
// into shader text at boot (env.js turns the preset into the sun direction, the colours and the
// GLSL constants every material shares), so a change reloads the page, like a detail preset or
// the course. No three.js and no DOM beyond localStorage and location: tested headless.
//
// Colours are linear-sRGB working-space [r, g, b]; angles in degrees. Azimuth is measured from
// +z (the way the trail runs) toward +x (the rider's LEFT when heading +z).
import { STYLE_NAME } from './styles.js';
import { LOWPOLY } from './world/paper.js';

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
    raySmooth: 0, // the shafts' grain (post.js): 0 each pixel's march starts at a white-noise offset; 1 a 2 x 2 ordered offset, and the grade reads them through four taps that average it away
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
    headlight: null, // the player's board lights the trail ahead: one real spot light (docs/features/headlight.md); none by day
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
    raySmooth: 1, // ("When heading into the sunset it gets grainy": the white-noise march start was a grain over the shafts)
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
    // One SpotLight on the player's board, no shadows (docs/features/headlight.md). Lamp `up` m above
    // the axle and `ahead` m out from it at the end the board is travelling toward, aimed at the
    // ground `aim` m ahead; cone half-angle in degrees. Intensity in candela (three's physical units).
    // A nearly level beam that throws far: the owner, "it needs to light the ground less and light the
    // distance more" (the ground within 1.3 m is outside the cone, full strength only from 4 m; decay 0.5
    // keeps trunks 20 to 40 m out lit). tests/headlight.test.mjs pins the shape.
    headlight: { color: [1.0, 0.85, 0.66], intensity: 45, distance: 60, angle: 18, penumbra: 0.7, decay: 0.5, up: 0.3, ahead: 0.42, aim: 60 },
  },
};

/**
 * The tutorial's "Ride the trail" (main.js leaveTutorial): a one-time ride (sessionStorage, read once by main.js, which
 * removes it) as JSON { rider, friends, time, controls } (tutorial.js tutorialRide). Its time is read here, at load, before main.js runs.
 */
export const AUTORIDE_KEY = 'tf-autoride';
/** That one-time ride's picks, or null (nothing, unreadable, or an old '1'). */
export function autoRide(session) {
  try {
    session = session || globalThis.sessionStorage;
    const v = session && JSON.parse(session.getItem(AUTORIDE_KEY) || 'null');
    return v && typeof v === 'object' ? v : null;
  } catch {
    return null; // (storage may be unavailable)
  }
}

/**
 * The lesson (?tutorial=1) is always day (the owner: "I would just do the tutorial with the day time settings.", as styles.js keeps
 * it in the Original look), and the saved pick is left as it is. Otherwise ?time=sunset forces it; otherwise
 * the tutorial's one-time ride (day: autoRide); otherwise the last pick; otherwise day. Anything unknown is day.
 */
export function pickTime(params, storage, session) {
  if (params && params.get('tutorial') === '1') return 'day';
  let name = (params && params.get('time')) || autoRide(session)?.time;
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

/** The presets that may have the headlight: it goes first when a GPU struggles (docs/features/headlight.md). */
export const HEADLIGHT_QUALITIES = ['high', 'ultra'];

/**
 * Whether this page gets the board's headlight, decided once at boot: a light's existence is baked into
 * every shader program, so it is never added or removed mid-ride. Only a time whose preset has one
 * (sunset), only on High and Ultra; `?headlight=0` turns it off, `?headlight=1` on any preset.
 */
export function headlightWanted(time, qualityName, params) {
  if (!time || !time.headlight) return false;
  const p = params && params.get('headlight');
  if (p === '0') return false;
  if (p === '1') return true;
  return HEADLIGHT_QUALITIES.includes(qualityName);
}

/**
 * How bright the headlight should be, times its preset's intensity: on while riding (and paused, the
 * same picture), off on the title screen, the Ride over screen and the Workshop, off in a wipe-out
 * (`down`: the lamp lies against the fallen rider and lit the body white), and off from the adapt
 * ladder's first rung down (`shed` > 0), so it goes first. Off is intensity 0: the light stays in the
 * scene (no recompile) and the patched spot loop skips its shading where it is 0 (env.js).
 */
export function headlightLevel(state, shed, down = false) {
  return (state === 'riding' || state === 'paused') && !(shed > 0) && !down ? 1 : 0;
}

// --- Art styles (docs/features/style-watercolor.md; the registry and the pick are src/styles.js, the ONLY
// place a style is chosen: docs/features/art-styles-plan.md). A style is built into shader text at boot, like
// the time of day. `STYLE` is the watercolour family's knobs or null; in Original (and in Node: the tests, the
// autopilot) it is null, and then nothing here changes a number or a line of GLSL.

// The watercolour's knobs. Colours linear unless said, as above. `time` holds what it changes of each
// time of day's light (merged over the preset; anything not named stays the preset's).
export const WATERCOLOR = {
  // --- light (env.js, the global light chunk) ---
  bands: [0.16, 0.56, 1.0], // direct light on solid things comes in washes: turned away, grazing, facing (of the sun)
  bandEdge: [0.0, 0.14, 0.38, 0.52], // N.L where the two steps between them lie (soft: a wet edge)
  leafSteps: 3, // foliage's light settles into this many washes
  shadowEdge: [0.12, 0.5], // a cast shadow's edge: the part of the soft shadow's ramp (0 shade .. 1 sun) that is kept, steepened (low, so half-shade counts as sun: dappled forest light stays light)
  dapple: [0.56, 0.66], // the canopy dapple beyond the shadow map likewise (0.5, 0.74 in the default style)
  // --- washes instead of photographs ---
  groundMip: 3.0, // times the ground photos' footprint (terrain.js): they melt into washes
  groundNormal: false, // the ground's normal maps are not read at all (flat washes, up to four reads fewer a pixel)
  water: [10, [0.03, 0.11, 0.3], [0.05, 0.3, 0.33], [0.5, 0.68, 0.72], 0.55, 0.75], // marbled washes: bands, deep blue, teal, pale streaks, how much, and the most the surface may mirror (16 bands at 0.7 were busy: they drift with the ripples)
  cloud: 0.6, // how much of the sky the clouds may cover (0.85 in the default style)
  skyRise: 0.3, // the exponent of the sky's rise from the horizon's paper to its blue (0.55 in the default style: lower is blue sooner)
  mottle: [0.3, 0.16], // pigment granulation in the world: cycles per metre, strength (it stays put as you ride)
  // --- the grade (post.js): paper, pooling, bleed ---
  rays: false, // no light shafts
  bloom: false, // no bloom: paper does not glow
  // a hand's wobble, broad and slow: cycles per screen height, reach in screen heights at `?wash=1` (post.js WC_UV).
  // The first version's (34 cycles, 0.0022) shimmered at every edge while riding: "too trippy ... too wavy". Then it
  // went, and the owner asked for some back: "It needs to feel a bit more like you are in the painting. Maybe try
  // them around 6" (tools/swim.cjs edges, day: 11.1 the first version, 2.4 with none, 6.0 this; sunset 2.7, 5.8). Kept broad: at
  // the same swim a fine one jitters twice as much frame to frame (style-watercolor.md, "Calm in motion").
  wobble: [5.2, 0.0034],
  pool: [0.0034, 1.6, 0.7], // pigment pools at colour edges: tap reach (screen heights), gain, darkest
  smear: 0.5, // 0..1 how far colour is dragged along an edge (never across it): brush strokes
  steps: [6, 0.65, 0.25], // values settle into this many washes; how much of that (0 none .. 1 flat); where in a step its soft edge starts (0 all soft .. 0.5 a hard line)
  paper: [0.99, 0.975, 0.945], // the paper's own colour (display space)
  lift: 0.07, // blacks lifted toward the shadow tint: no pigment is black
  shade: 0.45, // how far the darkest values go over to the shadow tint
  vignette: 0.1, // the dark vignette, what is left of it (0.34 in the default style)
  shadowTint: [0.36, 0.33, 0.56], // purple-blue shade (display space)
  lightTint: [1.04, 1.0, 0.94], // warm lights
  saturation: 1.15,
  grain: [0.03, 0.01], // paper tooth: fine grain, broad cloudiness (both fixed to the screen, so kept faint: they tint, the picture moves under them)
  edge: 0.1, // the picture fades toward bare paper at the corners (instead of a dark vignette)
  time: {
    day: {
      sun: [1.0, 0.84, 0.55],
      sunIntensity: 4.8,
      hemiSky: [0.42, 0.46, 0.95],
      hemiGround: [0.36, 0.28, 0.4],
      hemiIntensity: 2.5,
      envIntensity: 0.3,
      fog: [0.8, 0.82, 0.8], // pale: far things fade toward the paper, wet into wet (brighter than this ACES bleaches every hue out of the sky): far things fade to it, wet into wet
      fogSun: [1.0, 0.92, 0.72],
      scatter: [10, 0.35],
      zenith: [0.07, 0.25, 0.66],
      clouds: [
        [0.7, 0.74, 0.9],
        [1.3, 1.25, 1.14],
      ],
      ranges: [0.07, 0.15, 0.42], // far ranges as blue-violet washes (most of the sky a chase camera sees is these)
      glint: [1.2, 0.5],
      disc: [3, 0.9, 0.2],
      exposure: 1.2,
    },
    sunset: {
      hemiSky: [0.34, 0.34, 0.8],
      hemiIntensity: 2.4,
      exposure: 1.2,
      envIntensity: 0.3,
      glint: [1.2, 0.5],
      disc: [4, 1.4, 0.4],
      grade: null,
    },
  },
};

// The storybook: the watercolour's knobs, its own where the new objects want them, and `objects`: every
// thing in the world is drawn from src/storybook/ instead of the scans, ez-tree and the characters' files.
export const STORYBOOK = {
  ...WATERCOLOR,
  objects: true,
  bands: [0.2, 0.6, 1.0],
  leafSteps: 3,
  mottle: [0.3, 0.12],
  cloud: 0.0, // the sky's noise clouds are off: the storybook paints its own puffs (env.js)
  skyRise: 0.24,
  pool: [0.0034, 2.0, 0.62], // a firmer pooled line round every shape
  smear: 0.35,
  steps: [6, 0.5, 0.25],
  saturation: 1.22,
  time: {
    day: { ...WATERCOLOR.time.day, zenith: [0.07, 0.34, 0.86], fog: [0.72, 0.84, 0.9], ranges: [0.1, 0.22, 0.5], clouds: [[0.6, 0.64, 0.88], [1.32, 1.3, 1.2]] },
    sunset: { ...WATERCOLOR.time.sunset, clouds: [[0.3, 0.16, 0.34], [1.25, 0.6, 0.3]] },
  },
};

// `?wash=N`: how much the painting moves, times the wobble's reach (a uniform, uWash: `__tf.post.grade.material.
// uniforms.uWash.value` changes it with no reload). 0 is the calm version (no wobble), 1 the default (swim about 6),
// WASH_RANGE[1] the most (about 10: never back to the first version's 11). Anything else, or none, is 1.
export const WASH_RANGE = [0, 2];
/** The wobble's strength a URL asks for (`?wash=`), clamped to WASH_RANGE; 1 when it asks for none or nonsense. */
export function pickWash(params) {
  const v = params && params.get('wash');
  if (v === null || v === undefined || v.trim() === '') return 1; // (Number(null) and Number('') are 0: not a pick)
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(WASH_RANGE[1], Math.max(WASH_RANGE[0], n)) : 1;
}
export const WASH = pickWash(typeof location !== 'undefined' ? new URLSearchParams(location.search) : null);

/** The style's knobs, or null for the look the game has always had (every line of style GLSL is then left out). */
export const STYLE = STYLE_NAME === 'watercolor' ? WATERCOLOR : STYLE_NAME === 'storybook' ? STORYBOOK : null;

// --- The cartoon (docs/features/style-cartoon.md). The owner: "try a different art style that is a bit more
// cartoony.  Rounded and smooth.  Bright and colorful.  Same game, same layout, just different style.";
// "for cartoony i an thinking pixarish?". Its knobs are `STYLES.cartoon`; `ART` is them when the page's style
// (styles.js STYLE_NAME) is the cartoon, else null. `STYLE` and `ART` are never both set.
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
// code (src/toon/; docs/features/style-pixar.md). Which objects are drawn is styles.js KIT ('pixar'), not a number here.
{
  const c = STYLES.cartoon;
  STYLES.pixar = {
    ...c,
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

/** The cartoon family's knobs (the cartoon, and Pixar on top of it), or null (every line of GLSL they stand for is then left out). Never set with STYLE. */
export const ART = STYLE_NAME === 'cartoon' ? STYLES.cartoon : STYLE_NAME === 'pixar' ? STYLES.pixar : null;

/**
 * The low-poly papercraft's knobs (src/world/paper.js: its palette, light and the few numbers its renderers read;
 * docs/features/style-lowpoly.md), or null (every line of GLSL they stand for is then left out). Never set with
 * STYLE or ART. Its own objects (src/world/lowpoly.js) switch on this too: it is set exactly when styles.js KIT is
 * 'lowpoly'.
 */
export const PAPER_STYLE = STYLE_NAME === 'lowpoly' ? LOWPOLY : null;

/** A time of day's preset as a style lights it: the preset itself (the same object) when there is no style. */
export function styled(preset, style, name) {
  const over = style && style.time && style.time[name];
  return over ? { ...preset, ...over } : preset;
}

/** The time of day for this page, decided once when the module loads (before any shader is built). */
export const TIME_NAME = pickTime(typeof location !== 'undefined' ? new URLSearchParams(location.search) : null);
export const TIME = styled(TIME_PRESETS[TIME_NAME], STYLE || ART || PAPER_STYLE, TIME_NAME);
