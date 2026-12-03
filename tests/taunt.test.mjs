// The taunt (docs/features/taunt.md). The owner: "And I want a way to taunt the friends. L1 on the controller should give
// them a verbal taunt and then they will ride more aggressively and it will feel more like a race. Press it again to
// verbally move back to a friendly pattern." Headless: the toggle (buddy.js Taunt), how friends ride in race mode
// (buddy.js), and what is said (chatter.js) with a bank without the lines (a toggle is silent) and with them (and the shipped voices.json has them).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Buddy, NOSE_MARGIN, RACE_AWAY, RACE_LOST, RIDER_SPACE, Taunt, TAUNT_DEBOUNCE, V_RACE } from '../src/rider/buddy.js';
import { Chatter, TAUNT_EVENTS } from '../src/chatter.js';
import { nearestTrail, onDeck, trailAhead } from '../src/world/land.js';
import { crew } from './pileup-crew.mjs';
import { TAUNT_LINES } from '../tools/voices.mjs';

const MPH = 1 / 2.23694;

test('the toggle: friendly by default, flips per press, nothing Solo, debounced, reset to friendly', () => {
  const t = new Taunt();
  assert.equal(t.mode, 'friendly');
  assert.equal(t.press(1, 0), null, 'Solo: nothing');
  assert.equal(t.mode, 'friendly');
  assert.equal(t.press(1, 2), 'race');
  assert.equal(t.press(1 + TAUNT_DEBOUNCE / 2, 2), null, 'a bounce is not a second press');
  assert.equal(t.mode, 'race');
  assert.equal(t.press(1 + TAUNT_DEBOUNCE + 0.01, 1), 'friendly');
  assert.equal(t.press(3, 1), 'race');
  t.reset();
  assert.equal(t.mode, 'friendly', 'a new ride is friendly');
  const b = new Buddy(0);
  assert.equal(b.mode, 'friendly');
  assert.equal(b.race, 0);
});

/** Autopilot player at `mph`, two friends with their planned falls, from `start` for `secs`; `mode(t)` sets the mode. */
function ride({ start, mph, secs, mode = () => 'friendly', from = 10 }) {
  const w = crew({ start, falls: true, speed: mph * MPH });
  const m = { n: 0, ahead: 0, abs: 0, gap: 0, over: -Infinity, vmax: 0, trace: [] };
  w.run(secs, (t) => {
    for (const b of w.buddies) b.mode = mode(t);
    if (t < from) return;
    for (const b of w.buddies) {
      m.trace.push(b.sim.x, b.sim.z, b.sim.v);
      if (b.state === 'down') continue;
      m.n++;
      if (b.gap >= 0) m.ahead++;
      m.abs += Math.abs(b.gap);
      m.gap += b.gap;
      if (b.sim.grounded) m.over = Math.max(m.over, Math.abs(b.sim.v) - b.sim.noseV);
      m.vmax = Math.max(m.vmax, Math.abs(b.sim.v));
    }
  });
  return { ahead: m.ahead / m.n, abs: m.abs / m.n, gap: m.gap / m.n, over: m.over, vmax: m.vmax, trace: m.trace, w };
}

// --- racing, not pace-matching. The owner (2026-12-03): "They just seem to match my speed. We were going 20 together and then I
// floored it and they just stayed right in front of me at the same distance. They need some racing logic if we can."
/** The player holds 20 mph for 20 s, then `then` mph; the friends in `mode`. Samples at 4, 20 and 44 s. */
function floorIt(mode, then, start = 420) {
  const w = crew({ start, falls: false, speed: (t) => (t < 20 ? 20 : then) * MPH });
  for (const b of w.buddies) b.mode = mode;
  const at = {};
  const pos = [];
  let falls = 0;
  for (const b of w.buddies) b.sim.onCrash = ((prev) => (c, v) => (falls++, prev(c, v)))(b.sim.onCrash);
  for (const T of [4, 20, 44]) {
    w.run(T - w.time);
    at[T] = { pv: w.player.v / MPH, gap: w.buddies.map((b) => b.gap), v: w.buddies.map((b) => b.sim.v / MPH) };
    pos.push(w.buddies.map((b) => [b.sim.x, b.sim.z, b.sim.v]));
  }
  return { at, pos, falls, w };
}

