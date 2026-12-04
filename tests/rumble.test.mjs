// src/rumble.js: the haptic table and mixer, driven with a fake clock and a fake gamepad actuator.
// What must hold: effects fire with their magnitudes, nothing passes MAX however much adds up,
// cooldowns hold, every send is short (a stopped game cannot leave a motor running), stop() zeros
// it, and phones get their vibration only when there is no gamepad.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Rumble, EFFECTS, MAX, SEND_MS, BUZZ_ON, BUZZ_MIN } from '../src/rumble.js';

function rig(opts = {}) {
  let t = 1000;
  const calls = [];
  const actuator = {
    playEffect: (type, p) => {
      calls.push({ type, ...p });
      return Promise.resolve('complete');
    },
    reset: () => {
      calls.push({ type: 'reset' });
      return Promise.resolve('complete');
    },
  };
  const vib = [];
  const r = new Rumble({ now: () => t, vibrate: (ms, kind) => vib.push([ms, kind]), ...opts });
  r.pad = { vibrationActuator: actuator };
  const advance = (ms, step = 16) => {
    for (let i = 0; i < ms; i += step) {
      t += step;
      r.update();
    }
  };
  return { r, calls, vib, advance, at: () => t, setT: (v) => (t = v) };
}

test('a one-shot sends its first segment at once, then lets go when it ends', () => {
  const { r, calls, advance } = rig();
  assert.equal(r.play('select'), true);
  const [s, w] = [EFFECTS.select.seg[0][1], EFFECTS.select.seg[0][2]];
  assert.equal(calls.length, 1);
  assert.equal(calls[0].type, 'dual-rumble');
  assert.ok(Math.abs(calls[0].strongMagnitude - s) < 1e-9 && Math.abs(calls[0].weakMagnitude - w) < 1e-9);
  assert.equal(calls[0].duration, EFFECTS.select.seg[0][0], 'a lone one-shot is sent for exactly its length');
  advance(200);
  assert.equal(calls.at(-1).type, 'reset', 'the motors are reset once it is over');
  assert.deepEqual(r.sent, [0, 0]);
});

test('scale sets the strength; nothing ever passes MAX however much adds up', () => {
  const { r, calls } = rig();
  r.play('land', 0.5);
  assert.ok(Math.abs(calls[0].strongMagnitude - 0.35) < 1e-9);
  r.set('buzz', 1);
  r.play('crash', 1);
  r.play('maxBonk', 2);
  r.set('wobble', 1, 0.2);
  r.update(true);
  for (const c of calls.filter((c) => c.type === 'dual-rumble')) {
    assert.ok(c.strongMagnitude <= MAX + 1e-9 && c.weakMagnitude <= MAX + 1e-9, JSON.stringify(c));
  }
  assert.equal(calls.at(-1).strongMagnitude, MAX);
});

test('cooldowns: the focus tick cannot machine-gun, and unknown or zero effects do nothing', () => {
  const { r, calls, advance } = rig();
  assert.equal(r.play('focus'), true);
  assert.equal(r.play('focus'), false, 'too soon');
  advance(48);
  assert.equal(r.play('focus'), true);
  assert.equal(r.play('nope'), false);
  assert.equal(r.play('land', 0), false);
  assert.ok(calls.filter((c) => c.type === 'dual-rumble').length <= 2);
});

test('a lasting channel is sent in short slices, refreshed, and never left running', () => {
  const { r, calls, advance } = rig();
  r.set('preload', 1);
  r.update();
  advance(1000);
  const sends = calls.filter((c) => c.type === 'dual-rumble');
  assert.ok(sends.length >= 8 && sends.length <= 40, `${sends.length} sends in a second`);
  for (const c of sends) assert.ok(c.duration <= SEND_MS, `duration ${c.duration}`);
  assert.ok(Math.abs(sends.at(-1).strongMagnitude - 0.26) < 1e-9);
  r.set('preload', 0);
  advance(32);
  assert.equal(calls.at(-1).type, 'reset');
  const n = calls.length;
  advance(500);
  assert.equal(calls.length, n, 'nothing more is sent while all is quiet');
});

