// Pile-ups (src/pileup.js, docs/features/pileups.md): ride into anyone who is down and you go down too, anyone into
// anyone. Headless: the player on autopilot and the friends (buddy.js) as main.js steps them (tests/pileup-crew.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOARD_HALF, BODY_R, BUMP_GAP, BUMP_GIVE, BUMP_REARM, BUMP_TAKE, CLEAR_H, CRASH_V, KNOCK_V, MATE_CRASH_V, PILE_V, PileUp, RIDER_R, TOUCH_GAP, UP_GRACE, segDist } from '../src/pileup.js';
import { FALL_CLEAR, FALL_CLEAR_MIN, FALL_DEFER, RIDER_SPACE, V_PAST, separate } from '../src/rider/buddy.js';
import { trailAhead, trailX, trailHeading } from '../src/world/land.js';
import { Ambulance } from '../src/ambulance.js';
import { CAUSE_FACTOR, FALL_NAME, Health, damageFor } from '../src/health.js';
import { Chatter, EVENTS, NONVERBAL, PILEUP_EVENTS, PILEUP_LINES, pileupLines } from '../src/chatter.js';
import { readFileSync } from 'node:fs';
import { crew } from './pileup-crew.mjs';

const MPH = 2.23694;

/** Put friend i down, still, on the centre line at trail parameter s (it stays down `hold` s). */
function down(w, i, s, hold = 20) {
  const b = w.buddies[i];
  b.sim.reset(s);
  b.sim.crash('rock', 0);
  b.down = hold;
  return b;
}

test('the player rides into a friend lying on the trail at speed: down too, cause pileup, into that friend', () => {
  const w = crew({ friends: 2, speed: 8, getUp: null });
  w.run(4);
  const s0 = w.player.z;
  down(w, 0, trailAhead(s0, 30));
  w.buddies[1].sim.reset(trailAhead(s0, 80)); // (the other one well out of the way)
  w.run(8, () => !w.player.crashed);
  assert.equal(w.player.crashCause, 'pileup');
  assert.equal(w.player.pileInto, 0);
  assert.equal(w.hits[0].who, 'player');
  assert.ok(w.hits[0].closing >= PILE_V);
});

test('slowly into a friend who is down is a nudge: nothing happens', () => {
  const w = crew({ friends: 1, speed: 2.5, getUp: null });
  w.run(3);
  down(w, 0, trailAhead(w.player.z, 10));
  w.run(10);
  assert.equal(w.player.crashed, false);
  assert.equal(w.hits.length, 0);
});

test('a friend following close behind the player when they fall cannot stop: down on top of them', () => {
  const w = crew({ friends: 1, speed: 9, getUp: null });
  w.run(3);
  const b = w.buddies[0];
  // right behind the player, on their line, at their speed
  b.sim.reset(trailAhead(w.player.z, -3.5));
  b.sim.yaw = w.player.yaw;
  b.sim.moveYaw = w.player.moveYaw;
  b.sim.v = w.player.v;
  b.side = 0;
  w.player.crash('rock');
  w.run(4);
  assert.equal(b.sim.crashed, true, 'the friend went down');
  assert.equal(b.sim.crashCause, 'pileup');
  assert.equal(b.sim.pileInto, 'player');
});

test('friends coming back to a fallen player stop short of them: never a pile-up', () => {
  for (const speed of [6, 9]) {
    const w = crew({ friends: 2, speed, getUp: null });
    w.run(10);
    w.player.crash('rock');
    w.run(12);
    for (const b of w.buddies) assert.equal(b.sim.crashed, false, `${speed} m/s: a friend fell (${b.sim.crashCause})`);
    assert.equal(w.hits.length, 0);
  }
  // ... and one coming up from well behind (40 m back, chasing at speed), on the player's own line
  const w = crew({ friends: 1, speed: 7, getUp: null });
  w.run(5);
  const b = w.buddies[0];
  b.side = 0;
  b.sim.reset(trailAhead(w.player.z, -40));
  b.sim.yaw = w.player.yaw;
  b.sim.moveYaw = w.player.moveYaw;
  b.sim.v = 10;
  b.state = 'chase';
  b.mustChase = true;
  w.player.crash('rock');
  w.run(15);
  assert.equal(b.sim.crashed, false, `from behind: a friend fell (${b.sim.crashCause})`);
  assert.equal(w.hits.length, 0);
});

