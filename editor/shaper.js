// PURE (no DOM, no three.js): localized trail curve, trail height, and off-trail terrain hill/hollow shaping.
// Each curve/height point affects only its local stretch [s - span, s + span] via a smooth C1 raised-cosine bell,
// leaving the rest of the section untouched and guaranteeing zero offset & zero slope at zone.a and zone.b.

import {
  groundHeight,
  nearestTrail,
  surfaceHeight,
  trailDX,
  trailHeight,
  trailLength,
  trailX,
} from './world.js';

export const DEFAULT_CURVE_SPAN = 30; // m each side along z affected by one curve point
export const DEFAULT_HEIGHT_SPAN = 30; // m each side along z affected by one height point

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function zoneBoundaryFade(a, b, s) {
  const fadeW = Math.min(16, (b - a) * 0.15);
  if (fadeW <= 0) return 0;
  return smoothstep(a, a + fadeW, s) * (1 - smoothstep(b - fadeW, b, s));
}

/**
 * Evaluate a list of localized raised-cosine bell points `[{ s, v, span }]` at trail parameter `z`
 * inside zone [a, b]. Strictly 0 outside every point's [s - span, s + span] and outside [a, b].
 * Returns `{ v, dv, ddv }` (value, 1st and 2nd derivatives wrt z).
 */
export function evalLocalBells(a, b, points, z, defaultSpan = 30) {
  if (!points || points.length === 0 || z <= a || z >= b) {
    return { v: 0, dv: 0, ddv: 0 };
  }
  let v = 0;
  let dv = 0;
  let ddv = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const span = p.span > 0 ? p.span : defaultSpan;
    const dz = z - p.s;
    if (dz <= -span || dz >= span) continue;
    const k = Math.PI / span;
    const theta = k * dz;
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    // Raised cosine bell: w = 0.5*(1 + cos(k*dz)), w' = -0.5*k*sin(k*dz), w'' = -0.5*k^2*cos(k*dz).
    v += p.v * 0.5 * (1 + c);
    dv += -p.v * 0.5 * k * s;
    ddv += -p.v * 0.5 * k * k * c;
  }
  if (v === 0 && dv === 0 && ddv === 0) return { v: 0, dv: 0, ddv: 0 };

  const fade = zoneBoundaryFade(a, b, z);
  if (fade >= 1) return { v, dv, ddv };
  // Approximate boundary derivatives via central difference only in the narrow end fade bands.
  const eps = 0.25;
  const rawVal = (zz) => {
    let sum = 0;
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const span = p.span > 0 ? p.span : defaultSpan;
      const dz = zz - p.s;
      if (dz > -span && dz < span) sum += p.v * 0.5 * (1 + Math.cos((Math.PI * dz) / span));
    }
    return sum * zoneBoundaryFade(a, b, zz);
  };
  const vp = rawVal(z + eps);
  const vm = rawVal(z - eps);
  const vc = v * fade;
  return {
    v: vc,
    dv: (vp - vm) / (2 * eps),
    ddv: (vp - 2 * vc + vm) / (eps * eps),
  };
}

/**
 * Compile a lightweight shaper evaluator for `doc` so repeated sampling (e.g. terrain mesh build)
 * is fast and consistent across viewport, elevation profile, and validator.
 */
