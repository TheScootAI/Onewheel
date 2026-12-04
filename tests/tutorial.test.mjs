// Learn to ride (src/tutorial.js, docs/features/tutorial.md): the beats move on only when the player did the
// thing; a fall or a miss puts the board back; the pushback card comes once, at the first buzz of beat 6; a
// nosedive there brings the debrief, then the finish; skip; the names of the controls per device; the field (no trail,
// no trees, three rocks, the world outside it untouched), a ride across it, and Michelle riding beside Pixie there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Tutorial, TUT, BEATS, HELP, LOOK_HOLD, STEER_SEEN, TUTORIAL_RIDER, controlNames, helperSpot, holdPoints, tutorialAt, tutorialCard, tutorialFieldDef, tutorialFriends, tutorialPlace } from '../src/tutorial.js';
import { controlsHelp } from '../src/padnav.js';
import { hitObstacle } from './helpers.mjs';
import * as L from '../src/world/land.js';
import { BoardSim, STEP_MAX } from '../src/rider/physics.js';
import { Buddy, RIDER_SPACE, separate } from '../src/rider/buddy.js';

const DT = 1 / 60;
/** A frame of the ride: stood beside the board at the start unless told otherwise. */
const F = (o = {}) => ({ m: TUT.START, lat: 0, r: 0, head: 1, dist: 0, v: 0, steer: 0, crashed: false, cause: '', off: true, stops: 0, bonks: 0, look: false, mode: 'friendly', haptic: 0, ...o });
/** Feed the same frame for `s` seconds. */
const hold = (t, f, s = 0.5) => {
  for (let i = 0; i < s / DT; i++) t.step(DT, f);
};

test('every beat waits for its own condition, in order', () => {
  const t = new Tutorial();
  assert.equal(t.beat, 'on');
  hold(t, F({ off: true, v: 0 }), 3);
  assert.equal(t.beat, 'on', 'stood beside the board: still waiting');
  hold(t, F({ off: false, v: 1 }), 0.1);
  assert.equal(t.beat, 'go');
  // beat 2: the distance AND steering both ways
  // (ridden: metres on the ground, any way at all: the field has no trail; here 3 m before the beat began)
  hold(t, F({ off: false, v: 4, dist: 3 + TUT.MARK - TUT.START + 5 }), 0.2);
  assert.equal(t.beat, 'go', 'far enough, but has not steered');
  t.dist0 = 3;
  hold(t, F({ off: false, v: 4, dist: 20, steer: -0.6 }), STEER_SEEN + 0.05);
  hold(t, F({ off: false, v: 4, dist: 30, steer: 0.6 }), STEER_SEEN + 0.05);
  assert.equal(t.beat, 'go', 'steered both ways, not far enough');
  assert.match(t.prompt(controlNames(), undefined, { dist: 30 }).text, new RegExp(`${3 + TUT.MARK - TUT.START - 30} m to go`));
  hold(t, F({ off: false, v: 4, dist: 3 + TUT.MARK - TUT.START }), 0.05);
  assert.equal(t.beat, 'brake');
  hold(t, F({ off: false, v: 2, m: 50 }), 1);
  assert.equal(t.beat, 'brake', 'still rolling');
  hold(t, F({ off: false, v: 0.1, m: 52 }), 0.05);
  assert.equal(t.beat, 'quick');
  hold(t, F({ off: true, v: 0, m: 52, stops: 0 }), 1);
  assert.equal(t.beat, 'quick', 'stepping off at a stop is not the quick stop');
  hold(t, F({ off: false, v: 3, m: 55, stops: 1 }), 0.3);
  assert.equal(t.beat, 'quick', 'the quick stop is still braking');
  hold(t, F({ off: true, v: 0, m: 58, stops: 1 }), 0.05);
  assert.equal(t.beat, 'back');
  hold(t, F({ off: false, v: 1.5, m: 58, stops: 1 }), 0.05);
  assert.equal(t.beat, 'bonk1');
  assert.equal(t.take(), null, 'before the first rock: no reset');
  // beat 4: a bonk at the rock
  hold(t, F({ off: false, v: 4, m: TUT.ROCKS[0] - 2, bonks: 0 }), 0.2);
  assert.equal(t.beat, 'bonk1');
  hold(t, F({ off: false, v: 4, m: TUT.ROCKS[0] + 1, bonks: 1 }), 0.05);
  assert.equal(t.beat, 'bonk2');
  hold(t, F({ off: false, v: 4, m: TUT.ROCKS[1] + 1, bonks: 2 }), 0.05);
  assert.equal(t.beat, 'bonk2', 'one of the pair is not both');
  hold(t, F({ off: false, v: 4, m: TUT.ROCKS[2] + 1, bonks: 3 }), 0.05);
  assert.equal(t.beat, 'look');
  // beat 5
  hold(t, F({ m: 110, look: true }), LOOK_HOLD - 0.2);
  assert.equal(t.beat, 'look');
  hold(t, F({ m: 110, look: true }), 0.25);
  assert.equal(t.beat, 'taunt');
  hold(t, F({ m: 110, mode: 'friendly' }), 1);
  assert.equal(t.beat, 'taunt');
  hold(t, F({ m: 110, mode: 'race' }), 0.05);
  assert.equal(t.beat, 'friendly');
  hold(t, F({ m: 110, mode: 'race' }), 1);
  assert.equal(t.beat, 'friendly');
  hold(t, F({ m: 110, mode: 'friendly' }), 0.05);
  assert.equal(t.beat, 'push');
  assert.deepEqual(t.take(), { reset: TUT.PUSH_FROM }, 'the pushback run starts at PUSH_FROM');
});