test('a friend who has not seen the other one down rides into them; one who has rides round, slowly', () => {
  // friend 1 coming up behind friend 0, who is down on friend 1's own line
  const run = (seen) => {
    const w = crew({ friends: 2, speed: 3.5, getUp: null }); // (the player well behind, under PILE_V: friend 1 is the one riding at them)
    w.run(3);
    const b1 = w.buddies[1];
    b1.side = 0;
    b1.sim.reset(trailAhead(w.player.z, 10));
    b1.sim.yaw = w.player.yaw;
    b1.sim.moveYaw = w.player.moveYaw;
    b1.sim.v = 8;
    const b0 = down(w, 0, trailAhead(w.player.z, 40));
    w.run(0.05); // (pileup.js has seen friend 0 go down)
    b1.seen.set(0, seen);
    let minGap = Infinity;
    w.run(6, () => {
      minGap = Math.min(minGap, Math.hypot(b1.sim.x - b0.sim.x, b1.sim.z - b0.sim.z));
      return !b1.sim.crashed;
    });
    return { w, b1, minGap };
  };
  const blind = run(false);
  assert.equal(blind.b1.sim.crashCause, 'pileup');
  assert.equal(blind.b1.sim.pileInto, 0);
  const saw = run(true);
  assert.equal(saw.b1.sim.crashed, false, 'it rode round');
  assert.ok(saw.minGap < 6, `it went past (${saw.minGap.toFixed(1)} m at the closest)`);
});

test('chain reaction: a friend down, the player rides into them, the friend right behind the player piles in too', () => {
  const w = crew({ friends: 2, speed: 8, getUp: null });
  w.run(4);
  down(w, 0, trailAhead(w.player.z, 25));
  const b1 = w.buddies[1];
  b1.side = 0;
  b1.sim.reset(trailAhead(w.player.z, -3));
  b1.sim.yaw = w.player.yaw;
  b1.sim.moveYaw = w.player.moveYaw;
  b1.sim.v = w.player.v;
  b1.state = 'follow';
  w.run(0.05);
  b1.seen.set(0, false); // (watching the player's back, not the trail ahead)
  w.run(8);
  const pairs = w.hits.map((h) => `${h.who}>${h.into}`);
  assert.equal(pairs[0], 'player>0', pairs.join(' '));
  assert.ok(pairs.includes('1>player') || pairs.includes('1>0'), pairs.join(' '));
});

test('riders who are up still keep apart (separate); one who is down is neither pushed nor pushes', () => {
  const at = (s, d) => ({ x: trailX(s) + d, z: s, yaw: trailHeading(s), crashed: false });
  const player = at(600, 0);
  const f = at(600, 0.5);
  separate(player, [f]);
  assert.ok(Math.hypot(f.x - player.x, f.z - player.z) > 0.5 + 0.1, 'pushed apart');
  const g = at(600, 0.5);
  player.crashed = true;
  separate(player, [g]);
  assert.equal(g.x, trailX(600) + 0.5, 'not pushed off a fallen player');
  player.crashed = false;
  g.crashed = true;
  separate(player, [g]);
  assert.equal(g.x, trailX(600) + 0.5, 'a fallen friend is not moved');
  assert.ok(RIDER_SPACE > 0);
});

/** A stand-in BoardSim for the geometry: at (x, z) heading +z at speed v. */
function fake(x, z, v, extra = {}) {
  return { x, z, y: 0, yaw: 0, moveYaw: 0, v, grounded: true, crashed: false, crashCause: '', crash(c) { this.crashed = true; this.crashCause = c; }, ...extra };
}

test('the shapes: board and body of the fallen, closing speed, a graze, a hop over', () => {
  // closing head-on into a body lying still 1 m ahead
  const one = (u, f, body) => {
    const p = new PileUp();
    const fs = fake(f[0], f[1], 0);
    fs.crashed = true;
    const riders = [{ id: 'a', sim: u, body: null }, { id: 'b', sim: fs, body }];
    p.step(1 / 120, riders); // (records who is down)
    for (let t = 0; t < 2 && !u.crashed; t += 1 / 120) {
      const k = Math.sin(u.moveYaw);
      u.x += k * u.v / 120;
      u.z += Math.cos(u.moveYaw) * u.v / 120;
      p.step(1 / 120, riders);
    }
    return u.crashed;
  };
  assert.equal(one(fake(0, 0, PILE_V + 0.5), [0, 3], null), true, 'straight into them');
  assert.equal(one(fake(0, 0, PILE_V - 0.5), [0, 3], null), false, 'slower than PILE_V: a nudge');
  // the body where the caller says it lies (the ragdoll), not where the board is
  assert.equal(one(fake(2, 0, 6), [0, 3], { x: 2, z: 3 }), true, 'into the body, a long way from its board');
  assert.equal(one(fake(0.55 + BOARD_HALF * 0, 0, 6), [0, 3], { x: 3, z: 3 }), false, 'past the board 0.55 m to the side: clear');
  // riding past at the side of a body, only just touching: a graze along it closes at nothing
  const graze = fake(RIDER_R + BODY_R - 0.02, -3, 6);
  assert.equal(one(graze, [9, 9], { x: 0, z: 0 }), false, 'a graze is no pile-up');
  // in the air over them
  assert.equal(one(fake(0, 0, 6, { grounded: false, y: CLEAR_H + 0.1 }), [0, 3], null), false, 'hopped over');
  assert.equal(one(fake(0, 0, 6, { grounded: false, y: CLEAR_H - 0.1 }), [0, 3], null), true, 'not high enough');
  // a segment distance check
  const c = {};
  assert.ok(Math.abs(segDist(0, 0, 0, 1, 1, 0, 1, 1, c) - 1) < 1e-9);
  assert.ok(Math.abs(segDist(0, 0, 0, 1, 0, 2, 0, 3, c) - 1) < 1e-9);
});

