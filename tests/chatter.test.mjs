// Who says what on the ride (src/chatter.js). The owner asked for comments when people fall and
// fun noises on a bonk, but the tyre on dirt is the sound they love: chatter has to stay sparse.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chatter, EVENTS, HEAR_DIST, NONVERBAL, PASSER_VOICE, SIGNATURE_EVENTS, STRANGER_VOICE, rideVoices } from '../src/chatter.js';
import { LINES, passerScript, SHOUTS } from '../src/world/passersby.js';
import { Sound } from '../src/audio.js';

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

// --- steep drops: a friend standing at the lip (buddy.js 'ponder'), rolling in, cheering the player down
const atLip = (who, over = {}) => riding({ ponder: [who === 0, who === 1], ...over });

test('a friend who pulls up at a steep drop says so, and again (the other line) if still standing there', () => {
  for (let seed = 1; seed < 40; seed++) {
    const ch = new Chatter(bank(), seed);
    ch.event({ type: 'dropWait', who: 1 });
    const said = run(ch, 12, atLip(1));
    assert.deepEqual(said.map((l) => l.event), ['dropWait', 'dropWait']);
    assert.ok(said.every((l) => l.who === 1 && l.character === 'gent'));
    assert.ok(said[0].at > 0.4 && said[0].at < 0.7, `first at ${said[0].at}`);
    const gap = said[1].at - (said[0].at + said[0].d);
    assert.ok(gap > 4.9 && gap < 5.4, `again ${gap.toFixed(2)} s after the first ended`);
    assert.notEqual(said[0].variant, said[1].variant, 'never the same line twice running');
    assert.ok(said[0].text.startsWith('gent dropWait'));
  }
});

test('the second line is dropped if they have gone by then; a friend who rolls in alone says so', () => {
  const ch = new Chatter(bank(), 9);
  ch.event({ type: 'dropWait', who: 0 });
  const said = run(ch, 3, atLip(0));
  assert.equal(said.length, 1);
  ch.event({ type: 'dropGo', who: 0 }); // off they go, 3 s in
  run(ch, 10, riding(), said);
  assert.deepEqual(said.map((l) => l.event), ['dropWait', 'dropGo']);
  assert.equal(said[1].who, 0);
  assert.ok(said[1].at < 4.5, `dropGo at ${said[1].at}`); // (after the quiet gap a spoken line is owed)
});

test('when the player drops in first a friend cheers, and nobody is left wondering aloud', () => {
  const ch = new Chatter(bank(), 4);
  ch.event({ type: 'dropWait', who: 0 });
  const said = run(ch, 2.5, atLip(0));
  ch.event({ type: 'dropCheer' });
  run(ch, 12, riding(), said);
  assert.deepEqual(said.map((l) => l.event), ['dropWait', 'dropCheer']);
  assert.ok(said[1].who === 0 || said[1].who === 1);
  // and with nothing said yet: the cheer alone
  const ch2 = new Chatter(bank(), 4);
  ch2.event({ type: 'dropWait', who: 0 });
  ch2.event({ type: 'dropCheer' });
  assert.deepEqual(run(ch2, 10, atLip(0)).map((l) => l.event), ['dropCheer']);
});

test('steep-drop talk ranks above the chat and below a fall or a trick, and keeps its distance', () => {
  // above chat: a pending "passed" is dropped
  let ch = new Chatter(bank(), 2);
  ch.event({ type: 'passed', who: 1 });
  ch.event({ type: 'dropWait', who: 0 });
  assert.deepEqual(run(ch, 4, atLip(0)).map((l) => l.event), ['dropWait']);
  // below a fall: the crash wins, and the wondering is not said over it
  ch = new Chatter(bank(), 2);
  ch.event({ type: 'dropWait', who: 0 });
  ch.event({ type: 'crash', who: 'player', cause: 'landing' });
  const said = run(ch, 4, atLip(0));
  assert.deepEqual(said.map((l) => l.event), ['ouch', 'otherFall']);
  // below a trick: a waiting whoo / otherAir keeps a new dropCheer out
  ch = new Chatter(bank(), 2);
  for (let i = 0; i < 20 && !ch.queue.length; i++) ch.event({ type: 'air', who: 'player', airTime: 0.9 });
  ch.event({ type: 'dropCheer' });
  assert.ok(run(ch, 4).every((l) => l.event !== 'dropCheer'));
  // too far away to hear: silence
  ch = new Chatter(bank(), 2);
  ch.event({ type: 'dropWait', who: 0 });
  assert.equal(run(ch, 8, atLip(0, { dist: [HEAR_DIST + 5, 9] })).length, 0);
  // two friends pulling up within a moment of each other: one line, not two on top of each other
  ch = new Chatter(bank(), 2);
  ch.event({ type: 'dropWait', who: 1 });
  ch.event({ type: 'dropWait', who: 0 });
  const both = run(ch, 4, riding({ ponder: [true, true] }));
  assert.equal(both.length, 1);
});

