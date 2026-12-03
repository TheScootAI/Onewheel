// PURE (no DOM, no three.js): where can a thing be put, asked of the GAME, not of a copy of its rules.
// The owner (2026-12-03), after placing a beam outside the zone and seeing it dropped on the ride: "why can I
// not place this item. I seem to have a hard time placing any item. If there is an issue like this, I should
// not be able to do a test run, it is annoying to have to go in and then find out it is not there."
//
// placementCheck() lays the document with the candidate added (land.js setSection, exactly what the game does
// on a ride) and reads whether the candidate is in the report's `dropped`; the section that was laid before
// is put back. One probe costs about a millisecond; placementBand() asks every metre or two of the zone.
// rideGate() is what the Test ride button asks: no game error and nothing dropped, or say exactly what is.

import { setSection, getSection, SECTION_BUILDS } from '../src/world/land.js';
import { SECTION_MARGIN, SECTION_START, SECTION_ZONE, SECTION_KINDS, DEFAULT_CURVE_SPAN, DEFAULT_HEIGHT_SPAN } from '../src/world/sections.js';

export const PROBE_ID = '__probe__';
export const SCULPT_LISTS = ['curve', 'height', 'terrain'];
/** The help line shown the first time a placement is refused. */
export const MARGIN_HELP = `A section's things must stay ${SECTION_MARGIN} m of trail inside each end of its zone (the game eases the section in and out there, so nothing of it may stand in that strip). Green on the trail is where the selected tool can go; red says why not.`;

const clone = (o) => JSON.parse(JSON.stringify(o));

/**
 * The document with `item` added as PROBE_ID (and `exclude`, an id being moved, taken out).
 * item: a feature { kind, s, ...params } (kind one of SECTION_KINDS), or a sculpt point { list: 'curve' | 'height' | 'terrain', s, ... }.
 */
export function probeDoc(doc, item, exclude = null) {
  const d = clone(doc);
  d.features = (d.features ?? []).filter((f) => f.id !== exclude);
  for (const k of SCULPT_LISTS) if (Array.isArray(d[k])) d[k] = d[k].filter((p) => p.id !== exclude);
  if (item.list) {
    const { list, ...rest } = item;
    d[list] = [...(d[list] ?? []), { ...rest, id: PROBE_ID }];
  } else {
    d.features.push({ ...item, id: PROBE_ID });
  }
  return d;
}

/** Lay `d` the way the game would and put back what was laid before: the report, or { error }. */
function lay(d) {
  const before = getSection();
  try {
    return setSection(d);
  } catch (e) {
    return { error: e.message };
  } finally {
    try {
      setSection(before ? before.doc : null);
    } catch {
      setSection(null);
    }
  }
}

/**
 * Would the game lay `item` in `doc`? { ok, reason } (reason: why it would be left out, in the game's own words,
 * or why it is outside the zone). `exclude`: the id of the thing being moved (it is not counted against itself).
 */
export function placementCheck(doc, item, exclude = null) {
  const { a, b } = doc.zone;
  if (!(item.s > a && item.s < b)) return { ok: false, reason: `outside the zone (${a} to ${b}): move it inside, or extend the zone`, rule: 'outside-zone' };
  if (!item.list && !SECTION_KINDS[item.kind]) return { ok: false, reason: `"${item.kind}" is not a kind`, rule: 'kind' };
  const r = lay(probeDoc(doc, item, exclude));
  if (r.error) return { ok: false, reason: r.error, rule: 'invalid' };
  const dr = r.dropped.find((q) => q.id === PROBE_ID);
  if (!dr) return { ok: true, reason: null, rule: null };
  const margin = /zone's end/.test(dr.reason);
  return { ok: false, reason: `the game would leave it out: ${dr.reason}`, rule: margin ? 'margin' : 'dropped' };
}

/**
 * Where across the zone `item` (its s ignored) would be laid: runs [{ s0, s1, ok, reason }] in order, from asking
 * placementCheck every `step` m (default: 1 m, coarser on a long zone so that it stays under about 400 probes).
 */
export function placementBand(doc, item, exclude = null, step = 0) {
  const { a, b } = doc.zone;
  const st = step > 0 ? step : Math.max(1, Math.ceil((b - a) / 400));
  const runs = [];
  for (let s = a + st / 2; s < b; s += st) {
    const c = placementCheck(doc, { ...item, s }, exclude);
    const last = runs[runs.length - 1];
    if (last && last.ok === c.ok && last.reason === c.reason) last.s1 = s + st / 2;
    else runs.push({ s0: s - st / 2, s1: s + st / 2, ok: c.ok, reason: c.reason });
  }
  return runs;
}

/** The nearest s to `s` inside a band's ok runs (null if there is none). */
export function nearestOk(runs, s) {
  let best = null;
  for (const r of runs) {
    if (!r.ok) continue;
    const q = Math.min(r.s1 - 0.25, Math.max(r.s0 + 0.25, s));
    if (best === null || Math.abs(q - s) < Math.abs(best - s)) best = q;
  }
  return best;
}

