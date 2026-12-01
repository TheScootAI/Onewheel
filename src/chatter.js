// Who says what on the ride: the friends' comments ("Whoa, nosedive! You good?") and everyone's
// own noises (an "oof" at a wipe-out, a "hup" on a bonk, a "whoo" after big air). The owner:
// "dialog voices for things like when people fall to make comments and such, or fun noises
// when people bonk etc. Use all the onewheel lingo."
//
// This only decides; audio.js plays and main.js shows the subtitle. No three.js, no DOM
// (tests/chatter.test.mjs drives it headless). The recorded lines come from
// public/assets/voices/voices.json (made by tools/voices.mjs): per character, per event, a list of
// variants `{ t, d, text }`, `d` being how long the speaker is busy.
//
// Rules, all to keep it sparse: the tyre on dirt is the sound the owner loves, and chatter
// must not bury it.
//   * one speaker at a time: nothing starts while a line is playing
//   * priority: falls > water > bonk / air > steep drops > passed / chase / pushback / start. A new
//     event drops pending ones of lower priority, and is itself dropped if something higher is waiting
//   * a quiet gap after every spoken line, longer for the small stuff, and a cooldown per event
//   * the player's own character only makes noises (ouch / hup / whoo), and its catch phrase if it has one
//     (Rootbeer: see CATCH below); the friends talk
//   * a friend more than HEAR_DIST metres away, or lying on the ground, says nothing
//     (except their own ouch and selfFall)
//   * never the same variant twice in a row for one character and event
//   * nothing at all unless riding (menu and pause clear the queue)
//   * everything is decided when the line is due, not when the event happened: who is near,
//     who is down and who is still riding along can change in a second and a half

import { makeRng } from './util.js';

export const HEAR_DIST = 40; // m: a friend further away than this does not comment
export const NONVERBAL = new Set(['ouch', 'hup', 'whoo']);
// Strangers on the trail telling the rider off (world/passersby.js decides when, and its SHOUTS table
// holds the exact words): spoken by 'stranger', not a friend, and only within HEAR_DIST of the player.
// A recording for one is looked up under its own voice id (STRANGER_VOICE: not 'ranger', which is a rider
// character), as bank.parkranger.ranger[variant]; until there is
// one, the line comes back with `synth: true` and main.js plays a synthesised stand-in under the subtitle.
export const STRANGER_EVENTS = ['ranger', 'karen'];
export const STRANGER_VOICE = { ranger: 'parkranger', karen: 'karen' };
// The trail traffic's greetings and hoots (world/passersby.js LINES): each kind's voices, one chosen per
// encounter. A voice's recordings are bank[voice][mode][variant], item i being LINES[kind][mode][i].
export const PASSER_VOICE = { hiker: ['hikerf', 'hikerm'], biker: ['biker'], kids: ['kidgirl', 'kidboy'], onewheel: ['wheeler'] };
/** The voice sprites a ride wants: its characters' (player, friends), the strangers' and the passers-by's (always, they turn up on any ride). */
export function rideVoices(characters) {
  return [...characters.filter(Boolean), ...Object.values(STRANGER_VOICE), ...Object.values(PASSER_VOICE).flat()];
}
export const EVENTS = ['otherFall', 'otherWater', 'selfFall', 'otherBonk', 'otherAir', 'passed', 'chase', 'slowpoke', 'pushback', 'start', 'ouch', 'hup', 'whoo', 'dropWait', 'dropGo', 'dropCheer'];
// --- steep drops (buddy.js 'ponder'): what a friend says standing at the lip, rolling in at last,
// and when the player drops in first. Example lines (the real ones are recorded per character, as a
// continuation take: see tools/voices.mjs):
//   dropWait   (two variants)  "Whoa. That is steep."        "Uh... after you?"
//   dropGo     (one)           "Okay okay. Dropping in!"
//   dropCheer  (one)           "Yeah! You sent it!"
// A character with no such lines says nothing (as for any event).
// --- a character's catch phrase (the owner: "Rootbeer has a catch phrase. 'I am Rootbeer...Rootbeer Float.
// Get it?'"). Not in EVENTS: only a character whose bank has a 'catchphrase' line says one (today only
// Rootbeer: tools/voices.mjs SIGNATURE), and nobody raises it: update() schedules it itself, by riding time.
//   * the player's character: once near the start of each ride, CATCH.first s after the board first goes
//     faster than CATCH.go (not on a respawn, not while down), then again after CATCH.againPlayer s of riding.
//     This is the one line the player's own character speaks.
//   * a friend: when he first catches up (after being behind, beside or ahead within CATCH.catchUp m), or
//     CATCH.friendFirst s into the ride, whichever comes first; then again after CATCH.againFriend s. Within
//     HEAR_DIST and not lying down, like every friend's line.
// It is chat (P_CHAT): it waits for a quiet moment, anything higher drops it, and one that could not be said
// is tried again CATCH.retry s later.
export const SIGNATURE_EVENTS = ['catchphrase', 'rutsong'];
// --- Rootbeer's rut song (the owner: "Rootbeer is also known for singing a song in the ruts.  I forget how it
// goes but it is something about the rut itself."). As the PLAYER's character only (a friend never sings it),
// once per rut section: s.inRut (physics `sim.inRuts`: the wheel is in a section's grooves) starts it, the
// quiet it needs is P_CHAT's, anything higher (a fall, a shout) drops it, and it is armed again only after
// RUT.rearm s out of the ruts. Not while down. The line's text is the lyrics and is shown as the subtitle.
export const RUT = { rearm: 15, wait: 6 };
export const CATCH = { go: 2, first: [4, 7], againPlayer: [360, 600], friendFirst: [20, 40], againFriend: [300, 480], catchUp: 15, retry: 10, wait: 8 };

