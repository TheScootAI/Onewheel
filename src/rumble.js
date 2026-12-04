// Haptic feedback: every rumble the game gives, from one table and one mixer (the owner: "Make sure
// you can use a controller from the opening menu all the way through the game with haptic feedback").
// No three.js and no DOM: it is handed the gamepad object each frame (Input.pad) and a vibrate
// function for phones, so tests/rumble.test.mjs drives it with a fake actuator and a fake clock.
// The table, the magnitudes and the platform notes: docs/features/controller.md.
//
// Two kinds of feel:
//   play(name, scale)    a one-shot event (a click, a bonk, a landing, a crash): EFFECTS below, a few
//                        segments of [ms, strong, weak] motor strengths, scaled and then capped;
//   set(channel, level)  something that lasts while it lasts (the pushback buzz, the preload charge,
//                        a speed wobble, the ambulance's siren), set every frame, 0 for off.
// update() mixes the live one-shots and channels (summed, each motor capped at MAX) and sends the
// mix to the gamepad as a SHORT dual-rumble (at most SEND_MS), refreshed while it lasts and sent
// again only when it changes or is about to run out: if the game stops calling (a stopped loop, a
// hidden tab) the motors stop by themselves. stop() zeros everything at once (pause, crash over,
// disconnect, the Workshop, a hidden page). Nothing rumbles while cruising: only events, pushback
// past 25 mph (the board's own buzz) and a speed wobble.
//
// Phones have no gamepad: an effect with a `phone` time also vibrates the phone (navigator.vibrate,
// Android only; main.js passes the function) at low priority, and the buzz channel pulses it with the
// cadence it always had (a speed wobble too). iPhone Safari has neither vibration nor gamepad rumble.

export const MAX = 0.9; // no motor is ever driven harder than this, however many effects add up
export const SEND_MS = 120; // ms: the longest a single send lasts
const REFRESH_MS = 80; // ms: a lasting mix is sent again this often (before SEND_MS runs out)
const MIN_GAP = 30; // ms between two sends of a changing mix (a new one-shot goes at once)
const CHANGE = 0.04; // a change of mix smaller than this is not worth a send
const PHONE_GAP = 120; // ms between two phone vibrations of one-shots
export const BUZZ_ON = 70; // ms: the pushback buzz's shortest pulse (a motor needs about 50 to spin up) ...
export const BUZZ_TOP = [0.62, 0.68]; // ... rising to these at full (was 0.85 / 0.9; the owner, 2026-12-04: lower the pushback warning some more)
export const BUZZ_MIN = [0.3, 0.42]; // ... and its strengths (strong, weak) the moment it begins, just over 25 mph

/**
 * One-shot effects: `seg` is a list of [ms, strong, weak] (strong: the big low motor, weak: the small
 * fast one), `cool` the ms before the same effect plays again, `phone` the ms a phone vibrates (0: no).
 * play(name, scale) multiplies the strengths by `scale` (0..1, more is capped at MAX).
 */
