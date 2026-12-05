// src/padnav.js: menus by controller. Which pad, which way, where the ring goes, what each button
// does on each screen, and the names in the hint bar.

import test from 'node:test';
import assert from 'node:assert/strict';
import { BUTTONS, family, label, usable, live, pickPad, pointing, Repeat, nearest, actionFor, hints } from '../src/padnav.js';
import { controlsHelp } from '../src/padnav.js';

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

// The title screen's real button rectangles (x, y, w, h in CSS px) per "width-step", read from the page with
// getBoundingClientRect (tools/shotset.cjs, t.menu.go(step)): 844 x 390, 390 x 664 and 874 x 292, steps 1 to 4 (the
// last step's forward button is Let's ride / Resume).
const LAYOUTS = {
  '844-1': '0:153,10,125,46;1:286,10,125,46;2:419,10,128,46;3:556,10,125,46;workshopBtn:689,11,139,44;riderPrev:454,85,52,52;riderNext:662,85,52,52;Rootbeer:383,145,96,44;HowLau:485,145,96,44;Michelle:587,145,96,44;Trooper:689,145,96,44;Gent:383,195,96,44;Bolt:485,195,96,44;Ranger:587,195,96,44;Pixie:689,195,96,44;Mannequin:536,245,96,44;nextBtn:726,318,102,48',
  '844-2': '0:153,10,125,46;1:286,10,125,46;2:419,10,128,46;3:556,10,125,46;workshopBtn:689,11,139,44;soloBtn:383,140,96,44;Rootbeer:485,140,96,44;HowLau:587,140,96,44;Michelle:689,140,96,44;Trooper:383,190,96,44;Gent:485,190,96,44;Bolt:587,190,96,44;Ranger:689,190,96,44;Pixie:485,240,96,44;Mannequin:587,240,96,44;backBtn:16,318,103,48;nextBtn:726,318,102,48',
  '844-3': '0:153,10,125,46;1:286,10,125,46;2:419,10,128,46;3:556,10,125,46;workshopBtn:689,11,139,44;Endless t:74,70,137,44;Sidewinde:217,70,196,44;Redwood (:492,70,155,44;Skyline (:653,70,175,44;Low:74,122,73,44;Medium:153,122,97,44;High:255,122,75,44;Ultra:337,122,76,44;startPrev:489,122,44,44;startKind:539,122,239,44;startNext:784,122,44,44;Day:74,174,108,44;Sunset:188,174,126,44;fsBtn:320,174,93,44;backBtn:16,318,103,48;nextBtn:726,318,102,48',
  '844-4': '0:153,10,125,46;1:286,10,125,46;2:419,10,128,46;3:556,10,125,46;workshopBtn:689,11,139,44;0:16,150,197,90;1:221,150,197,90;2:426,150,197,90;timesBtn:631,150,197,90;backBtn:16,314,103,48;start:448,310,380,56',
  '390-1': '0:16,76,84,62;1:108,76,84,62;2:199,76,84,62;3:291,76,84,62;workshopBtn:235,24,139,44;riderPrev:64,366,52,52;riderNext:274,366,52,52;Rootbeer:25,430,108,44;HowLau:141,430,108,44;Michelle:257,430,108,44;Trooper:25,482,108,44;Gent:141,482,108,44;Bolt:257,482,108,44;Ranger:25,534,108,44;Pixie:141,534,108,44;Mannequin:257,534,108,44;nextBtn:272,588,102,48',
  '390-2': '0:16,76,84,62;1:108,76,84,62;2:199,76,84,62;3:291,76,84,62;workshopBtn:235,24,139,44;soloBtn:25,378,108,44;Rootbeer:141,378,108,44;HowLau:257,378,108,44;Michelle:25,430,108,44;Trooper:141,430,108,44;Gent:257,430,108,44;Bolt:25,482,108,44;Ranger:141,482,108,44;Pixie:257,482,108,44;Mannequin:141,534,108,44;backBtn:16,588,103,48;nextBtn:272,588,102,48',
  '390-3': '0:16,76,84,62;1:108,76,84,62;2:199,76,84,62;3:291,76,84,62;workshopBtn:235,24,139,44;Endless t:16,212,139,44;Sidewinde:161,212,213,44;Redwood (:16,281,164,44;Skyline (:186,281,188,44;Low:16,350,76,44;Medium:98,350,105,44;High:209,350,79,44;Ultra:294,350,80,44;startPrev:16,419,44,44;startKind:66,419,258,44;startNext:330,419,44,44;Day:16,488,100,44;Sunset:122,488,123,44;fsBtn:251,488,123,44;backBtn:16,588,103,48;nextBtn:272,588,102,48',
  '390-4': '0:16,76,84,62;1:108,76,84,62;2:199,76,84,62;3:291,76,84,62;workshopBtn:235,24,139,44;0:16,276,358,44;1:16,328,358,44;2:16,380,358,56;timesBtn:16,444,358,44;backBtn:16,584,103,48;start:129,580,245,56',
  '874-1': '0:140,6,133,46;1:281,6,133,46;2:422,6,143,46;3:574,6,133,46;workshopBtn:719,7,139,44;riderPrev:475,62,52,52;riderNext:683,62,52,52;Rootbeer:353,122,96,44;HowLau:455,122,96,44;Michelle:557,122,96,44;Trooper:659,122,96,44;Gent:761,122,96,44;Bolt:404,172,96,44;Ranger:506,172,96,44;Pixie:608,172,96,44;Mannequin:710,172,96,44;nextBtn:756,226,102,44',
  '874-2': '0:140,6,133,46;1:281,6,133,46;2:422,6,143,46;3:574,6,133,46;workshopBtn:719,7,139,44;soloBtn:353,109,96,44;Rootbeer:455,109,96,44;HowLau:557,109,96,44;Michelle:659,109,96,44;Trooper:761,109,96,44;Gent:353,159,96,44;Bolt:455,159,96,44;Ranger:557,159,96,44;Pixie:659,159,96,44;Mannequin:761,159,96,44;backBtn:16,226,103,44;nextBtn:756,226,102,44',
  '874-3': '0:140,6,133,46;1:281,6,133,46;2:422,6,143,46;3:574,6,133,46;workshopBtn:719,7,139,44;Endless t:74,65,144,44;Sidewinde:224,65,204,44;Redwood (:507,65,163,44;Skyline (:676,65,182,44;Low:74,117,76,44;Medium:156,117,100,44;High:263,117,79,44;Ultra:348,117,80,44;startPrev:504,117,44,44;startKind:554,117,254,44;startNext:814,117,44,44;Day:74,169,115,44;Sunset:195,169,134,44;fsBtn:335,169,93,44;backBtn:16,226,103,44;nextBtn:756,226,102,44',
  '874-4': '0:140,6,133,46;1:281,6,133,46;2:422,6,143,46;3:574,6,133,46;workshopBtn:719,7,139,44;0:16,104,205,90;1:229,104,205,90;2:441,104,205,90;timesBtn:654,104,205,90;backBtn:16,224,103,44;start:478,222,380,48',
};

