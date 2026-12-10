#!/usr/bin/env node
// Where are the long straights? Lists every stretch of the trail where no bend is tighter than a
// radius (default 30 m, measured on the centre line every 2 m of z) for at least a length of trail
// (default 300 m), with what lies in it: the place it belongs to, how much of it is held level for
// that place, its humps (tread bumps over the land's lie), rocks and roots, kickers, drops, signs,
// berms and how far it rises and falls.
//   node tools/straights.mjs [--from Z0] [--to Z1] [--radius R] [--min M] [--json]
//   node tools/straights.mjs --legs [--from Z0] [--to Z1] [--json]   (each mountain's legs, hairpin apex to apex)
// The owner: "there are a few long stretches that are straight and kinda boring". Measured
// 2026-12-10: the ordinary wander is never straight (its 6 m and 1.6 m wiggles turn it about 270
// degrees in every 300 m), so every long straight is a stretch where a zone irons those wiggles
// out: a great lake's ride round the shore, a long bridge, a grand hill. docs/features/straights.md.
// The owner then: "one of those long boring sections is the ones around 1170M mark.  Those long straights down the
// hill.": a mountain's legs (130 to 300 m of trail between hairpins, no bend under a few hundred metres in the
// middle; too short for the 300 m measure). --legs lists them: docs/features/mountains.md, "Legs".
import * as L from '../src/world/land.js';

const argv = process.argv.slice(2);
const opt = (k, d) => (argv.includes(k) ? +argv[argv.indexOf(k) + 1] : d);
const z0 = opt('--from', 0);
const z1 = opt('--to', 31200);

/** The straights in [a, b): [{ a, b, length, radius (the tightest, m) }]. */
export function findStraights(a = 0, b = 31200, R = 30, min = 300) {
  const out = [];
  let start = null;
  let tight = Infinity;
  for (let z = a; z <= b; z += 2) {
    const k = L.baseTrailCurvature(z);
    if (k < 1 / R && z < b) {
      if (start === null) {
        start = z;
        tight = Infinity;
      }
      tight = Math.min(tight, 1 / Math.max(k, 1e-9));
    } else if (start !== null) {
      const length = L.baseTrailLength(start, z);
      if (length >= min) out.push({ a: start, b: z, length, radius: tight });
      start = null;
    }
  }
  return out;
}

/** What lies in a straight. */
export function survey(st) {
  const { a, b } = st;
  const place = L.trailPlaces(a - 300, b + 300).find((p) => p.s0 > a - 60 && p.s0 < b + 60);
  let held = 0;
  let lo = Infinity;
  let hi = -Infinity;
  let rise = 0;
  let fall = 0;
  let prevH = L.baseTrailHeight(a);
  let grade = 0;
  const H = [];
  for (let s = a - 15; s <= b + 15; s += 1) H.push(L.baseTrailHeight(s));
  for (let s = a; s <= b; s += 1) {
    if (!L.treadFree(s)) held++;
    const h = L.baseTrailHeight(s);
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
    if (h > prevH) rise += h - prevH;
    else fall += prevH - h;
    const dx = L.baseTrailDX(s);
    grade = Math.max(grade, Math.abs(h - prevH) / Math.sqrt(1 + dx * dx));
    prevH = h;
  }
  // a hump: the tread's highest within 6 m either way, standing 0.12 m or more over its lowest within 15 m on both sides
  let humps = 0;
  for (let i = 15; i < H.length - 15; i++) {
    const near = H.slice(i - 6, i + 7);
    if (H[i] < Math.max(...near) || H[i] === H[i - 1]) continue;
    if (H[i] - Math.min(...H.slice(i - 15, i)) >= 0.12 && H[i] - Math.min(...H.slice(i + 1, i + 16)) >= 0.12) humps++;
  }
  const obs = L.baseTrailObstacles(a, b);
  const cnt = (f, ...args) => {
    try {
      return f(a, b, ...args).length;
    } catch {
      return 0;
    }
  };
  return {
    place: place ? `${place.type} ${Math.round(place.s0)}` : 'ordinary',
    held: Math.round(held),
    rise: +rise.toFixed(1),
    fall: +fall.toFixed(1),
    span: +(hi - lo).toFixed(1),
    grade: +(grade * 100).toFixed(0),
    humps,
    rocks: obs.filter((o) => o.type === 'rock').length,
    roots: obs.filter((o) => o.type === 'root').length,
    drops: cnt(L.baseTrailDrops),
    signs: cnt(L.trailSigns),
    berms: cnt(L.baseTrailBerms),
  };
}


