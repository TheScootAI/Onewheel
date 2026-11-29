// Friends' voices: cut one Suno speech take per character into its lines and pack them into
// a mono sprite, public/assets/voices/<character>.mp3, indexed by public/assets/voices/voices.json.
//
// How the takes were made (2026-11-28, the Suno connector's speech-create): one generation per
// character, the script below spoken verbatim with a blank line between lines, and a style tag
// for the character. Suno's lyric alignment for the take gives each word's start and end, and a
// word token that holds a blank line ("!\n\nSend") is where one line ends and the next begins.
//
//   node tools/voices.mjs <dir>
//
// <dir> holds, per character, <character>.mp3 (the downloaded take) and <character>.align.json
// (further takes, if the lines were split over several: <character>.2.mp3 and .2.align.json, ...)
// (the alignment's `words` array, the whole alignment response, or a [start, end] pair per line
// taken from it: a line starts at the token that holds its first word and ends with its last).
// Needs ffmpeg.
// To change a line: edit SCRIPTS, generate that character's take again, download it, save its
// alignment, and run this. The order of lines must stay the order of EVENTS.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

/** Event of each line, in script order (chatter.js picks among an event's lines). */
export const EVENTS = [
  'otherFall', 'otherFall', 'otherFall', 'otherFall',
  'otherWater',
  'selfFall', 'selfFall',
  'otherBonk', 'otherBonk', 'otherBonk',
  'otherAir', 'otherAir',
  'passed', 'passed',
  'chase',
  'pushback',
  'start',
  'ouch', 'ouch',
  'hup', 'hup',
  'whoo',
];

// NOT YET RECORDED (steep drops, src/chatter.js): three more events, four more lines a character,
// to be made as a CONTINUATION take (<character>.2.mp3 + .2.align.json) and appended here. Do not
// add them to EVENTS / SCRIPTS before that take exists: the sprites are cut from fixed 22-line takes.
//   'dropWait', 'dropWait'   standing at the lip of a steep drop, thinking about it (two variants,
//                            said about 5 s apart): "Whoa. That is steep."  "Uh... after you?"
//   'dropGo'                 rolling in at last, alone: "Okay okay. Dropping in!"
//   'dropCheer'              the player dropped in first: "Yeah! You sent it!"
// Until then chatter.js finds no such lines and says nothing.

