// Camera lag (camera.js followYaw, CAMLAG): the owner, "Right now when you turn the camera turns with the rider. Isn't a
// technique to have the camera to lag behind a bit? Because for things like going through the boulders it is real herky
// jerky at low speed". A quick zigzag of the nose at walking pace barely swings the view, a held turn is still followed
// within a bounded lag (low speed and high), riding switch and a fall behave as before, the result does not depend on
// the frame rate, and ?camlag=0 is the old camera bit for bit.

import test from 'node:test';
import assert from 'node:assert/strict';
import { followYaw, camLag, CAMLAG } from '../src/camera.js';
import { wrapAngle } from '../src/util.js';

/** The old chase yaw, exactly as camera.js had it. */
function oldYaw(yaw, travelYaw, speed, crashed, dt) {
  const rate = crashed ? 0.6 : 2.4 + Math.min(2.5, speed * 0.3);
  return yaw + wrapAngle(travelYaw - yaw) * (1 - Math.exp(-rate * dt));
}

/** Rides `secs` of `path(t)` -> {travelYaw, sign, speed, crashed}; the camera yaw each frame. */
function ride(path, secs, dt, lag) {
  const st = { yaw: path(0).travelYaw, aim: path(0).travelYaw, sign: undefined };
  const out = [];
  for (let i = 1, n = Math.round(secs / dt); i <= n; i++) {
    const p = path(i * dt);
    out.push({ t: i * dt, cam: followYaw(st, p.travelYaw, p.sign ?? 1, p.speed, !!p.crashed, dt, lag), travel: p.travelYaw });
  }
  return out;
}

const swing = (rows, from) => {
  const ys = rows.filter((r) => r.t >= from).map((r) => r.cam);
  return Math.max(...ys) - Math.min(...ys);
};

test('a quick zigzag of the nose at low speed swings the camera much less than before', () => {
  // (speeds on the wall clock: 1.5 m/s a crawl, 4.5 m/s about 8 mph shown, weaving through a boulder garden)
  for (const speed of [1.5, 4.5]) {
    for (const hz of [0.5, 1, 1.5]) {
      const amp = 0.35; // rad each way: weaving round boulders
      const path = (t) => ({ travelYaw: amp * Math.sin(2 * Math.PI * hz * t), speed });
      const before = swing(ride(path, 12, 1 / 60, 0), 6);
      const now = swing(ride(path, 12, 1 / 60, CAMLAG), 6);
      // (0.5 Hz is a slow weave: less to gain there; from 1 Hz the twitch is cut to well under half)
      assert.ok(now < before * (hz < 1 ? 0.7 : 0.45), `${speed} m/s, ${hz} Hz: camera swing ${now.toFixed(3)} rad, before ${before.toFixed(3)}`);
    }
  }
});

test('a held turn is still followed, within a bounded lag, at low speed and at speed', () => {
  for (const [speed, w, bound] of [[3, 0.8, 0.65], [6, 0.6, 0.35], [11, 0.4, 0.13], [14, 0.3, 0.09]]) {
    const path = (t) => ({ travelYaw: w * t, speed });
    const rows = ride(path, 10, 1 / 60, CAMLAG);
    const last = rows[rows.length - 1];
    const lag = wrapAngle(last.travel - last.cam);
    const old = wrapAngle(last.travel - ride(path, 10, 1 / 60, 0).at(-1).cam);
    assert.ok(lag > 0 && lag < bound, `${speed} m/s turning ${w} rad/s: ${lag.toFixed(3)} rad behind (old ${old.toFixed(3)}), bound ${bound}`);
  }
});

test('camlag 0 is the old camera bit for bit, through a riding switch and a fall', () => {
  const dt = 1 / 60;
  const path = (t) => ({
    travelYaw: 0.5 * Math.sin(3 * t) + (t > 2 && t < 4 ? Math.PI : 0), // riding switch from 2 s to 4 s
    sign: t > 2 && t < 4 ? -1 : 1,
    speed: 2 + 4 * Math.abs(Math.sin(t)),
    crashed: t > 5 && t < 6.5,
  });
  let yaw = path(0).travelYaw;
  const rows = ride(path, 8, dt, 0);
  for (const r of rows) {
    const p = path(r.t);
    yaw = oldYaw(yaw, p.travelYaw, p.speed, !!p.crashed, dt);
    assert.equal(r.cam, yaw);
  }
});

test('riding switch: the camera comes round to the new way of travel no slower than a turn would', () => {
  const dt = 1 / 60;
  const path = (t) => (t < 1 ? { travelYaw: 0, sign: 1, speed: 0.3 } : { travelYaw: Math.PI, sign: -1, speed: 0.3 });
  const rows = ride(path, 4, dt, CAMLAG);
  const off = Math.abs(wrapAngle(rows.at(-1).travel - rows.at(-1).cam));
  const old = Math.abs(wrapAngle(Math.PI - ride(path, 4, dt, 0).at(-1).cam));
  assert.ok(off <= old + 1e-9 && off < 0.05, `3 s after the switch ${off.toFixed(4)} rad off (old ${old.toFixed(4)})`);
});

test('in a fall the first stage stands aside: the old slow fall camera', () => {
  const dt = 1 / 60;
  const path = (t) => ({ travelYaw: t < 1 ? 0 : 1.2, speed: 4, crashed: t >= 1 });
  const lagged = ride(path, 3, dt, CAMLAG);
  const old = ride(path, 3, dt, 0);
  // from the fall on, the camera eases at the old rate (0.6/s) straight onto the way of travel
  const a = lagged.find((r) => r.t > 2.5);
  const b = old.find((r) => r.t > 2.5);
  assert.ok(Math.abs(a.cam - b.cam) < 0.05, `lagged ${a.cam.toFixed(3)} vs old ${b.cam.toFixed(3)}`);
});

test('the same ride at 30, 60 and 120 frames a second', () => {
  const path = (t) => ({ travelYaw: 0.4 * Math.sin(5 * t) + 0.3 * t, speed: 2 + t * 0.5 });
  const at = (dt, lag) => ride(path, 4, dt, lag).at(-1).cam;
  // (the frame steps a moving target, so the old camera drifts a little with the frame rate too: no worse than that)
  for (const dt of [1 / 30, 1 / 60]) {
    const d = Math.abs(at(dt, CAMLAG) - at(1 / 120, CAMLAG));
    const dOld = Math.abs(at(dt, 0) - at(1 / 120, 0));
    assert.ok(d < 0.03 && d <= dOld * 1.5 + 1e-3, `dt ${dt}: ${d.toFixed(4)} rad from 120 fps (old ${dOld.toFixed(4)})`);
  }
});

test('?camlag=<n>: the address, then the saved amount, else CAMLAG', () => {
  const P = (q) => new URLSearchParams(q);
  assert.equal(camLag(P('')), CAMLAG);
  assert.equal(camLag(P('camlag=0')), 0);
  assert.equal(camLag(P('camlag=2.5')), 2.5);
  assert.equal(camLag(P('camlag=default'), '2'), CAMLAG);
  assert.equal(camLag(P('camlag=9')), CAMLAG);
  assert.equal(camLag(P(''), '0'), 0);
  assert.equal(camLag(P(''), '1.5'), 1.5);
  assert.equal(camLag(P(''), 'junk'), CAMLAG);
  assert.equal(camLag(null, null), CAMLAG);
});