/** A tutorial on beat `beat` (entered as a skip would), its wants drained. */
function at(beat, f = {}) {
  const t = new Tutorial();
  const to = beat === 'bail' ? 'push' : beat;
  for (let i = 0; t.beat !== to && i < BEATS.length; i++) t.skip(F(f));
  assert.equal(t.beat, to);
  if (beat === 'bail') t.step(DT, F({ off: false, v: 11.2, m: TUT.PUSH_FROM + 30, haptic: 0.05 })); // (the first buzz: the card, then 'bail')
  while (t.take());
  return t;
}

test('the pushback card comes once, at the first buzz of beat 6 only', () => {
  // a buzz before beat 6 (flat out from the start) asks for nothing
  for (const beat of ['go', 'bonk1', 'look', 'taunt']) {
    const t = at(beat, { m: 10 });
    hold(t, F({ off: false, v: 12, m: 30, haptic: 0.4 }), 0.2);
    assert.ok(!t.wants.some((w) => w.card), `${beat}: no card`);
  }
  const t = at('push');
  hold(t, F({ off: false, v: 10, m: TUT.PUSH_FROM + 20, haptic: 0 }), 1);
  assert.equal(t.take(), null);
  hold(t, F({ off: false, v: 11.2, m: TUT.PUSH_FROM + 30, haptic: 0.01 }), 0.05);
  assert.deepEqual(t.take(), { card: 'pushback' });
  assert.equal(t.beat, 'bail');
  t.closeCard('pushback');
  hold(t, F({ off: false, v: 12, m: TUT.PUSH_FROM + 40, haptic: 0.5 }), 1);
  assert.equal(t.take(), null, 'buzzing on: no second card');
  // a fall that is not a nosedive (or before it): back to the start of the run, still waiting for the bail, no new card
  hold(t, F({ crashed: true, cause: 'wobble', m: TUT.PUSH_FROM + 60 }), 0.5);
  assert.equal(t.onRespawn(), TUT.PUSH_FROM);
  assert.equal(t.beat, 'bail');
  hold(t, F({ off: false, v: 12.5, m: TUT.PUSH_FROM + 50, haptic: 0.6 }), 1);
  assert.equal(t.take(), null);
});

test('the bail in beat 6: the debrief card after the reset, then the finish card', () => {
  const t = at('push');
  hold(t, F({ off: false, v: 11.3, m: TUT.PUSH_FROM + 30, haptic: 0.1 }), 0.05);
  assert.deepEqual(t.take(), { card: 'pushback' });
  hold(t, F({ off: false, v: 13.4, m: TUT.PUSH_FROM + 100, haptic: 1 }), 0.5);
  hold(t, F({ crashed: true, cause: 'nosedive', v: 5, m: TUT.PUSH_FROM + 105 }), 2);
  assert.equal(t.take(), null, 'nothing while the rider is down');
  assert.equal(t.onRespawn(), TUT.PUSH_FROM);
  assert.equal(t.beat, 'debrief');
  assert.deepEqual(t.take(), { card: 'debrief' });
  t.closeCard('debrief');
  assert.equal(t.beat, 'finish');
  assert.deepEqual(t.take(), { card: 'finish' });
});