test('a character with no steep-drop lines (every voice file until they are recorded) is silent, never a throw', () => {
  const b = bank();
  for (const c of CHARS) for (const e of ['dropWait', 'dropGo', 'dropCheer']) delete b[c][e];
  const ch = new Chatter(b, 6);
  ch.event({ type: 'dropWait', who: 0 });
  ch.event({ type: 'dropGo', who: 0 });
  ch.event({ type: 'dropCheer' });
  assert.equal(run(ch, 12, atLip(0)).length, 0);
  // the rest still works afterwards
  ch.event({ type: 'crash', who: 'player', cause: 'rock' });
  assert.deepEqual(run(ch, 4).map((l) => l.event), ['ouch', 'otherFall']);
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
  // no recording loaded (not decoded yet, or failed): the subtitle's text and a stand-in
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
  b.parkranger = { ranger: [0, 1, 2].map((v) => ({ t: v * 3, d: 1.5, text: 'x' })) };
  const rec = new Chatter(b, 7);
  shout(rec, 'ranger');
  said = run(rec, 3);
  assert.equal(said[0].synth, false);
  assert.equal(said[0].t, 3);
});

test('the recorded voices: every character has lines for every event, slow poke and steep drops included', () => {
  const voices = JSON.parse(readFileSync(new URL('../public/assets/voices/voices.json', import.meta.url), 'utf8'));
  const ALL = ['michelle', 'trooper', 'gent', 'rootbeer', 'bolt', 'ranger', 'pixie', 'howlau', 'mannequin'];
  // how many variants chatter.js uses (dropWait: one as they stop, the other about 5 s later)
  const AT_LEAST = { slowpoke: 2, dropWait: 2 };
  for (const id of ALL) {
    const v = voices[id];
    assert.ok(v, `${id} has voices`);
    const seen = [];
    for (const e of EVENTS) {
      const list = v.lines[e];
      assert.ok(Array.isArray(list) && list.length >= (AT_LEAST[e] ?? 1), `${id}: ${e}`);
      for (const l of list) {
        assert.ok(l.t > 0 && l.d > 0.15 && l.d < 4, `${id} ${e}: t ${l.t} d ${l.d}`);
        if (!NONVERBAL.has(e)) assert.ok(l.text, `${id} ${e}: a subtitle`);
        seen.push([l.t, l.t + l.d]);
      }
    }
    // the lines do not overlap in the sprite
    seen.sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < seen.length; i++) assert.ok(seen[i][0] >= seen[i - 1][1], `${id}: lines overlap at ${seen[i][0]}`);
  }
});