test('health: a pile-up hurts like an ordinary fall at that speed, a little less (0.8); the ambulance only when it empties the meter', () => {
  assert.equal(CAUSE_FACTOR.pileup, 0.8);
  assert.equal(FALL_NAME.pileup, 'a pile-up');
  for (const mph of [10, 15, 20, 25]) {
    const v = mph / MPH;
    assert.ok(damageFor('pileup', v) <= damageFor('rock', v) && damageFor('pileup', v) >= Math.round(damageFor('rock', v) * 0.8) - 1, `${mph} mph`);
  }
  const h = new Health();
  const a = new Ambulance();
  const hit = h.fall('pileup', 20 / MPH);
  assert.equal(hit.out, false);
  assert.equal(a.crash('pileup', 20 / MPH, { x: 0, z: 1 }, hit.out), false, 'no ambulance from a pile-up alone');
  assert.equal(a.state, 'idle');
  h.value = 3;
  const last = h.fall('pileup', 20 / MPH);
  assert.equal(last.out, true);
  assert.equal(a.crash('pileup', 20 / MPH, { x: 0, z: 1 }, last.out), true, 'the last point: the ambulance');
  assert.equal(a.reason, 'health');
});

test('deterministic: the same ride twice has the same pile-ups at the same moments', () => {
  const once = () => {
    const w = crew({ start: 420, friends: 2, falls: true, speed: 20 / MPH });
    w.run(150);
    return JSON.stringify(w.hits.map((h) => [h.who, h.into, h.t.toFixed(4), h.closing.toFixed(4)]));
  };
  const a = once();
  assert.equal(a, once());
});

test('a friend\'s planned fall waits until the player is not about to arrive (FALL_CLEAR), and is never skipped', () => {
  // the autopilot player never steers round anybody: at 20 mph friends lead by 4 to 5 m, so a planned fall there was ridden
  // into 0.6 s later; now every planned fall starts with the player behind it by FALL_CLEAR_MIN s at least, or not behind
  for (const mph of [15, 20]) {
    const w = crew({ start: 420, friends: 2, falls: true, speed: mph / MPH });
    const at = [];
    w.buddies.forEach((b) => {
      const prev = b.sim.onCrash;
      b.sim.onCrash = (c, v) => {
        prev(c, v);
        if (c !== 'pileup') at.push(b.gap > -1 ? Math.max(0, b.gap) / Math.max(Math.abs(w.player.v), 0.1) : Infinity);
      };
    });
    w.run(300);
    assert.ok(at.length >= 1, `${mph} mph: the friends still fall`);
    for (const r of at) assert.ok(r >= FALL_CLEAR_MIN, `${mph} mph: a planned fall ${r.toFixed(2)} s ahead of the player`);
    for (const h of w.hits) assert.ok(h.closing >= PILE_V);
  }
  // the rule itself
  const b = crew({ friends: 1 }).buddies[0];
  assert.equal(b._fallFair(0.1, 10, 9), false, '10 m ahead at 9 m/s: waits');
  assert.equal(b._fallFair(0.1, -5, 9), true, 'the player is ahead: falls');
  assert.equal(b._fallFair(0.1, 30, 9), true, '3.3 s ahead: falls');
  for (let t = 0; t < FALL_DEFER; t += 0.1) b._fallFair(0.1, 10, 9);
  assert.equal(b._fallFair(0.1, 10, 9), false, 'past FALL_DEFER, still not under FALL_CLEAR_MIN');
  assert.equal(b._fallFair(0.1, 15, 9), true, 'past FALL_DEFER: 1.7 s will do');
  assert.ok(FALL_CLEAR_MIN < FALL_CLEAR);
});

test('a friend down that the player could see for a while is still ridden into by a player who does not swerve', () => {
  const w = crew({ friends: 1, speed: 7, getUp: null });
  w.run(3);
  down(w, 0, trailAhead(w.player.z, 40)); // (40 m: about 6 s away)
  w.run(10, () => !w.player.crashed);
  assert.equal(w.player.crashCause, 'pileup');
});

// --- the dialogs (chatter.js)

const FRIENDS = ['gent', 'pixie'];
function bankWith(pile) {
  const b = {};
  for (const c of ['rootbeer', ...FRIENDS]) {
    b[c] = {};
    for (const e of [...EVENTS, ...(pile ? PILEUP_EVENTS : [])]) b[c][e] = [0, 1, 2].map((v) => ({ t: v * 2, d: NONVERBAL.has(e) ? 0.4 : 1.2, text: `${c} ${e} ${v}` }));
  }
  return b;
}
function listen(ch, seconds, ctx) {
  const said = [];
  for (let t = 0; t < seconds; t += 0.05) {
    const l = ch.update(0.05, ctx);
    if (l) said.push(l);
  }
  return said;
}
const ctx = (down = [false, false]) => ({ riding: true, player: 'rootbeer', friends: FRIENDS, dist: [6, 9], down });

