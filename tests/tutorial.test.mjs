// Learn to ride (src/tutorial.js, docs/features/tutorial.md): the beats move on only when the player did the
// thing; a fall or a miss puts the board back; the pushback card comes once, at the first buzz of beat 6; a
// nosedive there brings the debrief, then the finish; skip; the names of the controls per device; the field (no trail,
// no trees, three rocks, the world outside it untouched), a ride across it, and Michelle riding beside Pixie there.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAY, playgroundAt, playgroundPlace, playgroundSpot, playgroundDef } from '../src/tutorial.js';
import { Tutorial, TUT, BEATS, HELP, LOOK_HOLD, STEER_SEEN, STEPS, RIDE_MODES, TUTORIAL_RIDE, TUTORIAL_RIDER, controlNames, helperSpot, holdPoints, tutorialAt, tutorialCard, tutorialFieldDef, tutorialFriends, tutorialPlace, tutorialRide } from '../src/tutorial.js';
import { controlsHelp } from '../src/padnav.js';
import { hitObstacle } from './helpers.mjs';
import * as L from '../src/world/land.js';
import { BoardSim, STEP_MAX } from '../src/rider/physics.js';
import { skillSpec } from '../src/world/skillplan.js';
const skillLen = (kind) => skillSpec(kind).L;
import { Buddy, RIDER_SPACE, separate } from '../src/rider/buddy.js';
import { TIME_PRESETS, autoRide, pickTime, AUTORIDE_KEY } from '../src/timeofday.js';

const DT = 1 / 60;
const ROCK_LATE_T = 8.5; // (just past tutorial.js ROCK_LATE)
/** A frame of the ride: stood beside the board at the start unless told otherwise. */
const F = (o = {}) => ({ m: TUT.START, lat: 0, r: 0, head: 1, dist: 0, v: 0, steer: 0, crashed: false, cause: '', off: true, stops: 0, bonks: 0, look: false, mode: 'friendly', haptic: 0, wob: 0, ...o });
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
  // beat 4: a bonk at the rock by the first pole, then one at the rock by the second
  hold(t, F({ off: false, v: 4, m: TUT.ROCKS[0] - 2, bonks: 0 }), 0.2);
  assert.equal(t.beat, 'bonk1');
  hold(t, F({ off: false, v: 4, m: TUT.ROCKS[0] + 1, bonks: 1 }), 0.05);
  assert.equal(t.beat, 'bonk2');
  assert.equal(t.take(), null, 'straight on to the second rock: no reset');
  hold(t, F({ off: false, v: 4, m: TUT.ROCKS[1] - 3, bonks: 1 }), 0.2);
  assert.equal(t.beat, 'bonk2');
  hold(t, F({ off: false, v: 4, m: TUT.ROCKS[1] + 1, bonks: 2 }), 0.05);
  assert.equal(t.beat, 'wobble');
  // beat 5: stood at WOBBLE_FROM, the card; over the log fast, a wobble, saved and gone
  assert.deepEqual(t.take(), { reset: TUT.WOBBLE_FROM });
  assert.deepEqual(t.take(), { card: 'wobble' });
  hold(t, F({ off: false, v: 9.5, m: TUT.LOG - 2, bonks: 2 }), 0.2);
  hold(t, F({ off: false, v: 9.5, m: TUT.LOG + 1, bonks: 2, wob: 1 }), 0.4);
  assert.equal(t.beat, 'wobble', 'wobbling: not yet');
  hold(t, F({ off: false, v: 9, m: TUT.LOG + 5, bonks: 2, wob: 2 }), 0.3);
  assert.equal(t.beat, 'wobble', 'saved, still dying away');
  hold(t, F({ off: false, v: 9, m: TUT.LOG + 9, bonks: 2, wob: 0 }), 0.05);
  assert.equal(t.beat, 'look');
  assert.equal(t.take(), null);
  // beat 6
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

test('the bail in beat 6: the debrief card after the reset, then the playground', () => {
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
  assert.equal(t.beat, 'play', 'the playground, not straight to the finish');
  assert.deepEqual(t.take(), { reset: 'play' });
  assert.equal(t.take(), null);
});