/** One step's buttons as ids and rectangles, in the page's own order. */
function layout(key) {
  const ids = [];
  const rects = LAYOUTS[key].split(';').map((s) => {
    const [id, xywh] = s.split(/:(?=[\d.,-]+$)/);
    const [x, y, w, h] = xywh.split(',').map(Number);
    ids.push(id);
    return { x, y, w, h };
  });
  return { ids, rects, at: (id) => ids.indexOf(id) };
}

test('on every step Back goes right to the forward button and it goes left again (the real layouts)', () => {
  for (const key of Object.keys(LAYOUTS)) {
    const step = Number(key.split('-')[1]);
    const L = layout(key);
    const fwd = step === 4 ? 'start' : 'nextBtn';
    const to = (from, dir) => L.ids[nearest(L.rects, L.at(from), dir)];
    if (step > 1) {
      assert.equal(to('backBtn', 'right'), fwd, `${key}: right from Back`);
      assert.equal(to(fwd, 'left'), 'backBtn', `${key}: left from the forward button`);
    } else {
      assert.equal(L.at('backBtn'), -1, 'the first step has no Back');
    }
    // every button on the step can still be reached from every other
    const seen = new Set([0]);
    const queue = [0];
    while (queue.length) {
      const i = queue.shift();
      for (const d of ['up', 'down', 'left', 'right']) {
        const j = nearest(L.rects, i, d);
        if (j >= 0 && !seen.has(j)) {
          seen.add(j);
          queue.push(j);
        }
      }
    }
    assert.equal(seen.size, L.rects.length, `${key}: no button out of reach`);
  }
});

test('left / right keep to the row: the nearest button overlapping it, else the old rule', () => {
  // Back, a chip just above it that is nearer in the cone, and Next far right
  const R = [{ x: 16, y: 318, w: 103, h: 48 }, { x: 485, y: 240, w: 96, h: 44 }, { x: 726, y: 318, w: 102, h: 48 }];
  assert.equal(nearest(R, 0, 'right'), 2, 'the row first, however far');
  assert.equal(nearest(R, 2, 'left'), 0);
  assert.equal(nearest(R, 1, 'right'), 2, 'no one in its row: the old rule (down and right)');
  assert.equal(nearest(R, 0, 'up'), 1, 'up and down are as before');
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
  assert.equal(actionFor('riding', 'rb'), null, 'RB / R1 is the held look-back: no action either');
  assert.equal(actionFor('riding', 'rt'), null, 'RT / R2 is the held jump');
  assert.equal(actionFor('riding', 'left'), 'camprev', 'the D-pad never steers: left / right are the camera views (camview.test.mjs)');
  assert.equal(actionFor('riding', 'right'), 'camview');
  assert.equal(actionFor(null, 'a'), null);
});