test('dialog: a friend rides into the fallen player: they say pileHit (while down), then the other friend pileLook', () => {
  let got = false;
  for (let seed = 1; seed < 12 && !got; seed++) {
    const ch = new Chatter(bankWith(true), seed);
    ch.event({ type: 'crash', who: 'player', cause: 'rock' });
    listen(ch, 6, ctx());
    ch.event({ type: 'crash', who: 0, cause: 'pileup', into: 'player' });
    const said = listen(ch, 8, ctx([true, false])).filter((l) => !NONVERBAL.has(l.event));
    assert.equal(said[0].event, 'pileHit');
    assert.equal(said[0].who, 0);
    if (said[1]) {
      assert.equal(said[1].event, 'pileLook');
      assert.equal(said[1].who, 1);
      got = true;
    }
  }
  assert.ok(got, 'the bystander spoke on some seed');
});

test('dialog: the player rides into a fallen friend: that friend says pileHurt; friend into friend: pileHit then pileHurt', () => {
  const ch = new Chatter(bankWith(true), 3);
  ch.event({ type: 'crash', who: 'player', cause: 'pileup', into: 1 });
  let said = listen(ch, 8, ctx([false, true])).filter((l) => !NONVERBAL.has(l.event));
  assert.equal(said[0].event, 'pileHurt');
  assert.equal(said[0].who, 1);
  assert.ok(!said.some((l) => l.who === 'player'), 'the player only makes its noise');
  let both = false;
  for (let seed = 1; seed < 12 && !both; seed++) {
    const c2 = new Chatter(bankWith(true), seed);
    c2.event({ type: 'crash', who: 1, cause: 'pileup', into: 0 });
    said = listen(c2, 8, ctx([true, true])).filter((l) => !NONVERBAL.has(l.event));
    assert.equal(said[0].event, 'pileHit');
    assert.equal(said[0].who, 1);
    if (said[1]) {
      assert.deepEqual([said[1].event, said[1].who], ['pileHurt', 0]);
      both = true;
    }
  }
  assert.ok(both);
});

test('dialog: with the recorded voices a pile-up says its own lines (word for word), and a bank without them falls back to recorded ones only', () => {
  const voices = JSON.parse(readFileSync(new URL('../public/assets/voices/voices.json', import.meta.url), 'utf8'));
  const bank = Object.fromEntries(Object.entries(voices).map(([id, v]) => [id, v.lines]));
  // (a bank from before the recording: the alt lines, never an unrecorded one)
  const old = Object.fromEntries(Object.entries(bank).map(([id, l]) => [id, Object.fromEntries(Object.entries(l).filter(([e]) => !PILEUP_EVENTS.includes(e)))]));
  let own = 0;
  for (const ev of [{ who: 0, into: 'player' }, { who: 'player', into: 0 }, { who: 1, into: 0 }]) {
    for (let seed = 1; seed < 6; seed++) {
      const down = [ev.who === 0 || ev.into === 0, ev.who === 1 || ev.into === 1];
      const s = { riding: true, player: 'rootbeer', friends: ['howlau', 'gent'], dist: [6, 9], down };
      const ch = new Chatter(bank, seed);
      ch.event({ type: 'crash', cause: 'pileup', ...ev });
      const said = listen(ch, 8, s).filter((l) => !NONVERBAL.has(l.event));
      assert.ok(said.length, JSON.stringify(ev));
      // the first spoken line is the pile-up's own: the one who rode in (a friend), or the friend they hit
      assert.equal(said[0].event, ev.who === 'player' ? 'pileHurt' : 'pileHit');
      for (const l of said) {
        assert.ok(bank[l.character][l.event][l.variant], 'a recorded line');
        if (PILEUP_EVENTS.includes(l.event)) {
          assert.equal(l.text, PILEUP_LINES[l.character][l.event][l.variant]);
          own++;
        }
      }
      const c2 = new Chatter(old, seed);
      c2.event({ type: 'crash', cause: 'pileup', ...ev });
      for (const l of listen(c2, 8, s)) {
        assert.ok(!PILEUP_EVENTS.includes(l.event), `${l.event} is not in that bank`);
        assert.ok(old[l.character][l.event][l.variant], 'a recorded line');
      }
    }
  }
  assert.ok(own >= 15, `${own} pile-up lines said`);
});