/** What each character says, and the style the take was generated with. */
export const SCRIPTS = {
  michelle: {
    style: 'excited young woman, friendly trail buddy, casual, upbeat (vocal_gender female)',
    lines: ['Whoa, nosedive! You good?', 'Yard sale!', 'Ooh. Shake it off, float on.', 'Snail bail! Happens to everybody.', "Splash! The trail's that way!", "Ow! I'm good, I'm good!", 'Ate it! Totally meant to do that.', 'Nice bonk!', 'Ooh, clean bollie!', 'Bonk!', 'Send it!', 'Huge! So floaty!', 'Okay, I see you! Go, go!', 'Look at you sending it!', 'Hey, wait up!', 'Feel that pushback? Ease off!', "Let's float!", 'Oof!', 'Ow!', 'Hup!', 'Hah!', 'Woohoo!'],
  },
  trooper: {
    style: 'deadpan robotic monotone voice, dry, funny',
    lines: ['Nosedive detected. Are you functional?', 'Yard sale. Parts everywhere.', 'Recalibrating. Float on.', 'Snail bail. Velocity insufficient.', 'Splash. Water is not a trail.', 'Ow. Systems nominal.', 'I ate it. This unit is fine.', 'Bonk. Excellent.', 'Bollie. Impressive.', 'Bonk.', 'Send it.', 'Maximum float achieved.', 'You are sending it. Go.', 'You may lead. Following.', 'Please wait. I am catching up.', 'Warning. Pushback.', 'Let us float.', 'Oof.', 'Ow.', 'Hup.', 'Hah.', 'Woo. Hoo.'],
  },
  gent: {
    style: 'posh older british gentleman, cheerful, theatrical (vocal_gender male)',
    lines: ['Good heavens, a nosedive! Are you quite all right?', 'I say, a proper yard sale!', 'Chin up, old sport! Float on!', 'A snail bail. Most undignified.', 'Splash! One does not ride the lake.', 'Oof! Quite all right, quite all right!', "Ate it, I'm afraid. Carry on.", 'Splendid bonk!', 'What a bollie!', 'Bonk!', 'Send it, old chap!', 'Magnificent float!', 'Oh, overtaking, are we? Jolly good!', 'After you, then. Do lead on.', 'I say, do wait for me!', 'Mind the pushback, old bean!', 'Shall we float?', 'Oof!', 'Ooh!', 'Hup!', 'Ha!', 'Tally ho!'],
  },
  rootbeer: {
    style: 'warm laid-back middle-aged man, easygoing, friendly chuckle (vocal_gender male)',
    lines: ['Whoa, nosedive! You all right?', 'Ha! Yard sale!', 'Shake it off, buddy. Float on.', "Snail bail! We've all been there.", 'Splash! Little wet, huh?', "Oof! I'm okay, I'm okay!", 'Ate it! Ran with the devil and lost.', 'Nice bonk!', 'Clean bollie, buddy!', 'Bonk!', 'Send it!', 'Big air! So floaty!', 'Look at you go! Send it!', 'All right, you lead for a bit!', "Wait up, I'm coming!", 'Feel that pushback? Ease off.', "Let's float.", 'Oof!', 'Ugh!', 'Hup!', 'Hah!', 'Woo-hoo!'],
  },
  bolt: {
    style: 'cheerful enthusiastic robot sidekick, bright synthetic voice, brisk short lines with short pauses (Suno)',
    lines: ['Whoa! Nosedive detected! Are you okay?', 'Yard sale! Parts everywhere!', 'Recalibrate and float on, friend!', 'Snail bail! Velocity was insufficient!', 'Splash! Water is not rated for this board!', "Ow! Sensors say I'm fine!", 'Ate it! Ran with the devil, and lost!', 'Bonk detected! Excellent!', 'Bollie! Perfect execution!', 'Bonk!', 'Send it!', 'Maximum float achieved!', "You're sending it! Go, go, go!", 'You lead! I will follow!', 'Wait for me! Rolling!', 'Pushback! Ease off the nose!', "Let's float!", 'Oof!', 'Bzzt!', 'Hup!', 'Hah!', 'Woo-hoo!'],
  },
  ranger: {
    style: 'gravelly weathered older man, calm western drawl, park ranger (not yet recorded: Suno ran out of downloads)',
    lines: ['Whoa there, nosedive! You alright, partner?', "That's a yard sale if I ever saw one.", 'Dust yourself off. Float on.', 'Snail bail. Happens to the best of us.', "Well, that's a swim. Trail's over thataway.", "Ow. I'm alright, I'm alright.", "Ate it. Should've seen that coming.", 'Nice bonk.', 'Clean bollie, partner.', 'Bonk!', 'Send it.', "Now that's some air.", 'Look at you go. Send it, partner.', "Go on ahead, I'll follow.", "Hold up, I'm coming!", 'Feel that pushback? Ease off.', "Let's ride.", 'Oof.', 'Ugh.', 'Hup!', 'Hah!', 'Yee-haw!'],
  },
  pixie: {
    style: 'bubbly excitable young girl, high pitched, sparkly, giggly (ElevenLabs "Candy - Girly and Sweet", eleven_v4; not yet cut)',
    lines: ['Oh no, nosedive! Are you okay?!', 'Yard sale! Whoopsie!', "Shake it off, float on, you've got this!", 'Snail bail! It happens to everyone!', "Splash! That's not the trail, silly!", "Ow! I'm okay, I'm okay!", 'Ate it! On purpose, totally!', 'Nice bonk!', 'Ooh, so clean! Bollie!', 'Bonk!', 'Send it!', 'So much air! So floaty!', 'Look at you! Go, go, go!', 'Okay, you lead, speedy!', 'Wait for me!', 'Pushback, pushback! Ease off!', "Let's float!", 'Eep!', 'Ow!', 'Hup!', 'Hehe!', 'Wheee!'],
  },
  howlau: {
    style: 'warm friendly easygoing guy, chill (ElevenLabs "Mike Deez", eleven_v4)',
    lines: ['Whoa, nosedive! You good, buddy?', 'Ha! Yard sale!', 'Shake it off, float on.', "Snail bail! We've all done it.", "Splash! Trail's that way, my friend.", 'Ow! All good, all good!', 'Ate it. Totally meant to do that.', 'Nice bonk!', 'Clean bollie, my man!', 'Bonk!', 'Send it!', "Now that's some air!", 'Look at you go! Send it!', 'Alright, you lead for a bit.', "Hold up, I'm coming!", 'Pushback! Ease off the nose.', "Let's float!", 'Oof!', 'Ugh!', 'Hup!', 'Hah!', 'Woo-hoo!'],
  },
  mannequin: {
    style: 'energetic young man, laid-back skater dude, friendly (vocal_gender male)',
    lines: ['Nosedive! Dude, you okay?', 'Total yard sale, bro!', "Ooh, that's gonna leave a mark.", 'Snail bail! Classic.', "Splash! Swimming's not on the menu, man.", "Ugh! I'm good, I'm good!", "Ate it! Fangs would've saved me.", 'Nice bonk, dude!', 'Sick bollie!', 'Bonk!', 'Send it!', 'Huge air, bro!', "Oh, you're sending it! Go!", 'Okay okay, you lead, hotshot!', "Hold up! I'm coming!", 'Pushback, man! Ease off the nose!', "Let's shred!", 'Oof!', 'Agh!', 'Hup!', 'Hyah!', 'Yeeehaw!'],
  },
};

