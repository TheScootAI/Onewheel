// Who says what on the ride (src/chatter.js). The owner asked for comments when people fall and
// fun noises on a bonk, but the tyre on dirt is the sound they love: chatter has to stay sparse.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Chatter, EVENTS, HEAR_DIST, NONVERBAL } from '../src/chatter.js';

const CHARS = ['michelle', 'trooper', 'gent', 'rootbeer', 'mannequin'];
/** Every character has every event, three variants each, `d` seconds long. */
function bank(d = 1.2) {
  const b = {};
  for (const c of CHARS) {
    b[c] = {};
    for (const e of EVENTS) b[c][e] = [0, 1, 2].map((v) => ({ t: v * 2, d: NONVERBAL.has(e) ? 0.4 : d, text: `${c} ${e} ${v}` }));
  }
  return b;
}
const riding = (over = {}) => ({ riding: true, player: 'michelle', friends: ['trooper', 'gent'], dist: [6, 9], down: [false, false], ...over });
const DT = 1 / 60;
/** Step `seconds`, collecting every line said, with the time it started. */
function run(ch, seconds, state = riding(), out = []) {
  for (let t = 0; t < seconds; t += DT) {
    const line = ch.update(DT, typeof state === 'function' ? state(ch.now) : state);
    if (line) out.push({ ...line, at: ch.now });
  }
  return out;
}

test('player crash: their own ouch at once, then a friend comments', () => {
  const ch = new Chatter(bank(), 3);
  ch.event({ type: 'crash', who: 'player', cause: 'rock' });
  const said = run(ch, 4);
  assert.equal(said[0].event, 'ouch');
  assert.equal(said[0].who, 'player');
  assert.equal(said[0].character, 'michelle');
  assert.equal(said[0].text, '', 'noises have no subtitle');
  assert.ok(said[0].at < 0.05);
  assert.equal(said[1].event, 'otherFall');
  assert.ok(said[1].who === 0 || said[1].who === 1);
  assert.ok(said[1].at > 1.4 && said[1].at < 1.7, `comment at ${said[1].at}`);
  assert.ok(said[1].text.startsWith(said[1].character + ' otherFall'));
  assert.equal(said.length, 2);
});

test('riding into water is commented on as water', () => {
  const ch = new Chatter(bank(), 5);
  ch.event({ type: 'crash', who: 'player', cause: 'water' });
  const said = run(ch, 4);
  assert.deepEqual(said.map((l) => l.event), ['ouch', 'otherWater']);
});

test("a friend's fall: their ouch, then they or the other friend (or nobody) comment, never the player", () => {
  const counts = { selfFall: 0, otherFall: 0, none: 0 };
  for (let seed = 1; seed < 200; seed++) {
    const ch = new Chatter(bank(), seed);
    ch.event({ type: 'crash', who: 0, cause: 'nosedive' });
    const said = run(ch, 5);
    assert.equal(said[0].event, 'ouch');
    assert.equal(said[0].who, 0);
    if (said.length === 1) counts.none++;
    else {
      assert.equal(said.length, 2);
      counts[said[1].event]++;
      if (said[1].event === 'selfFall') assert.equal(said[1].who, 0);
      else assert.equal(said[1].who, 1, 'the other friend comments, not the one who fell');
    }
  }
  assert.ok(counts.selfFall > 40 && counts.otherFall > 40 && counts.none > 15, JSON.stringify(counts));
});

test('one speaker at a time: nothing starts while a line plays', () => {
  const ch = new Chatter(bank(3), 7); // long lines
  ch.event({ type: 'crash', who: 'player', cause: 'rock' });
  ch.event({ type: 'crash', who: 1, cause: 'rock' });
  const said = run(ch, 12);
  for (let i = 1; i < said.length; i++) assert.ok(said[i].at >= said[i - 1].at + said[i - 1].d, `line ${i} at ${said[i].at} talks over ${said[i - 1].at}+${said[i - 1].d}`);
  assert.ok(said.length >= 2);
});