test('dialog table: three lines per role for every character with a voice, in character files the tools read', async () => {
  const voices = JSON.parse(readFileSync(new URL('../public/assets/voices/voices.json', import.meta.url), 'utf8'));
  const riders = ['michelle', 'trooper', 'gent', 'rootbeer', 'bolt', 'ranger', 'pixie', 'howlau', 'mannequin'];
  for (const c of riders) {
    assert.ok(voices[c], c);
    for (const e of PILEUP_EVENTS) {
      assert.ok(PILEUP_LINES[c][e].length >= 3, `${c} ${e}`);
      for (const text of PILEUP_LINES[c][e]) assert.ok(text.length > 3 && text.length < 60, `${c}: ${text}`);
    }
    assert.equal(pileupLines(c).length, PILEUP_EVENTS.length * 3);
  }
  // recorded (2026-12-02): in the script right after the first conversations (tools/voices.mjs), and in voices.json word for word
  const { SCRIPTS, CONVO_FIRST } = await import('../tools/voices.mjs');
  const { convoLines } = await import('../src/chatter.js');
  for (const c of riders) {
    const at = SCRIPTS[c].events.indexOf('convo') + convoLines(c, 0, CONVO_FIRST).length;
    const want = pileupLines(c);
    assert.deepEqual(SCRIPTS[c].lines.slice(at, at + want.length), want.map(([, text]) => text), c);
    assert.deepEqual(SCRIPTS[c].events.slice(at, at + want.length), want.map(([e]) => e), c);
    for (const e of PILEUP_EVENTS) assert.deepEqual(voices[c].lines[e].map((l) => l.text), PILEUP_LINES[c][e], `${c} ${e}`);
  }
  assert.ok(V_PAST < PILE_V);
});

// --- riders collide (pileup.js collide, buddy.js _noRam; the owner: "Then have a setting to make it so riders can collide
// with other riders to make passing harder."): the Workshop's switch, off by default

test('riders collide OFF: nothing of it runs, the ride is the same step for step as without the code', () => {
  const ride = (strip) => {
    const w = crew({ friends: 2, speed: (t) => (t % 40 < 20 ? 9 : 4), getUp: 3 });
    if (strip) {
      w.pile._collide = () => assert.fail('_collide ran with the switch off');
      for (const b of w.buddies) b._noRam = () => assert.fail('_noRam ran with the switch off');
    }
    const trace = [];
    w.run(60, () => void trace.push([w.player, ...w.buddies.map((b) => b.sim)].map((s) => `${s.x},${s.z},${s.v}`).join(';')));
    return { trace, pile: w.pile };
  };
  const a = ride(false);
  const b = ride(true);
  assert.equal(a.pile.collide, false, 'off by default');
  assert.deepEqual(a.trace, b.trace);
  assert.equal(a.pile.bumps, 0);
});

/** Two upright riders nose to tail on a straight: `a` behind at va, `b` `gap` m of centres ahead at vb (both heading +z). */
function pair(va, vb, gap = 1.15, extra = {}) {
  const a = fake(0, 0, va, { swA: 0, wob: 0, wobT: Infinity, wobSign: 1, ...extra });
  const b = fake(0, gap, vb, { swA: 0, wob: 0, wobT: Infinity, wobSign: 1 });
  const p = new PileUp();
  p.collide = true;
  const hits = p.step(1 / 120, [{ id: 'player', sim: a, body: null }, { id: 0, sim: b, body: null }]);
  return { a, b, p, hits };
}

test('riders collide ON: a bump slows the one who rode in, shoves the other on, rocks both; mirrored riding switch', () => {
  const { a, b, p, hits } = pair(5, 4); // (closing 1 m/s, 2.2 mph: under CRASH_V)
  assert.equal(p.bumps, 1);
  assert.deepEqual(hits, []);
  assert.ok(!a.crashed && !b.crashed);
  assert.ok(Math.abs(a.v - (5 - BUMP_TAKE * 1)) < 1e-9, `rear ${a.v}`);
  assert.ok(Math.abs(b.v - (4 + BUMP_GIVE * 1)) < 1e-9, `front ${b.v}`);
  assert.ok(Math.abs(a.v - b.v) < 1e-9, 'parting closing at nothing: one bump, not one a step');
  assert.ok(a.wob > 0 && b.wob > 0, 'rocked (STUMBLE_V)');
  assert.ok(pair(4 + CRASH_V - 0.1, 4).a.wob <= 1, 'a few degrees at most (STUMBLE_MAX)');
  assert.equal(pair(5, 4, 1.15, { consequence: false }).a.wob, 0, 'none with consequence off');
  // riding switch: the nose the other way, the speed negative: the same bump
  const sw = pair(-5, 4, 1.15, { yaw: Math.PI, moveYaw: Math.PI });
  assert.ok(Math.abs(sw.a.v - -(5 - BUMP_TAKE * 1)) < 1e-9, `switch ${sw.a.v}`);
  assert.ok(Math.abs(sw.b.v - (4 + BUMP_GIVE * 1)) < 1e-9);
  // slower than BUMP_MIN: nothing (separate's push is all), and side by side at separate's spacing: never touching
  assert.equal(pair(4.3, 4).p.bumps, 0);
  const side = fake(RIDER_SPACE, 0, 9, { swA: 0, wob: 0 });
  const p2 = new PileUp();
  p2.collide = true;
  p2.step(1 / 120, [{ id: 'player', sim: fake(0, 0, 3), body: null }, { id: 0, sim: side, body: null }]);
  assert.equal(p2.bumps, 0, 'passing beside, RIDER_SPACE out');
  assert.equal(pair(5, 4, 1.15).p.bumps, 1);
  assert.ok(BUMP_GAP > RIDER_SPACE - 2 * BOARD_HALF, 'nose to tail at separate spacing is touching');
});