test('D-pad up / down while riding are one camera step closer / farther (no speed picker, no held zoom)', () => {
  assert.equal(actionFor('riding', 'up'), 'camnear');
  assert.equal(actionFor('riding', 'down'), 'camfar');
});

test('X / Square while riding is the step-off button (a quick stop moving), and is listed everywhere', () => {
  assert.equal(actionFor('riding', 'x'), 'stepoff');
  assert.equal(actionFor('menu', 'x'), null, 'nothing in the menus');
  const rows = (fam, id) => controlsHelp(fam, id).find((g) => g.id === id).rows.map((r) => r.join(' = ')).join('\n');
  assert.ok(rows('ps', 'pad').includes('□ = quick stop'));
  assert.ok(rows('xbox', 'pad').includes('X = quick stop'));
  assert.ok(rows('xbox', 'keys').includes('X = quick stop'));
  assert.ok(/steps off/.test(rows('xbox', 'touch')), 'touch: auto only, said so');
});

test('B / Circle while riding is the Trick button (the owner: "The circle button should be the trick button"); back in the menus; listed everywhere', () => {
  assert.equal(actionFor('riding', 'b'), 'trick');
  assert.equal(actionFor('menu', 'b'), 'back', 'the menus (the pause screen too) keep B / Circle as back');
  assert.equal(actionFor('workshop', 'b'), 'close');
  assert.equal(actionFor('over', 'b'), 'menu');
  assert.equal(actionFor('times', 'b'), 'closeTimes');
  assert.equal(actionFor('riding', 'a'), null, 'A / Cross is still only the held jump');
  const rows = (fam, id) => controlsHelp(fam, id).find((g) => g.id === id).rows.map((r) => r.join(' = ')).join('\n');
  assert.ok(rows('ps', 'pad').includes('○ = trick'), rows('ps', 'pad'));
  assert.ok(rows('xbox', 'pad').includes('B = trick'));
  assert.ok(rows('xbox', 'keys').includes('V = trick'));
  assert.ok(rows('xbox', 'touch').includes('Trick = a body varial'));
  for (const id of ['pad', 'keys', 'touch']) assert.ok(!/tap.*varial|varial.*tap/i.test(rows('ps', id)), `${id}: no tap-of-jump varial`);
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

test('the Controls screen lists every control, the device in use first, in the pad family\'s names', () => {
  // the owner: "need to add what the controls are to the start screen and anywhere else we have controls listed"
  for (const first of ['pad', 'keys', 'touch']) assert.equal(controlsHelp('xbox', first)[0].id, first);
  assert.deepEqual(controlsHelp('ps', 'touch').map((g) => g.id).sort(), ['keys', 'pad', 'touch']);
  const text = (fam, id) => controlsHelp(fam, id).find((g) => g.id === id).rows.map((r) => r.join(' = ')).join('\n');
  const ps = text('ps', 'pad');
  for (const want of ['✕ or R2 = jump', 'hold R1 = look behind', 'L1 = taunt', '△ = back on the board', 'Options = pause']) assert.ok(ps.includes(want), `PlayStation: ${want}`);
  const xb = text('xbox', 'pad');
  for (const want of ['A or RT = jump', 'hold RB = look behind', 'LB = taunt', 'Y = back on the board', 'Start = pause']) assert.ok(xb.includes(want), `Xbox: ${want}`);
  assert.ok(!/RB = jump|R1 = jump/.test(ps + xb), 'RB / R1 is never the jump');
  const keys = text('xbox', 'keys');
  for (const want of ['Space = jump', 'hold B = look behind', 'G = taunt', 'R = back on the board', 'C = camera', 'P or Esc = pause']) assert.ok(keys.includes(want), `keys: ${want}`);
  // the speed picker is not a control any more (Redwood rides like Skyline): never listed here (the D-pad is the camera now)
  assert.ok(!/mph \/|10, 15|STOP/.test(ps + xb + keys + text('xbox', 'touch')));
  assert.ok(!/D-pad.*speed/.test(ps + xb), 'the D-pad is not the speed');
  for (const want of ['D-pad ↑ ↓ = camera: one step closer / farther (4 steps)', 'D-pad ← → = camera: next / previous view']) assert.ok(ps.includes(want) && xb.includes(want), want);
  assert.ok(text('xbox', 'touch').includes('Cam = camera view'));
});

test('the Controls screen lists the touch Look, Stop and Taunt buttons (the owner: "how do i look back, stop, taunt, etc?")', () => {
  const t = controlsHelp('xbox', 'touch').find((g) => g.id === 'touch').rows.map((r) => r.join(' = ')).join('\n');
  for (const want of ['hold Look = look behind', 'Stop = quick stop', 'Taunt = taunt your friends']) assert.ok(t.includes(want), want);
  assert.ok(!/a controller or the keyboard/.test(t), 'no longer "a controller or the keyboard"');
});