export const EFFECTS = {
  focus: { seg: [[22, 0, 0.14]], cool: 40, phone: 0 }, // menu: the focus ring moved
  select: { seg: [[40, 0.18, 0.32]], cool: 60, phone: 0 }, // menu: a button pressed
  // the pushback beep (22 mph): one short, firm pulse on both motors (it was 70 ms at 0.12 / 0.5, and the owner
  // felt nothing: "there is no haptic feedback in the controller when I hit pushback"). Well over the
  // motors' floor (a strong motor barely turns under about 0.2) and long enough for one to spin up.
  beep: { seg: [[150, 0.5, 0.75]], cool: 400, phone: 70 },
  hop: { seg: [[60, 0.15, 0.25]], cool: 100, phone: 15 }, // a jump off plain ground
  bonk: { seg: [[90, 0.62, 0.55], [60, 0.2, 0.15]], cool: 100, phone: 35 }, // scale: the bonk's quality
  maxBonk: { seg: [[110, 0.8, 0.7], [80, 0.3, 0.2]], cool: 100, phone: 45 }, // "Max bonk!"
  boost: { seg: [[70, 0.4, 0.75]], cool: 100, phone: 25 }, // "Boosted bonk!"
  land: { seg: [[80, 0.7, 0.45], [90, 0.25, 0.12]], cool: 120, phone: 40 }, // scale: the impact
  stuck: { seg: [[45, 0.55, 0.75], [55, 0, 0], [40, 0.3, 0.45]], cool: 300, phone: 30 }, // "Stuck it!": a firm double click
  knock: { seg: [[70, 0.65, 0.5], [60, 0.2, 0.12]], cool: 80, phone: 30 }, // a rock or root ridden into: scale by the speed lost
  rut: { seg: [[60, 0.35, 0.3]], cool: 120, phone: 15 }, // a rut's sideways kick (scale by its strength)
  nearMiss: { seg: [[40, 0, 0.1], [50, 0.05, 0.25], [60, 0.12, 0.35], [70, 0, 0.12]], cool: 400, phone: 0 }, // a swell
  crash: { seg: [[100, 0.9, 0.85], [160, 0.5, 0.4], [220, 0.25, 0.18], [280, 0.1, 0.06]], cool: 500, phone: 120 }, // a heavy thump, then fading
  // a fall that cost health (main.js onCrash, in place of `crash`): a heavy thump fading, scale by the damage (health.js)
  damage: { seg: [[110, 0.95, 0.85], [180, 0.55, 0.42], [260, 0.28, 0.2], [340, 0.1, 0.06]], cool: 500, phone: 140 },
  taunt: { seg: [[70, 0.35, 0.6], [50, 0, 0], [60, 0.2, 0.4]], cool: 400, phone: 30 }, // the taunt toggled (LB / L1): a short double tap
  over: { seg: [[300, 0.25, 0.2], [450, 0.15, 0.12], [600, 0.06, 0.05]], cool: 2000, phone: 0 }, // the Ride over screen: a long soft fade
};

/** Lasting channels: what each motor gets at `level` (0..1), `t` ms on the rumble's clock, `x` the caller's extra. */
const CHANNELS = {
  // the board's haptic buzz from 25 mph (sim.haptic): pulsed with the cadence the phone always had
  // (from its first moment clearly felt: BUZZ_ON ms at BUZZ_MIN, never ramping up from nothing)
  buzz(level, t, x, ch) {
    const on = BUZZ_ON + 30 * level;
    const off = 150 - 100 * level;
    if (t >= ch.next) {
      ch.next = t + on + off;
      ch.until = t + on;
    }
    return t < ch.until ? [BUZZ_MIN[0] + (BUZZ_TOP[0] - BUZZ_MIN[0]) * level, BUZZ_MIN[1] + (BUZZ_TOP[1] - BUZZ_MIN[1]) * level] : [0, 0];
  },
  // the jump held on the ground (sim.preload): a low rumble rising with the charge
  preload: (level) => [0.04 + 0.22 * level, 0],
  // a speed wobble (sim.speedWobble): strong and weak motors take turns at the wobble's own rate; x = its phase in cycles
  wobble(level, t, x) {
    const first = (((x % 1) + 1) % 1) < 0.5;
    return first ? [0.35 + 0.45 * level, 0.08] : [0.08, 0.3 + 0.4 * level];
  },
  // the tail dragging down a steep face (sim.tailScrape, physics.js "Tail drag"): a rough grind, the weak motor
  // chattering against the strong; x = the sway's phase in cycles (the board swaying as the load builds)
  scrape(level, t, x) {
    const chatter = ((Math.floor(t / 45) * 7919) % 13) / 13; // (a new roughness every 45 ms: grit, not a tone)
    const sway = 0.5 + 0.5 * Math.sin(2 * Math.PI * x);
    return [0.12 + 0.3 * level + 0.1 * sway * level, 0.1 + 0.35 * level * (0.5 + 0.5 * chatter)];
  },
  // the ambulance on its way: a slow pulse, stronger as it comes close (level)
  siren(level, t) {
    const s = 0.5 + 0.5 * Math.sin((2 * Math.PI * 0.8 * t) / 1000);
    return [(0.03 + 0.07 * level) * s, (0.05 + 0.17 * level) * s];
  },
};