test('riders collide ON: hard into someone is a fall for both (cause pileup, pileBump)', () => {
  const { a, b, hits, p } = pair(4 + CRASH_V + 0.3, 4);
  assert.equal(a.crashCause, 'pileup');
  assert.equal(a.pileInto, 0);
  assert.equal(a.pileBump, true);
  assert.equal(b.crashed, true, 'the one hit goes down too (owner: "when I ride into another rider, they should go down too")');
  assert.equal(hits.length, 2);
  assert.equal(hits[0].who, 'player');
  assert.ok(hits[0].upright);
  assert.equal(p.count, 2);
  const hard = pair(KNOCK_V + 0.5, 0);
  assert.ok(hard.a.crashed && hard.b.crashed, 'very hard: both down');
  assert.equal(hard.b.pileInto, 'player');
  assert.equal(hard.b.pileStruck, true, 'knocked down by the player, it did not ride in');
  assert.equal(hard.a.pileStruck, false);
  assert.ok(hard.hits.some((h) => h.who === 0 && h.struck));
  // head on: both close, the faster one rode in
  const a2 = fake(0, 0, 4, { swA: 0, wob: 0 });
  const b2 = fake(0, 1.15, -1.5, { swA: 0, wob: 0 });
  const p3 = new PileUp();
  p3.collide = true;
  p3.step(1 / 120, [{ id: 'player', sim: a2, body: null }, { id: 1, sim: b2, body: null }]);
  assert.ok(a2.crashed && b2.crashed, 'closing 5.5: both go down');
});

test('riders collide ON: one just up again (a respawn on the line) is not solid for UP_GRACE', () => {
  const a = fake(0, 0, 9, { swA: 0, wob: 0 });
  const b = fake(0, 1.15, 0, { swA: 0, wob: 0, crashed: true });
  const p = new PileUp();
  p.collide = true;
  const riders = [{ id: 'player', sim: a, body: null }, { id: 0, sim: b, body: null }];
  p.step(1 / 120, riders.map((r) => ({ ...r, sim: r.id === 'player' ? fake(50, 50, 0) : r.sim }))); // (b down, a far away)
  b.crashed = false; // up again, right in front of a
  p.step(1 / 120, riders);
  assert.equal(a.crashed, false);
  assert.equal(p.bumps, 0);
  assert.ok(UP_GRACE > 0);
});

test('riders collide ON: a jump over someone is no bump; someone down is the pile-up as before', () => {
  assert.equal(pair(9, 2, 0.4, { grounded: false, y: CLEAR_H + 0.1 }).p.bumps, 0, 'hopped over');
  assert.equal(pair(9, 2, 1.15, { grounded: false, y: CLEAR_H - 0.1 }).a.crashed, true, 'not high enough');
});

test('riders collide ON: friends ride round and behind everyone who is up: no friend rides into anyone in a long ride, racing too', () => {
  let bumps = 0;
  for (const [name, speed, race] of [
    ['stop and go', (t) => (t % 60 < 30 ? 11 : t % 60 < 40 ? 0 : 4), false],
    ['slow, friends coming from behind, racing', (t) => (t % 50 < 15 ? 2.5 : t % 50 < 20 ? 0 : 7), true],
  ]) {
    const w = crew({ friends: 2, speed, collide: true, getUp: 3 });
    if (race) for (const b of w.buddies) b.mode = 'race';
    const z0 = w.player.z;
    let last = -1;
    w.run(700, (t) => {
      // every 100 s both friends are put 25 and 37 m behind the player, to come past
      const k = Math.floor((t - 50) / 100);
      if (t > 50 && k !== last) {
        last = k;
        w.buddies.forEach((b, i) => b.sim.reset(trailAhead(w.player.z, -25 - 12 * i)));
      }
    });
    // (the autopilot player is blind: it may ride into a friend, and both go down. A friend never rides into anyone who
    // is up, and never falls but for being knocked down so)
    const rodeIn = w.hits.filter((h) => h.who !== 'player' && h.upright && !h.struck);
    assert.deepEqual(rodeIn.map((h) => [h.who, h.into, +h.t.toFixed(1)]), [], `${name}: a friend rode into someone who was up`);
    const struck = w.hits.filter((h) => h.who !== 'player').length;
    assert.equal(w.falls.friends, struck, `${name}: friend falls but for a pile-up ${JSON.stringify(w.hits.map(({ sim, ...h }) => h))}`);
    bumps += w.pile.bumps;
    console.log(`# riders collide, ${name}: ${((w.player.z - z0) / 1000).toFixed(1)} km of trail z, ${w.pile.bumps} bumps, player falls ${w.falls.player}`);
  }
  assert.ok(bumps > 0, 'the switch is on: somebody bumped somebody (the autopilot player does not steer round anyone)');
});