const P_DROP = 1.5; // above the chat, below a trick: a bonk or big air is commented on first
const DROP_AGAIN = 5; // s after a dropWait line that the same friend, still standing there, says the other one

const P_FALL = 4;
const P_WATER = 3;
const P_TRICK = 2;
const P_CHAT = 1;

const REACT_DELAY = 1.5; // s after a crash before someone comments
const OUCH_WINDOW = 0.5; // s an ouch may wait for a free moment; later than that it is dropped
const QUIET = { [P_FALL]: 0.3, [P_WATER]: 0.3, [P_TRICK]: 5, [P_DROP]: 2.5, [P_CHAT]: 7 }; // s of silence a spoken line needs after the last one
const AIR_MIN = 0.6; // s of air that counts as big
// per event: probability an occurrence is commented on, and s before that event may be said again
const P_HUP = 0.35;
const P_OTHER_BONK = 0.3;
const P_WHOO = 0.55;
const P_OTHER_AIR = 0.5;
const P_SELF_FALL = 0.45; // a fallen friend comments on it themselves...
const P_NOBODY = 0.2; // ... or nobody does
const P_NEAR = 0.4; // a friend whoops at the player's near miss ...
const NEAR_COOL = 40; // ... at most once in this many seconds (the whoo's own cooldown is shared too)
const COOLDOWN = { ranger: 20, karen: 12, hup: 5, otherBonk: 8, whoo: 5, otherAir: 10, passed: 30, chase: 25, slowpoke: 40, pushback: 10, start: 0, ouch: 0, selfFall: 0, otherFall: 0, otherWater: 0, dropWait: 3.5, dropGo: 4, dropCheer: 15, catchphrase: 90, rutsong: 600 };

export class Chatter {
  /**
   * @param bank { character: { event: [{ t, d, text }] } }: the lines that can be played now
   *   (audio.js adds a character once its sprite has decoded). Gaps mean "no line".
   */
  constructor(bank = {}, seed = 1) {
    this.bank = bank;
    this.rng = makeRng(seed);
    this.now = 0;
    this.busyUntil = 0; // nobody starts before this
    this.quietFrom = -Infinity; // when the last spoken line ended
    this.queue = [];
    this.last = new Map(); // character:event -> last variant
    this.said = new Map(); // event -> time last said (cooldowns)
    this.ctx = null;
    this.crng = makeRng((seed ^ 0x5eed) >>> 0 || 1); // the catch phrase's own draws (the other sequences do not move)
    this._newRide();
  }