// The owner: "I feel the mannequin voice and the trooper voices are reversed. Switch them." The
// takes were recorded under the other name, so the Trooper now speaks the deadpan robot's lines (take
// files mannequin.*) and the Mannequin the skater's (take files trooper.*).
const TAKES = { trooper: 'mannequin', mannequin: 'trooper' };

const SR = 44100;
const GAP = 0.2; // s of silence between lines in the sprite
const PRE = 0.06; // s kept before a line's first word
const POST = 0.22; // ... and after its last (the tail of a shout rings on)
const TARGET_RMS = 0.16; // every line about as loud as the others...
const PEAK = 0.89; // ...but never over -1 dBFS

const PAUSE_MAX = 0.22; // s: Suno leaves a second or more between a line's phrases; shorten that

/** Shorten every pause inside a line (a stretch 30 dB under the line's peak) to PAUSE_MAX. */
export function tighten(seg) {
  const win = Math.floor(0.01 * SR);
  let peak = 0;
  for (const v of seg) peak = Math.max(peak, Math.abs(v));
  const floor = (peak * 0.0316) ** 2; // -30 dB
  const quiet = [];
  for (let i = 0; i < seg.length; i += win) {
    let e = 0;
    for (let k = i; k < Math.min(seg.length, i + win); k++) e += seg[k] * seg[k];
    quiet.push(e / win < floor);
  }
  const keep = Math.round(PAUSE_MAX / 0.01);
  const out = [];
  let run = 0;
  quiet.forEach((q, w) => {
    run = q ? run + 1 : 0;
    // keep the start and the end of a run (half each side), drop its middle
    if (q && run > keep / 2) {
      let len = 0;
      while (w + len < quiet.length && quiet[w + len]) len++;
      if (len > keep / 2 && w + len < quiet.length) return;
    }
    out.push(seg.subarray(w * win, Math.min(seg.length, (w + 1) * win)));
  });
  const n = out.reduce((a, b) => a + b.length, 0);
  const res = new Float32Array(n);
  let o = 0;
  for (const p of out) {
    res.set(p, o);
    o += p.length;
  }
  return res;
}

/** Split the alignment's word tokens into lines: [{start, end, text}]. */
export function splitLines(words) {
  const lines = [];
  let cur = null;
  for (const w of words) {
    const parts = w.word.split(/\n\s*\n/);
    // the first part closes the line in progress (a "!" or "?"), the others open new ones
    if (cur) cur.text += parts[0];
    else if (parts[0].trim()) lines.push((cur = { start: w.start_s, end: w.end_s, text: parts[0] }));
    if (parts.length === 1) {
      if (cur) cur.end = w.end_s;
      continue;
    }
    cur = null;
    const last = parts[parts.length - 1];
    if (last.trim()) lines.push((cur = { start: w.start_s, end: w.end_s, text: last }));
  }
  return lines.map((l) => ({ ...l, text: l.text.trim() })).filter((l) => l.text);
}

function decode(file) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
  return new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
}

