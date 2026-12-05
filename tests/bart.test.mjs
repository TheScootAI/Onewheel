// Bart Miller lines (src/chatter.js BART; the owner: "Oh that would be good to work it into when people take a nose
// dive."): now and then a nod to the famous nosedive in place of the ordinary nosedive or pushback comment. Sparse
// (about one chance in four, never twice running, not within BART.cool s), only for a nosedive, and a character
// without the lines says the ordinary one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BART, BART_EVENTS, BART_LINES, Chatter, EVENTS, NONVERBAL, PILEUP_LINES, bartLines, pileupLines } from '../src/chatter.js';

const CHARS = ['michelle', 'trooper', 'gent', 'rootbeer', 'mannequin'];
/** Every character has every event (three variants) and, unless `bart` is false, the Bart lines (two). */
function bank(bart = true) {
  const b = {};
  for (const c of CHARS) {
    b[c] = {};
    for (const e of EVENTS) b[c][e] = [0, 1, 2].map((v) => ({ t: v * 2, d: NONVERBAL.has(e) ? 0.4 : 1.2, text: `${c} ${e} ${v}` }));
    if (bart) for (const e of BART_EVENTS) b[c][e] = [0, 1].map((v) => ({ t: 20 + v * 2, d: 1.5, text: `${c} ${e} ${v}` }));
  }
  return b;
}
const riding = (over = {}) => ({ riding: true, player: 'michelle', friends: ['trooper', 'gent'], dist: [6, 9], down: [false, false], ...over });
const DT = 1 / 60;
function run(ch, seconds, state = riding(), out = []) {
  for (let t = 0; t < seconds; t += DT) {
    const line = ch.update(DT, typeof state === 'function' ? state(ch.now) : state);
    if (line) out.push({ ...line, at: ch.now });
  }
  return out;
}
const verbal = (said) => said.filter((l) => !NONVERBAL.has(l.event));

/** `n` falls of the player, `gap` s apart, cause `cause`: the comment each one got ('' for none). */
function falls(ch, n, gap, cause = 'nosedive') {
  const got = [];
  for (let k = 0; k < n; k++) {
    ch.event({ type: 'crash', who: 'player', cause });
    const said = verbal(run(ch, gap));
    got.push(said[0]?.event ?? '');
  }
  return got;
}

test('a nosedive is now and then a Bart Miller line: about one in four, never two chances running, none within BART.cool s', () => {
  let bart = 0;
  let all = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const ch = new Chatter(bank(), seed);
    const got = falls(ch, 40, BART.cool + 5);
    for (let k = 1; k < got.length; k++) assert.ok(!(got[k] === 'bartFall' && got[k - 1] === 'bartFall'), `seed ${seed}: two running at ${k}`);
    for (const e of got) assert.ok(e === 'bartFall' || e === 'otherFall', e);
    bart += got.filter((e) => e === 'bartFall').length;
    all += got.length;
  }
  const rate = bart / all;
  assert.ok(rate > 0.12 && rate < 0.3, `Bart ${bart} of ${all} (${rate.toFixed(2)})`);
  // close together: never one within BART.cool s of the last
  const ch = new Chatter(bank(), 9);
  ch.setBart(null);
  let last = -Infinity;
  for (let k = 0; k < 80; k++) {
    ch.event({ type: 'crash', who: 'player', cause: 'nosedive' });
    for (const l of verbal(run(ch, 12))) {
      if (l.event !== 'bartFall') continue;
      assert.ok(l.at - last >= BART.cool, `${l.at} after ${last}`);
      last = l.at;
    }
  }
});

test('only a nosedive: a rock, a sideways landing or water is never a Bart Miller line, whatever the switch', () => {
  for (const cause of ['rock', 'sideways', 'water', 'rut']) {
    const ch = new Chatter(bank(), 3);
    ch.setBart('1');
    for (const e of falls(ch, 6, 10, cause)) assert.ok(!BART_EVENTS.includes(e), `${cause}: ${e}`);
  }
});

