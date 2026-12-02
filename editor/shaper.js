// PURE (no DOM, no three.js): smooth trail curve, trail height, and off-trail terrain hill/hollow shaping.
// Guarantees C1 continuity (zero offset and zero slope) at zone.a and zone.b so outside the zone the world
// is identical to src/world/land.js.

import {
  groundHeight,
  nearestTrail,
  surfaceHeight,
  trailDX,
  trailHeight,
  trailLength,
  trailX,
} from './world.js';

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Build a Fritsch-Carlson monotone cubic Hermite spline through `points = [{ s, v }]`
 * pinned to value 0 and slope 0 at zone bounds `a` and `b`.
 * Passes exactly through every control point without overshoot/ringing, and stays identically 0 outside [a, b].
 */
export function buildZoneSpline(a, b, points) {
  if (!points || points.length === 0 || !(b > a)) return null;

  // Keep only points strictly inside (a, b), sorted by s, deduplicating coincident s.
  const interior = points
    .filter((p) => Number.isFinite(p.s) && Number.isFinite(p.v) && p.s > a + 0.5 && p.s < b - 0.5)
    .sort((p, q) => p.s - q.s);
  if (interior.length === 0) return null;

  const xs = [a];
  const ys = [0];
  for (const p of interior) {
    if (p.s - xs[xs.length - 1] < 0.25) {
      ys[ys.length - 1] = p.v;
    } else {
      xs.push(p.s);
      ys.push(p.v);
    }
  }
  xs.push(b);
  ys.push(0);

  const n = xs.length;
  const h = new Float64Array(n - 1);
  const delta = new Float64Array(n - 1);
  for (let i = 0; i < n - 1; i++) {
    h[i] = xs[i + 1] - xs[i];
    delta[i] = (ys[i + 1] - ys[i]) / h[i];
  }

  // Endpoint tangents pinned to 0 so the shaped trail joins the real trail with zero kink.
  const m = new Float64Array(n);
  m[0] = 0;
  m[n - 1] = 0;
  for (let i = 1; i < n - 1; i++) {
    if (delta[i - 1] * delta[i] <= 0) {
      m[i] = 0;
    } else {
      const w1 = 2 * h[i] + h[i - 1];
      const w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / delta[i - 1] + w2 / delta[i]);
    }
  }

  // Fritsch-Carlson monotonicity limiter so no segment overshoots its endpoints.
  for (let i = 0; i < n - 1; i++) {
    if (delta[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
    } else {
      const alpha = m[i] / delta[i];
      const beta = m[i + 1] / delta[i];
      const norm = Math.hypot(alpha, beta);
      if (norm > 3) {
        const scale = 3 / norm;
        m[i] = scale * alpha * delta[i];
        m[i + 1] = scale * beta * delta[i];
      }
    }
  }

  return { a, b, xs, ys, h, m };
}

/**
 * Evaluate a spline built by `buildZoneSpline` at `s`.
 * Returns `{ v, dv, ddv }` (value, first derivative wrt s, second derivative wrt s).
 */
export function evalZoneSpline(spline, s) {
  if (!spline || s <= spline.a || s >= spline.b) {
    return { v: 0, dv: 0, ddv: 0 };
  }
  const { xs, ys, h, m } = spline;
  // Binary search for segment [xs[lo], xs[lo + 1]].
  let lo = 0;
  let hi = xs.length - 2;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (xs[mid + 1] <= s) lo = mid + 1;
    else hi = mid;
  }
  const segH = h[lo];
  const t = (s - xs[lo]) / segH;
  const t2 = t * t;
  const t3 = t2 * t;

  const y0 = ys[lo];
  const y1 = ys[lo + 1];
  const m0 = m[lo] * segH;
  const m1 = m[lo + 1] * segH;

  // Cubic Hermite basis & derivatives.
  const v =
    (2 * t3 - 3 * t2 + 1) * y0 +
    (t3 - 2 * t2 + t) * m0 +
    (-2 * t3 + 3 * t2) * y1 +
    (t3 - t2) * m1;

  const dvdt =
    (6 * t2 - 6 * t) * y0 +
    (3 * t2 - 4 * t + 1) * m0 +
    (-6 * t2 + 6 * t) * y1 +
    (3 * t2 - 2 * t) * m1;

  const d2vdt2 =
    (12 * t - 6) * y0 +
    (6 * t - 4) * m0 +
    (-12 * t + 6) * y1 +
    (6 * t - 2) * m1;

  return {
    v,
    dv: dvdt / segH,
    ddv: d2vdt2 / (segH * segH),
  };
}

