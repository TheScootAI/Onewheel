// src/padnav.js: menus by controller. Which pad, which way, where the ring goes, what each button
// does on each screen, and the names in the hint bar.

import test from 'node:test';
import assert from 'node:assert/strict';
import { BUTTONS, family, label, usable, live, pickPad, pointing, Repeat, nearest, actionFor, stepSpeed, hints } from '../src/padnav.js';
import { REDWOOD_CHOICES, REDWOOD_STOP } from '../src/controls.js';

const btns = (...down) => BUTTONS.map((n) => ({ pressed: down.includes(n), value: down.includes(n) ? 1 : 0 }));
const pad = (o = {}) => ({ id: o.id || 'Xbox Wireless Controller', mapping: 'standard', connected: true, axes: o.axes || [0, 0, 0, 0], buttons: btns(...(o.down || [])) });

test('the standard layout: A B X Y, bumpers, triggers, Start at 9, the D-pad at 12 to 15', () => {
  assert.equal(BUTTONS[0], 'a');
  assert.equal(BUTTONS[1], 'b');
  assert.equal(BUTTONS[5], 'rb');
  assert.equal(BUTTONS[9], 'start');
  assert.deepEqual(BUTTONS.slice(12, 16), ['up', 'down', 'left', 'right']);
});

test('controller families and their button names', () => {
  assert.equal(family('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)'), 'xbox');
  assert.equal(family('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'), 'ps');
  assert.equal(family('Sony PLAYSTATION(R)3 Controller'), 'ps');
  assert.equal(family('DUALSHOCK 4 Wireless Controller'), 'ps');
  assert.equal(family('Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)'), 'nintendo');
  assert.equal(family('8BitDo SN30 Pro'), 'xbox');
  assert.equal(family(undefined), 'xbox');
  assert.equal(label('xbox', 'a'), 'A');
  assert.equal(label('ps', 'a'), '✕'); // Cross
  assert.equal(label('ps', 'b'), '○'); // Circle
  assert.equal(label('ps', 'lb/rb'), 'L1 R1');
  assert.equal(label('nintendo', 'a'), 'B', 'the bottom face button is B on a Nintendo pad');
  assert.equal(label('xbox', 'lb/rb'), 'LB RB');
});

test('which pad: standard ones only, the one in use, and the current one kept while idle', () => {
  assert.equal(usable(pad()), true);
  assert.equal(usable({ axes: [], buttons: [] }), true, 'a pad with no mapping field is taken as standard');
  assert.equal(usable({ ...pad(), mapping: '' }), false, 'a non-standard mapping is skipped');
  assert.equal(usable({ ...pad(), connected: false }), false);
  assert.equal(usable(null), false);
  assert.equal(live(pad({ down: ['a'] })), true);
  assert.equal(live(pad({ axes: [0.1, 0.12, 0, 0] })), false, 'a resting stick is not someone using it');
  assert.equal(pickPad([pad()], -1), 0);
  assert.equal(pickPad([null, pad()], -1), 1);
  assert.equal(pickPad([pad(), pad({ down: ['a'] })], 0), 1, 'the second pad pressed a button: it takes over');
  assert.equal(pickPad([pad(), pad()], 1), 1, 'both idle: the current one stays');
  assert.equal(pickPad([pad({ down: ['b'] }), pad({ down: ['a'] })], 1), 1, 'the current one in use stays');
  assert.equal(pickPad([pad(), null], 1), 0, 'the current one is gone: the next usable');
  assert.equal(pickPad([], 0), -1);
  assert.equal(pickPad(null, -1), -1);
});

test('which way: the D-pad first, else the left stick past half, with hysteresis', () => {
  assert.equal(pointing({ up: true }, 1, 0), 'up');
  assert.equal(pointing(null, 0.9, 0.2), 'right');
  assert.equal(pointing(null, -0.2, -0.8), 'up', 'the Gamepad API stick y grows downward');
  assert.equal(pointing(null, 0.3, 0.3), null);
  assert.equal(pointing(null, 0.12, -0.12), null);
  assert.equal(pointing(null, 0.4, 0, 'right'), 'right', 'held: lets go only under 0.35');
  assert.equal(pointing(null, 0.3, 0, 'right'), null);
  assert.equal(pointing(null, 0.4, 0, null), null);
});

test('repeat: at once, then after a pause, then steadily; a new way starts again', () => {
  const r = new Repeat(0.4, 0.12);
  const fired = [];
  for (let i = 0; i < 60; i++) fired.push(r.update('down', 1 / 60)); // one second held
  const n = fired.filter(Boolean).length;
  assert.equal(fired[0], 'down');
  assert.equal(fired.slice(1, 23).filter(Boolean).length, 0, 'nothing more for 0.4 s');
  assert.ok(n >= 5 && n <= 7, `${n} moves in a second`);
  assert.equal(r.update('left', 1 / 60), 'left');
  assert.equal(r.update(null, 1 / 60), null);
  assert.equal(r.update('left', 1 / 60), 'left', 'let go and pressed again: at once');
});