const clamp01 = (v) => Math.max(0, Math.min(1, v));

// How hard the ride's events are felt (main.js passes these to play()). A fall is felt ONCE: by its
// damage when it cost health (health.js; 18 at 15 mph about 0.75, 33 or more in full), else (no health
// on, or no damage) as a crash by its speed (a 30 mph nosedive: full).
export const damageScale = (damage) => Math.max(0.45, Math.min(1, 0.45 + damage / 60));
export const crashScale = (v) => Math.max(0.55, Math.min(1, 0.55 + Math.abs(v) / 12));
/** One rumble for a fall: ['damage', scale] when it cost health, else ['crash', scale]. */
export const fallFeel = (damage, v) => (damage > 0 ? ['damage', damageScale(damage)] : ['crash', crashScale(v)]);
// a rut's kick (physics.js "Ruts": felt from RUT_KICK_MIN 0.02, a rider is thrown past RUT_BAIL 0.2): faint to full at 0.15
export const rutScale = (kick) => Math.max(0.3, Math.min(1, kick / 0.15));

export class Rumble {
  /**
   * @param opts.now      () => ms (performance.now by default)
   * @param opts.enabled  false: never does anything (`?nohaptics`)
   * @param opts.vibrate  (ms, kind) => void for a phone (kind 'buzz' or the effect's name), or null
   */
  constructor({ now = () => performance.now(), enabled = true, vibrate = null } = {}) {
    this.now = now;
    this.enabled = enabled;
    this.vibrate = vibrate;
    this.pad = null; // the gamepad to rumble (main.js hands in input.pad every frame: a fresh snapshot)
    this.shots = []; // live one-shots { t0, seg: [[ms, s, w]], end }
    this.levels = {}; // channel -> { level, x }
    this.chState = {}; // channel -> its own bookkeeping (the buzz's pulse timing)
    this.lastPlay = {}; // effect -> ms it last played
    this.sent = [0, 0]; // the mix last sent
    this.sentAt = -Infinity;
    this.sentUntil = -Infinity;
    this.phoneAt = -Infinity;
    this.phoneBuzz = -Infinity;
    this.sends = 0; // how many sends (for tests and the drive)
  }

  /** A one-shot event. Returns whether it played (false: unknown, off, cooling down, or scale 0). */
  play(name, scale = 1) {
    const fx = EFFECTS[name];
    if (!this.enabled || !fx || !(scale > 0)) return false;
    const t = this.now();
    if (t - (this.lastPlay[name] ?? -Infinity) < fx.cool) return false;
    this.lastPlay[name] = t;
    const k = Math.min(scale, 2); // (scale may lift a soft effect, never past twice; the mix caps it at MAX anyway)
    const seg = fx.seg.map(([ms, s, w]) => [ms, s * k, w * k]);
    this.shots.push({ t0: t, seg, end: t + seg.reduce((a, s) => a + s[0], 0) });
    if (!this.pad && this.vibrate && fx.phone && t - this.phoneAt >= PHONE_GAP) {
      this.phoneAt = t;
      this._vibrate(Math.round(fx.phone * Math.min(1, 0.5 + 0.5 * scale)), name);
    }
    this.update(true);
    return true;
  }

  /** A lasting channel at `level` (0..1; 0 is off); `x` is extra for it (the wobble's phase). Call each frame. */
  set(channel, level, x = 0) {
    if (!CHANNELS[channel]) return;
    level = clamp01(level || 0);
    if (level > 0) this.levels[channel] = { level, x };
    else delete this.levels[channel];
  }