test('riders collide ON (the owner, 2026-12-05: "i am running into others and no one is going down now"): from about 3.5 mph closing both go down', () => {
  assert.ok(CRASH_V * MPH > 3 && CRASH_V * MPH < 4, `CRASH_V ${(CRASH_V * MPH).toFixed(1)} mph`);
  // from behind
  const slow = pair(4 + 3 / MPH, 4); // (3 mph faster: a bump)
  assert.ok(!slow.a.crashed && !slow.b.crashed && slow.p.bumps === 1, 'under 3 mph faster: a bump');
  const hard = pair(4 + 4 / MPH, 4); // (4 mph faster: both down)
  assert.ok(hard.a.crashed && hard.b.crashed, 'from 4 mph faster: both down');
  assert.equal(hard.a.crashCause, 'pileup');
  assert.equal(hard.b.pileStruck, true);
  // angled: the player cuts in 0.35 rad across a friend's tail, 3 mph faster
  const ang = pair(4 + 3 / MPH, 4, 1.1, { x: 0.2, yaw: -0.35, moveYaw: -0.35 });
  assert.ok(ang.a.crashed && ang.b.crashed, 'angled in: both down');
  // a side swipe: level beside them, drifting in at 1.2 m/s while passing 2 m/s quicker (SCRAPE: the boards tangle)
  const a = fake(0.5, 0, 6, { swA: 0, wob: 0, yaw: -0.2, moveYaw: -0.2 });
  const b = fake(0, 0.3, 4, { swA: 0, wob: 0 });
  const p = new PileUp();
  p.collide = true;
  p.step(1 / 120, [{ id: 'player', sim: a, body: null }, { id: 0, sim: b, body: null }]);
  assert.ok(a.crashed && b.crashed, `side swipe: both down (${p.lastBump.toFixed(2)} m/s)`);
  // brushing past, nearly parallel: a bump you feel, no more
  const a2 = fake(0.5, 0, 6, { swA: 0, wob: 0, yaw: -0.12, moveYaw: -0.12 });
  const b2 = fake(0, 0.3, 4, { swA: 0, wob: 0 });
  const p2 = new PileUp();
  p2.collide = true;
  p2.step(1 / 120, [{ id: 'player', sim: a2, body: null }, { id: 0, sim: b2, body: null }]);
  assert.ok(p2.bumps === 1 && !a2.crashed && !b2.crashed, 'a graze is a bump');
});

test('riders collide ON: a friend who rides in falls only from MATE_CRASH_V (into the player or another friend)', () => {
  const two = (ida, idb, va, vb) => {
    const a = fake(0, 0, va, { swA: 0, wob: 0 });
    const b = fake(0, 1.15, vb, { swA: 0, wob: 0 });
    const p = new PileUp();
    p.collide = true;
    p.step(1 / 120, [{ id: ida, sim: a, body: null }, { id: idb, sim: b, body: null }]);
    return { a, b, p };
  };
  assert.ok(MATE_CRASH_V > CRASH_V);
  for (const [ia, ib] of [[0, 1], [0, 'player']]) {
    const soft = two(ia, ib, 4 + MATE_CRASH_V - 0.3, 4);
    assert.ok(soft.p.bumps === 1 && !soft.a.crashed && !soft.b.crashed, `${ia} into ${ib} under MATE_CRASH_V: a bump`);
    const hard = two(ia, ib, 4 + MATE_CRASH_V + 0.3, 4);
    assert.ok(hard.a.crashed && hard.b.crashed, `${ia} into ${ib} from MATE_CRASH_V: both down`);
  }
  // the player into a friend at the same closing: down
  assert.ok(two('player', 0, 4 + CRASH_V + 0.1, 4).a.crashed);
});