test("?bart=1: every nosedive and the pushback warning are Bart lines (a friend's own fall too, said while down); ?bart=0 none", () => {
  const ch = new Chatter(bank(), 5);
  ch.setBart('1');
  assert.deepEqual(falls(ch, 5, 10), Array(5).fill('bartFall'));
  ch.event({ type: 'pushback' });
  assert.deepEqual(verbal(run(ch, 6)).map((l) => l.event), ['bartPush']);
  let self = 0;
  for (let seed = 1; seed < 40; seed++) {
    const c = new Chatter(bank(), seed);
    c.setBart('1');
    c.event({ type: 'crash', who: 0, cause: 'nosedive' });
    for (const l of verbal(run(c, 6, riding({ down: [true, false] })))) {
      assert.ok(l.event === 'bartSelf' || l.event === 'bartFall', l.event);
      if (l.event === 'bartSelf') {
        assert.equal(l.who, 0, 'the one who fell, while still down');
        self++;
      } else assert.equal(l.who, 1, 'the other friend');
    }
  }
  assert.ok(self > 5, `${self} said while down`);
  const off = new Chatter(bank(), 5);
  off.setBart('0');
  for (const e of falls(off, 8, 10)) assert.ok(!BART_EVENTS.includes(e), e);
  off.event({ type: 'pushback' });
  assert.deepEqual(verbal(run(off, 6)).map((l) => l.event), ['pushback']);
});

test('a character without the lines says the ordinary one, and nothing else changes', () => {
  for (let seed = 1; seed < 30; seed++) {
    const a = new Chatter(bank(false), seed);
    a.setBart('1');
    for (const e of falls(a, 3, 10)) assert.equal(e, 'otherFall');
    a.event({ type: 'pushback' });
    assert.deepEqual(verbal(run(a, 6)).map((l) => l.event), ['pushback']);
  }
});

test('the Bart pushback warning uses up the pushback like the ordinary one (once a ride, not again after a fall)', () => {
  const ch = new Chatter(bank(), 4);
  ch.setBart('1');
  const pb = () => verbal(run(ch, 20)).filter((l) => l.event === 'pushback' || l.event === 'bartPush').length;
  ch.event({ type: 'pushback' });
  assert.equal(pb(), 1);
  run(ch, 100);
  ch.event({ type: 'pushback' });
  assert.equal(pb(), 0, 'not again on this ride');
  ch.event({ type: 'crash', who: 'player', cause: 'rock' });
  run(ch, 20);
  ch.event({ type: 'pushback' });
  assert.equal(pb(), 0, 'after a fall, still not again');
});

test('the Bart draws are their own stream: with no nosedive, the same seed says the same lines as without them', () => {
  const said = (b) => {
    const ch = new Chatter(b, 11);
    const out = [];
    for (let k = 0; k < 30; k++) {
      ch.event([{ type: 'crash', who: 'player', cause: 'rock' }, { type: 'bonk', who: 'player' }, { type: 'crash', who: 0, cause: 'rock' }][k % 3]);
      out.push(...run(ch, 8, riding({ down: [k % 3 === 2, false] })).map((l) => `${l.who} ${l.event} ${l.variant}`));
    }
    return out;
  };
  assert.deepEqual(said(bank()), said(bank(false)));
});

test('BART_LINES are recorded: two per event for each of the nine, after the pile-up lines in the script, in voices.json word for word', async () => {
  const voices = JSON.parse(readFileSync(new URL('../public/assets/voices/voices.json', import.meta.url), 'utf8'));
  const { SCRIPTS } = await import('../tools/voices.mjs');
  const riders = Object.keys(PILEUP_LINES);
  assert.deepEqual(Object.keys(BART_LINES).sort(), riders.slice().sort());
  for (const c of riders) {
    for (const e of BART_EVENTS) assert.equal(BART_LINES[c][e].length, 2, `${c} ${e}`);
    const pile = pileupLines(c).map(([, t]) => t);
    const at = SCRIPTS[c].lines.indexOf(pile[pile.length - 1]) + 1;
    const want = bartLines(c);
    assert.deepEqual(SCRIPTS[c].lines.slice(at, at + want.length), want.map(([, t]) => t), c);
    assert.deepEqual(SCRIPTS[c].events.slice(at, at + want.length), want.map(([e]) => e), c);
    for (const e of BART_EVENTS) {
      assert.deepEqual(voices[c].lines[e].map((l) => l.text), BART_LINES[c][e], `${c} ${e}`);
      for (const l of voices[c].lines[e]) assert.ok(l.d > 1 && l.d < 4.5, `${c} ${e} ${l.d} s`);
    }
  }
});

test('the content rules hold in the text: no drink, no injury talk, no "car" or "truck" (the video is "riding alongside a vehicle")', () => {
  const words = /\b(beer|drunk|drink|booze|beers|hospital|broke|broken|bones?|injur\w*|blood|car|truck|idiot|stupid|dumb)\b/i;
  for (const [c, t] of Object.entries(BART_LINES)) for (const [e, list] of Object.entries(t)) for (const l of list) assert.ok(!words.test(l), `${c} ${e}: ${l}`);
});