test('a fall puts the board back at the start of the beat', () => {
  for (const [beat, from] of [['go', TUT.START], ['quick', TUT.START], ['bonk1', TUT.BONK_FROM], ['bonk2', TUT.PAIR_FROM], ['bail', TUT.PUSH_FROM]]) {
    const t = at(beat, { m: 60 });
    hold(t, F({ crashed: true, cause: 'rock', m: 70 }), 1);
    const was = t.beat;
    assert.equal(t.onRespawn(), from, beat);
    assert.equal(t.beat, was, `${beat}: the same beat again`);
  }
  // look / taunt: where the beat began
  const t = at('look', { m: 112 });
  hold(t, F({ crashed: true, cause: 'tree', m: 130 }), 1);
  assert.equal(t.onRespawn(), 112);
});

test('a missed rock offers another try; the first rock already passed starts the beat over', () => {
  const t = at('back', { m: 60 });
  hold(t, F({ off: false, v: 2, m: TUT.ROCKS[0] - 2 }), 0.05); // past ROCKS[0] - 10 as beat 4 begins
  assert.equal(t.beat, 'bonk1');
  assert.deepEqual(t.take(), { reset: TUT.BONK_FROM });
  hold(t, F({ off: false, v: 4, m: TUT.ROCKS[0] + 9, bonks: 0 }), 0.05); // rode over it: a knock, no bonk
  assert.deepEqual(t.take(), { reset: TUT.BONK_FROM });
  assert.equal(t.beat, 'bonk1');
  assert.match(t.prompt(controlNames()).text, /^Missed it/);
  // a bonk somewhere else (the friends' line, a hop off a root) does not count
  hold(t, F({ off: false, v: 4, m: 60, bonks: 1 }), 0.05);
  hold(t, F({ off: false, v: 4, m: TUT.ROCKS[0], bonks: 1 }), 0.05);
  assert.equal(t.beat, 'bonk1');
  hold(t, F({ off: false, v: 4, m: TUT.ROCKS[0] + 1, bonks: 2 }), 0.05);
  assert.equal(t.beat, 'bonk2');
});

test('out of field without bailing: the run again', () => {
  const t = at('bail');
  hold(t, F({ off: false, v: 12, m: TUT.PUSH_END + 1, haptic: 0.4 }), 0.05);
  assert.deepEqual(t.take(), { reset: TUT.PUSH_FROM });
  assert.match(t.prompt(controlNames()).text, /^Out of field/);
});

test('ridden off the floor, any beat: back to the lesson, where the beat began', () => {
  for (const [beat, from] of [['go', TUT.START], ['bonk1', TUT.BONK_FROM], ['push', TUT.PUSH_FROM]]) {
    const t = at(beat, { m: 10 });
    hold(t, F({ off: false, v: 6, m: 30, r: TUT.FIELD.flat + TUT.WANDER - 1 }), 0.1);
    assert.equal(t.take(), null, `${beat}: still on the field`);
    hold(t, F({ off: false, v: 6, m: 30, r: TUT.FIELD.flat + TUT.WANDER + 1 }), 0.02);
    assert.deepEqual(t.take(), { reset: from }, beat);
    assert.match(t.prompt(controlNames()).text, /^Back to the lesson/);
  }
});