test('riders collide ON: a pair that bumped is not bumped again for BUMP_REARM (a side contact), and grace counts only while apart', () => {
  // side by side, touching, the player drifting in: one bump, then none while it holds that line, again after BUMP_REARM
  const a = fake(0.5, 0, 5, { swA: 0, wob: 0, yaw: -0.15, moveYaw: -0.15 });
  const b = fake(0, 0.3, 5, { swA: 0, wob: 0 });
  const p = new PileUp();
  p.collide = true;
  const riders = [{ id: 'player', sim: a, body: null }, { id: 0, sim: b, body: null }];
  const step = () => ((a.x = 0.5), (a.z = 0), (b.x = 0), (b.z = 0.3), (a.v = 5), (b.v = 5), p.step(1 / 120, riders));
  step();
  assert.equal(p.bumps, 1);
  for (let t = 1 / 120; t < BUMP_REARM - 0.02; t += 1 / 120) step();
  assert.equal(p.bumps, 1, 'latched');
  for (let t = 0; t < 0.05; t += 1 / 120) step();
  assert.equal(p.bumps, 2, 'again after BUMP_REARM');
  // just up again, right on top of someone: not solid however long they stay touching ...
  const c = fake(0, 0, 6, { swA: 0, wob: 0 });
  const d = fake(0, 1.15, 0, { swA: 0, wob: 0, crashed: true });
  const q = new PileUp();
  q.collide = true;
  const rs = [{ id: 'player', sim: c, body: null }, { id: 0, sim: d, body: null }];
  q.step(1 / 120, [{ id: 'player', sim: fake(50, 50, 0), body: null }, rs[1]]);
  d.crashed = false;
  for (let t = 0; t < UP_GRACE + 1; t += 1 / 120) ((c.z = 0), (c.v = 6), (d.v = 0), q.step(1 / 120, rs));
  assert.equal(q.bumps, 0, 'touching all along: still not solid');
  // ... and solid UP_GRACE after they part
  c.z = -5;
  for (let t = 0; t < UP_GRACE + 0.1; t += 1 / 120) q.step(1 / 120, rs);
  c.z = 0;
  c.v = 6;
  q.step(1 / 120, rs);
  assert.ok(c.crashed && d.crashed, 'solid again');
});

test('riders collide ON: separate lets the player ride up to TOUCH_GAP of a friend (capsules), a friend closing on the player is held off RIDER_SPACE', () => {
  const run = (pv, fv, touch, fz = 1.0) => {
    const player = fake(0, 0, pv);
    const f = fake(0, fz, fv);
    for (let i = 0; i < 200; i++) separate(player, [f], undefined, touch);
    return f.z;
  };
  // the player closing: the friend kept only TOUCH_GAP of capsule away (the boards 2 BOARD_HALF long)
  assert.ok(Math.abs(run(6, 4, TOUCH_GAP) - (2 * BOARD_HALF + TOUCH_GAP)) < 0.02, `${run(6, 4, TOUCH_GAP)}`);
  // off (touch 0), or the friend closing: centres RIDER_SPACE apart as ever
  assert.ok(Math.abs(run(6, 4, 0) - RIDER_SPACE) < 0.02);
  assert.ok(Math.abs(run(4, 6, TOUCH_GAP, -1.0) + RIDER_SPACE) < 0.02, 'the friend behind, closing'); // (who closes: each one's own speed toward the other, pileup.js's rule)
  assert.ok(2 * BOARD_HALF + TOUCH_GAP < 2 * BOARD_HALF + BUMP_GAP, 'held where they touch: a bump can happen');
});

test('riders collide ON: friends make room: a player riding up the middle at 20 mph past a friendly crew touches nobody', () => {
  for (const start of [420, 5200]) {
    const w = crew({ start, friends: 2, speed: 2.5, collide: true });
    w.run(20);
    w.speed = 9; // (the crew rode at 5.6 mph; now the player comes through at 20)
    const b0 = w.pile.bumps;
    w.run(40);
    assert.equal(w.pile.bumps - b0, 0, `start ${start}: ${w.pile.bumps - b0} bumps`);
    assert.equal(w.falls.player + w.falls.friends, 0);
  }
});

test('riders collide: the bump\'s dialog never says the one hit was already down (pileHurt)', () => {
  for (let seed = 1; seed < 12; seed++) {
    const ch = new Chatter(bankWith(true), seed);
    ch.event({ type: 'crash', who: 'player', cause: 'pileup', into: 1, bump: true });
    let said = listen(ch, 8, ctx([false, false])).filter((l) => !NONVERBAL.has(l.event));
    assert.ok(!said.some((l) => l.event === 'pileHurt' || l.event === 'pileLook'), JSON.stringify(said));
    const c2 = new Chatter(bankWith(true), seed);
    c2.event({ type: 'crash', who: 1, cause: 'pileup', into: 0, bump: true });
    said = listen(c2, 8, ctx([false, true])).filter((l) => !NONVERBAL.has(l.event));
    assert.equal(said[0].event, 'pileHit');
    assert.equal(said[0].who, 1);
    assert.ok(!said.some((l) => l.event === 'pileHurt'));
    // the one knocked down by a rider who rode in: only its ouch here (the other's own crash event has the words)
    const c3 = new Chatter(bankWith(true), seed);
    c3.event({ type: 'crash', who: 0, cause: 'pileup', into: 'player', bump: true, struck: true });
    said = listen(c3, 8, ctx([true, false])).filter((l) => !NONVERBAL.has(l.event));
    assert.ok(!said.some((l) => PILEUP_EVENTS.includes(l.event)), JSON.stringify(said));
  }
});