function build(dir, name, out) {
  const s = SCRIPTS[name];
  const take = TAKES[name] ?? name; // the take files' prefix
  // A character's lines may come from several takes, in order: <name>.mp3, <name>.2.mp3, ...
  // (a slow voice can run past the length Suno allows, and the rest is generated again)
  const lines = [];
  for (let k = 1, base = take; existsSync(join(dir, base + '.mp3')); base = `${take}.${++k}`) {
    let align = JSON.parse(readFileSync(join(dir, base + '.align.json'), 'utf8'));
    if (!Array.isArray(align)) align = align.words;
    const pcm = decode(join(dir, base + '.mp3'));
    // either the alignment's word tokens, or already a [start, end] per line (copied from them)
    const got = Array.isArray(align[0]) ? align.map(([start, end]) => ({ start, end })) : splitLines(align);
    got.forEach((l, i) => {
      // never reach into the neighbours' words
      const lo = Math.max(l.start - PRE, i ? (got[i - 1].end + l.start) / 2 : 0);
      const hi = Math.min(l.end + POST, i < got.length - 1 ? (l.end + got[i + 1].start) / 2 : pcm.length / SR);
      lines.push(tighten(pcm.slice(Math.floor(lo * SR), Math.ceil(hi * SR))));
    });
  }
  // A single line can be redone without touching the rest: <name>.patch<i>.mp3 and
  // <name>.patch<i>.align.json (a [start, end] pair, or word tokens) replace line i of the script.
  for (let i = 0; i < lines.length; i++) {
    const pf = join(dir, `${take}.patch${i}`);
    if (!existsSync(pf + '.mp3')) continue;
    let align = JSON.parse(readFileSync(pf + '.align.json', 'utf8'));
    if (!Array.isArray(align)) align = align.words;
    const l = Array.isArray(align[0]) ? { start: align[0][0], end: align[0][1] } : splitLines(align)[0];
    const pcm = decode(pf + '.mp3');
    lines[i] = tighten(pcm.slice(Math.floor(Math.max(0, l.start - PRE) * SR), Math.ceil(Math.min(pcm.length / SR, l.end + POST) * SR)));
  }
  if (lines.length !== s.lines.length) throw new Error(`${name}: the takes have ${lines.length} lines, the script ${s.lines.length}`);
  const pieces = [];
  const index = {};
  let at = GAP;
  lines.forEach((seg, i) => {
    let sum = 0;
    let peak = 0;
    for (const v of seg) {
      sum += v * v;
      peak = Math.max(peak, Math.abs(v));
    }
    const rms = Math.sqrt(sum / seg.length) || 1;
    const g = Math.min(TARGET_RMS / rms, PEAK / (peak || 1));
    const fade = Math.floor(0.006 * SR);
    for (let k = 0; k < seg.length; k++) {
      const e = Math.min(1, k / fade, (seg.length - 1 - k) / fade);
      seg[k] *= g * e;
    }
    pieces.push(new Float32Array(Math.floor(GAP * SR)), seg);
    const ev = EVENTS[i];
    (index[ev] ||= []).push({ t: +at.toFixed(3), d: +(seg.length / SR).toFixed(3), text: s.lines[i] });
    at += seg.length / SR + GAP;
  });
  pieces.push(new Float32Array(Math.floor(GAP * SR)));
  const total = pieces.reduce((n, p) => n + p.length, 0);
  const all = new Float32Array(total);
  let o = 0;
  for (const p of pieces) {
    all.set(p, o);
    o += p.length;
  }
  const file = join(out, name + '.mp3');
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '56k', file], { input: Buffer.from(all.buffer) });
  return { file: `voices/${name}.mp3`, lines: index };
}

// (importing this file for SCRIPTS / EVENTS must not build anything)
const dir = process.argv[1]?.endsWith('voices.mjs') ? process.argv[2] : null;
if (dir) {
  const out = 'public/assets/voices';
  mkdirSync(out, { recursive: true });
  const all = {};
  for (const name of Object.keys(SCRIPTS)) {
    if (!existsSync(join(dir, (TAKES[name] ?? name) + '.mp3'))) {
      console.warn(`${name}: no take in ${dir}, skipped`);
      continue;
    }
    all[name] = build(dir, name, out);
    const n = Object.values(all[name].lines).flat().length;
    console.log(`${name}: ${n} lines`);
  }
  writeFileSync(join(out, 'voices.json'), JSON.stringify(all, null, 1) + '\n');
}