  _newRide() {
    this.rideTime = 0; // s of riding this ride (not menu, not paused)
    this.moved = false; // the player has got going this ride
    this.catch = new Map(); // 'who:character' -> { due } (s of rideTime)
    this.rutArmed = true; // the rut song may be sung (once per rut section: re-armed after RUT.rearm s out of the ruts)
    this.rutOut = 0; // s since the wheel was last in ruts
    this.songUntil = 0; // the rut song is being sung until this time
    this.songCut = false; // a fall cut it off: main.js stops the sound and clears this
    this.pushbackArmed = true; // the friends mind the pushback once a ride, and once more after each fall of the player's
  }

  /**
   * Something happened. `who` is 'player' or a friend slot (0, 1).
   *   { type: 'crash', who, cause }  { type: 'bonk', who }  { type: 'air', who, airTime }
   *   { type: 'passed', who }  { type: 'chase', who }  { type: 'pushback' }  { type: 'start' }
   *   { type: 'dropWait', who }  a friend has pulled up at the lip of a steep drop
   *   { type: 'dropGo', who }    that friend rolls in at last, alone
   *   { type: 'dropCheer' }      the player dropped in while friends stood looking at it
   *   { type: 'nearMiss', who }  the player shaved past a trunk or a boulder (a friend's own 'whoo', sometimes)
   */
  event(ev) {
    const r = this.rng;
    const t = this.now;
    switch (ev.type) {
      case 'crash': {
        if (ev.who === 'player') {
          this.pushbackArmed = true;
          // a fall cuts the rut song off (the ouch must not wait behind a 9 s line); main.js stops the sound
          if (this.now < this.songUntil) {
            this.songUntil = 0;
            this.busyUntil = this.now;
            this.quietFrom = -Infinity;
            this.songCut = true;
          }
        }
        const water = ev.cause === 'water';
        const prio = water ? P_WATER : P_FALL;
        this._drop(P_TRICK + 1); // whatever trick was about to be cheered no longer happened
        this._add({ at: t, until: t + OUCH_WINDOW, prio, speaker: ev.who, event: 'ouch' });
        if (ev.who === 'player') this._add({ at: t + REACT_DELAY, until: t + REACT_DELAY + 3, prio, speaker: 'friend', event: water ? 'otherWater' : 'otherFall', about: 'player' });
        else {
          const x = r();
          if (x < P_SELF_FALL) this._add({ at: t + REACT_DELAY, until: t + REACT_DELAY + 3, prio, speaker: ev.who, event: 'selfFall' });
          else if (x < 1 - P_NOBODY) this._add({ at: t + REACT_DELAY, until: t + REACT_DELAY + 3, prio, speaker: 'friend', event: water ? 'otherWater' : 'otherFall', about: ev.who });
        }
        break;
      }
      case 'bonk':
        if (r() < P_HUP) this._add({ at: t, until: t + 0.4, prio: P_TRICK, speaker: ev.who, event: 'hup' });
        if (r() < P_OTHER_BONK) this._add({ at: t + 0.6, until: t + 2, prio: P_TRICK, speaker: 'friend', event: 'otherBonk', about: ev.who });
        break;
      case 'air':
        if (!(ev.airTime >= AIR_MIN)) break;
        if (r() < P_WHOO) this._add({ at: t, until: t + 0.5, prio: P_TRICK, speaker: ev.who, event: 'whoo' });
        if (r() < P_OTHER_AIR) this._add({ at: t + 0.5, until: t + 2.5, prio: P_TRICK, speaker: 'friend', event: 'otherAir', about: ev.who });
        break;
      case 'nearMiss':
        // { type: 'nearMiss', who: 'player' } (physics.js onNearMiss): a friend's own hoot (their 'whoo'), now and then,
        // and only in a quiet moment (like chat): it is a cheer, it must not crowd the grit
        if (this.now - (this.said.get('nearMiss') ?? -Infinity) < NEAR_COOL || r() >= P_NEAR) break;
        this._add({ at: t + 0.3, until: t + 1.5, prio: P_TRICK, speaker: 'friend', event: 'whoo', about: ev.who, quiet: true, tag: 'nearMiss' });
        break;
      case 'passed':
      case 'chase':
      case 'slowpoke': // a friend pulled over a long way ahead, and the player has just arrived
        this._add({ at: t, until: t + 3, prio: P_CHAT, speaker: ev.who, event: ev.type });
        break;
      case 'pushback':
        if (!this.pushbackArmed) break;
        this._add({ at: t, until: t + 3, prio: P_CHAT, speaker: 'friend', event: 'pushback', about: 'player' });
        break;
      case 'shout':
        // { type: 'shout', event: 'ranger' | 'karen', variant, text, label, from: {x, z}, dist: m or () => m from the player }
        if (!STRANGER_EVENTS.includes(ev.event)) break;
        this._add({ at: t, until: t + 2, prio: P_TRICK, speaker: 'stranger', event: ev.event, variant: ev.variant | 0, text: ev.text || '', label: ev.label || '', from: ev.from || null, dist: ev.dist });
        break;
      case 'dropWait':
        // said as they stop, and once more (the other variant) if they are still standing there
        this._add({ at: t + 0.5, until: t + 3.5, prio: P_DROP, speaker: ev.who, event: 'dropWait', again: DROP_AGAIN });
        break;
      case 'dropGo':
        this._add({ at: t, until: t + 1.5, prio: P_DROP, speaker: ev.who, event: 'dropGo' });
        break;
      case 'dropCheer':
        this.queue = this.queue.filter((q) => q.event !== 'dropWait'); // nobody is wondering any more
        this._add({ at: t + 0.7, until: t + 3.2, prio: P_DROP, speaker: 'friend', event: 'dropCheer', about: 'player' });
        break;
      case 'start':
        this._newRide();
        // late enough for the sprite to have decoded after the Ride tap
        this._add({ at: t + 2.5, until: t + 8, prio: P_CHAT, speaker: 'friend', event: 'start' });
        break;
    }
  }

