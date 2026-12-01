# Sound: the phone speaker, the tyre grit, bridge planks, the pushback beep and buzz

The full text, moved verbatim from CLAUDE.md ("How the owner works"). The owner's decision and quotes also stay in CLAUDE.md, which wins if the two ever disagree. Paths are from the repository root. The wildlife's sounds are in `docs/features/wildlife.md`, the voices in `docs/features/voices.md`.

## Heard on the phone's own speaker

- **Sound has to be heard on the phone's own speaker** ("I am not hearing sound"). Three
  things stood in the way and none can be checked in the cloud container, so keep all three
  (the header of `audio.js` has the detail): sound may only start inside a tap, and iOS
  parks it again whenever the page is hidden, so `sound.unlock()` runs on every gesture;
  the iPhone ring/silent switch silences a web page unless it declares media playback
  (`navigator.audioSession.type = 'playback'`, or a looping silent `<audio>` on older iOS);
  and the mix was far too quiet (-28 dBFS riding, -47 standing still). `LEVEL` in
  `audio.js` (2.4) then put it near -19 dBFS at 15 mph and -29 at rest (measured when `LEVEL` was
  set; the grit has been turned down since, see below: not re-measured as a whole). The owner then
  said "the voices need to be louder": `VOICE_RMS` 0.11 / `VOICE_PEAK` 0.41, and the riding bed
  (tyre, grit, wind, motor, birds) ducks to `DUCK` 0.4 under a spoken line. **There is no sound on / off
  control** (the owner asked for it removed, 2026-11-29: the Sound button and the M key are
  gone, and an old saved `tf-mute` is ignored). If the owner still hears nothing, ask where
  they are playing (Claude app, Safari, home-screen icon) and about the phone's volume and
  ring/silent switch.
- **Sound not working from the start** (the owner, 2026-11-30: "sound is not working from the start, i have to go in and adjust the sound to get it to work"). Probable cause (not reproducible here): with a controller the ride starts from a gamepad button, which a browser does not count as a gesture, so the audio context built then stays suspended until some tap. Fix: the first gesture anywhere (a chip on the title screen is enough) builds and wakes the context (`main.js`, `sound.start()` from the capture listener), `sound.update` is skipped in the menu, and a ride that still has no running sound after 2 s toasts "No sound yet: tap the screen or press a key once". Unverified on a phone.

## The tyre on dirt (grit)