test('priority: a fall drops a pending bonk comment, and small stuff waits behind a fall', () => {
  // a bonk comment is due 0.6 s after the bonk; the crash comes first
  for (let seed = 1; seed < 60; seed++) {
    const ch = new Chatter(bank(), seed);
    ch.event({ type: 'bonk', who: 'player' });
    ch.event({ type: 'air', who: 'player', airTime: 1 });
    ch.event({ type: 'crash', who: 'player', cause: 'rock' });
    const said = run(ch, 6);
    assert.ok(!said.some((l) => ['otherBonk', 'hup', 'whoo', 'otherAir'].includes(l.event)), said.map((l) => l.event).join());
  }
  const ch = new Chatter(bank(), 2);
  ch.event({ type: 'crash', who: 0, cause: 'rock' });
  ch.event({ type: 'passed', who: 1 }); // lower than the fall waiting: dropped
  const said = run(ch, 8);
  assert.ok(!said.some((l) => l.event === 'passed'));
});

test('bonks are commented on rarely, and never within 8 s of the last comment', () => {
  const ch = new Chatter(bank(), 11);
  const said = [];
  // a bonk every 2 s for ten minutes
  for (let k = 0; k < 300; k++) {
    ch.event({ type: 'bonk', who: 'player' });
    run(ch, 2, riding(), said);
  }
  const comments = said.filter((l) => l.event === 'otherBonk');
  const hups = said.filter((l) => l.event === 'hup');
  assert.ok(comments.length > 20 && comments.length < 300 / 3, `${comments.length} bonk comments in 300 bonks`);
  for (let i = 1; i < comments.length; i++) assert.ok(comments[i].at - comments[i - 1].at >= 8 - 1e-9);
  assert.ok(hups.length > 20 && hups.length < 300 / 2, `${hups.length} hups`);
  for (const l of comments) assert.notEqual(l.who, 'player');
});

test('never the same variant twice in a row for one character and event', () => {
  const ch = new Chatter(bank(), 13);
  const said = [];
  for (let k = 0; k < 200; k++) {
    ch.event({ type: 'crash', who: 'player', cause: 'rock' });
    run(ch, 6, riding(), said);
  }
  const last = new Map();
  let n = 0;
  for (const l of said) {
    const key = l.character + ':' + l.event;
    assert.notEqual(last.get(key), l.variant, key);
    last.set(key, l.variant);
    n++;
  }
  assert.ok(n > 300);
  // every variant gets used
  assert.equal(new Set(said.filter((l) => l.event === 'otherFall').map((l) => l.variant)).size, 3);
});

test('distance gate: a friend too far away says nothing', () => {
  const ch = new Chatter(bank(), 17);
  ch.event({ type: 'crash', who: 'player', cause: 'rock' });
  let said = run(ch, 4, riding({ dist: [HEAR_DIST + 5, HEAR_DIST + 20] }));
  assert.deepEqual(said.map((l) => l.event), ['ouch']);
  // only the near one may answer
  for (let seed = 1; seed < 30; seed++) {
    const c = new Chatter(bank(), seed);
    c.event({ type: 'crash', who: 'player', cause: 'rock' });
    said = run(c, 4, riding({ dist: [HEAR_DIST + 5, 12] }));
    assert.equal(said[1].who, 1);
  }
  // nor does one lying on the ground
  const c = new Chatter(bank(), 19);
  c.event({ type: 'crash', who: 'player', cause: 'rock' });
  said = run(c, 4, riding({ down: [true, true] }));
  assert.deepEqual(said.map((l) => l.event), ['ouch']);
});

test('solo: only the player\'s own noises, still sparse', () => {
  const ch = new Chatter(bank(), 23);
  const solo = riding({ friends: [], dist: [], down: [] });
  const said = [];
  for (let k = 0; k < 100; k++) {
    ch.event([{ type: 'bonk', who: 'player' }, { type: 'air', who: 'player', airTime: 0.9 }, { type: 'pushback' }, { type: 'start' }][k % 4]);
    run(ch, 3, solo, said);
  }
  ch.event({ type: 'crash', who: 'player', cause: 'rock' });
  run(ch, 4, solo, said);
  assert.ok(said.length > 10);
  for (const l of said) {
    assert.ok(NONVERBAL.has(l.event), l.event);
    assert.equal(l.who, 'player');
  }
  assert.equal(said.at(-1).event, 'ouch');
  // small air says nothing
  const c = new Chatter(bank(), 1);
  for (let k = 0; k < 50; k++) {
    c.event({ type: 'air', who: 'player', airTime: 0.4 });
    assert.equal(run(c, 1, solo).length, 0);
  }
});