  /** The mix now: [strong, weak], each capped at MAX. */
  mix(t = this.now()) {
    let s = 0;
    let w = 0;
    let next = Infinity; // ms when a one-shot's strength next changes
    this.shots = this.shots.filter((sh) => sh.end > t);
    for (const sh of this.shots) {
      let at = sh.t0;
      for (const [ms, ss, ww] of sh.seg) {
        if (t < at + ms) {
          s += ss;
          w += ww;
          next = Math.min(next, at + ms);
          break;
        }
        at += ms;
      }
    }
    for (const [name, { level, x }] of Object.entries(this.levels)) {
      const ch = (this.chState[name] ??= { next: -Infinity, until: -Infinity });
      const [cs, cw] = CHANNELS[name](level, t, x, ch);
      s += cs;
      w += cw;
    }
    return { strong: Math.min(MAX, s), weak: Math.min(MAX, w), next };
  }

  /** Send the mix if it changed or is running out. Call once a frame (play() calls it at once). */
  update(force = false) {
    if (!this.enabled) return;
    const t = this.now();
    this._phone(t);
    for (const k of Object.keys(this.chState)) if (!this.levels[k]) delete this.chState[k]; // (a buzz that comes back starts a fresh pulse)
    const { strong, weak, next } = this.mix(t);
    const zero = strong < 0.01 && weak < 0.01;
    const was = this.sent[0] >= 0.01 || this.sent[1] >= 0.01;
    if (zero) {
      if (was) this._send(0, 0, 0, t);
      return;
    }
    const lasting = Object.keys(this.levels).length > 0;
    const changed = Math.abs(strong - this.sent[0]) > CHANGE || Math.abs(weak - this.sent[1]) > CHANGE || !was;
    // (about to run out: a channel, or a one-shot whose segment goes on past what was sent, as one longer
    // than SEND_MS does, is sent again before the last send ends, so the motor never drops for a frame)
    const runsOn = lasting || next > this.sentUntil + 1;
    const due = t >= this.sentUntil - (runsOn ? SEND_MS - REFRESH_MS : 0);
    if (!force && !due && !(changed && t - this.sentAt >= MIN_GAP)) return;
    // only one-shots: send exactly until the next change; a channel: a short slice, refreshed
    const ms = lasting ? SEND_MS : Math.max(16, Math.min(SEND_MS, next - t));
    this._send(strong, weak, ms, t);
  }

  /** A phone (no gamepad): the buzz pulses it as it always did, and so does a speed wobble. */
  _phone(t) {
    if (this.pad || !this.vibrate) return;
    const level = Math.max(this.levels.buzz ? this.levels.buzz.level : 0, this.levels.wobble ? this.levels.wobble.level : 0);
    if (level <= 0 || t < this.phoneBuzz) return;
    const on = Math.round(BUZZ_ON + 30 * level);
    this.phoneBuzz = t + on + Math.round(150 - 100 * level);
    this._vibrate(on, 'buzz');
  }

  /** Everything off now: one-shots, channels, the motors. */
  stop() {
    this.shots = [];
    this.levels = {};
    this.chState = {};
    if (this.sent[0] >= 0.01 || this.sent[1] >= 0.01) this._send(0, 0, 0, this.now());
  }

  _send(strong, weak, ms, t) {
    this.sent = [strong, weak];
    this.sentAt = t;
    this.sentUntil = t + ms;
    this.sends++;
    const gp = this.pad;
    if (!gp) return;
    try {
      const a = gp.vibrationActuator;
      let p = null;
      if (a && (a.playEffect || a.reset)) {
        if (ms === 0) p = a.reset ? a.reset() : a.playEffect('dual-rumble', { startDelay: 0, duration: 1, strongMagnitude: 0, weakMagnitude: 0 });
        else p = a.playEffect('dual-rumble', { startDelay: 0, duration: Math.round(ms), strongMagnitude: strong, weakMagnitude: weak });
      } else {
        const h = gp.hapticActuators && gp.hapticActuators[0];
        if (h && h.pulse) p = h.pulse(ms === 0 ? 0 : Math.max(strong, weak), Math.round(ms));
      }
      if (p && p.catch) p.catch(() => {}); // (a preempted or refused effect rejects: nothing to do about it)
    } catch {
      // haptics are a nicety: never let them stop the frame
    }
  }

  _vibrate(ms, kind) {
    try {
      this.vibrate(ms, kind);
    } catch {
      /* the same */
    }
  }
}