test('the buzz pulses with the cadence the phone always had; a wobble alternates its motors', () => {
  const { r, calls, advance } = rig();
  r.set('buzz', 0);
  advance(200);
  assert.equal(calls.length, 0, 'no buzz at level 0: no rumble while cruising');
  r.set('buzz', 1);
  r.update();
  const on = calls.length;
  advance(300, 10);
  const kinds = calls.slice(on - 1).map((c) => (c.type === 'reset' ? 0 : c.strongMagnitude > 0.5 ? 1 : 0));
  assert.ok(kinds.includes(1) && kinds.includes(0), 'on and off within 300 ms at full level');
  r.stop();
  const a = new Rumble({ now: () => 0 });
  a.set('wobble', 1, 0.1);
  const first = a.mix(0);
  a.set('wobble', 1, 0.6);
  const second = a.mix(0);
  assert.ok(first.strong > first.weak && second.weak > second.strong);
});

test('stop() zeros the motors at once and forgets every channel and one-shot', () => {
  const { r, calls, advance } = rig();
  r.set('buzz', 1);
  r.set('siren', 1);
  r.play('crash');
  r.stop();
  assert.equal(calls.at(-1).type, 'reset');
  assert.deepEqual(r.sent, [0, 0]);
  const n = calls.length;
  advance(600);
  assert.equal(calls.length, n);
});

test('an actuator without reset() or playEffect: the older pulse(), and a zero to stop', () => {
  let t = 0;
  const pulses = [];
  const r = new Rumble({ now: () => t });
  r.pad = { hapticActuators: [{ pulse: (v, ms) => (pulses.push([v, ms]), Promise.resolve(true)) }] };
  r.play('bonk', 1);
  assert.deepEqual(pulses[0], [EFFECTS.bonk.seg[0][1], EFFECTS.bonk.seg[0][0]]);
  r.stop();
  assert.equal(pulses.at(-1)[0], 0);
  // and an actuator with playEffect only: a zero effect stands in for reset()
  const effects = [];
  const q = new Rumble({ now: () => t });
  q.pad = { vibrationActuator: { playEffect: (type, p) => (effects.push(p), Promise.resolve()) } };
  q.play('select');
  q.stop();
  assert.equal(effects.at(-1).strongMagnitude, 0);
});

test('a rejected or throwing actuator never breaks the game', async () => {
  let t = 0;
  const r = new Rumble({ now: () => t });
  r.pad = { vibrationActuator: { playEffect: () => Promise.reject(new Error('preempted')), reset: () => Promise.reject(new Error('x')) } };
  r.play('crash');
  t += 1000;
  r.update();
  r.pad = {
    vibrationActuator: {
      playEffect: () => {
        throw new Error('boom');
      },
    },
  };
  t += 1000;
  assert.doesNotThrow(() => r.play('crash'));
  await new Promise((res) => setTimeout(res, 10)); // an unhandled rejection would fail the suite here
});

test('phones: one-shots with a phone time vibrate (rate limited) only when no gamepad is there', () => {
  const { r, vib, advance } = rig();
  r.play('beep');
  assert.equal(vib.length, 0, 'a gamepad is there: it rumbles instead');
  r.pad = null;
  advance(500);
  r.play('beep');
  assert.deepEqual(vib.at(-1), [EFFECTS.beep.phone, 'beep']);
  r.play('focus');
  assert.equal(vib.length, 1, 'menu ticks do not vibrate a phone');
  r.play('land', 1);
  assert.equal(vib.length, 1, 'too soon after the last');
  advance(200);
  r.play('land', 1);
  assert.equal(vib.length, 2);
  r.set('buzz', 1);
  advance(400, 10);
  assert.ok(vib.filter((v) => v[1] === 'buzz').length >= 2, 'the buzz pulses the phone');
  assert.ok(vib.filter((v) => v[1] === 'buzz').every((v) => v[0] >= BUZZ_ON && v[0] <= BUZZ_ON + 30));
});