/** A mountain's hairpins (z of each apex, where the leg turns back: dx/dz changes sign) within 195 m of s0. */
export function hairpins(m) {
  const out = [];
  let prev = L.trailDX(m.s0 - 195);
  for (let z = m.s0 - 195 + 0.25; z <= m.s0 + 195; z += 0.25) {
    const d = L.trailDX(z);
    if (Math.sign(d) !== Math.sign(prev) && d !== 0) out.push(z - 0.25 * (d / (d - prev)));
    prev = d;
  }
  return out;
}

/** Every mountain leg in [a, b) (hairpin apex to apex) with what is on it. Runs on any tree (no new exports needed). */
export function surveyLegs(a = 0, b = 31200) {
  const rows = [];
  const lift = L.mountainLegLift || (() => 0);
  const legs = L.trailMountainLegs ? L.trailMountainLegs(a - 300, b + 300) : [];
  for (const m of L.trailPlaces(a - 300, b + 300).filter((p) => p.type === 'mountain' && p.s0 >= a && p.s0 < b)) {
    const pins = hairpins(m);
    for (let j = 0; j + 1 < pins.length; j++) {
      const za = pins[j];
      const zb = pins[j + 1];
      let straight = 0; // the longest run with no bend under 30 m radius, m of trail
      let run = 0;
      let lo = 90;
      let hi = 0;
      let mid = Infinity; // the tightest bend 25 m of trail or more from either apex
      const ua = (z) => L.trailLength(za, z);
      const len = L.trailLength(za, zb);
      for (let z = za; z < zb; z += 0.25) {
        const k = L.trailCurvature(z);
        const u = ua(z);
        if (k < 1 / 30) run += L.trailLength(z, z + 0.25);
        else run = 0;
        straight = Math.max(straight, run);
        if (u > 25 && len - u > 25) {
          mid = Math.min(mid, 1 / k);
          const h = (Math.atan(Math.abs(L.trailDX(z))) * 180) / Math.PI;
          lo = Math.min(lo, h);
          hi = Math.max(hi, h);
        }
      }
      let grade = 0;
      let design = 0;
      let humps = 0;
      let last = 0;
      let rising = false;
      for (let s = za; s < zb; ) {
        const s2 = L.trailAhead(s, 1);
        const l = L.trailLength(s, s2);
        grade = Math.max(grade, Math.abs(L.trailHeight(s2) - L.trailHeight(s)) / l);
        design = Math.max(design, Math.abs(L.trailHeight(s2) - lift(s2) - L.trailHeight(s) + lift(s)) / l);
        const h = lift(s2);
        if (h > last + 1e-4) rising = true;
        else if (rising && h < last - 1e-4) {
          if (last > 0.1) humps++;
          rising = false;
        }
        last = h;
        s = s2;
      }
      const obs = L.trailObstacles(za, zb);
      const leg = legs.find((l) => l.k === m.k && Math.abs(l.za - za) < 1);
      rows.push({
        k: m.k,
        s0: m.s0,
        za: +za.toFixed(0),
        zb: +zb.toFixed(0),
        length: +len.toFixed(0),
        straight: +straight.toFixed(0),
        radius: +mid.toFixed(0),
        heading: `${lo.toFixed(0)}-${hi.toFixed(0)}`,
        way: L.trailHeight(zb) > L.trailHeight(za) ? 'up' : 'down',
        grade: +(grade * 100).toFixed(1),
        design: +(design * 100).toFixed(1),
        span: leg ? +leg.length.toFixed(0) : 0,
        humps,
        rocks: obs.filter((o) => o.type === 'rock').length,
        roots: obs.filter((o) => o.type === 'root').length,
        signs: L.trailSigns(za, zb).length,
        berms: L.trailBerms(za, zb).length,
      });
    }
  }
  return rows;
}