test('the report: 20 mph together, then floored. Friendly holds its few metres; a racing friend rides off at its own speed', () => {
  // (floored: 25 mph, Redwood's cap and under the friends' V_MAX, so a friend who only matched it could stay in front)
  const f = floorIt('friendly', 25);
  const r = floorIt('race', 25);
  assert.ok(f.at[20].pv > 18 && f.at[20].pv < 21 && f.at[44].pv > f.at[20].pv + 2, `the player: ${f.at[20].pv.toFixed(1)} then ${f.at[44].pv.toFixed(1)} mph`);
  // friendly, as it was: a few metres in front at 20 and still a few metres in front flat out (the pace-matching reported)
  for (const T of [20, 44]) for (const g of f.at[T].gap) assert.ok(g > 1.5 && g < 9, `friendly at ${T} s: ${g.toFixed(1)} m in front`);
  // racing: nothing like that. Well over the player's speed while they hold 20, and gone up the trail
  for (const g of r.at[20].gap) assert.ok(g > 45, `racing, 20 s at 20 mph: ${g.toFixed(0)} m in front (friendly ${f.at[20].gap.map((x) => x.toFixed(1))})`);
  for (const g of r.at[4].gap) assert.ok(g > 15, `off at once: ${g.toFixed(0)} m in front after 4 s`);
  // ... and with the player floored (25 mph, under the friends' V_MAX) the gap still grows: they are not caught, nor wait
  for (let i = 0; i < 2; i++) assert.ok(r.at[44].gap[i] > r.at[20].gap[i] + 5, `floored from 20 s: ${r.at[20].gap[i].toFixed(0)} m then ${r.at[44].gap[i].toFixed(0)} m at 44 s`);
  for (const v of r.at[4].v) assert.ok(v > 26, `at ${v.toFixed(1)} mph while the player does ${r.at[4].pv.toFixed(1)}`);
  assert.equal(r.falls + f.falls, 0);
});

test('a racing friend in front rides its own ride: the same to the last bit whether the player holds 20 or floors it', () => {
  // (no player's speed in its target, buddy.js "race mode": the friends are out of RACE_NEAR and under RACE_AWAY from 4 s on)
  const held = floorIt('race', 20);
  const floored = floorIt('race', 25);
  assert.ok(floored.at[44].pv > held.at[44].pv + 2, 'the two players do ride differently');
  assert.deepEqual(floored.pos, held.pos, 'and the friends exactly the same');
  // so the gap is the player's doing: flooring it claws back what holding 20 gives away
  for (let i = 0; i < 2; i++) assert.ok(floored.at[44].gap[i] < held.at[44].gap[i] - 25, `gap ${floored.at[44].gap[i].toFixed(0)} m floored, ${held.at[44].gap[i].toFixed(0)} m holding 20`);
  // friendly is the opposite: the friends' ride follows the player's
  assert.notDeepEqual(floorIt('friendly', 20).pos[2], floorIt('friendly', 25).pos[2]);
});