test('spatial navigation: rows, columns, the nearest that way, nothing past the edge', () => {
  // a 3 x 2 grid of 40 px buttons 10 px apart, and a wide button under it
  const R = [];
  for (let row = 0; row < 2; row++) for (let col = 0; col < 3; col++) R.push({ x: col * 50, y: row * 50, w: 40, h: 40 });
  R.push({ x: 0, y: 110, w: 140, h: 40 }); // 6: wide
  assert.equal(nearest(R, 0, 'right'), 1);
  assert.equal(nearest(R, 1, 'right'), 2);
  assert.equal(nearest(R, 2, 'right'), -1, 'no wrap: the edge stops');
  assert.equal(nearest(R, 0, 'down'), 3);
  assert.equal(nearest(R, 4, 'down'), 6);
  assert.equal(nearest(R, 6, 'up'), 3, 'up from the wide button: the overlapping one nearest across, the first');
  assert.equal(nearest(R, 5, 'up'), 2, 'keeps its column');
  assert.equal(nearest(R, 0, 'left'), -1);
  assert.equal(nearest(R, 0, 'up'), -1);
  // a lone button far right and a little lower is still reachable going right
  const S = [{ x: 0, y: 0, w: 100, h: 44 }, { x: 600, y: 30, w: 100, h: 44 }, { x: 120, y: 200, w: 100, h: 44 }];
  assert.equal(nearest(S, 0, 'right'), 1);
  assert.equal(nearest(S, 0, 'down'), 2);
  assert.equal(nearest(S, 1, 'left'), 0, 'the one in its row, not the nearer one below');
  // a corner button outside every cone (Back, bottom left, under chips on the right) is still reached
  const C = [{ x: 400, y: 100, w: 100, h: 44 }, { x: 510, y: 100, w: 100, h: 44 }, { x: 10, y: 330, w: 90, h: 48 }];
  assert.equal(nearest(C, 0, 'left'), 2);
  assert.equal(nearest(C, 1, 'left'), 0, 'the chip in the cone first');
  // hidden (zero-size) buttons are never picked
  assert.equal(nearest([{ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: 0, w: 0, h: 0 }], 0, 'right'), -1);
});

test('every flex-wrapped chip row is fully reachable (no focus trap)', () => {
  // nine chips wrapping 4 + 4 + 1, the last centred, then Back / Next in a footer
  const R = [];
  for (let i = 0; i < 9; i++) {
    const row = Math.floor(i / 4);
    const col = i % 4;
    const x = row === 2 ? 155 : 20 + col * 110;
    R.push({ x, y: 100 + row * 52, w: 100, h: 44 });
  }
  R.push({ x: 10, y: 300, w: 90, h: 48 }, { x: 360, y: 300, w: 90, h: 48 });
  const seen = new Set([0]);
  const queue = [0];
  while (queue.length) {
    const i = queue.shift();
    for (const d of ['up', 'down', 'left', 'right']) {
      const j = nearest(R, i, d);
      if (j >= 0 && !seen.has(j)) {
        seen.add(j);
        queue.push(j);
      }
    }
  }
  assert.equal(seen.size, R.length);
});

test('what each button does on each screen', () => {
  assert.equal(actionFor('menu', 'a'), 'activate');
  assert.equal(actionFor('menu', 'b'), 'back');
  assert.equal(actionFor('menu', 'start'), 'ride');
  assert.equal(actionFor('menu', 'lb'), 'prevStep');
  assert.equal(actionFor('menu', 'rb'), 'nextStep');
  assert.equal(actionFor('menu', 'y'), 'workshop');
  assert.equal(actionFor('workshop', 'b'), 'close');
  assert.equal(actionFor('workshop', 'start'), 'close');
  assert.equal(actionFor('over', 'b'), 'menu');
  assert.equal(actionFor('over', 'start'), 'again');
  assert.equal(actionFor('riding', 'start'), 'pause');
  assert.equal(actionFor('riding', 'y'), 'respawn');
  assert.equal(actionFor('riding', 'a'), null, 'A is the jump: held, not an action');
  assert.equal(actionFor('riding', 'rb'), null, 'so is RB');
  assert.equal(actionFor('riding', 'left'), null, 'the D-pad never steers');
  assert.equal(actionFor(null, 'a'), null);
});

test("Redwood's speed by D-pad: up faster, down slower, STOP below 10, 13 mph in between", () => {
  const go = (cur, d) => stepSpeed(REDWOOD_CHOICES, REDWOOD_STOP, cur, d);
  assert.equal(go(10, 'up'), 15);
  assert.equal(go(15, 'up'), 20);
  assert.equal(go(20, 'up'), 20);
  assert.equal(go(20, 'down'), 15);
  assert.equal(go(10, 'down'), REDWOOD_STOP);
  assert.equal(go(REDWOOD_STOP, 'down'), REDWOOD_STOP);
  assert.equal(go(REDWOOD_STOP, 'up'), 10);
  assert.equal(go(13, 'up'), 15);
  assert.equal(go(13, 'down'), 10);
});

test('hints per screen and family', () => {
  const m = hints('menu', 'xbox');
  assert.deepEqual(m.map((h) => h[0]), ['A', 'B', 'LB RB', 'Y', 'Start']);
  assert.equal(m.at(-1)[1], 'Ride');
  assert.equal(hints('menu', 'xbox', { paused: true }).at(-1)[1], 'Resume');
  assert.deepEqual(hints('over', 'ps').map((h) => h[0]), ['✕', '○', 'Options']);
  assert.deepEqual(hints('workshop', 'xbox').map((h) => h[1]), ['Pick', 'Back', 'Look', 'Zoom']);
  assert.deepEqual(hints('riding'), []);
});