  /**
   * Advance by dt seconds of game time and return the line to play now, or null.
   * @param s { riding, player: character id, friends: [id or ''] per slot, dist: [m] per slot, down: [bool] per slot,
   *   ponder: [bool] per slot (standing at the lip of a steep drop; optional),
   *   speed: the player's m/s, crashed: the player is down, gap: [m ahead of the player along the trail] per slot
   *   (the last three for the catch phrase; optional), inRut: the player's wheel is in ruts (the rut song; optional) }
   * @returns { character, event, variant, who, t, d, text } or null
   */
  update(dt, s) {
    this.now += dt;
    this.ctx = s;
    if (!s.riding) {
      this.queue.length = 0;
      return null;
    }
    const now = this.now;
    this.rideTime += dt;
    this._catchphrase(s);
    this._rutsong(s, dt);
    this.queue = this.queue.filter((q) => q.until >= now);
    if (now < this.busyUntil) return null;
    for (let i = 0; i < this.queue.length; i++) {
      const q = this.queue[i];
      if (q.at > now) continue;
      const verbal = !NONVERBAL.has(q.event);
      if ((verbal || q.quiet) && now - this.quietFrom < QUIET[q.prio]) continue;
      if (now - (this.said.get(q.event) ?? -Infinity) < COOLDOWN[q.event]) {
        this.queue.splice(i--, 1);
        continue;
      }
      const who = q.speaker === 'stranger' ? (strangerNear(q) ? 'stranger' : null) : q.speaker === 'friend' ? this._pickFriend(q) : this._can(q.speaker, q.event) ? q.speaker : null;
      if (who == null) {
        this.queue.splice(i--, 1);
        continue;
      }
      this.queue.splice(i, 1);
      if (who === 'stranger') return this._stranger(q, now);
      const character = this._character(who);
      const list = this.bank[character][q.event];
      const variant = this._variant(character, q.event, list.length);
      const line = list[variant];
      const d = Math.max(0.2, +line.d || 1);
      this.said.set(q.event, now);
      if (q.tag) this.said.set(q.tag, now);
      if (q.event === 'pushback') this.pushbackArmed = false;
      if (q.event === 'rutsong') {
        this.rutArmed = false;
        this.songUntil = now + d;
      }
      this.busyUntil = now + d + 0.25;
      if (verbal) this.quietFrom = now + d;
      if (q.again) this._add({ ...q, at: now + d + q.again, until: now + d + q.again + 2.5, again: 0 });
      if (q.event === 'catchphrase') {
        const st = this.catch.get(who + ':' + character);
        const [a, b] = who === 'player' ? CATCH.againPlayer : CATCH.againFriend;
        if (st) {
          st.due = this.rideTime + a + (b - a) * this.crng();
          st.said = true; // (catching up says it early only before the first time)
        }
      }
      return { character, event: q.event, variant, who, t: +line.t || 0, d, text: verbal ? line.text || '' : '' };
    }
    return null;
  }