test('racing friends behind a player at 25 mph gain on them, come by and pull away (27 to 29 mph against 25)', () => {
  // (open trail. From z 420 they meet the flow section (z 522 to 774) as they close: its 1.4 m walls leave no room to pass
  // beside the tread (roomToPass), so they ride behind through it and one is only just by at 48 s)
  for (const start of [3000, 17000]) {
    const w = crew({ start, falls: false, speed: 25 * MPH });
    for (const b of w.buddies) {
      b.mode = 'race';
      b.sim.reset(trailAhead(start, -30 - 4 * b.index));
    }
    let falls = 0;
    for (const b of w.buddies) b.sim.onCrash = ((prev) => (c, v) => (falls++, prev(c, v)))(b.sim.onCrash);
    let apart = Infinity;
    const gaps = [];
    let last = 0;
    w.run(48, (t) => {
      for (const b of w.buddies) apart = Math.min(apart, Math.hypot(b.sim.x - w.player.x, b.sim.z - w.player.z));
      if (t >= last + 8) {
        last += 8;
        gaps.push(w.buddies.map((b) => b.gap));
      }
    });
    const txt = `from z ${start}: ` + gaps.map((g) => g.map((x) => x.toFixed(0)).join('/')).join(' ');
    for (let i = 0; i < 2; i++) {
      assert.ok(gaps[0][i] > -30 - 4 * i + 5, `gaining (${txt})`);
      assert.ok(gaps[gaps.length - 1][i] > 20, `in front and pulling away by 48 s (${txt})`);
    }
    assert.ok(apart > RIDER_SPACE - 0.25, `never through the player on the way by (${apart.toFixed(2)} m at the nearest)`);
    assert.equal(falls + w.falls.player + w.hits.length, 0, 'nobody down');
  }
});

test('racing friends never wait and are never handed the front: far ahead they sit up out of sight, left far behind they stay behind', () => {
  // a player who stands still: the friends ride off, sit up between RACE_AWAY's two distances, and are never put back in front
  const w = crew({ start: 420, falls: false, speed: 0 });
  for (const b of w.buddies) b.mode = 'race';
  let back = 0;
  const prev = [0, 0];
  let far = 0;
  w.run(75, () => {
    w.buddies.forEach((b, i) => {
      back = Math.max(back, prev[i] - b.gap);
      prev[i] = b.gap;
      far = Math.max(far, b.gap);
    });
  });
  assert.ok(far > RACE_AWAY[0] && far < RACE_AWAY[1] + 5, `rode ${far.toFixed(0)} m off`);
  assert.ok(back < 1, `and was never brought back (${back.toFixed(1)} m at the most in a step)`);
  assert.ok(w.buddies.every((b) => b.state !== 'wait'), 'not pulled over waiting');
  // left further behind than the world keeps a friend: put RACE_LOST back, still chasing (friendly: put in front)
  for (const mode of ['race', 'friendly']) {
    const c = crew({ start: 3000, falls: false, speed: 20 * MPH });
    for (const b of c.buddies) {
      b.mode = mode;
      b.sim.reset(trailAhead(3000, -480));
    }
    c.run(0.5);
    for (const b of c.buddies) {
      if (mode === 'race') assert.ok(b.gap < -RACE_LOST + 15 && b.gap > -RACE_LOST - 15, `racing: ${b.gap.toFixed(0)} m, behind`);
      else assert.ok(b.gap > 0, `friendly: ${b.gap.toFixed(0)} m, in front as ever`);
    }
  }
});

test('flat out on their own, racing friends stay on the tread: bridges in a bend, a brush run, a pump track, nobody down', () => {
  // (they used to ride at the player's speed. Flat out, physics.js bendSpeed alone let them run wide off a bridge's side and into
  // a brush run's bushes: buddy.js raceBend, spanHold)
  for (const [start, secs] of [[12400, 14], [3040, 14], [6220, 14], [21500, 40], [24900, 20]]) {
    const w = crew({ start, falls: false, speed: 12 * MPH });
    for (const b of w.buddies) b.mode = 'race';
    let deck = 0;
    let over = -Infinity;
    const nt = {};
    w.run(secs, () => {
      for (const b of w.buddies) {
        if (onDeck(b.sim.x, b.sim.z)) deck = Math.max(deck, Math.abs(nearestTrail(b.sim.x, b.sim.z, nt).d));
        if (b.sim.grounded) over = Math.max(over, Math.abs(b.sim.v) - (b.sim.noseV - NOSE_MARGIN));
      }
    });
    assert.equal(w.falls.friends, 0, `from z ${start}: no friend falls`);
    assert.ok(deck < 1, `from z ${start}: ${deck.toFixed(2)} m off the middle of a bridge at the most (its edge is at 1.25)`);
    assert.ok(over <= 0.05, `from z ${start}: under the nosedive speed by NOSE_MARGIN`);
    assert.ok(w.buddies.every((b) => b.gap > 30), `from z ${start}: and they left a 12 mph player (${w.buddies.map((b) => b.gap.toFixed(0))} m)`);
  }
});

