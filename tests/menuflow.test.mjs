// The title screen's steps (src/menuflow.js): rider, friends, ride settings, then Let's ride.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STEPS, nextStep, backStep, parseStep, firstStep, toggleFriend, friendsText, startLabel, navFor, cycle } from '../src/menuflow.js';

test('the steps are the owner’s order: rider, friends, ride settings, then ride', () => {
  assert.deepEqual(STEPS, ['rider', 'friends', 'settings', 'ride']);
});

test('next and back stay inside the steps', () => {
  assert.equal(nextStep(0), 1);
  assert.equal(nextStep(3), 3);
  assert.equal(backStep(0), 0);
  assert.equal(backStep(3), 2);
  assert.equal(nextStep(-5), 0);
  assert.equal(backStep(99), 3);
});

test('?step= takes 1 to 4 or a name; junk is ignored', () => {
  assert.equal(parseStep('1'), 0);
  assert.equal(parseStep('4'), 3);
  assert.equal(parseStep('friends'), 1);
  assert.equal(parseStep('Settings'), 2);
  for (const bad of ['0', '5', 'x', '', null, undefined, '2.5', '-1']) assert.equal(parseStep(bad), null, String(bad));
});

test('where the title screen opens', () => {
  assert.equal(firstStep({}), 0, 'a new player starts at the rider');
  assert.equal(firstStep({ returning: true }), 3, 'a returning player is one tap from riding');
  assert.equal(firstStep({ returning: true, back: '3' }), 2, 'a reload from the settings comes back to them');
  assert.equal(firstStep({ returning: true, back: 'junk' }), 3);
  assert.equal(firstStep({ param: '2', back: '3', returning: true }), 1, '?step= wins');
});

test('friends: up to two, a third replaces the first chosen, tapping one again drops it, Solo clears', () => {
  let f = [];
  f = toggleFriend(f, 'gent');
  f = toggleFriend(f, 'bolt');
  assert.deepEqual(f, ['gent', 'bolt']);
  f = toggleFriend(f, 'pixie');
  assert.deepEqual(f, ['bolt', 'pixie']);
  f = toggleFriend(f, 'bolt');
  assert.deepEqual(f, ['pixie']);
  assert.deepEqual(toggleFriend(['pixie', 'gent'], null), []);
  // the same rule the title screen always had
  const old = (names, n) => (names.includes(n) ? names.filter((x) => x !== n) : [...names, n].slice(-2));
  const all = ['a', 'b', 'c', 'd'];
  let a = [];
  let b = [];
  for (let k = 0; k < 40; k++) {
    const n = all[(k * 7 + (k >> 2)) % 4];
    a = toggleFriend(a, n);
    b = old(b, n);
    assert.deepEqual(a, b);
  }
});

test('words: who comes along and the Ride button', () => {
  assert.equal(friendsText([]), 'Solo ride');
  assert.equal(friendsText(['gent']), 'With gent');
  assert.equal(friendsText(['howlau', 'gent'], (n) => n.toUpperCase()), 'With HOWLAU and GENT');
  assert.equal(startLabel({ pending: 1 }), 'Loading riders');
  assert.equal(startLabel({ pending: 1, paused: true }), 'Loading riders');
  assert.equal(startLabel({}), "Let's ride!");
  assert.equal(startLabel({ paused: true }), 'Resume');
});

test('navigation: Back, Next and the Ride button per step', () => {
  assert.deepEqual(navFor(0), { back: false, next: true, ride: false });
  assert.deepEqual(navFor(2), { back: true, next: true, ride: false });
  assert.deepEqual(navFor(3), { back: true, next: false, ride: true });
  assert.equal(navFor(0, true).ride, true, 'paused: Resume on every step');
});

test('the rider arrows wrap round', () => {
  const l = ['a', 'b', 'c'];
  assert.equal(cycle(l, 'a', -1), 'c');
  assert.equal(cycle(l, 'c', 1), 'a');
  assert.equal(cycle(l, 'b', 1), 'c');
  assert.equal(cycle(l, 'zz', 1), 'b');
});