  /** Rootbeer, the player, is in a rut section's grooves and has not sung there yet: queue the song (see RUT). */
  _rutsong(s, dt) {
    if (s.inRut) this.rutOut = 0;
    else {
      this.rutOut += dt;
      if (this.rutOut > RUT.rearm) this.rutArmed = true;
    }
    const c = s.player;
    const has = !!(c && this.bank[c] && Array.isArray(this.bank[c].rutsong) && this.bank[c].rutsong.length);
    if (!has || !s.inRut || !this.rutArmed || s.crashed || this.queue.some((q) => q.event === 'rutsong')) return;
    this._add({ at: this.now, until: this.now + RUT.wait, prio: P_CHAT, speaker: 'player', event: 'rutsong' });
  }

  /** Schedule the catch phrase for whoever on this ride has one (see CATCH). */
  _catchphrase(s) {
    const T = this.rideTime;
    const has = (c) => !!(c && this.bank[c] && Array.isArray(this.bank[c].catchphrase) && this.bank[c].catchphrase.length);
    const range = ([a, b]) => a + (b - a) * this.crng();
    const due = (who, st) => {
      if (T < st.due) return;
      st.due = T + CATCH.retry; // (put back to its long wait once it is said)
      this._add({ at: this.now, until: this.now + CATCH.wait, prio: P_CHAT, speaker: who, event: 'catchphrase' });
    };
    if (has(s.player)) {
      const key = 'player:' + s.player;
      if (!this.catch.has(key)) this.catch.set(key, { due: Infinity });
      const st = this.catch.get(key);
      if (!this.moved && (s.speed ?? 0) > CATCH.go && !s.crashed) {
        this.moved = true;
        st.due = T + range(CATCH.first);
      }
      due('player', st);
    }
    (s.friends || []).forEach((c, i) => {
      if (!has(c)) return;
      const key = i + ':' + c;
      if (!this.catch.has(key)) this.catch.set(key, { due: T + range(CATCH.friendFirst), behind: false, caught: false, said: false });
      const st = this.catch.get(key);
      const gap = s.gap ? s.gap[i] : NaN;
      if (gap < -2) st.behind = true;
      // first catching up with the player after being behind, before he has said it this ride: say it now
      // (afterwards he drops behind and catches up all the time: yielding, chasing; the long wait holds)
      else if (st.behind && !st.caught && !st.said && gap >= 0 && (s.dist && s.dist[i]) <= CATCH.catchUp) {
        st.caught = true;
        st.due = Math.min(st.due, T);
      }
      due(i, st);
    });
  }