/** How far a feature reaches back (lo) and on (hi) from its s, in metres of trail parameter: what the zone must hold, with SECTION_MARGIN each side. */
export function featureReach(f) {
  const B = SECTION_BUILDS;
  switch (f.kind) {
    case 'kicker':
      return [0, B.kicker.length];
    case 'drop':
      return [B.drop.climb + B.drop.level, 1];
    case 'berm': {
      const L = f.length ?? 28;
      return [L / 2 + 1, L / 2 + 1];
    }
    case 'seesaw':
    case 'beam':
    case 'log':
      return [B[f.kind].L / 2 + 2, B[f.kind].L / 2 + 2];
    case 'ruts': {
      const L = f.length ?? 25;
      return [L / 2 + 3, L / 2 + 3];
    }
    case 'boulder':
      return [(f.size ?? 0.7) + 1, (f.size ?? 0.7) + 1];
    case 'tree':
      return [3, 3];
    default:
      return [1, 1];
  }
}

/**
 * The smallest zone that holds `item` (a feature or a sculpt point) with the game's margin, grown from `zone`
 * (never before SECTION_START, never longer than SECTION_ZONE's longest): { a, b }, or null if it cannot.
 */
export function zoneToInclude(zone, item) {
  let lo;
  let hi;
  if (item.list === 'curve' || item.list === 'height') {
    const span = item.span > 0 ? item.span : item.list === 'curve' ? DEFAULT_CURVE_SPAN : DEFAULT_HEIGHT_SPAN;
    lo = span;
    hi = span;
  } else if (item.list === 'terrain') lo = hi = item.radius ?? 10;
  else [lo, hi] = featureReach(item);
  const a = Math.min(zone.a, Math.floor(item.s - lo - SECTION_MARGIN - 1));
  const b = Math.max(zone.b, Math.ceil(item.s + hi + SECTION_MARGIN + 1));
  if (a < SECTION_START || b - a > SECTION_ZONE[1]) return null;
  return { a, b };
}

/** "move it to 3800..3850 (or 3870..3880)": the ok runs of a band, nearest to `s` first; a plain note when there are none. */
export function bandHint(runs, s) {
  const dist = (r) => (s >= r.s0 && s <= r.s1 ? 0 : Math.min(Math.abs(r.s0 - s), Math.abs(r.s1 - s)));
  const ok = runs.filter((r) => r.ok && r.s1 - r.s0 >= 1).sort((p, q) => dist(p) - dist(q));
  if (!ok.length) return 'nowhere in this zone takes it: move the zone (Section & Zone) or delete it';
  const fmt = (r) => `${Math.ceil(r.s0)}..${Math.floor(r.s1)}`;
  return `move it to ${fmt(ok[0])}${ok.length > 1 ? ` (or ${ok.slice(1, 3).map(fmt).join(', ')})` : ''}`;
}

/** The item a document holds under `id`, as placementCheck takes it (a feature, or { list, ...point }), or null. */
export function itemOf(doc, id) {
  const f = (doc.features ?? []).find((q) => q.id === id);
  if (f) {
    const { id: _i, ...rest } = f;
    return rest;
  }
  for (const list of SCULPT_LISTS) {
    const p = (doc[list] ?? []).find((q) => q.id === id);
    if (p) {
      const { id: _i, ...rest } = p;
      return { list, ...rest };
    }
  }
  return null;
}

/**
 * May the section be ridden as it stands? What the Test ride button asks. { ok, errors: [issue], dropped: [{ id, kind, s, reason }],
 * message } where `issues` is validate.js's list (its errors: the game's verdict errors and the editor's own) and `verdict` sectionRidable's.
 * ok only with no error and nothing the game would leave out.
 */
export function rideGate(verdict, issues = []) {
  const errors = issues.filter((i) => i.severity === 'error');
  if (verdict && !verdict.ok && !errors.some((i) => i.source === 'game')) for (const r of verdict.reasons ?? []) if (r.severity === 'error') errors.push({ ...r, featureId: r.id ?? null, source: 'game' });
  const dropped = verdict && verdict.report ? verdict.report.dropped : [];
  const parts = [];
  if (dropped.length) parts.push(`${dropped.length} item${dropped.length === 1 ? '' : 's'} would be left out: ${dropped.map((d) => `${d.id} (${d.kind}) ${d.reason}`).join('; ')}; fix or delete ${dropped.length === 1 ? 'it' : 'them'}`);
  const other = errors.filter((e) => e.rule !== 'dropped');
  if (other.length) parts.push(`${other.length} error${other.length === 1 ? '' : 's'}: ${other.map((e) => e.message).join('; ')}`);
  const ok = !dropped.length && !other.length && !(verdict && !verdict.ok);
  return { ok, errors: other, dropped, message: ok ? 'Ready to ride: everything will be laid.' : parts.join('. ') || 'The game says it cannot be ridden.' };
}