// Friendly is not touched by any of it: these rides (autopilot player, two friends, planned falls on, the mode never toggled)
// were hashed at the commit BEFORE racing changed (575933e) and must stay bit for bit. A hash that moves means friendly
// (z 8200 re-pinned 2026-12-03: it rides over the wave at s 8564, whose humps are now 4.8 m apart; the other four did not move.)
// riding changed: if that was meant, re-make the table from this loop; if not, find what leaked.
const FRIENDLY = [
  [420, 20, 60, 'c4eddffb9eb3aa04'],
  [8200, 20, 130, '69d09718d497045e'],
  [12100, 13, 60, '870002b11ce3174c'],
  [5200, 25, 45, '064400be2cfe9509'],
  [21000, 8, 45, 'f5cd6f1a8e47d002'],
];
test('friendly mode rides bit for bit as before the racing logic (five hashed rides)', () => {
  for (const [start, mph, secs, want] of FRIENDLY) {
    const w = crew({ start, falls: true, speed: mph * MPH });
    const h = createHash('sha256');
    const row = new Float64Array(8);
    w.run(secs, () => {
      w.buddies.forEach((b, i) => {
        row[i * 4] = b.sim.x;
        row[i * 4 + 1] = b.sim.z;
        row[i * 4 + 2] = b.sim.v;
        row[i * 4 + 3] = b.state.length + (b.ponder ? 100 : 0);
      });
      h.update(new Uint8Array(row.buffer));
    });
    assert.equal(h.digest('hex').slice(0, 16), want, `z ${start} at ${mph} mph for ${secs} s`);
  }
});

test('race mode: a friend left far behind surges past V_MAX but never within NOSE_MARGIN of the nosedive, up or down', () => {
  // the player holds 25 mph; each friend starts 60 m behind it, so it rides flat out to get back in front
  for (const start of [420, 5200, 21000]) {
    const w = crew({ start, falls: false, speed: 25 * MPH });
    for (const b of w.buddies) {
      b.mode = 'race';
      b.thinks = false;
      b.sim.reset(trailAhead(start, -60 - 6 * b.index));
    }
    let over = -Infinity;
    let vmax = 0;
    let falls = 0;
    for (const b of w.buddies) b.sim.onCrash = ((prev) => (c, v) => (falls++, prev(c, v)))(b.sim.onCrash);
    w.run(60, () => {
      for (const b of w.buddies) {
        if (!b.sim.grounded || b.state === 'down') continue;
        over = Math.max(over, Math.abs(b.sim.v) - (b.sim.noseV - NOSE_MARGIN));
        vmax = Math.max(vmax, Math.abs(b.sim.v));
      }
    });
    assert.ok(vmax > 12.3, `from z ${start}: it does go over 27.3 mph (max ${(vmax / MPH).toFixed(1)} mph)`);
    assert.ok(vmax <= V_RACE + 0.05, `from z ${start}: never over V_RACE (${(vmax / MPH).toFixed(1)} mph)`);
    assert.ok(over <= 0.05, `from z ${start}: always NOSE_MARGIN under the nosedive speed (by ${over.toFixed(2)} m/s over)`);
    assert.equal(falls, 0, `from z ${start}: no falls`);
  }
});

