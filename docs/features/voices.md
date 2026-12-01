# Voices

The full write-up, moved verbatim from CLAUDE.md (its "Features" entry there keeps the rules that must not break). Paths are from the repository root.

Recorded speech: friends' comments, everyone's noises, Rootbeer's catch phrase, the strangers' shouts and
the trail traffic's greetings, one mono mp3 sprite per speaker. Code: `chatter.js` (who says what, when),
`audio.js` `Sound.say`, `hud.say`, `tools/voices.mjs` (scripts and build), `voices` skill; `tests/chatter.test.mjs`.
How each batch was recorded, cut and checked (voices, takes, flows, transcriptions, credits, sizes) is in
`docs/voices.md`: read it before recording or rebuilding a sprite.

- **The ask** (the owner: "dialog voices for things like when people fall to make comments and such, or
  fun noises when people bonk etc. Use all the onewheel lingo"). Friends comment ("Yard sale!", "Send
  it!", "Feel that pushback? Ease off!") and everyone makes noises (ouch at a wipe-out, hup on a bonk,
  whoo after big air).
- **Who has a voice** (`public/assets/voices/voices.json`, checked 2026-11-29): the nine riders
  `michelle trooper gent rootbeer bolt ranger pixie howlau mannequin` (28 lines each, Rootbeer 30 with his
  catch phrase and rut song), the strangers `parkranger` (6) and `karen` (7), and the trail traffic `hikerf` `hikerm`
  (17 entries each), `biker` (10), `kidgirl` `kidboy` (15) and `wheeler` (10). A character without an
  entry is silent (`useVoices` skips it, `Chatter._can` returns false). The Trooper and the Mannequin
  swapped voices on request ("I feel the mannequin voice and the trooper voices are reversed"): `TAKES`
  in `tools/voices.mjs`.
- **ElevenLabs budget** (account usage read 2026-11-29): creator tier, 6,958 of 128,620 characters used
  this month, 121,662 left, next refill 2026-12-29.
- **Format**: `voices.json` is `{ id: { file: 'voices/<id>.mp3', lines: { event: [{ t, d, text }] } } }`
  (`t`, `d` seconds into the sprite; `d` is also how long the speaker is busy). Change a line in
  `tools/voices.mjs` (or `SHOUTS` / `LINES` in `passersby.js` for strangers and traffic), never by hand,
  and rebuild only the named speakers (`node tools/voices.mjs <dir> <id> ...`): a run without names
  writes voices.json from scratch and drops every speaker whose take is not in `<dir>` (the takes are
  not in the repo). New takes are appended after the old lines so no segment moves.
- **Playback**: `Sound.say()` plays a segment through the same graph as everything else (so pause,
  `unlock()` and the silent switch apply), panned to the speaker and quieter with distance; `hud.say()`
  shows `Name: "line"` as a subtitle the "Bonk!" / "X is down" notes cannot overwrite while it lasts.
  Each sprite is normalised on decode (`VOICE_RMS`, `VOICE_PEAK`), and the riding bed ducks under a line
  (`DUCK`). Sprites load after the title screen, only for the characters on this ride (again when the
  pick changes), plus the strangers' and the traffic's on every ride, solo included (`rideVoices()` in
  `chatter.js`, `main.js syncVoices()`); they decode once the Ride tap has made the audio context, and a
  failure is a warning and a silent ride (strangers and traffic fall back to synthesised cues). Nobody
  has heard any of them on a phone yet.