test('the strangers are recorded: every SHOUTS variant has its line, in its own voice, and the sprites load on any ride', async () => {
  const voices = JSON.parse(readFileSync(new URL('../public/assets/voices/voices.json', import.meta.url), 'utf8'));
  for (const [event, id] of Object.entries(STRANGER_VOICE)) {
    const v = voices[id];
    assert.ok(v, `${id} has voices`);
    assert.equal(v.file, `voices/${id}.mp3`);
    assert.ok(readFileSync(new URL('../public/assets/' + v.file, import.meta.url)).length > 20000, `${v.file} exists`);
    assert.deepEqual(Object.keys(v.lines), [event]);
    const list = v.lines[event];
    // line i is variant i, word for word the subtitle's text
    assert.deepEqual(list.map((l) => l.text), SHOUTS[event]);
    let end = 0;
    for (const l of list) {
      assert.ok(l.t >= end && l.d > 0.5 && l.d < 4, `${id}: t ${l.t} d ${l.d}`);
      end = l.t + l.d;
    }
    // chatter plays the recording by variant, not the stand-in
    const ch = new Chatter({ [id]: v.lines }, 3);
    ch.event({ type: 'shout', event, variant: 2, text: SHOUTS[event][2], label: 'x', from: { x: 0, z: 0 }, dist: () => 10 });
    const said = run(ch, 3);
    assert.equal(said.length, 1);
    assert.equal(said[0].synth, false);
    assert.equal(said[0].character, id);
    assert.equal(said[0].t, list[2].t);
    assert.equal(said[0].d, list[2].d);
  }
  // the loader: a ride wants its characters' sprites, the strangers' and the passers-by's, even solo
  const PASSERS = Object.values(PASSER_VOICE).flat();
  assert.deepEqual(rideVoices(['michelle', null]), ['michelle', 'parkranger', 'karen', ...PASSERS]);
  const fetched = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    fetched.push(url);
    if (url.endsWith('voices.json')) return { ok: true, json: async () => voices };
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) };
  };
  try {
    const sound = new Sound();
    sound.useVoices(rideVoices(['michelle']));
    await sound.loadVoices('/a/');
    for (const id of ['michelle', 'parkranger', 'karen', ...PASSERS]) assert.ok(fetched.includes(`/a/voices/${id}.mp3`), `${id} fetched`);
    assert.equal(fetched.length, 4 + PASSERS.length, 'nobody else fetched');
    // once there is a context they decode, and their lines become playable
    const buf = { duration: 15, getChannelData: () => Float32Array.from({ length: 1000 }, (_, i) => Math.sin(i) * 0.3) };
    sound.ctx = { decodeAudioData: (ab, ok) => ok(buf) };
    await new Promise((r) => setTimeout(r, 10));
    sound._decodeVoices();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(sound.voiceLines.parkranger.ranger.length, SHOUTS.ranger.length);
    assert.equal(sound.voiceLines.karen.karen.length, SHOUTS.karen.length);
    assert.ok(sound.voiceBufs.get('karen').gain > 0);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('the trail traffic is recorded: every LINES variant of every kind, in each of its voices, word for word', () => {
  const voices = JSON.parse(readFileSync(new URL('../public/assets/voices/voices.json', import.meta.url), 'utf8'));
  let bytes = 0;
  for (const [kind, ids] of Object.entries(PASSER_VOICE)) {
    assert.ok(LINES[kind], kind);
    for (const id of ids) {
      const v = voices[id];
      assert.ok(v, `${id} has voices`);
      assert.equal(v.file, `voices/${id}.mp3`);
      const size = readFileSync(new URL('../public/assets/' + v.file, import.meta.url)).length;
      assert.ok(size > 20000, `${v.file} exists`);
      bytes += size;
      assert.deepEqual(Object.keys(v.lines).sort(), Object.keys(LINES[kind]).sort(), `${id}: one list per mode`);
      for (const [mode, list] of Object.entries(LINES[kind])) {
        // item i is variant i, with the subtitle's exact text
        assert.deepEqual(v.lines[mode].map((l) => l.text), list, `${id} ${mode}`);
        for (const l of v.lines[mode]) assert.ok(l.t > 0 && l.d > 0.3 && l.d < 3.5, `${id} ${mode} "${l.text}": t ${l.t} d ${l.d}`);
      }
      // the segments, one per line of the script, do not overlap
      const segs = [...new Map(Object.values(v.lines).flat().map((l) => [l.text, l])).values()].sort((a, b) => a.t - b.t);
      assert.equal(segs.length, passerScript(kind).length, `${id}: every line once`);
      for (let i = 1; i < segs.length; i++) assert.ok(segs[i].t >= segs[i - 1].t + segs[i - 1].d, `${id}: overlap at ${segs[i].t}`);
    }
  }
  assert.ok(bytes < 720e3, `the passers-by's sprites are ${(bytes / 1e3).toFixed(0)} kB`);
  // the onlookers' comments the owner has heard: hikers all three, kids two, bikers one; other onewheelers none
  const said = (kind) => passerScript(kind);
  for (const l of ['Are you from the future?', 'That looks so fun!', 'How are you controlling that?']) assert.ok(said('hiker').includes(l), `hiker: ${l}`);
  for (const l of ['Are you from the future?', 'That looks so fun!']) assert.ok(said('kids').includes(l), `kids: ${l}`);
  assert.ok(said('biker').includes('That looks so fun!'));
  for (const l of said('onewheel')) assert.ok(!/future|controlling|fun|electric|what is/i.test(l), `onewheeler: ${l}`);
  for (const kind of Object.keys(LINES)) for (const l of said(kind)) assert.ok(l.split(/\s+/).length <= 8, `${kind}: "${l}" is short`);
});

test('a passer-by greeting: its recording when there is one and nobody is talking, else the stand-in', () => {
  const b = bank();
  b.hikerf = { oncoming: LINES.hiker.oncoming.map((text, i) => ({ t: 1 + i * 2, d: 1.1, text })), ahead: [] };
  const g = { voice: 'hikerf', mode: 'oncoming', variant: 5, text: LINES.hiker.oncoming[5] };
  const ch = new Chatter(b, 9);
  assert.equal(ch.greet(g), null, 'not riding yet: nothing');
  run(ch, 0.1);
  const at = ch.now;
  const line = ch.greet(g);
  assert.ok(line);
  assert.equal(line.character, 'hikerf');
  assert.equal(line.t, 11);
  assert.equal(line.d, 1.1);
  assert.equal(line.text, 'Are you from the future?');
  assert.ok(ch.speaking, 'the friends wait for it');
  assert.equal(ch.greet(g), null, 'one at a time');
  // a friend's comment that was due waits until the hello is over
  ch.event({ type: 'crash', who: 'player', cause: 'rock' });
  const after = run(ch, 6);
  assert.ok(after.length && after.every((l) => l.at >= at + 1.1), 'nothing over the hello');
  // and a hello never starts over a friend's line
  const busy = new Chatter(b, 9);
  busy.event({ type: 'passed', who: 0 });
  run(busy, 0.2);
  assert.ok(busy.speaking);
  assert.equal(busy.greet(g), null);
  // no recording (not decoded, wrong text, no such variant): null, and main.js plays the synthesised cue
  const bare = new Chatter(bank(), 9);
  run(bare, 0.1);
  assert.equal(bare.greet(g), null);
  const wrong = new Chatter(b, 9);
  run(wrong, 0.1);
  assert.equal(wrong.greet({ ...g, text: 'Something else' }), null);
  assert.equal(wrong.greet({ ...g, variant: 99 }), null);
});

// --- Rootbeer's catch phrase (the owner: "Rootbeer has a catch phrase. 'I am Rootbeer...Rootbeer Float. Get it?'")
const CATCH_TEXT = 'I am Rootbeer... Rootbeer Float. Get it?';
/** The fake bank, with the catch phrase for Rootbeer only. */
function catchBank() {
  const b = bank();
  b.rootbeer.catchphrase = [{ t: 60, d: 4.1, text: CATCH_TEXT }];
  return b;
}
const phrases = (said) => said.filter((l) => l.event === 'catchphrase');

test('the catch phrase is recorded for Rootbeer only, after every other line of his sprite', async () => {
  const voices = JSON.parse(readFileSync(new URL('../public/assets/voices/voices.json', import.meta.url), 'utf8'));
  const { SIGNATURE } = await import('../tools/voices.mjs');
  assert.deepEqual(Object.keys(SIGNATURE), ['rootbeer']);
  assert.equal(SIGNATURE.rootbeer.line, CATCH_TEXT);
  assert.ok(SIGNATURE_EVENTS.includes(SIGNATURE.rootbeer.event) && !EVENTS.includes('catchphrase'));
  const list = voices.rootbeer.lines.catchphrase;
  assert.equal(list.length, 1);
  assert.equal(list[0].text, CATCH_TEXT);
  assert.ok(list[0].d > 2.5 && list[0].d < 5, `d ${list[0].d}`);
  const others = EVENTS.flatMap((e) => voices.rootbeer.lines[e]);
  assert.ok(others.every((l) => l.t + l.d <= list[0].t), 'appended after every other line, so none of them moved');
  for (const [id, v] of Object.entries(voices)) if (id !== 'rootbeer') assert.ok(!v.lines.catchphrase, `${id} has no catch phrase`);
});

test('Rootbeer as the player: says it once, 4 to 7 s after first getting going, then only after 6 to 10 minutes', () => {
  for (let seed = 1; seed < 40; seed++) {
    const ch = new Chatter(catchBank(), seed);
    ch.event({ type: 'start' });
    // standing about for 3 s, then riding
    const state = (t) => riding({ player: 'rootbeer', speed: t < 3 ? 0 : 6 });
    const first = phrases(run(ch, 300, state));
    assert.equal(first.length, 1, `seed ${seed}: once in the first five minutes`);
    // (the start line plays at about 2.5 s, so it may wait for the quiet after it)
    assert.ok(first[0].at >= 3 + 4 && first[0].at <= 3 + 7 + 5, `seed ${seed}: at ${first[0].at}`);
    assert.equal(first[0].who, 'player');
    assert.equal(first[0].character, 'rootbeer');
    assert.equal(first[0].text, CATCH_TEXT, 'with its subtitle');
    const again = phrases(run(ch, 420, state));
    assert.equal(again.length, 1, `seed ${seed}: once more by twelve minutes`);
    const gap = again[0].at - first[0].at;
    assert.ok(gap >= 360 && gap <= 600 + 1, `seed ${seed}: again after ${gap.toFixed(0)} s`);
  }
  // nothing until the board gets going, nor while down; a respawn does not start it again
  const ch = new Chatter(catchBank(), 4);
  ch.event({ type: 'start' });
  assert.equal(phrases(run(ch, 30, riding({ player: 'rootbeer', speed: 1.5 }))).length, 0, 'not at walking pace');
  assert.equal(phrases(run(ch, 30, riding({ player: 'rootbeer', speed: 6, crashed: true }))).length, 0, 'not while down');
  assert.equal(phrases(run(ch, 20, riding({ player: 'rootbeer', speed: 6 }))).length, 1, 'once up and riding');
  ch.event({ type: 'crash', who: 'player', cause: 'rock' });
  assert.equal(phrases(run(ch, 120, riding({ player: 'rootbeer', speed: 6 }))).length, 0, 'not again after the respawn');
  // a new ride from the menu: once more near its start (the menu and pause do not count as riding)
  run(ch, 900, riding({ riding: false, player: 'rootbeer', speed: 6 }));
  ch.event({ type: 'start' });
  assert.equal(phrases(run(ch, 30, riding({ player: 'rootbeer', speed: 6 }))).length, 1, 'once at the start of the next ride');
});

test('Rootbeer as a friend: when he first catches up, or 20 to 40 s in, within earshot; then only after 5 to 8 minutes', () => {
  const near = (over = {}) => riding({ friends: ['rootbeer', 'gent'], speed: 6, gap: [5, 8], ...over });
  for (let seed = 1; seed < 30; seed++) {
    // leading from the start: the fallback, 20 to 40 s into the ride
    const ch = new Chatter(catchBank(), seed);
    ch.event({ type: 'start' });
    const said = phrases(run(ch, 200, near()));
    assert.equal(said.length, 1, `seed ${seed}`);
    assert.ok(said[0].at >= 20 && said[0].at <= 40 + 1, `seed ${seed}: at ${said[0].at}`);
    assert.equal(said[0].who, 0);
    assert.equal(said[0].character, 'rootbeer');
    // over the next half hour: every 5 to 8 minutes
    const all = [...said, ...phrases(run(ch, 1800, near()))];
    assert.ok(all.length >= 4 && all.length <= 7, `seed ${seed}: ${all.length} in 33 minutes`);
    for (let i = 1; i < all.length; i++) {
      const gap = all[i].at - all[i - 1].at;
      assert.ok(gap >= 300 && gap <= 480 + 1, `seed ${seed}: again after ${gap.toFixed(0)} s`);
    }
  }
  // behind (chasing after his own fall), then catching up beside the player: said then
  const ch = new Chatter(catchBank(), 7);
  ch.event({ type: 'start' });
  assert.equal(phrases(run(ch, 10, near({ gap: [-12, 8], dist: [14, 9] }))).length, 0);
  const caught = phrases(run(ch, 3, near({ gap: [0.5, 8], dist: [3, 9] })));
  assert.equal(caught.length, 1, 'as he catches up');
  // having said it (leading from the start, the fallback), dropping behind and catching up again says nothing
  const led = new Chatter(catchBank(), 9);
  led.event({ type: 'start' });
  assert.equal(phrases(run(led, 45, near())).length, 1);
  let later = [];
  for (let k = 0; k < 12; k++) {
    later.push(...phrases(run(led, 10, near({ gap: [-10, 8], dist: [12, 9] }))));
    later.push(...phrases(run(led, 10, near({ gap: [3, 8], dist: [5, 9] }))));
  }
  later = later.filter((l) => l.at < 45 + 250);
  assert.equal(later.length, 0, 'not again within five minutes, however often he catches up');
  // out of earshot or lying down: not said, but tried again once he is near and up
  const far = new Chatter(catchBank(), 8);
  far.event({ type: 'start' });
  assert.equal(phrases(run(far, 60, near({ dist: [HEAR_DIST + 5, 9] }))).length, 0, 'out of earshot');
  assert.equal(phrases(run(far, 30, near({ down: [true, false] }))).length, 0, 'lying down');
  assert.equal(phrases(run(far, 15, near())).length, 1, 'near and riding again');
});

test('nobody else ever says it, and a solo or Rootbeer-less ride has none', () => {
  const real = JSON.parse(readFileSync(new URL('../public/assets/voices/voices.json', import.meta.url), 'utf8'));
  const bankOf = Object.fromEntries(Object.entries(real).map(([id, v]) => [id, v.lines]));
  for (const [player, fr] of [['michelle', ['bolt', 'pixie']], ['ranger', ['howlau', 'gent']], ['trooper', ['', '']]]) {
    const ch = new Chatter(bankOf, 5);
    ch.event({ type: 'start' });
    const said = run(ch, 120, riding({ player, friends: fr, speed: 6, gap: [5, 8] }));
    assert.equal(phrases(said).length, 0, `${player} with ${fr}`);
  }
  // the real recording plays for a Rootbeer player
  const ch = new Chatter(bankOf, 5);
  ch.event({ type: 'start' });
  const said = phrases(run(ch, 30, riding({ player: 'rootbeer', friends: ['bolt', 'pixie'], speed: 6, gap: [5, 8] })));
  assert.equal(said.length, 1);
  assert.equal(said[0].t, real.rootbeer.lines.catchphrase[0].t);
});

test('the catch phrase gives way: a stranger or a fall drops it, one speaker at a time, and it comes later', () => {
  const ch = new Chatter(catchBank(), 11);
  ch.event({ type: 'start' });
  const state = riding({ player: 'rootbeer', speed: 6 });
  const said = [];
  const waiting = () => ch.queue.some((q) => q.event === 'catchphrase');
  // due, and waiting for the quiet after the friends' hello
  while (!waiting() && ch.now < 20) run(ch, DT, state, said);
  assert.ok(waiting(), 'waiting to be said');
  // a stranger tells the rider off: the catch phrase is dropped
  ch.event({ type: 'shout', event: 'ranger', variant: 0, text: 'Slow down!', label: 'Ranger', from: { x: 0, z: 0 }, dist: () => 10 });
  assert.ok(!waiting(), 'dropped by the shout');
  const shouted = ch.now;
  run(ch, 60, state, said);
  assert.equal(phrases(said).length, 1, 'tried again a little later, and said');
  assert.ok(phrases(said)[0].at > shouted + 5);
  // the player falls while it waits: dropped, and said once they are up and the comments are over
  const c2 = new Chatter(catchBank(), 12);
  c2.event({ type: 'start' });
  const said2 = [];
  while (!c2.queue.some((q) => q.event === 'catchphrase') && c2.now < 20) run(c2, DT, state, said2);
  c2.event({ type: 'crash', who: 'player', cause: 'rock' });
  assert.ok(!c2.queue.some((q) => q.event === 'catchphrase'), 'dropped by the fall');
  const fell = c2.now;
  run(c2, 120, (t) => ({ ...state, crashed: t < fell + 4 }), said2);
  const lines = said2.map((l) => l.event);
  assert.ok(lines.indexOf('catchphrase') > lines.indexOf('otherFall'), `${lines}`);
  assert.ok(said2.find((l) => l.event === 'catchphrase').at >= fell + 4, 'not while down');
  assert.equal(phrases(said2).length, 1);
  for (let i = 1; i < said2.length; i++) assert.ok(said2[i].at >= said2[i - 1].at + said2[i - 1].d, `${said2[i].event} over ${said2[i - 1].event}`);
  for (let i = 1; i < said.length; i++) assert.ok(said[i].at >= said[i - 1].at + said[i - 1].d, `${said[i].event} over ${said[i - 1].event}`);
});

test("a near miss: now and then a friend whoops (their own 'whoo'), never the player, never often", () => {
  const ch = new Chatter(bank(), 11);
  const said = [];
  // a near miss every 6 s (physics.js NEAR_COOL) for three minutes
  for (let i = 0; i < 30; i++) {
    ch.event({ type: 'nearMiss', who: 'player' });
    run(ch, 6, riding(), said);
  }
  assert.ok(said.length >= 2, `${said.length} whoops in three minutes`);
  for (const l of said) {
    assert.equal(l.event, 'whoo');
    assert.ok(l.who === 0 || l.who === 1, 'a friend');
  }
  for (let i = 1; i < said.length; i++) assert.ok(said[i].at - said[i - 1].at >= 40, 'at most one in 40 s');
  // nobody near, nobody says it
  const far = new Chatter(bank(), 11);
  const none = [];
  for (let i = 0; i < 10; i++) {
    far.event({ type: 'nearMiss', who: 'player' });
    run(far, 6, riding({ dist: [80, 90] }), none);
  }
  assert.equal(none.length, 0);
});

test('pushback: the friends mention it the first time on a ride, then not again until after a fall; a new ride re-arms it', () => {
  const ch = new Chatter(bank(), 4);
  const pb = () => run(ch, 20).filter((l) => l.event === 'pushback').length;
  ch.event({ type: 'pushback' });
  assert.equal(pb(), 1, 'the first one of a ride speaks');
  for (let k = 0; k < 4; k++) {
    run(ch, 100);
    ch.event({ type: 'pushback' });
    assert.equal(pb(), 0, `pushback ${k + 2} is not commented on, however long since`);
  }
  ch.event({ type: 'crash', who: 'player', cause: 'rock' });
  run(ch, 20);
  ch.event({ type: 'pushback' });
  assert.equal(pb(), 1, 'after a fall, once more');
  run(ch, 60);
  ch.event({ type: 'pushback' });
  assert.equal(pb(), 0, 'and then not again');
  // a friend falling does not re-arm it; a new ride does
  ch.event({ type: 'crash', who: 0, cause: 'nosedive' });
  run(ch, 20);
  ch.event({ type: 'pushback' });
  assert.equal(pb(), 0, "a friend's fall is not the player's");
  ch.event({ type: 'start' });
  run(ch, 20);
  ch.event({ type: 'pushback' });
  assert.equal(pb(), 1, 'a new ride');
});

test('pushback with nobody near enough to say it is not used up', () => {
  const ch = new Chatter(bank(), 4);
  ch.event({ type: 'pushback' });
  assert.equal(run(ch, 6, riding({ dist: [90, 90] })).filter((l) => l.event === 'pushback').length, 0);
  ch.event({ type: 'pushback' });
  assert.equal(run(ch, 6).filter((l) => l.event === 'pushback').length, 1);
});

// --- Rootbeer's rut song (the owner: "Rootbeer is also known for singing a song in the ruts.  I forget how it goes but it is something about the rut itself.")
const SONG_TEXT = "Rut, rut, rutting down the trail! I'm in a rut and I love it!";
function songBank() {
  const b = bank();
  b.rootbeer.rutsong = [{ t: 70, d: 9, text: SONG_TEXT }];
  return b;
}
const songs = (said) => said.filter((l) => l.event === 'rutsong');
const rutting = (over = {}) => riding({ player: 'rootbeer', friends: ['', ''], speed: 3, inRut: true, ...over });

test('the rut song is recorded for Rootbeer only, after the catch phrase', async () => {
  const voices = JSON.parse(readFileSync(new URL('../public/assets/voices/voices.json', import.meta.url), 'utf8'));
  const { SONGS } = await import('../tools/voices.mjs');
  assert.deepEqual(Object.keys(SONGS), ['rootbeer']);
  assert.ok(SIGNATURE_EVENTS.includes('rutsong') && !EVENTS.includes('rutsong'));
  const list = voices.rootbeer.lines.rutsong;
  assert.equal(list.length, 1);
  assert.equal(list[0].text, SONGS.rootbeer.line);
  assert.ok(list[0].d > 4 && list[0].d < 12, `d ${list[0].d}`);
  assert.ok(list[0].t >= voices.rootbeer.lines.catchphrase[0].t + voices.rootbeer.lines.catchphrase[0].d, 'appended: no earlier line moved');
  for (const [id, v] of Object.entries(voices)) if (id !== 'rootbeer') assert.ok(!v.lines.rutsong, `${id} does not sing`);
});

test('Rootbeer sings once per rut section, with the lyrics as the subtitle', () => {
  const ch = new Chatter(songBank(), 3);
  ch.event({ type: 'start' });
  run(ch, 12, rutting({ inRut: false })); // the friends-less start line is long over
  const first = songs(run(ch, 40, rutting()));
  assert.equal(first.length, 1, 'once while he stays in the ruts');
  assert.equal(first[0].who, 'player');
  assert.equal(first[0].character, 'rootbeer');
  assert.equal(first[0].text, SONG_TEXT);
  // leaves the ruts for a short while and is back (the same section, a bump out of the grooves): silent
  run(ch, 5, rutting({ inRut: false }));
  assert.equal(songs(run(ch, 40, rutting())).length, 0, 'not twice in one section');
  // another section a minute on: still silent (at most once every 10 minutes: the owner)
  run(ch, 70, rutting({ inRut: false }));
  assert.equal(songs(run(ch, 40, rutting())).length, 0, 'not within 10 minutes');
  // ten minutes on, another section: sings again
  run(ch, 600, rutting({ inRut: false }));
  assert.equal(songs(run(ch, 40, rutting())).length, 1, 'once in the next section, 10 minutes later');
});

test('only Rootbeer, and only the player, sings; not while down, not over another speaker, higher lines win', () => {
  // another character in the ruts: silence (nothing in their bank), and a Rootbeer friend does not sing
  const b = songBank();
  const ch = new Chatter(b, 4);
  ch.event({ type: 'start' });
  assert.equal(songs(run(ch, 60, rutting({ player: 'michelle', friends: ['rootbeer', ''], dist: [5, 9] }))).length, 0);
  const c2 = new Chatter(b, 4);
  c2.event({ type: 'start' });
  assert.equal(songs(run(c2, 60, rutting({ crashed: true }))).length, 0, 'not while down');
  assert.equal(songs(run(c2, 20, rutting())).length, 1, 'then in the ruts and up');
  // a bank without the line (the sprite not decoded, or a take that failed): silent
  const c3 = new Chatter(bank(), 4);
  assert.equal(songs(run(c3, 30, rutting())).length, 0);
});

test('the rut song gives way: it waits for another speaker, a fall drops it, a fall mid-song cuts it', () => {
  const friends = ['trooper', 'gent'];
  const state = (inRut) => rutting({ friends, inRut });
  // a friend is mid-line as the wheel enters the ruts: the song waits for the quiet after it
  const ch = new Chatter(songBank(), 5);
  ch.event({ type: 'start' }); // (a friend's hello at about 2.5 s)
  const said = [];
  while (!said.length && ch.now < 10) run(ch, DT, state(false), said);
  assert.equal(said[0].event, 'start', 'a friend is talking');
  const hello = said[0].at + said[0].d;
  run(ch, 0.3, state(true), said);
  assert.equal(songs(said).length, 0, 'not over the friend');
  run(ch, 30, state(true), said);
  assert.equal(songs(said).length, 1, 'sung once he is done');
  assert.ok(songs(said)[0].at >= hello + 7 - 0.1, `waited for the quiet: ${songs(said)[0].at} after ${hello}`);
  for (let i = 1; i < said.length; i++) assert.ok(said[i].at >= said[i - 1].at + said[i - 1].d, `${said[i].event} over ${said[i - 1].event}`);
  // a fall while it waits drops it
  const c2 = new Chatter(songBank(), 6);
  c2.event({ type: 'start' });
  const s2 = [];
  while (!s2.length && c2.now < 10) run(c2, DT, state(false), s2);
  run(c2, 0.3, state(true), s2);
  assert.ok(c2.queue.some((q) => q.event === 'rutsong'), 'waiting for the quiet');
  c2.event({ type: 'crash', who: 'player', cause: 'rut' });
  assert.ok(!c2.queue.some((q) => q.event === 'rutsong'), 'dropped by the fall');
  // a fall two seconds into the song: it is cut off, and his ouch is not held behind it
  const c3 = new Chatter(songBank(), 7);
  c3.event({ type: 'start' });
  const s3 = [];
  run(c3, 12, rutting({ inRut: false }), s3);
  while (!songs(s3).length && c3.now < 40) run(c3, DT, rutting(), s3);
  assert.equal(songs(s3).length, 1);
  run(c3, 2, rutting(), s3);
  const fell = c3.now;
  c3.event({ type: 'crash', who: 'player', cause: 'rut' });
  assert.equal(c3.songCut, true, 'main.js is told to stop the sound');
  run(c3, 4, rutting({ crashed: true }), s3);
  const ouch = s3.find((l) => l.event === 'ouch' && l.at >= fell);
  assert.ok(ouch && ouch.at < fell + 0.2, 'ouch at once, not after the 9 s song');
});