test('toggling back: they ease out of the race (no sudden stop) and ride the friendly pattern again', () => {
  // From a race at 13 mph they are a few hundred metres up the trail: friendly, that far ahead, pulls over and waits for the
  // slow poke. They ease down to it (RACE_COOL), they do not stand on the brake.
  const OFF = 40;
  const r = ride({ start: 420, mph: 13, secs: 150, mode: (t) => (t < OFF ? 'race' : 'friendly'), from: 0 });
  for (const b of r.w.buddies) assert.equal(b.race, 0, 'eased right out');
  const steps = r.trace.length / 6; // (x, z, v) per friend per step
  const DT = 150 / steps;
  const H = Math.round(0.5 / DT);
  let worst = 0;
  for (let i = Math.round(OFF / DT); i < Math.round((OFF + 8) / DT); i += H)
    for (let k = 0; k < 2; k++) worst = Math.max(worst, -(r.trace[(i + H) * 6 + k * 3 + 2] - r.trace[i * 6 + k * 3 + 2]) / (H * DT));
  assert.ok(worst < 3, `slows by at most ${worst.toFixed(2)} m/s^2 after the toggle`);
  // and friendly again: no longer off up the trail as a racing friend is from a 13 mph player
  const late = ride({ start: 420, mph: 13, secs: 150, mode: (t) => (t < OFF ? 'race' : 'friendly'), from: 100 });
  const race = ride({ start: 420, mph: 13, secs: 150, mode: () => 'race', from: 100 });
  const f = ride({ start: 420, mph: 13, secs: 150, from: 100 });
  assert.ok(late.gap < race.gap - 50, `after toggling back the mean gap (${late.gap.toFixed(1)} m) is a friendly one (${f.gap.toFixed(1)}), not the race's (${race.gap.toFixed(1)})`);
});

test('race mode pauses while the player is down or held (the ambulance) and resumes after', () => {
  const w = crew({ start: 420, falls: false, speed: 15 * MPH, getUp: 6 });
  for (const b of w.buddies) b.mode = 'race';
  w.run(8);
  assert.ok(w.buddies.every((b) => b.race === 1));
  w.player.crash('rock');
  w.run(4);
  assert.ok(w.buddies.every((b) => b.race === 0 && b.mode === 'race'), 'paused while the player is down');
  assert.ok(w.buddies.some((b) => b.state === 'return'), 'and they come back to check');
  w.run(8);
  assert.ok(w.buddies.every((b) => b.race === 1), 'racing again once the player is up');
  for (const b of w.buddies) b.raceHold = true;
  w.run(3);
  assert.ok(w.buddies.every((b) => b.race === 0), 'held: friendly');
});

test('deterministic, and nothing random but the seeded streams in a race', () => {
  const real = Math.random;
  Math.random = () => {
    throw new Error('Math.random in the sim path');
  };
  try {
    const a = ride({ start: 8200, mph: 20, secs: 40, mode: () => 'race' });
    const b = ride({ start: 8200, mph: 20, secs: 40, mode: () => 'race' });
    assert.deepEqual(a.trace, b.trace);
  } finally {
    Math.random = real;
  }
  assert.ok(!/Math\.random/.test(readFileSync(new URL('../src/rider/buddy.js', import.meta.url), 'utf8')));
});

// --- what is said
const DT = 1 / 60;
const state = (over = {}) => ({ riding: true, player: 'rootbeer', friends: ['howlau', 'gent'], dist: [6, 9], down: [false, false], ...over });
function run(ch, secs, s = state(), out = []) {
  for (let t = 0; t < secs; t += DT) {
    const line = ch.update(DT, s);
    if (line) out.push({ ...line, at: ch.now });
  }
  return out;
}
/** A bank with the taunt lines recorded (as TAUNT_LINES will be), and one ordinary chat line. */
function bank(withTaunts) {
  const b = {};
  for (const [c, ev] of Object.entries(TAUNT_LINES)) {
    b[c] = { start: [{ t: 0, d: 1, text: 'hi' }] };
    if (withTaunts) for (const [e, lines] of Object.entries(ev)) b[c][e] = lines.map((text, i) => ({ t: i, d: 1.1, text }));
  }
  return b;
}