- **Rules, all for sparseness** (the grit must not be buried): one speaker at a time; priority falls >
  water > bonk / air > steep-drop talk (`P_DROP` 1.5) > passed / chase / pushback / start / chat, a
  higher one drops pending lower ones; quiet gaps and per-event cooldowns (a bonk is commented on about
  one time in three or four, never within 8 s of the last); never the same variant twice running; a
  friend further than 40 m (`HEAR_DIST`), or lying down, says nothing; the player's own character only
  makes noises (and Rootbeer's catch phrase); solo rides only have those; nothing in the menu or paused.
  Who speaks is decided when the line is due, not when the event happened. `tests/chatter.test.mjs`
  pins the rules and requires every event of every character in the real `voices.json`.
- **Slow poke and steep drops** (lines 22 to 27 of each rider's script, `MORE`): `slowpoke` x2 (a friend
  who pulled over a long way ahead, when the player arrives), `dropWait` x2 (a friend standing at the
  lip: one as they stop, the other 5 s after it ends if they are still there, through `ctx.ponder`),
  `dropGo` x1 (rolling in alone), `dropCheer` x1 (the player dropped in first). `main.js` `listen()`
  raises the drop events from `buddy.ponder`.
- **Rootbeer's catch phrase** (the owner: "Rootbeer has a catch phrase. 'I am Rootbeer...Rootbeer
  Float. Get it?'"). Chatter event `catchphrase`, one line, Rootbeer only (`SIGNATURE` in
  `tools/voices.mjs`, `SIGNATURE_EVENTS` in `chatter.js`, not in `EVENTS`). `Chatter._catchphrase`,
  driven by riding time (`CATCH`): as the PLAYER's character (the one exception to "noises only"), once
  4 to 7 s after the board first goes over 2 m/s on a ride (a respawn is not a new ride; never while
  `crashed`), then after 6 to 10 minutes of riding; as a FRIEND, when he first catches up (was over 2 m
  behind, now level or ahead within 15 m) or 20 to 40 s in, whichever is first, then every 5 to 8
  minutes, within `HEAR_DIST` and not lying down. Priority `P_CHAT`; one not said is tried 10 s later
  (`CATCH.retry`); `COOLDOWN.catchphrase` 90 s. Checked headless: with two friends he says it at about
  11 s (it waits for the quiet after the friends' hello).
- **The strangers' shouts** (`parkranger`, event `ranger`; `karen`, event `karen`): line i is variant i
  of `SHOUTS` in `passersby.js`, which `tools/voices.mjs` imports as their script (`STRANGERS`), so
  subtitle and recording cannot differ. See Trail traffic for when they are said.
- **The trail traffic's greetings and hoots** (the owner: "All the hikers and what not should have their
  lines recorded", plus lines they have heard people say: "Are you from the future?", "That looks so
  fun!", "How are you controlling that?"). One voice id per voice (`PASSER_VOICE` in `chatter.js`: kind
  -> its voices; `PASSERS` in `tools/voices.mjs`: voice -> kind). A voice's script is `passerScript(kind)`,
  every line of `LINES[kind]` once in order of first appearance; its voices.json entry has one list per
  mode (`oncoming`, `ahead`, `overtake`) in which item i is `LINES[kind][mode][i]`.
- **Testing in a browser**: `__tf.say(who, event, variant)` plays a line and shows its subtitle;
  `__tf.chatter` is the decider. In headless screenshots CSS transitions do not advance: set
  `style.transition = 'none'` on `#air` to see a subtitle.
- **Pushback comments are rare** (the owner: "The friends mention minding the pushback too much. First
  time is fine on a ride. And maybe after a fall."): `Chatter.pushbackArmed`. The friends say it once per
  ride (armed again by `{ type: 'start' }`, the same place `newRide` is signalled) and once more after
  each fall of the player's (a friend's fall does not count); it is used up only when a friend actually
  says it (nobody near enough: still armed). The old 45 s repeat is gone; `COOLDOWN.pushback` is 10 s, a
  safety only. `tests/chatter.test.mjs`.
- **Rootbeer's rut song** (the owner: "Rootbeer is also known for singing a song in the ruts.  I forget how
  it goes but it is something about the rut itself."). Chatter event `rutsong`, one line, Rootbeer only
  (`SONGS` in `tools/voices.mjs`, in `SIGNATURE_EVENTS`, not in `EVENTS`). The lyrics (made up: the owner
  forgot them) are also the subtitle: "Rut, rut, rutting down the trail! I'm in a rut and I love it!"
  (about 6 s since 2026-12-01: "Cut out the whole last part from the Rootbeer part"). Only as the PLAYER's character (a Rootbeer friend
  never sings), when `main.js` hands chatter `inRut` (`sim.inRuts`, the wheel in a rut section's or a
  long steep's grooves, `_g.r > 0.3`): `Chatter._rutsong` queues it at `P_CHAT` (waits `RUT.wait` 6 s for
  the quiet, a fall or shout drops it, never while `crashed`), ONCE per section: it is armed again only
  after `RUT.rearm` 15 s out of the ruts (and `COOLDOWN.rutsong` 60 s). Silent without the line in the
  bank. `tests/chatter.test.mjs`. A fall (`onCrash`) cuts the song off mid-line (`Chatter.songCut`, `Sound.stopSong()`, the subtitle cleared), so the ouch is not held behind its 9 s. It relies on `sim.inRuts` (physics.js). Recording: `docs/voices.md`.


## The rut song at most once every 10 minutes (2026-12-01)

The owner: "Don't sing the rut song more than once every 10 minutes." `COOLDOWN.rutsong` is 600 s (it was 60), on top of once per rut section.