test('the rocks\' beats begin on the line, facing the rocks: anywhere else the board is put there', () => {
  const t = at('back');
  hold(t, F({ off: false, v: 1.5, m: 60, lat: 9 }), 0.05); // beside the line as beat 4 begins
  assert.equal(t.beat, 'bonk1');
  assert.deepEqual(t.take(), { reset: TUT.BONK_FROM });
  const u = at('back');
  hold(u, F({ off: false, v: 1.5, m: 60, head: -1 }), 0.05); // facing away
  assert.deepEqual(u.take(), { reset: TUT.BONK_FROM });
  // the pair: straight on from the first rock, no reset; from off the line, put between the first rock and the pair
  const w = at('bonk1');
  hold(w, F({ off: false, v: 4, m: TUT.ROCKS[0] + 1, bonks: 1 }), 0.05);
  assert.equal(w.beat, 'bonk2');
  assert.equal(w.take(), null);
  const x = at('bonk2', { m: 60, lat: 20 });
  assert.equal(x.beat, 'bonk2');
  const y = new Tutorial();
  for (let i = 0; y.beat !== 'bonk1'; i++) y.skip(F());
  y.skip(F({ lat: 20 }));
  assert.deepEqual(y.wants.pop(), { reset: TUT.PAIR_FROM });
  // steering wide of the rocks is a miss
  const z = at('bonk1');
  hold(z, F({ off: false, v: 4, m: TUT.ROCKS[0] - 3, lat: 3 * TUT.LINE + 1 }), 0.05);
  assert.deepEqual(z.take(), { reset: TUT.BONK_FROM });
});

test('skip moves on one beat (beat 6 to the finish), and restart is the very start', () => {
  const t = new Tutorial();
  const seen = [t.beat];
  while (t.beat !== 'finish') {
    t.skip(F({ m: 10 }));
    seen.push(t.beat);
  }
  assert.deepEqual(seen, BEATS.filter((b) => b !== 'bail' && b !== 'debrief'));
  t.restart();
  assert.equal(t.beat, 'on');
  assert.equal(t.explained, false, 'the pushback card comes again on a new run');
});

test('the strip names the controls of the device in use; the Controls screen agrees', () => {
  for (const [device, group] of [['pad', 'pad'], ['keys', 'keys'], ['touch', 'touch']]) {
    for (const fam of ['xbox', 'ps', 'nintendo']) {
      const n = controlNames(device, fam);
      const help = controlsHelp(fam, group).find((g) => g.id === group);
      const words = help.rows.map((r) => r[0]).join(' | ');
      if (device === 'pad') for (const k of ['jump', 'stop', 'look', 'taunt']) assert.ok(n[k].split(/[ ()]+/).filter(Boolean).some((w) => words.includes(w)), `${fam} ${k}: ${n[k]} in ${words}`);
      if (device === 'keys') for (const k of ['jump', 'stop', 'look', 'taunt']) assert.ok(words.includes(n[k].replace(/ .*/, '')), `keys ${k}`);
      if (device === 'touch') for (const k of ['jump', 'stop', 'look', 'taunt']) assert.ok(words.toLowerCase().includes(n[k].replace(/^the | button$/g, '').toLowerCase()), `touch ${k}: ${n[k]}`);
    }
  }
  assert.equal(controlNames('pad', 'ps').look, 'R1');
  assert.equal(controlNames('pad', 'ps').taunt, 'L1');
  assert.equal(controlNames('pad', 'xbox').stop, 'X');
  const t = new Tutorial();
  for (const beat of BEATS) {
    t.beat = beat;
    const p = t.prompt(controlNames('touch'), ['Michelle', 'Pixie'], { m: 10 });
    assert.match(p.step, /^Step [1-6] of 6 · /);
    assert.ok(['Michelle', 'Pixie'].includes(p.who), beat);
    assert.ok(p.who && !/undefined/.test(p.line + p.text), beat);
    if (!['bail'].includes(beat)) assert.equal(p.who, 'Michelle', `${beat}: Michelle teaches (Pixie is the player)`);
  }
});