if (import.meta.url === `file://${process.argv[1]}` && argv.includes('--legs')) {
  const rows = surveyLegs(z0, z1);
  if (argv.includes('--json')) console.log(JSON.stringify(rows));
  else {
    console.log(`mountain legs (hairpin apex to apex), z ${z0} to ${z1}: ${rows.length}`);
    console.log('  mountain  leg z      trail  longest straight  tightest  heading   way   steepest (face)  span  swells rocks roots signs berms');
    for (const r of rows) {
      console.log(
        `  ${String(r.s0).padStart(7)}  ${String(r.za).padStart(6)}-${String(r.zb).padEnd(6)} ${String(r.length).padStart(4)} m  ${String(r.straight).padStart(6)} m        ${String(r.radius).padStart(5)} m   ${r.heading.padEnd(7)}  ${r.way.padEnd(4)}  ${String(r.grade).padStart(5)}% (${String(r.design).padStart(4)}%)   ${String(r.span).padStart(4)}  ${String(r.humps).padStart(5)} ${String(r.rocks).padStart(5)} ${String(r.roots).padStart(5)} ${String(r.signs).padStart(5)} ${String(r.berms).padStart(5)}`,
      );
    }
    console.log('longest straight: m of trail with no bend under 30 m radius; tightest, heading: 25 m of trail and more from either apex (degrees off the z axis); span: m of trail with weave, swells, rocks and roots (0: none)');
  }
  process.exit(0);
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const R = opt('--radius', 30);
  const min = opt('--min', 300);
  const list = findStraights(z0, z1, R, min);
  const rows = list.map((st) => ({ a: st.a, b: st.b, length: Math.round(st.length), radius: Math.round(st.radius), ...survey(st) }));
  if (argv.includes('--json')) {
    console.log(JSON.stringify(rows));
    process.exit(0);
  }
  const trail = L.baseTrailLength(z0, z1);
  console.log(`straights (no bend tighter than ${R} m for ${min} m of trail or more), z ${z0} to ${z1} (${(trail / 1000).toFixed(1)} km of trail): ${rows.length}, ${(rows.reduce((t, r) => t + r.length, 0) / 1000).toFixed(2)} km`);
  const also = findStraights(z0, z1, 50, min);
  console.log(`(with ${50} m instead: ${also.length}, ${also.map((s) => Math.round(s.a)).join(', ')})`);
  console.log('     z from     to  trail  tightest  place               held  humps rocks roots drops signs berms  rise/fall  span  steepest');
  for (const r of rows) {
    console.log(
      `  ${String(r.a).padStart(7)} ${String(r.b).padStart(6)} ${String(r.length).padStart(5)} m ${String(r.radius).padStart(5)} m   ${r.place.padEnd(19)} ${String(r.held).padStart(4)}  ${String(r.humps).padStart(4)} ${String(r.rocks).padStart(5)} ${String(r.roots).padStart(5)} ${String(r.drops).padStart(5)} ${String(r.signs).padStart(5)} ${String(r.berms).padStart(5)}  ${String(r.rise).padStart(4)}/${String(r.fall).padEnd(5)} ${String(r.span).padStart(5)} m ${String(r.grade).padStart(4)}%`,
    );
  }
  console.log('held: m of z where the tread is held for a place or zone (no rollers, rocks, roots: treadFree false)');
}