- **The tyre on dirt is the sound the owner cares about** ("the sound of the tire going
  over dirt when you are on a trail that is VERY ASMR"). It is `gritBuffer` in `audio.js`:
  not filtered hiss but separate grains, each a few milliseconds of ringing noise at its own
  pitch and place between the ears, with the odd pebble. Two looping layers (single grains
  at walking pace, a dense crunch at speed), louder leant into a carve, dull and quiet off
  the tread, silent in the air. What makes it crackle is the spread of grain loudness (a few
  loud, most quiet): `tools/soundlevel.cjs` shows that as `crest_dB`, 19 at walking pace
  against 11 for the old hiss. It has since been made sandier on request (very short, soft, closely matched grains, loose resonance,
  almost no pebbles): "less gravel and more sandy"; the gravel was "annoying, not ASMR" (10 dB down), "a smidge lower" (2 dB); then "still hard on the ears": `GRIT_LEVEL` 0.12 (4 dB more, and rounder), the grit's low-pass 800 to 2700 Hz, the tyre roll and the wind about 3 dB lower. At 7 m/s the mix went from -16.3 to -17.9 dBFS and its part above 2 kHz from -26 to -30. Tune it by the owner's ear; the tool only says it did not
  clip or vanish.

## Bridge planks

- **Bridge planks** (the owner: "a sound effect for going over bridges that sounds like going over wood planks. Thump Thump Thump Thump Thump real fast"): `Sound._planks()` in `audio.js`: one synthesised thump (band-passed noise knock + falling sine) per plank joint, `PLANK_PITCH` 0.42 m, so about 14 a second at 13 mph; only while grounded on a deck (`onDeck(x, z)` in `land.js`: the deck proper, not the ramps), at most 3 per frame. A bridge deck is about 6.8 m long, so about a second of it. The owner heard it and said "make the noise when going over the wooden bridge louder, hardly heard it over the motor": volume now `0.28 + 0.028 v` (0.28 to 0.60; first 0.05 to 0.13, then doubled twice: 'double the loudness of going off a bridge') and a slightly longer ring; still unmeasured against the mix; `soundlevel.cjs` does not play it.
- **Long bridges** (2026-12-01; the owner: "is there a really long bridge to go over?  Because that sound is so satisfying!!!!"): `docs/features/long-bridges.md`. The ordinary river decks are still about 6.8 m; a long bridge's is 199 to 240 m of trail, so 20 to 45 s of thumps (12 a second at 5 m/s, 31 at 13 m/s). `_planks` is unchanged: `onDeck` is true along the whole deck (tested), nothing else was needed. Not heard here.

## Pushback beep and haptic buzz

- **Pushback beep and haptic buzz** (the owner: "When I hit pushback there should be a slight
  beep, then haptic feedback as it approaches nosedive territory. That is what the real onewheel
  does"). The board decides, `BoardSim` writes two fields every step and everything reads them:
  `sim.beep` goes true as the speed passes 22 mph (or deep duty pushback on a climb) and false 1 mph
  under it; `sim.haptic` (0..1) is 0 under 25 mph, rising linearly to 1 at the nosedive speed for
  the grade (or with overload as it builds). `Sound._warn()`: one soft 1.76 kHz beep (one pip,
  quiet: the owner asked for "just one beep", twice "a bit quieter") on the rising edge of
  `sim.beep`, then a pulsing band-passed square-wave buzz at `sim.haptic`, pulsing 5 to 14 times a
  second as it climbs. `rumble.js` (`feel()` in `main.js`; formerly `haptics()`) vibrates the phone (`navigator.vibrate`, Android
  only: iOS Safari has none) and rumbles a gamepad (`vibrationActuator`) at the same level. The
  HUD says Pushback over 22 mph and "Ease off — nosedive risk" once `sim.haptic` passes 0.5.
  Pinned by `tests/physics.test.mjs`.
  Neither audio nor vibration can be checked in the cloud container.
- The owner, 2026-11-30: "Also there is no haptic feedback in the controller when I hit pushback." The
  pad's beep was 70 ms at 0.12 / 0.5 (under what a pad's motors make you feel) and a moderate lean is held
  near 22 mph, short of the 25 mph buzz. Now the beep is 150 ms at 0.5 / 0.75 (sent in two slices with no
  gap) and the buzz begins at `BUZZ_MIN` 0.4 / 0.55 for `BUZZ_ON` 70 ms pulses: `docs/features/controller.md`,
  `tests/rumble.test.mjs`. Still unfelt here.

## CLAUDE.md's short version of the pushback warning, before the controller (kept verbatim; `haptics()` is now `rumble.js`)

- **Pushback beep and haptic buzz** (the owner: "When I hit pushback there should be a slight
  beep, then haptic feedback as it approaches nosedive territory. That is what the real onewheel
  does"). The board decides: `sim.beep` (from 22 mph) and `sim.haptic` (0..1, from 25 mph to the
  nosedive speed); `Sound._warn()` plays one soft beep (the owner asked for "just one beep", twice
  "a bit quieter") and a pulsing buzz, `haptics()` in `main.js` vibrates (Android only) and rumbles
  a gamepad; the HUD says "Ease off — nosedive risk" once `sim.haptic` passes 0.5. Pinned by
  `tests/physics.test.mjs`. Neither audio nor vibration can be checked in the
  cloud container. Details: `docs/features/sound.md`.


## The 22 mph beep is gone (2026-12-01)

The owner: "remove the first pushback beep". `Sound._warn` no longer plays `beep()` on `sim.beep`'s rising edge (the function stays). `sim.beep` still drives the controller's 150 ms rumble pulse (`rumble.js` 'beep') and the HUD; the pulsing buzz from 25 mph is unchanged. I read "first beep" as the audible one at 22 mph; if the pulse is meant too, drop the `rumble.play('beep')` line in `main.js feel()`.


## The audible buzz is half as loud (2026-12-01)

The owner: "lower the volume of the pushback "haptics"". The sound of the haptic buzz from 25 mph (`Sound._warn`, the square-wave motor rasp) is now 0.5 of its old gain (about 6 dB down: 0.0275 to 0.07, was 0.055 to 0.14). The controller / phone rumble (`rumble.js`) is unchanged; if the owner meant that, lower the 'buzz' effect strength.


Then: "make pushback haptic sound a SMIDGE louder": the buzz's gain factor is 0.65 of the original (was 0.5).

## Moved from CLAUDE.md (2026-12-01, verbatim): the three things that stood in the way of sound on the phone

Three things stood in the way, none checkable here; keep all three (`audio.js` header, `docs/features/sound.md`):
  sound starts only inside a tap (`sound.unlock()` on every gesture, iOS parks it when hidden); the
  ring/silent switch needs `navigator.audioSession.type = 'playback'` (or a silent looping `<audio>`);
  and the mix was far too quiet (-28 dBFS riding, -47 standing still): `LEVEL` in `audio.js`.