export function createShaper(doc) {
  const zone = doc?.zone ?? { a: 0, b: 0 };
  const curvePts = (doc?.curve ?? [])
    .filter((p) => Number.isFinite(p.s) && Number.isFinite(p.dx) && p.dx !== 0)
    .map((p) => ({ s: p.s, v: p.dx, span: p.span > 0 ? p.span : DEFAULT_CURVE_SPAN }));
  const heightPts = (doc?.height ?? [])
    .filter((p) => Number.isFinite(p.s) && Number.isFinite(p.dy) && p.dy !== 0)
    .map((p) => ({ s: p.s, v: p.dy, span: p.span > 0 ? p.span : DEFAULT_HEIGHT_SPAN }));

  const hasCurve = curvePts.length > 0 && zone.b > zone.a;
  const hasHeight = heightPts.length > 0 && zone.b > zone.a;

  const curveAt = (s) => (hasCurve ? evalLocalBells(zone.a, zone.b, curvePts, s, DEFAULT_CURVE_SPAN) : { v: 0, dv: 0, ddv: 0 });
  const heightOffAt = (s) => (hasHeight ? evalLocalBells(zone.a, zone.b, heightPts, s, DEFAULT_HEIGHT_SPAN) : { v: 0, dv: 0, ddv: 0 });

  const xAt = (s) => trailX(s) + curveAt(s).v;
  const dxAt = (s) => trailDX(s) + curveAt(s).dv;

  // Precompute world (wx, wz) for each off-trail / on-trail terrain mound relative to the shaped centre line.
  const rawTerrain = doc?.terrain ?? [];
  const mounds = [];
  for (const t of rawTerrain) {
    if (!Number.isFinite(t.s) || !Number.isFinite(t.dy) || !(t.radius > 0)) continue;
    const cx = xAt(t.s);
    const cdx = dxAt(t.s);
    const inv = 1 / Math.sqrt(1 + cdx * cdx);
    const lat = Number.isFinite(t.offset) ? t.offset : 0;
    const wx = cx + inv * lat;
    const wz = t.s - cdx * inv * lat;
    mounds.push({
      id: t.id,
      s: t.s,
      offset: lat,
      dy: t.dy,
      radius: t.radius,
      wx,
      wz,
      r2: t.radius * t.radius,
    });
  }
  const hasMounds = mounds.length > 0 && zone.b > zone.a;

  /** Radial smooth C1 raised-cosine bell sum of all terrain hills/hollows at world (x, z). */
  const moundOffsetAt = (x, z) => {
    if (!hasMounds || z <= zone.a || z >= zone.b) return 0;
    let sum = 0;
    for (let i = 0; i < mounds.length; i++) {
      const m = mounds[i];
      const ex = x - m.wx;
      const ez = z - m.wz;
      const d2 = ex * ex + ez * ez;
      if (d2 >= m.r2) continue;
      const u = Math.sqrt(d2) / m.radius;
      sum += m.dy * 0.5 * (1 + Math.cos(Math.PI * u));
    }
    return sum === 0 ? 0 : sum * zoneBoundaryFade(zone.a, zone.b, z);
  };

  /** Trail height at parameter `s` including local trail height bells and any terrain mound reaching the tread. */
  const heightAt = (s) => {
    const base = trailHeight(s);
    const dy = heightOffAt(s).v;
    if (!hasMounds) return base + dy;
    return base + dy + moundOffsetAt(xAt(s), s);
  };

  /** Curvature (1/m) of the shaped centre line at `s`. */
  const curvatureAt = (s) => {
    const c = curveAt(s);
    const dx = trailDX(s) + c.dv;
    const baseDdx = (trailDX(s + 0.1) - trailDX(s - 0.1)) / 0.2;
    return Math.abs(baseDdx + c.ddv) / Math.pow(1 + dx * dx, 1.5);
  };

  /**
   * Ground elevation at world (x, z) including local curve shift, local trail height bells, and terrain mounds.
   * Identical to groundHeight(x, z) outside the affected local spans and outside the zone.
   */
  const groundAt = (x, z, out) => {
    if (!hasCurve && !hasHeight && !hasMounds) {
      return groundHeight(x, z, out);
    }
    const cOff = curveAt(z).v;
    const hOff = heightOffAt(z).v;
    const lat = x - (trailX(z) + cOff);
    const absLat = Math.abs(lat);

    let y;
    if (cOff !== 0) {
      const shiftFade = 1 - smoothstep(10, 28, absLat);
      y = groundHeight(x - cOff * shiftFade, z, out);
    } else {
      y = groundHeight(x, z, out);
    }

    if (hOff !== 0) {
      const hFade = 1 - smoothstep(3, 22, absLat);
      y += hOff * hFade;
    }

    if (hasMounds) {
      y += moundOffsetAt(x, z);
    }
    return y;
  };

  /** Surface height (uses groundAt when shaped, or real surfaceHeight when unshaped). */
  const surfaceAt = (x, z, out) => {
    if (!hasCurve && !hasHeight && !hasMounds) {
      return surfaceHeight(x, z, out);
    }
    const baseSurf = surfaceHeight(x, z);
    const baseGnd = groundHeight(x, z);
    const deckDelta = Math.max(0, baseSurf - baseGnd);
    return groundAt(x, z, out) + deckDelta;
  };

  /** World point on or laterally offset from the shaped centre line at `s` (+lateral = left / +x). */
  const pointAt = (s, lateral = 0) => {
    const cx = xAt(s);
    const dx = dxAt(s);
    const inv = 1 / Math.sqrt(1 + dx * dx);
    const x = cx + inv * lateral;
    const z = s - dx * inv * lateral;
    const y = surfaceAt(x, z);
    return { s, x, y, z, dx, yaw: Math.atan(dx) };
  };

  /** Arc length along the shaped centre line from s0 to s1. */
  const lengthBetween = (s0, s1) => {
    if (!hasCurve) return trailLength(s0, s1);
    const a = Math.min(s0, s1);
    const b = Math.max(s0, s1);
    const steps = Math.max(4, Math.ceil((b - a) / 2));
    const ds = (b - a) / steps;
    let sum = 0;
    for (let i = 0; i < steps; i++) {
      const dx = dxAt(a + (i + 0.5) * ds);
      sum += Math.sqrt(1 + dx * dx) * ds;
    }
    return sum;
  };

  /** Nearest point on the shaped centre line to world (x, z). Writes { s, d } (+d = left / +x). */
  const nearestAt = (x, z, out = { s: 0, d: 0 }) => {
    if (!hasCurve) return nearestTrail(x, z, out);
    let s = z;
    for (let i = 0; i < 4; i++) {
      const f = xAt(s);
      const fp = dxAt(s);
      s -= (s - z + fp * (f - x)) / (1 + fp * fp);
    }
    const ex = x - xAt(s);
    const ez = z - s;
    const dist = Math.hypot(ex, ez);
    out.s = s;
    out.d = ex >= 0 ? dist : -dist;
    return out;
  };

  /** Sample shaped centre line every `step` m from z0 to z1. */
  const centreLineAt = (z0, z1, step = 2) => {
    const a = Math.min(z0, z1);
    const b = Math.max(z0, z1);
    const out = [];
    for (let z = a; z < b; z += step) {
      out.push({ z, x: xAt(z), h: heightAt(z), baseH: trailHeight(z), baseX: trailX(z), dx: dxAt(z) });
    }
    if (out.length === 0 || out[out.length - 1].z < b) {
      out.push({ z: b, x: xAt(b), h: heightAt(b), baseH: trailHeight(b), baseX: trailX(b), dx: dxAt(b) });
    }
    return out;
  };

  return {
    zone,
    hasCurve,
    hasHeight,
    hasMounds,
    mounds,
    xAt,
    dxAt,
    heightAt,
    curvatureAt,
    groundAt,
    surfaceAt,
    pointAt,
    lengthBetween,
    nearestAt,
    centreLineAt,
    moundOffsetAt,
  };
}