test('nothing on the title screen or while paused, and the queue is cleared', () => {
  const ch = new Chatter(bank(), 29);
  ch.event({ type: 'crash', who: 'player', cause: 'rock' });
  assert.equal(run(ch, 4, riding({ riding: false })).length, 0);
  assert.equal(run(ch, 4).length, 0, 'what happened in the menu is not said later');
  ch.event({ type: 'start' });
  assert.equal(run(ch, 0.5).length, 0);
  assert.equal(run(ch, 10, riding({ riding: false })).length, 0);
  assert.equal(run(ch, 10).length, 0);
});

test('the ride start, a pass and a chase are each said once, by the friend concerned', () => {
  const ch = new Chatter(bank(), 31);
  ch.event({ type: 'start' });
  let said = run(ch, 6);
  assert.equal(said.length, 1);
  assert.equal(said[0].event, 'start');
  assert.ok(said[0].at > 2);
  run(ch, 10);
  ch.event({ type: 'passed', who: 1 });
  said = run(ch, 3);
  assert.deepEqual(said.map((l) => [l.event, l.who]), [['passed', 1]]);
  ch.event({ type: 'passed', who: 1 }); // within its cooldown
  assert.equal(run(ch, 3).length, 0);
  run(ch, 10);
  ch.event({ type: 'chase', who: 0 });
  said = run(ch, 3);
  assert.deepEqual(said.map((l) => [l.event, l.who]), [['chase', 0]]);
});

test('gaps in the voice file mean silence, never a throw', () => {
  const b = { michelle: { ouch: [] }, trooper: { otherFall: [{ t: 1, d: 1 }] }, gent: {} };
  const ch = new Chatter(b, 37);
  ch.event({ type: 'crash', who: 'player', cause: 'rock' });
  const said = run(ch, 4, riding({ friends: ['trooper', 'gent'] }));
  assert.deepEqual(said.map((l) => [l.event, l.character, l.text]), [['otherFall', 'trooper', '']]);
  const empty = new Chatter({}, 1);
  empty.event({ type: 'crash', who: 0, cause: 'rock' });
  empty.event({ type: 'bonk', who: 'player' });
  assert.equal(run(empty, 5).length, 0);
});

test('a friend who waited a long way ahead says something when the player arrives, once', () => {
  const ch = new Chatter(bank(), 5);
  ch.event({ type: 'slowpoke', who: 1 });
  const said = run(ch, 5);
  assert.equal(said.length, 1);
  assert.equal(said[0].event, 'slowpoke');
  assert.equal(said[0].who, 1);
  assert.equal(said[0].character, 'gent');
  // too far to hear: nothing
  const far = new Chatter(bank(), 5);
  far.event({ type: 'slowpoke', who: 0 });
  assert.equal(run(far, 5, riding({ dist: [HEAR_DIST + 5, 9] })).length, 0);
});

test('a stranger telling you off (ranger, karen): in earshot only, one at a time, now and then', () => {
  const shout = (ch, event, dist = 12) => ch.event({ type: 'shout', event, variant: 1, text: `${event} line`, label: 'Ranger', from: { x: 0, z: 0 }, dist: () => dist });
  // nobody has recorded it yet: the subtitle's text and a stand-in
  const ch = new Chatter(bank(), 7);
  shout(ch, 'ranger');
  let said = run(ch, 3);
  assert.equal(said.length, 1);
  assert.equal(said[0].who, 'stranger');
  assert.equal(said[0].text, 'ranger line');
  assert.equal(said[0].synth, true);
  // ... and again within its cooldown: dropped
  shout(ch, 'ranger');
  assert.equal(run(ch, 3).length, 0);
  // out of earshot when it is due: dropped
  const far = new Chatter(bank(), 7);
  shout(far, 'karen', HEAR_DIST + 1);
  assert.equal(run(far, 3).length, 0);
  // never over somebody else's line: the friend's comment first, the shout after it
  const busy = new Chatter(bank(2), 7);
  busy.event({ type: 'crash', who: 0, cause: 'rock' });
  run(busy, 0.1);
  shout(busy, 'karen');
  said = run(busy, 6);
  const k = said.find((l) => l.event === 'karen');
  assert.ok(!k || said.every((l) => l === k || l.at + l.d <= k.at || l.at >= k.at + k.d), 'two at once');
  // a recording, once there is one, is used by variant
  const b = bank();
  b.ranger = { ranger: [0, 1, 2].map((v) => ({ t: v * 3, d: 1.5, text: 'x' })) };
  const rec = new Chatter(b, 7);
  shout(rec, 'ranger');
  said = run(rec, 3);
  assert.equal(said[0].synth, false);
  assert.equal(said[0].t, 3);
});