// The owner: "Also there is no haptic feedback in the controller when I hit pushback." The beep was 70 ms
// at 0.12 / 0.5 and the buzz began with 40 ms pulses: both under what a real pad's motors make you feel.
test('pushback is felt on a pad: the beep is a firm pulse of 120 ms or more, held without a gap; the buzz is clear from its first moment', () => {
  const [[ms, strong, weak]] = EFFECTS.beep.seg;
  assert.ok(EFFECTS.beep.seg.reduce((a, s) => a + s[0], 0) >= 120, 'long enough for a motor to spin up and be felt');
  assert.ok(strong >= 0.4 && weak >= 0.6, `well over the motors' floor (${strong} / ${weak})`);
  // a one-shot longer than SEND_MS is sent again before its first send runs out: the motors never stop in it
  const { r, calls, advance, at } = rig();
  const t0 = at();
  r.play('beep');
  let covered = t0;
  const sends = [];
  for (let i = 0; i < 20; i++) {
    for (const c of calls.slice(sends.length)) sends.push({ ...c, at: at() });
    advance(16);
  }
  for (const c of sends) {
    if (c.type !== 'dual-rumble') break;
    assert.ok(c.at <= covered + 1, `a gap before the send at ${c.at - t0} ms`);
    assert.ok(c.duration <= SEND_MS);
    covered = c.at + c.duration;
  }
  assert.ok(covered - t0 >= ms, `the beep held ${covered - t0} ms of its ${ms}`);
  assert.equal(calls.at(-1).type, 'reset', 'and it lets go when it is over');
  // the buzz just over 25 mph (sim.haptic a hair over 0): BUZZ_ON ms at BUZZ_MIN, not a ramp from nothing
  const b = rig();
  b.r.set('buzz', 0.01);
  b.r.update();
  const first = b.calls[0];
  assert.ok(first.strongMagnitude >= BUZZ_MIN[0] - 1e-9 && first.weakMagnitude >= BUZZ_MIN[1] - 1e-9, JSON.stringify(first));
  assert.ok(BUZZ_MIN[0] >= 0.25 && BUZZ_MIN[1] >= 0.35 && BUZZ_ON >= 60);
  let on = 0;
  for (let t = 0; t < 400; t += 5) if (b.r.mix(b.at() + t).strong > 0) on += 5;
  assert.ok(on >= BUZZ_ON, `on ${on} ms of the first 400`);
});

test('?nohaptics: a disabled rumble does nothing at all', () => {
  const { calls, vib } = rig();
  const r = new Rumble({ now: () => 0, enabled: false, vibrate: (ms) => vib.push(ms) });
  r.pad = { vibrationActuator: { playEffect: (t, p) => calls.push(p) } };
  assert.equal(r.play('crash'), false);
  r.set('buzz', 1);
  r.update();
  r.stop();
  assert.equal(calls.length, 0);
  assert.equal(vib.length, 0);
});

test('a fall is felt once: by its damage when it cost health, else by its speed; a rut by its kick', async () => {
  const { fallFeel, damageScale, rutScale } = await import('../src/rumble.js');
  assert.equal(fallFeel(18, 6.7)[0], 'damage');
  assert.equal(fallFeel(0, 6.7)[0], 'crash', 'no damage (health off): the crash thump by speed');
  assert.ok(damageScale(24) > damageScale(18) && damageScale(18) > 0.6, 'more damage, a harder thump');
  assert.equal(damageScale(100), 1);
  assert.equal(fallFeel(0, 13.4)[1], 1, 'a 30 mph nosedive: the full thump');
  assert.ok(rutScale(0.02) < rutScale(0.1) && rutScale(0.2) === 1);
  // the damage effect at full scale never passes MAX
  const { r, calls } = rig();
  r.play(...fallFeel(100, 0));
  r.play('crash', 1);
  for (const c of calls) if (c.type === 'dual-rumble') assert.ok(c.strongMagnitude <= MAX && c.weakMagnitude <= MAX);
  assert.ok(EFFECTS.damage.seg.length >= 3, 'a heavy thump, fading');
});