test('a fall puts the board back at the start of the beat', () => {
  for (const [beat, from] of [['go', TUT.START], ['quick', TUT.START], ['bonk1', TUT.BONK_FROM], ['bonk2', TUT.BONK2_FROM], ['wobble', TUT.WOBBLE_FROM], ['bail', TUT.PUSH_FROM]]) {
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

test('the bonk steps: one rock at each pole, a miss at either is tried again there', () => {
  // (the owner: "for the bonk tutorial don't do the two quick rocks in a row, I had no idea what i was doing wrong.  Just do one rock at the first pole and one at the second pole to repeat.")
  assert.deepEqual(TUT.ROCKS, TUT.MARKERS.slice(0, 2), 'a rock at each of the first two poles');
  assert.ok(TUT.ROCKS[1] - TUT.ROCKS[0] > 15, 'not back to back');
  const t = at('bonk2', { m: TUT.ROCKS[0] + 2 });
  assert.equal(t.take(), null);
  hold(t, F({ off: false, v: 4, m: TUT.ROCKS[1] + 9, bonks: 0 }), 0.05); // rode over it: a knock
  assert.deepEqual(t.take(), { reset: TUT.BONK2_FROM });
  assert.match(t.prompt(controlNames()).text, /^Missed it/);
  assert.equal(t.beat, 'bonk2');
  hold(t, F({ off: false, v: 4, m: TUT.ROCKS[1] + 0.5, bonks: 1 }), 0.05);
  assert.equal(t.beat, 'wobble');
  t.beat = 'bonk2';
  assert.match(t.prompt(controlNames()).text, /the rock by the next pole/);
});

test('the speed wobble step: too slow or bonked is tried again; a fall to the wobble too, with a word on easing off', () => {
  // (the owner: "Add another part of the tutorial to explain how hitting a rock, log etc at speed will cause a wobble and how to stop it.")
  const t = at('wobble', { m: 110 });
  t.step(DT, F({ off: false, v: 6, m: TUT.LOG + ROCK_LATE_T, bonks: 0 })); // over it at 13 mph: a knock, no wobble (one frame: main.js then puts the board back)
  assert.deepEqual(t.take(), { reset: TUT.WOBBLE_FROM });
  assert.match(t.prompt(controlNames()).text, /^No wobble: faster, over 20 mph/);
  t.step(DT, F({ off: false, v: 10, m: TUT.LOG + ROCK_LATE_T, bonks: 1 })); // bonked it clean: no wobble either
  assert.deepEqual(t.take(), { reset: TUT.WOBBLE_FROM });
  assert.match(t.prompt(controlNames()).text, /^That was a bonk/);
  hold(t, F({ off: false, v: 10, m: TUT.LOG + 1, bonks: 1, wob: 1 }), 0.3);
  hold(t, F({ off: false, v: 10, m: TUT.LOG + ROCK_LATE_T + 4, bonks: 1, wob: 1 }), 0.3);
  assert.equal(t.take(), null, 'wobbling past the log: the ride decides, no reset');
  hold(t, F({ crashed: true, cause: 'wobble', m: TUT.LOG + 24 }), 1);
  assert.equal(t.onRespawn(), TUT.WOBBLE_FROM);
  assert.equal(t.beat, 'wobble');
  assert.match(t.prompt(controlNames()).text, /^It threw you\. Ease off/);
  // a saved wobble only after this try's own start
  hold(t, F({ off: false, v: 8, m: TUT.LOG - 5, bonks: 1, wob: 2 }), 0.1);
  hold(t, F({ off: false, v: 8, m: TUT.LOG - 4, bonks: 1, wob: 0 }), 0.1);
  assert.equal(t.beat, 'wobble');
  assert.match(t.prompt(controlNames('pad', 'ps')).text, /Lean all the way forward and hit the log \(20 mph or more\), no jump\. When it wobbles, ease off or hold ✕/);
  assert.equal(t.group, 5);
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
  assert.deepEqual(y.wants.pop(), { reset: TUT.BONK2_FROM });
  // steering wide of the rocks is a miss
  const z = at('bonk1');
  hold(z, F({ off: false, v: 4, m: TUT.ROCKS[0] - 3, lat: 3 * TUT.LINE + 1 }), 0.05);
  assert.deepEqual(z.take(), { reset: TUT.BONK_FROM });
});

test('skip moves on one beat (beat 6 to the playground, the playground to the finish), and restart is the very start', () => {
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
    if (beat === 'play' || beat === 'finish') assert.equal(p.step, 'Playground · ride free');
    else assert.match(p.step, new RegExp(`^Step [1-${STEPS}] of ${STEPS} · `));
    assert.ok(['Michelle', 'Pixie'].includes(p.who), beat);
    assert.ok(p.who && !/undefined/.test(p.line + p.text), beat);
    if (!['bail'].includes(beat)) assert.equal(p.who, 'Michelle', `${beat}: Michelle teaches (Pixie is the player)`);
  }
});

test('just Michelle and Pixie: the player rides Pixie, Michelle is the one friend', () => {
  // (the owner: "I was thinking it was just michelle and pixie, no rootbeer.  Michelle just is there to hold pixies hand to get her started.")
  assert.equal(TUTORIAL_RIDER, 'pixie');
  assert.deepEqual(tutorialFriends(), ['michelle']);
  for (const id of ['wobble', 'pushback', 'debrief', 'finish', 'pause']) {
    const c = tutorialCard(id, { friends: ['Michelle', 'Pixie'] });
    assert.ok(!/undefined|\$\{| and  |^ | ,/.test(c.body.join(' ')), id);
  }
  assert.match(tutorialCard('finish').body[0], /^Michelle: “You’re ready to hit the trails, Pixie\./);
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
  for (const id of ['wobble', 'pushback', 'debrief', 'finish', 'pause']) {
    const c = tutorialCard(id);
    assert.ok(c.title && c.body.length && c.buttons.length, id);
    assert.equal(c.buttons.filter((b) => b.primary).length, 1, id);
    assert.ok(c.buttons[0].primary, `${id}: the primary first`);
  }
  assert.deepEqual(tutorialCard('finish').buttons.map((b) => b.id), ['redwood', 'skyline', 'keep', 'again', 'menu']);
  assert.deepEqual(tutorialCard('pause').buttons.map((b) => b.label), ['Resume', 'Skip this step', 'Exit tutorial']);
  assert.deepEqual(tutorialCard('pause', { play: true }).buttons.map((b) => [b.id, b.label]), [['resume', 'Resume'], ['skip', 'Ready for the trail'], ['exit', 'Exit tutorial']]);
  assert.match(tutorialCard('debrief').body[0], /That is what pushback is for: ease off when you feel it\./);
  assert.match(tutorialCard('pushback').body.join(' '), /28 mph/);
  assert.match(tutorialCard('pushback', { metric: true }).body.join(' '), /45 km\/h/);
  // (the owner: "On the explaination of nosedive, make the nosedive word in all caps.  Maybe less text in the explaination as that is a bit much.")
  const push = tutorialCard('pushback').body;
  assert.ok(push.length <= 2 && push.join(' ').length < 170, `short: ${push.join(' ').length} characters`);
  assert.match(push.join(' '), /NOSEDIVE/);
  assert.ok(!/nosedive/.test(push.join(' ')), 'NOSEDIVE in capitals');
  assert.match(tutorialCard('wobble').body.join(' '), /over 20 mph/);
  assert.match(tutorialCard('wobble').body.join(' '), /ease off, or hold Jump/);
  assert.match(tutorialCard('wobble', { metric: true }).body.join(' '), /32 km\/h/);
});

test('Ride the trail: Pixie still, Michelle and Rootbeer along, by day; carried over the reload once, never saved', () => {
  // (the owner: "When they say ride the trail you should still be Pixie and michelle and then add rootbeer as a friend.  and that first ride should be in the daytime not sunset.")
  assert.deepEqual(TUTORIAL_RIDE, { rider: 'pixie', friends: ['michelle', 'rootbeer'], time: 'day' });
  const store = (o = {}) => ({ getItem: (k) => (k in o ? o[k] : null), setItem: () => assert.fail('nothing saved') });
  const ride = store({ [AUTORIDE_KEY]: JSON.stringify(TUTORIAL_RIDE) });
  assert.deepEqual(autoRide(ride), TUTORIAL_RIDE);
  assert.equal(pickTime(new URLSearchParams(''), store({ 'tf-time': 'sunset' }), ride), 'day', 'by day, whatever the saved pick');
  assert.equal(pickTime(new URLSearchParams(''), store({ 'tf-time': 'sunset' }), store()), 'sunset', 'then the saved pick again');
  assert.equal(autoRide(store({ [AUTORIDE_KEY]: '1' })), null, "an older page's flag: no picks");
  assert.equal(autoRide(store({ [AUTORIDE_KEY]: '{bad' })), null);
});

test('the finish: Michelle says take it SLOW, then asks Redwood or Skyline; either one rides the trail in that mode', () => {
  // (the owner: "At the end of the Tutorial Have Michelle tell Pixie she is ready to hit the trails but to take it SLOW to start.  And then maybe ask it she wants Redwood or Skyline mode before heading to the trail")
  const c = tutorialCard('finish', { friends: ['Michelle', 'Pixie'] });
  const body = c.body.join(' ');
  assert.equal(c.body.length, 2);
  assert.ok(c.body.every((p) => p.startsWith('Michelle: “')), 'Michelle says it');
  assert.match(body, /ready to hit the trails, Pixie/);
  assert.match(body, /take it SLOW to start/, 'SLOW in capitals');
  assert.match(body, /Redwood or Skyline\?/);
  assert.match(body, /Redwood tops out at 25 mph/);
  assert.match(tutorialCard('finish', { metric: true }).body.join(' '), /40 km\/h/);
  assert.ok(body.length < 220, `short: ${body.length} characters`);
  assert.deepEqual(c.buttons.slice(0, 2), [
    { id: 'redwood', label: 'Redwood (Easy)', primary: true },
    { id: 'skyline', label: 'Skyline (Advanced)', ride: true },
  ]);
  assert.deepEqual(RIDE_MODES, ['redwood', 'skyline']);
  // the one-time ride carries the pick (main.js leaveTutorial; it also saves it as tf-controls)
  assert.deepEqual(tutorialRide('skyline'), { ...TUTORIAL_RIDE, controls: 'skyline' });
  assert.deepEqual(tutorialRide('redwood'), { ...TUTORIAL_RIDE, controls: 'redwood' });
  assert.equal(tutorialRide('ultra').controls, 'redwood', 'anything else: Redwood');
  const store = (o = {}) => ({ getItem: (k) => (k in o ? o[k] : null), setItem: () => assert.fail('nothing saved') });
  const ride = store({ [AUTORIDE_KEY]: JSON.stringify(tutorialRide('skyline')) });
  assert.equal(autoRide(ride).controls, 'skyline');
  assert.equal(pickTime(new URLSearchParams(''), store({ 'tf-time': 'sunset' }), ride), 'day');
});

test('the lesson itself is always by day, whatever the saved pick, and the saved pick is left alone', () => {
  // (the owner: "I would just do the tutorial with the day time settings.")
  const store = (o = {}) => ({ getItem: (k) => (k in o ? o[k] : null), setItem: () => assert.fail('nothing saved') });
  const sunset = store({ 'tf-time': 'sunset' });
  assert.equal(pickTime(new URLSearchParams('tutorial=1'), sunset, store()), 'day');
  assert.equal(pickTime(new URLSearchParams('tutorial=1&time=sunset'), sunset, store()), 'day', 'even with ?time=sunset');
  assert.equal(pickTime(new URLSearchParams(''), sunset, store()), 'sunset', 'the saved pick, after the lesson');
});

test('the lesson rides away from the sun, by day and at sunset', () => {
  // (the owner: "I would start them facing away from the sun as it is a bit hard to see.")
  const a = tutorialAt(TUT.START);
  const b = tutorialAt(TUT.PUSH_END);
  const along = [(b.x - a.x) / (TUT.PUSH_END - TUT.START), (b.z - a.z) / (TUT.PUSH_END - TUT.START)];
  assert.ok(Math.abs(Math.hypot(...along) - 1) < 1e-9);
  assert.ok(Math.abs(Math.sin(a.yaw) - along[0]) < 1e-9 && Math.abs(Math.cos(a.yaw) - along[1]) < 1e-9, 'stood facing along the line');
  for (const [name, P] of Object.entries(TIME_PRESETS)) {
    const az = (P.sunAzimuth * Math.PI) / 180; // (env.js sunDir: from +z toward +x)
    const toSun = along[0] * Math.sin(az) + along[1] * Math.cos(az);
    assert.ok(toSun < -0.8, `${name}: the sun behind the rider (${toSun.toFixed(2)})`);
  }
  // the lesson's own frame: m along, lat to the left (board +X), head 1 facing along
  const p = tutorialPlace(a.x + 2 * Math.cos(a.yaw), a.z - 2 * Math.sin(a.yaw), {}, a.yaw); // (board +X: (cos, -sin) of its yaw)
  assert.ok(Math.abs(p.m - TUT.START) < 1e-9 && Math.abs(p.lat - 2) < 1e-9 && Math.abs(p.head - 1) < 1e-9);
  assert.ok(Math.abs(tutorialPlace(a.x, a.z, {}, a.yaw + Math.PI).head + 1) < 1e-9, 'facing back: -1');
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

test('the field: a level floor with no trail, no trees and nothing on it but the two rocks and the log', () => {
  withField((f) => {
    assert.ok(f && f.flat === FLD.flat && f.rocks.filter((r) => !r.play).length === 3);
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
        assert.ok(!(o.r > 0) && !(o.q > 0) && (!o.deck || o.deck.field), `no rut, berm or deck at ${dx}, ${dz} (but the playground's timber)`);
        if (r < FLD.flat) {
          assert.ok(Math.abs(L.groundHeight(x, z) - f.h) < 1e-9, 'dead level');
          if (o.deck) continue; // (the playground's timber: tests below)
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
    // the rocks and the log: on the line, at their metres, in obstacleAt and trailObstacles, and nothing else of the world's
    const all = [...TUT.ROCKS, TUT.LOG];
    const rocks = L.trailObstacles(tutorialAt(TUT.PUSH_END + 30).z, tutorialAt(-30).z).filter((ob) => Math.abs(ob.x - FLD.x) < FLD.out && !ob.play);
    assert.deepEqual(rocks.map((ob) => Math.round(tutorialPlace(ob.x, ob.z).m)).sort((p, q) => p - q), all);
    for (const ob of rocks) {
      assert.equal(ob.x, FLD.x);
      const got = {};
      assert.ok(Math.abs(L.obstacleAt(ob.x, ob.z, got) - (ob.type === 'root' ? 0.08 : 0.18)) < 0.001);
      assert.equal(got.ob, ob);
      assert.equal(L.obstacleAt(ob.x + 3, ob.z), 0, 'nothing beside it');
    }
    const log = rocks.find((ob) => ob.type === 'root');
    assert.ok(log && Math.round(tutorialPlace(log.x, log.z).m) === TUT.LOG && L.obstacleAt(log.x + 0.6, log.z) > 0.05, 'the log right across the line');
    for (let m = -20; m < TUT.PUSH_END + 20; m += 0.25) {
      const p = tutorialAt(m);
      if (all.every((r) => Math.abs(r - m) > 1)) assert.equal(L.obstacleAt(p.x, p.z), 0, `nothing at ${m} m`);
    }
    // the marker posts (a look only, no collider): beside each rock and the log, off the line and clear of the bonk path
    assert.equal(f.markers.length, 3);
    for (const p of f.markers) {
      assert.ok(Math.abs(p.x - FLD.x) >= 1.4, 'off the line');
      assert.ok(f.rocks.some((r) => Math.hypot(r.x - p.x, r.z - p.z) < 4), 'beside a lesson rock');
      assert.equal(L.obstacleAt(p.x, p.z), 0);
    }
    assert.ok(TUT.BONK_FROM < TUT.ROCKS[0] - 10 && TUT.ROCKS[0] < TUT.BONK2_FROM && TUT.BONK2_FROM < TUT.ROCKS[1] - 6 && TUT.ROCKS[1] < TUT.WOBBLE_FROM && TUT.WOBBLE_FROM < TUT.LOG - 20 && TUT.LOG + 8 < TUT.PUSH_FROM, 'each beat starts clear of its rocks');
  });
});

test('with no field the world is the world: unchanged everywhere, and outside the field with it laid', () => {
  const pts = [];
  for (let i = 0; i < 400; i++) {
    const z = FLD.z - 1500 + i * 7.5;
    for (const d of [0, 0.7, -3, 26, 900]) pts.push([L.trailX(z) + d, z]);
    pts.push([FLD.x + (i % 20) * 40 - 400, z]); // (round the field too)
  }
  const fx = (x, z) => [L.groundHeight(x, z), L.surfaceHeight(x, z), L.treeDensity(x, z), L.openness(x, z), L.obstacleAt(x, z), L.signDistance(x, z), L.onDeck(x, z), L.tutorialFieldCover(x, z)];
  const before = pts.map(([x, z]) => fx(x, z));
  const list = (lo, hi) => L.trailObstacles(lo, hi).map((ob) => ob.s);
  const obs = list(FLD.z - 1500, FLD.z + 1500);
  assert.equal(L.tutorialField(), null);
  const base0 = L.baseGroundHeight(FLD.x, FLD.z);
  withField((f) => {
    pts.forEach(([x, z], i) => {
      if (Math.hypot(x - f.x, z - f.z) > Math.max(f.out, f.trees[1]) + 1) assert.deepEqual(fx(x, z).slice(0, 7), before[i].slice(0, 7), `outside the field at ${x}, ${z}`);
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
    for (const rock of f.rocks.filter((r) => r.type === 'rock')) {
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
const steerHome = (sim) => Math.max(-1, Math.min(1, 2.6 * (Math.sin(sim.yaw - TUT.YAW) + 0.15 * tutorialPlace(sim.x, sim.z).lat))); // (back onto the line: steer > 0 turns right, away from lat > 0)

test('a ride along the line: over the rocks and the log at 10 mph without a fall, then the pushback run buzzes and nosedives on the floor', () => {
  withField((f) => {
    const sim = stood(TUT.START);
    assert.equal(sim.x, FLD.x);
    assert.ok(Math.abs(sim.y - f.h) < 1e-9);
    let knocks = 0;
    sim.onBonk = () => knocks++;
    for (let t = 0; t < 60 && tutorialPlace(sim.x, sim.z).m < TUT.PUSH_FROM; t += DT2) {
      sim.step(DT2, { thr: Math.max(-1, Math.min(0.85, (4.5 - sim.v) * 0.7)), steer: steerHome(sim), jump: false, kick: 0 });
      assert.ok(!sim.crashed, `no fall (${sim.crashCause}) at ${tutorialPlace(sim.x, sim.z).m.toFixed(1)} m`);
      assert.ok(Math.abs(tutorialPlace(sim.x, sim.z).lat) < 0.5, 'on the line');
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

test('the log wobbles a fast rider: kept pinned it throws them, easing off or holding jump saves it, under 20 mph only a knock', () => {
  withField(() => {
    /** From WOBBLE_FROM, stood still, leaning `lean` until `m` metres past the log, then `after(sim)`; the wobble's events. */
    const go = (lean, after = () => ({}), past = 2) => {
      const sim = stood(TUT.WOBBLE_FROM);
      const r = { events: [], hit: 0, cause: '', buzz: 0 };
      sim.onWobble = (ph) => r.events.push(ph);
      for (let t = 0; t < 20 && !sim.crashed; t += DT2) {
        const m = tutorialPlace(sim.x, sim.z).m;
        const i = m > TUT.LOG + past ? { thr: lean, ...after(sim) } : { thr: lean };
        const v = sim.v;
        sim.step(DT2, { steer: steerHome(sim), jump: false, kick: 0, ...i });
        if (!r.hit && sim.contactAge === 0 && Math.abs(m - TUT.LOG) < 1.5) r.hit = v; // (as it met the log, before the knock)
        if (m < TUT.LOG) r.buzz = Math.max(r.buzz, sim.haptic);
        if (m > TUT.LOG + 40) break;
      }
      r.cause = sim.crashCause || '';
      return r;
    };
    const pinned = go(1);
    assert.ok(pinned.hit * 2.237 > 21, `flat out from WOBBLE_FROM: over 20 mph at the log (${(pinned.hit * 2.237).toFixed(1)})`);
    assert.equal(pinned.buzz, 0, 'and under the buzz: pushback is the step after next');
    assert.deepEqual(pinned.events, ['start']);
    assert.equal(pinned.cause, 'wobble', 'kept pinned: thrown');
    const eased = go(1, () => ({ thr: 0.2 }));
    assert.deepEqual(eased.events, ['start', 'saved']);
    assert.equal(eased.cause, '');
    const crouched = go(1, () => ({ jump: true }));
    assert.deepEqual(crouched.events, ['start', 'saved'], 'holding jump saves it');
    assert.equal(crouched.cause, '');
    const slow = go(0.35);
    assert.ok(slow.hit * 2.237 < 20 && !slow.events.length && !slow.cause, `under 20 mph (${(slow.hit * 2.237).toFixed(1)}): a knock, no wobble`);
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

// --- The playground (the owner: "In the tutorial, after they finish everything have some pole to go around, put the signs
// with the instructions around for them to refresh, have some rocks to bonk, have some of the skills stuff around.  a small
// loop trail...  Just a little safe playground.")

test('the playground: after the debrief, ridden free (no lesson), falls back onto the loop, Ready for the trail is the finish card, Keep riding comes back', () => {
  const t = at('bail');
  hold(t, F({ crashed: true, cause: 'nosedive', v: 5, m: TUT.PUSH_FROM + 105 }), 1);
  t.onRespawn();
  assert.equal(t.beat, 'debrief');
  while (t.take());
  t.closeCard('debrief');
  assert.equal(t.beat, 'play');
  assert.deepEqual(t.take(), { reset: 'play' });
  hold(t, F({ off: false, v: 9, m: -60, lat: 70, r: 120, haptic: 1, bonks: 4 }), 3);
  assert.equal(t.beat, 'play', 'nothing to finish: ride as long as you like');
  assert.equal(t.take(), null);
  hold(t, F({ crashed: true, cause: 'rock', r: 120 }), 1);
  assert.equal(t.onRespawn(), 'spot', 'a fall: back onto the loop near where it happened');
  hold(t, F({ off: false, v: 5, r: FLD.flat + TUT.WANDER + 5 }), 0.05);
  assert.deepEqual(t.take(), { reset: 'play' }, 'off the floor: back to the playground');
  assert.equal(t.note, '', 'no "back to the lesson"');
  while (t.take());
  // Ready for the trail (the strip's button, the pause card's): the finish card; Keep riding: back, where the board is
  t.skip(F());
  assert.equal(t.beat, 'finish');
  assert.deepEqual(t.take(), { card: 'finish' });
  t.keepPlaying();
  assert.equal(t.beat, 'play');
  assert.equal(t.take(), null, 'no reset');
  // the pushback step skipped: the playground too
  const u = at('push');
  u.skip(F());
  assert.equal(u.beat, 'play');
  const p = t.prompt(controlNames('touch'), ['Michelle', 'Pixie'], {});
  assert.equal(p.step, 'Playground · ride free');
  // (the owner: "For this tip, make the bold text just be: Play around in the skill park to get the hang of the controls.")
  const tip = 'Play around in the skill park to get the hang of the controls.';
  assert.equal(p.text, tip);
  assert.equal(t.prompt(controlNames('pad', 'ps'), undefined, {}).text, tip);
  assert.equal(t.prompt(controlNames('keys'), undefined, {}).text, tip);
  assert.equal(p.line, 'Now play! Lap it as long as you like.');
});

test('the playground loop: on the floor, clear of the lesson line, round trip of its own frame; spots clear of everything', () => {
  for (let k = 0; k < 400; k++) {
    const tt = (k / 400) * PLAY.LENGTH;
    const p = playgroundAt(tt);
    const q = playgroundPlace(p.x, p.z);
    assert.ok(Math.abs(q.d) < 1e-9 && Math.abs(((q.t - tt + PLAY.LENGTH * 1.5) % PLAY.LENGTH) - PLAY.LENGTH / 2) < 1e-6, `round trip at ${tt}`);
    for (const d of [-8, 8]) assert.ok(Math.hypot(p.x - d - FLD.x, p.z - FLD.z) < FLD.flat - 30, 'well inside the floor');
    assert.ok(FLD.x - p.x > 40, 'well clear of the lesson line (and its pushback run)');
  }
  assert.ok(PLAY.LENGTH > 200 && PLAY.LENGTH < 300, `a small loop (${PLAY.LENGTH.toFixed(0)} m)`);
  const def = playgroundDef();
  const things = [...def.rocks, ...def.poles, ...def.signs];
  for (const sk of def.skills) for (let u = 0; u <= 10; u += 0.5) things.push({ x: sk.x0 + sk.ux * u, z: sk.z0 + sk.uz * u });
  for (const tt of PLAY.SPOTS) {
    const p = playgroundAt(tt);
    for (const q of things) assert.ok(Math.hypot(q.x - p.x, q.z - p.z) > 3.5, `spot ${tt} clear`);
    // a fall just past a spot comes back to it
    const a = playgroundAt(tt + 3);
    assert.equal(playgroundSpot(a.x + 2, a.z).z, p.z);
  }
  // the signs: the lesson's faces (and PUSHBACK, WOBBLE), all outside the loop, facing back at whoever comes
  assert.deepEqual(def.signs.map((g) => g.kind).sort(), ['skills', 'tut-bonk', 'tut-jump', 'tut-lean', 'tut-look', 'tut-push', 'tut-steer', 'tut-taunt', 'tut-wobble']);
  for (const g of def.signs) assert.ok(playgroundPlace(g.x, g.z).d > 6, 'outside the loop');
  assert.deepEqual(def.skills.map((q) => q.kind), ['seesaw', 'skinny', 'log', 'seesaw', 'beam'], 'gentle timber: no drop');
  assert.equal(def.rocks.filter((r) => !r.mid).length, 2);
  assert.equal(def.rocks.filter((r) => r.mid && r.kind !== 'root').length, 5);
  assert.equal(def.rocks.filter((r) => r.mid && r.kind === 'root').length, 3);
  // the start (the owner: "start pixie after the skill items so she can warm up more"): past the end of the last timber,
  // a spot, on the -z straight (the sun behind), with a long run before the first pole
  const lastEnd = Math.max(...def.skills.filter((q) => !q.mid).map((q) => { const sk = playgroundPlace(q.x0, q.z0).t; return sk + 10; }));
  assert.ok(PLAY.START > lastEnd && PLAY.START < 2 * PLAY.half, `the start ${PLAY.START} past the timber (${lastEnd})`);
  assert.ok(PLAY.SPOTS.includes(PLAY.START));
  assert.ok(PLAY.POLES[0] - PLAY.START > 60, 'a warm-up before the poles');
  // the poles (the owner: "remove every other pole so they are spaced more"): three, 16 m apart
  assert.deepEqual(PLAY.POLES.slice(1).map((v, i) => v - PLAY.POLES[i]), [16, 16]);
});

test('the playground\'s middle: things to bonk and ride over, on the flat bare middle, clear of the lap line and the start', () => {
  // (the owner: "yes I want to add some things to bonk and ride over in the middle as well")
  const def = playgroundDef();
  const mids = [...def.rocks.filter((r) => r.mid)];
  for (const k of def.skills.filter((q) => q.mid)) for (let u = -1; u <= skillLen(k.kind) + 1; u += 0.5) mids.push({ x: k.x0 + k.ux * u, z: k.z0 + k.uz * u });
  assert.ok(mids.length > 8);
  const start = playgroundAt(PLAY.START);
  for (const q of mids) {
    const d = playgroundPlace(q.x, q.z).d;
    assert.ok(d < -10, `inside the loop, well clear of its line (${d.toFixed(1)} m)`);
    assert.ok(Math.hypot(q.x - start.x, q.z - start.z) > 15, 'clear of the start (Pixie, and Michelle 3 m outside her)');
    for (const t of PLAY.SPOTS) { const p = playgroundAt(t); assert.ok(Math.hypot(q.x - p.x, q.z - p.z) > 10, 'clear of every spot'); }
  }
  withField((f) => {
    // laid as the loop's: in obstacleAt and trailObstacles (physics and the drawing read the same list), on the bare dirt
    const rs = f.rocks.filter((r) => r.mid);
    assert.equal(rs.length, 8);
    for (const r of rs) {
      assert.ok(L.obstacleAt(r.x, r.z) > 0.07, r.authored);
      assert.ok(L.trailObstacles(r.z - 0.01, r.z + 0.01).includes(r), r.authored);
      assert.equal(L.tutorialFieldCover(r.x, r.z), 2, 'on the bare middle');
      assert.equal(L.groundHeight(r.x, r.z), f.h, 'on the flat floor');
    }
    // the timber: level, its surface never steps along it (up and off at each end), the dirt beside it bare
    for (const k of f.skills.filter((q) => q.k.startsWith('tut:play-mid'))) {
      assert.ok(k.y0 === f.h && k.grade === 0);
      let prev = null;
      let top = 0;
      const o = { deck: null };
      for (let u = -3; u <= k.L + 3; u += 0.02) {
        const h = L.surfaceHeight(k.x0 + k.ux * u, k.z0 + k.uz * u, o);
        if (prev !== null) assert.ok(Math.abs(h - prev) < STEP_MAX, `${k.kind}: no step at ${u.toFixed(2)}`);
        prev = h;
        top = Math.max(top, h - f.h);
      }
      assert.ok(top > 0.25, `${k.kind} up off the floor (${top.toFixed(2)} m)`);
    }
  });
});

test('riding the middle: down its spine at 10 mph over the rocks, the roots, the seesaw and the beam without a fall', () => {
  withField(() => {
    const pix = new BoardSim([{ kind: 'sign', collide: L.signCollide, panel: L.signPanelCollide }], 0);
    pix.reset(PLAY.z - 40, { x: PLAY.x, z: PLAY.z - 40, yaw: 0 });
    const decks = new Set();
    let bumps = 0;
    for (let t = 0; t < 40 && pix.z < PLAY.z + 38; t += DT2) {
      const want = Math.atan2(PLAY.x - pix.x, 4);
      pix.step(DT2, { thr: Math.max(-1, Math.min(0.85, (4.5 - pix.v) * 0.7)), steer: Math.max(-1, Math.min(1, 2.6 * Math.sin(pix.yaw - want))), jump: false, kick: 0 });
      if (pix.deck) decks.add(pix.deck.kind);
      if (L.obstacleAt(pix.x, pix.z) > 0.02) bumps++;
      assert.ok(!pix.crashed, `no fall (${pix.crashCause}) at z ${(pix.z - PLAY.z).toFixed(1)}`);
    }
    assert.ok(pix.z >= PLAY.z + 38, 'all the way down');
    assert.deepEqual([...decks].sort(), ['beam', 'seesaw']);
    assert.ok(bumps > 0, 'over the rocks and roots');
  });
});

test('the playground: a dirt ring round a flat, bare middle (no cards), grass outside', () => {
  // (the owner: "I wanted the trail around in a circle like you had it, but in the middle make it the darker dirt or green
  // grass with no flowers or grass objects, just totally flat")
  withField((f) => {
    let n = 0;
    for (let dx = -PLAY.R; dx < PLAY.R; dx += 1.3) {
      for (let dz = -PLAY.half - PLAY.R; dz < PLAY.half + PLAY.R; dz += 1.7) {
        const x = PLAY.x + dx;
        const z = PLAY.z + dz;
        const d = playgroundPlace(x, z).d;
        if (d > 0) continue; // (inside the ring's centre line)
        n++;
        assert.equal(L.tutorialFieldCover(x, z), 2, `bare at ${dx.toFixed(1)}, ${dz.toFixed(1)}`);
        const g = { t: Infinity };
        assert.equal(L.groundHeight(x, z, g), f.h, 'totally flat: the floor, exactly');
        if (d < -PLAY.HALF_W - 1) assert.ok(g.t > L.TRAIL_HALF_WIDTH * 1.5, `the middle is not the trail's paint (${dx.toFixed(1)}, ${dz.toFixed(1)}: ${g.t.toFixed(2)})`);
      }
    }
    assert.ok(n > 800, `the whole middle sampled (${n})`);
    // the ring: trail paint all round, distinct from the middle and the outside
    for (let k = 0; k < 200; k++) {
      const p = playgroundAt((k / 200) * PLAY.LENGTH);
      const g = { t: Infinity };
      L.groundHeight(p.x, p.z, g);
      assert.ok(g.t < 0.01, 'the ring is trail');
      // a little way outside: the field's short grass again
      const x = p.x - Math.cos(p.yaw) * 4;
      const z = p.z + Math.sin(p.yaw) * 4;
      if (PLAY.ROCKS.some((r) => Math.hypot(playgroundAt(r).x - x, playgroundAt(r).z - z) < 7)) continue; // (bare round a rock)
      assert.equal(L.tutorialFieldCover(x, z), 1);
    }
  });
});

test('the playground laid: level timber, signs that stop a rider, dirt paint only, nothing without the field', () => {
  const sk = PLAY.SKILLS[0];
  const p0 = playgroundAt(sk[1] + 3);
  const sign = playgroundDef().signs[0];
  assert.equal(L.surfaceHeight(p0.x, p0.z, { deck: null }), L.groundHeight(p0.x, p0.z), 'no field: no timber');
  assert.equal(L.signCollide(sign.x, sign.z, 0.3, {}), null, 'no field: no sign');
  assert.equal(L.onDeck(p0.x, p0.z), false, 'no field: no planks');
  withField((f) => {
    assert.equal(f.skills.length, 5);
    for (const k of f.skills) assert.ok(k.y0 === f.h && k.grade === 0 && k.field);
    assert.deepEqual(L.sectionSkills(), f.skills, 'drawn and avoided as a section\'s timber (skills.js, skillplan.js)');
    // round the loop along its centre: the riding surface never steps, up onto each piece of timber and off it
    let prev = null;
    let top = 0;
    const o = { deck: null };
    for (let tt = 0; tt < PLAY.LENGTH; tt += 0.02) {
      const p = playgroundAt(tt);
      const h = L.surfaceHeight(p.x, p.z, o);
      if (prev !== null) assert.ok(Math.abs(h - prev) < STEP_MAX, `no step at ${tt.toFixed(2)}`);
      prev = h;
      top = Math.max(top, h - f.h);
      assert.ok(Math.abs(L.groundHeight(p.x, p.z) - f.h) < 1e-9, 'the floor itself level under the loop');
      const g = {};
      L.groundHeight(p.x, p.z, g);
      assert.ok(g.t < 0.01, 'dirt on the loop (terrain.js)');
    }
    assert.ok(top > 0.4 && top < 0.6, `up on the timber (${top.toFixed(2)} m)`);
    assert.equal(L.onDeck(p0.x, p0.z), true, 'the seesaw\'s planks (the bridge sound)');
    assert.equal(L.tutorialFieldCover(p0.x + 0.3, p0.z), 2, 'no grass on the dirt');
    assert.ok(L.signCollide(sign.x, sign.z + 0.1, 0.3, {}), 'a post to run into');
    assert.ok(L.signDistance(sign.x + 1, sign.z) < 1.1);
    // the rocks: in obstacleAt, on the loop
    for (const r of f.rocks.filter((q) => q.play && !q.mid)) assert.ok(Math.abs(playgroundPlace(r.x, r.z).d) < 1e-9 && L.obstacleAt(r.x, r.z) > 0.17);
    assert.equal(f.poles.length, PLAY.POLES.length + PLAY.ROCKS.length);
  });
});

test('riding the loop: Pixie laps it at 10 mph over the timber and the rocks without a fall, Michelle beside her never goes down', () => {
  withField(() => {
    const def = tutorialFieldDef();
    const colliders = [{ kind: 'sign', collide: L.signCollide, panel: L.signPanelCollide }];
    const pix = new BoardSim(colliders, 0);
    const a = playgroundAt(PLAY.START);
    pix.reset(a.z, a);
    const b = new Buddy(0);
    b.sim.colliders = colliders;
    b.field = def;
    b.place(pix);
    const follow = (s) => {
      const q = playgroundPlace(s.x, s.z);
      const p = playgroundAt(q.t + 3.5);
      const want = Math.atan2(p.x - s.x, p.z - s.z);
      return Math.max(-1, Math.min(1, 2.6 * Math.sin(s.yaw - want)));
    };
    let ridden = 0;
    let last = playgroundPlace(pix.x, pix.z).t;
    let offMax = 0;
    let decks = new Set();
    let minD = Infinity;
    for (let t = 0; t < 150 && ridden < 2 * PLAY.LENGTH; t += DT2) {
      pix.step(DT2, { thr: Math.max(-1, Math.min(0.85, (4.5 - pix.v) * 0.7)), steer: follow(pix), jump: false, kick: 0 });
      b.step(DT2, pix);
      separate(pix, [b.sim]);
      const q = playgroundPlace(pix.x, pix.z);
      ridden += ((q.t - last + PLAY.LENGTH * 1.5) % PLAY.LENGTH) - PLAY.LENGTH / 2;
      last = q.t;
      offMax = Math.max(offMax, Math.abs(q.d));
      if (pix.deck) decks.add(pix.deck.kind);
      minD = Math.min(minD, Math.hypot(b.sim.x - pix.x, b.sim.z - pix.z));
      assert.ok(!pix.crashed, `Pixie: no fall (${pix.crashCause}) at ${q.t.toFixed(1)} m round`);
      assert.ok(!b.sim.crashed, `Michelle: no fall (${b.sim.crashCause}) at ${q.t.toFixed(1)} m round`);
    }
    assert.ok(ridden >= 2 * PLAY.LENGTH, `two laps (${ridden.toFixed(0)} m)`);
    assert.deepEqual([...decks].sort(), ['log', 'seesaw', 'skinny'], 'over every piece of timber');
    assert.ok(offMax < 0.6, `on the dirt (${offMax.toFixed(2)} m off)`);
    assert.ok(minD >= RIDER_SPACE - 0.05, `never through her (${minD.toFixed(2)} m)`);
    assert.ok(Math.hypot(b.sim.x - pix.x, b.sim.z - pix.z) < 8, 'Michelle kept up');
  });
});

test('tutorial.js stays headless: no three.js, no DOM', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/tutorial.js', import.meta.url), 'utf8');
  assert.ok(!/from 'three'|document\.|window\.|localStorage/.test(src));
});

test('the spoken lines: every key a beat, card or note of the lesson, recorded word for word for its speaker; strip lines as shown', async () => {
  const { TUTORIAL_VOICE, tutorialVoice } = await import('../src/tutorial.js');
  const { readFileSync } = await import('node:fs');
  const voices = JSON.parse(readFileSync(new URL('../public/assets/voices/voices.json', import.meta.url), 'utf8'));
  const ids = [tutorialFriends()[0], TUTORIAL_RIDER];
  const NOTES = ['missed', 'room', 'field', 'again', 'slow', 'bonked', 'wobbled'];
  const CARDS = ['wobble', 'pushback', 'debrief', 'finish'];
  const plain = (s) => s.replace(/[’‘]/g, "'").replace(/…/g, '...');
  const t = new Tutorial();
  const names = controlNames();
  const events = new Set();
  for (const [key, [who, event, text]] of Object.entries(TUTORIAL_VOICE)) {
    const [kind, id] = key.includes(':') ? key.split(':') : ['beat', key];
    assert.ok(kind === 'beat' ? BEATS.includes(id) : kind === 'card' ? CARDS.includes(id) : kind === 'note' && NOTES.includes(id), `${key}: a beat, card or note`);
    assert.ok(!events.has(event), `${event}: one key each`);
    events.add(event);
    const v = tutorialVoice(key, ids);
    assert.deepEqual(v, { character: ids[who], event, text });
    const rec = voices[v.character].lines[event];
    assert.ok(rec && rec.length === 1, `${key}: recorded for ${v.character}`);
    assert.equal(rec[0].text, text);
    assert.ok(rec[0].d > 0.5 && rec[0].d < (key === 'card:finish' ? 13 : 8), `${key}: ${rec[0].d} s`); // (the finish card's two parts: the longest)
    if (kind === 'beat') {
      // a beat's line is the strip's line, said by the one the strip names
      t.beat = id;
      const p = t.prompt(names, ['Michelle', 'Pixie']);
      assert.equal(plain(p.line), text, `${key}: the strip's words`);
      assert.equal(p.who, who ? 'Pixie' : 'Michelle');
    }
  }
  // the finish card (the owner: "At the end of the Tutorial Have Michelle tell Pixie she is ready to hit the trails but to
  // take it SLOW to start.  And then maybe ask it she wants Redwood or Skyline mode before heading to the trail"): Michelle
  // says both parts as it opens; its strip beat has no line of its own (the card opens at once)
  const fin = tutorialVoice('card:finish', ids);
  assert.equal(fin.character, 'michelle');
  for (const w of ['ready to hit the trails', 'SLOW', 'Redwood or Skyline', 'NOSEDIVE', 'Skyline is full speed']) assert.ok(fin.text.includes(w), w);
  assert.equal(tutorialVoice('finish', ids), null);
  // no recording, no line: a key not in the table, or a speaker with none
  assert.equal(tutorialVoice('nope', ids), null);
  assert.equal(voices.rootbeer.lines.tutOn, undefined);
});