  /** A stranger's line: their recording if there is one, or the text for a synthesised stand-in. */
  _stranger(q, now) {
    const id = STRANGER_VOICE[q.event];
    const rec = this.bank[id] && this.bank[id][q.event];
    const line = Array.isArray(rec) && rec.length ? rec[q.variant % rec.length] : null;
    const d = line ? Math.max(0.2, +line.d || 1) : Math.min(3.2, 0.45 + 0.06 * q.text.length);
    this.said.set(q.event, now);
    this.busyUntil = now + d + 0.25;
    this.quietFrom = now + d;
    return { character: id, event: q.event, variant: q.variant, who: 'stranger', t: line ? +line.t || 0 : 0, d, text: q.text, label: q.label, from: q.from, synth: !line };
  }

  /**
   * A passer-by's greeting or hoot, which cannot wait its turn (they are gone in a second or two): its
   * recording, if `bank[voice][mode][variant]` is there with the same text and nobody is talking, and then
   * the speaker is busy for its length (the friends wait). Otherwise null: main.js plays the synthesised
   * cue as before. @param g { voice, mode, variant, text } (a passersby.js 'cue')
   */
  greet(g) {
    if (!this.ctx || !this.ctx.riding || this.now < this.busyUntil || !g.text) return null;
    const list = this.bank[g.voice] && this.bank[g.voice][g.mode];
    const line = Array.isArray(list) ? list[g.variant] : null;
    if (!line || line.text !== g.text) return null;
    const d = Math.max(0.2, +line.d || 1);
    this.busyUntil = this.now + d + 0.25;
    this.quietFrom = this.now + d;
    return { character: g.voice, event: g.mode, variant: g.variant, who: 'passer', t: +line.t || 0, d, text: line.text };
  }

  /** The speaker is busy talking right now. */
  get speaking() {
    return this.now < this.busyUntil;
  }

  _add(item) {
    // a higher priority waiting: this one would never get its turn
    if (this.queue.some((q) => q.prio > item.prio)) return;
    this._drop(item.prio);
    // only one of each event waits at a time
    if (this.queue.some((q) => q.event === item.event && q.speaker === item.speaker)) return;
    this.queue.push(item);
    this.queue.sort((a, b) => b.prio - a.prio || a.at - b.at);
  }
  _drop(below) {
    this.queue = this.queue.filter((q) => q.prio >= below);
  }

  _character(who) {
    const s = this.ctx;
    return who === 'player' ? s.player : (s.friends && s.friends[who]) || '';
  }

  /** Can `who` say `event` now: they exist, have the line, are near enough and, unless it is about their own fall, up. */
  _can(who, event) {
    const s = this.ctx;
    const character = this._character(who);
    const list = character && this.bank[character] && this.bank[character][event];
    if (!Array.isArray(list) || !list.length) return false;
    // the player's own character only makes noises, and says its catch phrase (not while down)
    if (who === 'player') return NONVERBAL.has(event) || ((event === 'catchphrase' || event === 'rutsong') && !s.crashed);
    if (!((s.dist && s.dist[who]) <= HEAR_DIST)) return false;
    if (event === 'dropWait' && !(s.ponder && s.ponder[who])) return false; // only while still standing at the lip
    return event === 'ouch' || event === 'selfFall' || !(s.down && s.down[who]);
  }

  /** A friend to comment on `q.about`: any who can, never the one it is about. */
  _pickFriend(q) {
    const n = (this.ctx.friends || []).length;
    const ok = [];
    for (let i = 0; i < n; i++) if (i !== q.about && this._can(i, q.event)) ok.push(i);
    if (!ok.length) return null;
    return ok[Math.floor(this.rng() * ok.length) % ok.length];
  }

  _variant(character, event, n) {
    const key = character + ':' + event;
    const prev = this.last.get(key);
    let v = Math.floor(this.rng() * n) % n;
    if (n > 1 && v === prev) v = (v + 1 + Math.floor(this.rng() * (n - 1))) % n;
    this.last.set(key, v);
    return v;
  }
}

/** A stranger is heard only within HEAR_DIST of the player, measured when the line is due. */
function strangerNear(q) {
  const d = typeof q.dist === 'function' ? q.dist() : q.dist;
  return d <= HEAR_DIST;
}