test('just Michelle and Pixie: the player rides Pixie, Michelle is the one friend', () => {
  // (the owner: "I was thinking it was just michelle and pixie, no rootbeer.  Michelle just is there to hold pixies hand to get her started.")
  assert.equal(TUTORIAL_RIDER, 'pixie');
  assert.deepEqual(tutorialFriends(), ['michelle']);
  for (const id of ['pushback', 'debrief', 'finish', 'pause']) {
    const c = tutorialCard(id, { friends: ['Michelle', 'Pixie'] });
    assert.ok(!/undefined|\$\{| and  |^ | ,/.test(c.body.join(' ')), id);
  }
  assert.match(tutorialCard('finish').body[0], /Michelle will see you on the trail/);
  assert.match(tutorialCard('pushback').body.join(' '), /Michelle says keep it pinned/);
});

test('step 1: Michelle at the right of the board, facing the player; the hands meet between them', () => {
  for (const yaw of [0, 0.7, -2.4]) {
    const p = { x: 3, y: -0.15, z: 100, yaw };
    const m = helperSpot(p);
    // board +X (the heel side, the left of the board seen from behind) is (cos, -sin) in world x, z
    const across = (q) => (q.x - p.x) * Math.cos(yaw) - (q.z - p.z) * Math.sin(yaw);
    const along = (q) => (q.x - p.x) * Math.sin(yaw) + (q.z - p.z) * Math.cos(yaw);
    assert.ok(across(m) < -0.5, `${yaw}: Michelle to the right (-X)`);
    assert.ok(Math.abs(along(m)) < 0.15, 'level with the board');
    assert.ok(Math.abs(Math.cos(m.yaw - yaw) + 1) < 1e-9, 'turned round: she faces the player');
    const { L, R } = holdPoints(p);
    for (const h of [L, R]) {
      assert.ok(across(h) < 0 && across(h) > across(m), 'the hands between the two');
      assert.ok(Math.abs(h.y - p.y - HELP.hy) < 1e-9);
    }
    assert.ok(along(L) > 0 && along(R) < 0, "the player's left hand toward the nose");
  }
});

test('the cards: words, buttons, units', () => {
  for (const id of ['pushback', 'debrief', 'finish', 'pause']) {
    const c = tutorialCard(id);
    assert.ok(c.title && c.body.length && c.buttons.length, id);
    assert.equal(c.buttons.filter((b) => b.primary).length, 1, id);
    assert.ok(c.buttons[0].primary, `${id}: the primary first`);
  }
  assert.deepEqual(tutorialCard('finish').buttons.map((b) => b.id), ['ride', 'again', 'menu']);
  assert.match(tutorialCard('debrief').body[0], /That is what pushback is for: ease off when you feel it\./);
  assert.match(tutorialCard('pushback').body.join(' '), /25 mph/);
  assert.match(tutorialCard('pushback', { metric: true }).body.join(' '), /40 km\/h/);
});

/** Lay the field for `fn`, and take it up again whatever happens. */
function withField(fn) {
  try {
    L.setTutorialField(tutorialFieldDef());
    return fn(L.tutorialField());
  } finally {
    L.setTutorialField(null);
  }
}
const FLD = TUT.FIELD;

test('the field: a level floor with no trail, no trees and nothing on it but the three rocks', () => {
  withField((f) => {
    assert.ok(f && f.flat === FLD.flat && f.rocks.length === 3);
    // the lesson's line, from before the start to past the end of the pushback run, lies on the floor
    const a = tutorialAt(TUT.START);
    const b = tutorialAt(TUT.PUSH_END);
    assert.ok(Math.hypot(a.x - FLD.x, a.z - FLD.z) < FLD.flat - 20 && Math.hypot(b.x - FLD.x, b.z - FLD.z) < FLD.flat - 20, 'the line inside the floor');
    const o = {};
    const n = {};
    let maxGrade = 0;
    for (let dz = -FLD.out; dz <= FLD.out; dz += 2) {
      for (let dx = -FLD.out; dx <= FLD.out; dx += 2) {
        const r = Math.hypot(dx, dz);
        if (r > FLD.out) continue;
        const x = FLD.x + dx;
        const z = FLD.z + dz;
        const h = L.surfaceHeight(x, z, o);
        // nothing of the trail's here: past 130 m nearestTrail reads s = z, and no rut, berm or deck
        L.nearestTrail(x, z, n);
        assert.ok(Math.abs(x - L.trailX(z)) > 600, 'far off the trail');
        assert.equal(n.s, z);
        assert.ok(!(o.r > 0) && !(o.q > 0) && !o.deck, `no rut, berm or deck at ${dx}, ${dz}`);
        if (r < FLD.flat) {
          assert.ok(Math.abs(L.groundHeight(x, z) - f.h) < 1e-9, 'dead level');
          assert.ok(o.t < 0.01, 'firm as the tread');
        }
        if (r < FLD.trees[0]) assert.equal(L.treeDensity(x, z), 0, `no trees at ${dx}, ${dz}`);
        if (r < FLD.trees[1]) assert.ok(L.tutorialFieldCover(x, z) > 0, 'only short grass (groundcover.js, forest.js)');
        // the rim: gentle where a rider may go (out to the lesson's own edge, TUT.WANDER past the floor), never much steeper
        // than the land's own beyond, and no step anywhere (the riding surface never steps)
        const g = Math.max(Math.abs(L.surfaceHeight(x + 2, z) - h), Math.abs(L.surfaceHeight(x, z + 2) - h)) / 2;
        const own = Math.max(Math.abs(L.baseSurfaceHeight(x + 2, z) - L.baseSurfaceHeight(x, z)), Math.abs(L.baseSurfaceHeight(x, z + 2) - L.baseSurfaceHeight(x, z))) / 2;
        if (r < FLD.flat + TUT.WANDER + 10) maxGrade = Math.max(maxGrade, g);
        else assert.ok(g < own + 0.25, `the rim at ${dx}, ${dz}: ${g.toFixed(2)}, the land's own ${own.toFixed(2)}`);
        assert.ok(Math.abs(L.surfaceHeight(x + 0.1, z) - h) < STEP_MAX && Math.abs(L.surfaceHeight(x, z + 0.1) - h) < STEP_MAX, 'no step');
        assert.ok(L.waterAt(x, z) > 50, 'no water');
      }
    }
    assert.ok(maxGrade < 0.3, `the rim rises gently where a rider may go (max grade ${maxGrade.toFixed(2)})`);
    // the rocks: on the line, at their metres, in obstacleAt and trailObstacles, and nothing else of the world's
    const rocks = L.trailObstacles(tutorialAt(-30).z, tutorialAt(TUT.PUSH_END + 30).z).filter((ob) => Math.abs(ob.x - FLD.x) < FLD.out);
    assert.deepEqual(rocks.map((ob) => Math.round(tutorialPlace(ob.x, ob.z).m)), TUT.ROCKS);
    for (const ob of rocks) {
      assert.equal(ob.x, FLD.x);
      const got = {};
      assert.ok(Math.abs(L.obstacleAt(ob.x, ob.z, got) - 0.18) < 0.001);
      assert.equal(got.ob, ob);
      assert.equal(L.obstacleAt(ob.x + 3, ob.z), 0, 'nothing beside it');
    }
    for (let m = -20; m < TUT.PUSH_END + 20; m += 0.25) {
      const p = tutorialAt(m);
      if (TUT.ROCKS.every((r) => Math.abs(r - m) > 1)) assert.equal(L.obstacleAt(p.x, p.z), 0, `nothing at ${m} m`);
    }
    // the marker posts (a look only, no collider): beside each rock group, off the line and clear of the bonk path
    assert.equal(f.markers.length, 2);
    for (const p of f.markers) {
      assert.ok(Math.abs(p.x - FLD.x) >= 1.4, 'off the line');
      assert.ok(f.rocks.some((r) => Math.hypot(r.x - p.x, r.z - p.z) < 4), 'beside a lesson rock');
      assert.equal(L.obstacleAt(p.x, p.z), 0);
    }
    assert.ok(TUT.BONK_FROM < TUT.ROCKS[0] - 10 && TUT.ROCKS[0] < TUT.PAIR_FROM && TUT.PAIR_FROM < TUT.ROCKS[1] - 6 && TUT.ROCKS[2] < TUT.PUSH_FROM, 'each beat starts clear of its rocks');
  });
});

test('with no field the world is the world: unchanged everywhere, and outside the field with it laid', () => {
  const pts = [];
  for (let i = 0; i < 400; i++) {
    const z = FLD.z - 1500 + i * 7.5;
    for (const d of [0, 0.7, -3, 26, 900]) pts.push([L.trailX(z) + d, z]);
    pts.push([FLD.x + (i % 20) * 40 - 400, z]); // (round the field too)
  }
  const fx = (x, z) => [L.groundHeight(x, z), L.surfaceHeight(x, z), L.treeDensity(x, z), L.openness(x, z), L.obstacleAt(x, z), L.tutorialFieldCover(x, z)];
  const before = pts.map(([x, z]) => fx(x, z));
  const list = (lo, hi) => L.trailObstacles(lo, hi).map((ob) => ob.s);
  const obs = list(FLD.z - 1500, FLD.z + 1500);
  assert.equal(L.tutorialField(), null);
  const base0 = L.baseGroundHeight(FLD.x, FLD.z);
  withField((f) => {
    pts.forEach(([x, z], i) => {
      if (Math.hypot(x - f.x, z - f.z) > Math.max(f.out, f.trees[1]) + 1) assert.deepEqual(fx(x, z).slice(0, 5), before[i].slice(0, 5), `outside the field at ${x}, ${z}`);
    });
    // the base world's own exports never see the field (the pickers read them)
    assert.equal(L.baseGroundHeight(FLD.x, FLD.z), base0);
    assert.notEqual(L.groundHeight(FLD.x, FLD.z), L.baseGroundHeight(FLD.x, FLD.z));
    assert.equal(L.baseTrailObstacles(FLD.z - 400, FLD.z + 400).filter((ob) => ob.field).length, 0);
  });
  assert.equal(L.tutorialField(), null);
  pts.forEach(([x, z], i) => assert.deepEqual(fx(x, z), before[i]));
  assert.deepEqual(list(FLD.z - 1500, FLD.z + 1500), obs);
});

test('the rocks bonk at the speed the strip asks for (about 10 mph), and not at a crawl', () => {
  // A bonk counts as the HUD's "Bonk" toast counts it (main.js: onPop bonk > 0.3), and its quality grows with speed.
  withField((f) => {
    for (const rock of f.rocks) {
      assert.ok(hitObstacle(rock, 4.5, 0).bonk > 0.3, `rock at ${rock.s.toFixed(0)}: a bonk at 10 mph`);
      assert.ok(hitObstacle(rock, 2.5, 0).bonk < 0.3, 'at 5.6 mph only a knock');
    }
  });
  const t = new Tutorial();
  t.beat = 'bonk1';
  assert.match(t.prompt(controlNames('keys')).text, /about 10 mph/);
  assert.match(t.prompt(controlNames('keys'), undefined, { metric: true }).text, /about 16 km\/h/);
});

/** A BoardSim stood at `m` metres along the line. */
function stood(m) {
  const sim = new BoardSim([], 0);
  sim.reset(tutorialAt(m).z, tutorialAt(m));
  return sim;
}
const DT2 = 1 / 120;
const steerHome = (sim) => Math.max(-1, Math.min(1, 2.6 * (Math.sin(sim.yaw) + 0.15 * (sim.x - FLD.x)))); // (back onto the line: steer > 0 turns right, toward -x)

test('a ride along the line: over the three rocks at 10 mph without a fall, then the pushback run buzzes and nosedives on the floor', () => {
  withField((f) => {
    const sim = stood(TUT.START);
    assert.equal(sim.x, FLD.x);
    assert.ok(Math.abs(sim.y - f.h) < 1e-9);
    let knocks = 0;
    sim.onBonk = () => knocks++;
    for (let t = 0; t < 40 && tutorialPlace(sim.x, sim.z).m < TUT.PUSH_FROM; t += DT2) {
      sim.step(DT2, { thr: Math.max(-1, Math.min(0.85, (4.5 - sim.v) * 0.7)), steer: steerHome(sim), jump: false, kick: 0 });
      assert.ok(!sim.crashed, `no fall (${sim.crashCause}) at ${tutorialPlace(sim.x, sim.z).m.toFixed(1)} m`);
      assert.ok(Math.abs(sim.x - FLD.x) < 0.5, 'on the line');
    }
    assert.ok(tutorialPlace(sim.x, sim.z).m >= TUT.PUSH_FROM, 'rode the length of the lesson');
    // the pushback run: flat out from PUSH_FROM, stood still
    const run = stood(TUT.PUSH_FROM);
    let buzz = null;
    for (let t = 0; t < 60 && !run.crashed; t += DT2) {
      run.step(DT2, { thr: 1, steer: steerHome(run), jump: false, kick: 0 });
      if (buzz === null && run.haptic > 0) buzz = tutorialPlace(run.x, run.z).m;
    }
    assert.ok(buzz !== null, 'the buzz');
    assert.equal(run.crashCause, 'nosedive');
    const at = tutorialPlace(run.x, run.z);
    for (let t = 0; t < 4; t += DT2) run.step(DT2, { thr: 0, steer: 0, jump: false, kick: 0 });
    const rest = tutorialPlace(run.x, run.z);
    assert.ok(at.m < TUT.PUSH_END && rest.r < FLD.flat, `the nosedive (${at.m.toFixed(0)} m, buzz at ${buzz.toFixed(0)} m) and the board at rest on the floor`);
  });
});

test('Michelle on the field: rides beside Pixie, at her pace, stops when she stops, never through her or on a rock', () => {
  withField(() => {
    const def = tutorialFieldDef();
    const pix = stood(TUT.START);
    const b = new Buddy(0);
    b.field = def;
    b.place(pix);
    assert.ok(Math.hypot(b.sim.x - pix.x, b.sim.z - pix.z) > RIDER_SPACE, 'placed beside her');
    let minD = Infinity;
    let minRock = Infinity;
    const leg = (secs, input) => {
      for (let t = 0; t < secs; t += DT2) {
        pix.step(DT2, typeof input === 'function' ? input(pix) : input);
        b.step(DT2, pix);
        separate(pix, [b.sim]);
        minD = Math.min(minD, Math.hypot(b.sim.x - pix.x, b.sim.z - pix.z));
        for (const r of def.rocks) minRock = Math.min(minRock, Math.hypot(b.sim.x - r.x, b.sim.z - r.z));
        assert.ok(!b.sim.crashed);
      }
    };
    leg(20, (s) => ({ thr: Math.max(-1, Math.min(0.85, (5 - s.v) * 0.7)), steer: steerHome(s), jump: false, kick: 0 }));
    const d = Math.hypot(b.sim.x - pix.x, b.sim.z - pix.z);
    assert.ok(d < 6, `riding along with her (${d.toFixed(1)} m)`);
    assert.ok(Math.abs(b.sim.v - pix.v) < 1.5, 'at her pace');
    leg(8, (s) => ({ thr: Math.max(-1, Math.min(0.85, -s.v * 0.7)), steer: 0, jump: false, kick: 0 }));
    assert.ok(Math.abs(b.sim.v) < 0.5 && Math.hypot(b.sim.x - pix.x, b.sim.z - pix.z) < 6, 'stopped beside her');
    assert.ok(minRock > 1.5, `never on a rock (${minRock.toFixed(2)} m)`);
    // a big circle (over the rocks: Pixie rides where she likes): she keeps up
    leg(25, (s) => ({ thr: Math.max(-1, Math.min(0.85, (5 - s.v) * 0.7)), steer: 0.6, jump: false, kick: 0 }));
    assert.ok(Math.hypot(b.sim.x - pix.x, b.sim.z - pix.z) < 12, 'kept up round a circle');
    assert.ok(minD >= RIDER_SPACE - 0.05, `never through her (${minD.toFixed(2)} m)`);
    // Pixie down: Michelle stands by on her own side, clear of the body, and stays up
    pix.crash('rock');
    let minDown = Infinity;
    for (let t = 0; t < 5; t += DT2) {
      pix.step(DT2, { thr: 0, steer: 0, jump: false, kick: 0 });
      b.step(DT2, pix);
      minDown = Math.min(minDown, Math.hypot(b.sim.x - pix.x, b.sim.z - pix.z));
      assert.ok(!b.sim.crashed, 'she stays up');
    }
    assert.ok(minDown > 1.5, `clear of the body (${minDown.toFixed(2)} m)`);
    pix.reset(pix.z, { x: pix.x, z: pix.z, yaw: pix.yaw });
    b.place(pix);
    // down herself (a pile-up): up again where she lies, not on the trail
    b.sim.crash('rider');
    const [bx, bz] = [b.sim.x, b.sim.z];
    for (let t = 0; t < 6; t += DT2) b.step(DT2, pix);
    assert.ok(!b.sim.crashed && Math.hypot(b.sim.x - bx, b.sim.z - bz) < 5, 'up where she fell');
    // racing: well out in front
    b.mode = 'race';
    leg(15, (s) => ({ thr: Math.max(-1, Math.min(0.85, (6 - s.v) * 0.7)), steer: 0, jump: false, kick: 0 }));
    assert.ok(b.gap > 5, `racing: in front (${b.gap.toFixed(1)} m)`);
  });
});

test('tutorial.js stays headless: no three.js, no DOM', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/tutorial.js', import.meta.url), 'utf8');
  assert.ok(!/from 'three'|document\.|window\.|localStorage/.test(src));
});