/**
 * Compile a lightweight shaper evaluator for `doc` so repeated sampling (e.g. terrain mesh build)
 * does not rebuild splines or recompute terrain mound world coordinates on every vertex.
 */
export function createShaper(doc) {
  const zone = doc?.zone ?? { a: 0, b: 0 };
  const curvePts = (doc?.curve ?? []).map((p) => ({ s: p.s, v: p.dx }));
  const heightPts = (doc?.height ?? []).map((p) => ({ s: p.s, v: p.dy }));
  const curveSpline = buildZoneSpline(zone.a, zone.b, curvePts);
  const heightSpline = buildZoneSpline(zone.a, zone.b, heightPts);

  const hasCurve = curveSpline !== null;
  const hasHeight = heightSpline !== null;

  const xAt = (s) => trailX(s) + (hasCurve ? evalZoneSpline(curveSpline, s).v : 0);
  const dxAt = (s) => trailDX(s) + (hasCurve ? evalZoneSpline(curveSpline, s).dv : 0);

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
  const hasMounds = mounds.length > 0;

  // Smooth fade to 0 at zone boundaries so hills near zone.a/b never step outside the zone.
  const zoneFade = (z) => {
    const fadeW = Math.min(20, (zone.b - zone.a) * 0.15);
    if (fadeW <= 0) return 0;
    return smoothstep(zone.a, zone.a + fadeW, z) * (1 - smoothstep(zone.b - fadeW, zone.b, z));
  };

  /** Radial smooth C1 cosine bell sum of all terrain hills/hollows at world (x, z). */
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
      // Raised cosine bell: 1 at center, 0 at r = radius, zero derivative at both ends.
      sum += m.dy * 0.5 * (1 + Math.cos(Math.PI * u));
    }
    return sum === 0 ? 0 : sum * zoneFade(z);
  };

  /** Trail height at parameter `s` including trail height spline and any terrain mound reaching the tread. */
  const heightAt = (s) => {
    const base = trailHeight(s);
    const dy = hasHeight ? evalZoneSpline(heightSpline, s).v : 0;
    if (!hasMounds) return base + dy;
    return base + dy + moundOffsetAt(xAt(s), s);
  };

  /** Curvature (1/m) of the shaped centre line at `s`. */
  const curvatureAt = (s) => {
    const dx = dxAt(s);
    const baseDdx = (trailDX(s + 0.1) - trailDX(s - 0.1)) / 0.2;
    const curveDdx = hasCurve ? evalZoneSpline(curveSpline, s).ddv : 0;
    return Math.abs(baseDdx + curveDdx) / Math.pow(1 + dx * dx, 1.5);
  };

  /**
   * Ground elevation at world (x, z) including curve shift, trail height offset, and terrain mounds.
   * Identical to groundHeight(x, z) when curve, height, and terrain are empty.
   */
  const groundAt = (x, z, out) => {
    if (!hasCurve && !hasHeight && !hasMounds) {
      return groundHeight(x, z, out);
    }
    const cOff = hasCurve ? evalZoneSpline(curveSpline, z).v : 0;
    const hOff = hasHeight ? evalZoneSpline(heightSpline, z).v : 0;
    const lat = x - (trailX(z) + cOff);
    const absLat = Math.abs(lat);

    // Shift underlying trail bench laterally with the curve near the tread, blending smoothly into natural hillside.
    let y;
    if (cOff !== 0) {
      const shiftFade = 1 - smoothstep(10, 26, absLat);
      y = groundHeight(x - cOff * shiftFade, z, out);
    } else {
      y = groundHeight(x, z, out);
    }

    // Apply trail height spline broadly across the tread & shoulders, fading smoothly into surrounding hillside.
    if (hOff !== 0) {
      const hFade = 1 - smoothstep(3, 24, absLat);
      y += hOff * hFade;
    }

    // Apply local terrain hills/hollows anywhere on the terrain strip.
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
    curveSpline,
    heightSpline,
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