test('unrecorded: a taunt is silent and changes nothing (no subtitle, nothing queued, nothing drawn)', () => {
  const ch = new Chatter(bank(false), 9);
  run(ch, 1);
  const before = JSON.stringify({ q: ch.queue, busy: ch.busyUntil, quiet: ch.quietFrom, hot: ch.hotUntil, cut: ch.songCut, convo: ch.convo });
  const draw = ch.rng.toString();
  let drawn = 0;
  const rng = ch.rng;
  ch.rng = () => (drawn++, rng());
  ch.event({ type: 'taunt', on: true });
  ch.event({ type: 'taunt', on: false });
  assert.equal(drawn, 0);
  assert.equal(JSON.stringify({ q: ch.queue, busy: ch.busyUntil, quiet: ch.quietFrom, hot: ch.hotUntil, cut: ch.songCut, convo: ch.convo }), before);
  assert.ok(draw);
  assert.deepEqual(run(ch, 6).filter((l) => TAUNT_EVENTS.includes(l.event)), []);
});

test('recorded: the player says the taunt, then each friend answers, one at a time', () => {
  for (const on of [true, false]) {
    const ch = new Chatter(bank(true), 4);
    run(ch, 9); // (past the start line)
    ch.event({ type: 'taunt', on });
    const said = run(ch, 8).filter((l) => TAUNT_EVENTS.includes(l.event));
    assert.deepEqual(
      said.map((l) => [l.who, l.event]),
      [['player', on ? 'tauntOn' : 'tauntOff'], [0, on ? 'tauntOnReply' : 'tauntOffReply'], [1, on ? 'tauntOnReply' : 'tauntOffReply']],
    );
    for (let i = 1; i < said.length; i++) assert.ok(said[i].at >= said[i - 1].at + said[i - 1].d, 'one speaker at a time');
    assert.ok(said.every((l) => l.text), 'with subtitles');
    assert.ok(TAUNT_LINES.rootbeer[on ? 'tauntOn' : 'tauntOff'].includes(said[0].text));
  }
  // Solo (main.js raises nothing then; even if it did): only the player's line
  const ch = new Chatter(bank(true), 4);
  const solo = state({ friends: [], dist: [], down: [] });
  run(ch, 1, solo);
  ch.event({ type: 'taunt', on: true });
  assert.deepEqual(run(ch, 6, solo).map((l) => l.event).filter((e) => TAUNT_EVENTS.includes(e)), ['tauntOn']);
});

test('the taunt lines: every rider, every event, at least three short variants', () => {
  for (const c of ['rootbeer', 'howlau', 'gent', 'michelle', 'bolt', 'ranger', 'pixie', 'trooper', 'mannequin']) {
    for (const e of TAUNT_EVENTS) {
      const list = TAUNT_LINES[c] && TAUNT_LINES[c][e];
      assert.ok(Array.isArray(list) && list.length >= 3, `${c} ${e}`);
      for (const l of list) assert.ok(l.split(' ').length <= 10 && !/you two/i.test(l), `${c} ${e}: "${l}"`);
    }
  }
});

test('the shipped voices.json has every taunt line of every rider, in recording order, inside its sprite', () => {
  const idx = JSON.parse(readFileSync(new URL('../public/assets/voices/voices.json', import.meta.url), 'utf8'));
  for (const c of Object.keys(TAUNT_LINES)) {
    for (const e of TAUNT_EVENTS) {
      const got = (idx[c].lines[e] || []).map((l) => l.text);
      assert.deepEqual(got, TAUNT_LINES[c][e], `${c} ${e}`);
      for (const l of idx[c].lines[e]) assert.ok(l.d > 0.5 && l.d < 4.5 && l.t >= 0, `${c} ${e} duration ${l.d}`);
    }
  }
});
