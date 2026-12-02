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
  catch phrase and rut song; since 2026-12-02 Rootbeer, HowLau and Gent also have 14, 11 and 20 conversation
  lines, event `convo`: see Conversations below), the strangers `parkranger` (6) and `karen` (7), and the trail traffic `hikerf` `hikerm`
  (17 entries each), `biker` (10), `kidgirl` `kidboy` (15) and `wheeler` (10). A character without an
  entry is silent (`useVoices` skips it, `Chatter._can` returns false). The Trooper and the Mannequin
  swapped voices on request ("I feel the mannequin voice and the trooper voices are reversed"): `TAKES`
  in `tools/voices.mjs`.
- **ElevenLabs budget** (account usage read 2026-12-02, after the conversations): creator tier, 15,077 of
  128,620 characters used this month, 113,543 left, next refill 2026-12-29.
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
  makes noises (and Rootbeer's catch phrase and rut song, and its turns in a conversation); solo rides only
  have the noises, the catch phrase and the song; nothing in the menu or paused.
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


## Conversations (2026-12-02)

The owner: "Record some conversations between the riders.  Do a trial with just Rootbeer, Howlau and Gent.
Rootbeer and Howlau are brother in laws.  Rootbeer married his sister.  Gent is visiting from England and
they are showing him these trails."

A trial: ten short scripted exchanges (four or five turns, 45 lines in all) between the three while they
ride. Rootbeer married HowLau's sister (never named: "my sister", "your sister"); Gent is over from England
and being shown the trails. Each can be said anywhere on a ride: none refers to a place.

- **One table**: `CONVOS` in `src/chatter.js`, a list of conversations, each a list of `[speaker, text]`
  turns. `tools/voices.mjs` imports it (`convoLines(speaker)`: that speaker's turns through the table, in
  order) as the END of each of the three's script, event `convo`, so the words are written once and the
  subtitle cannot differ from the recording's script. In `voices.json` a speaker's `lines.convo[i]` is their
  i-th turn through the table. **Adding or changing a conversation means recording**: append new
  conversations at the END of `CONVOS` (earlier lines keep their index) and record the new lines as one more
  take per speaker; changing an old line needs that speaker's line redone.
- **Who, when** (`Chatter._convo`, `CONVO`; nothing raises one, `update()` starts it by riding time like the
  catch phrase):
  - only when the ride is exactly Rootbeer, HowLau and Gent: the player is any one of them and the other two
    are the friends, in either seat. Solo, or anyone else along: never. It is the default ride (Rootbeer with
    HowLau and Gent), so most rides have them;
  - every one of the three has all their lines in the bank (their sprites have decoded);
  - the first 60 to 90 s into a ride (`CONVO.first`), the next 3 to 5 minutes after the last one ended
    (`CONVO.again`);
  - it starts only when both friends are within `CONVO.near` 25 m (riding together, well inside `HEAR_DIST`
    40 m; distance decides the start only: once started it is said to the end however far they drift, because
    the friends ride ahead and wait and half a conversation is worse than a faint one), nobody is down, the
    player is not crashed, no friend stands at the lip of a steep drop, nobody is talking, chat's quiet has
    passed (7 s since the last spoken line), no chat line is waiting, and nothing above the chat (a fall,
    water, a bonk or big air that is commented on, steep-drop talk, a stranger's shout) is waiting or was
    raised within `CONVO.calm` 6 s. Until then it simply waits (it is decided when due, like everything else);
  - the turns follow each other `CONVO.gap` 0.35 s apart, one speaker at a time, each from where its speaker
    is (`Sound.say` panned, `hud.say` subtitle `Name: "line"`: the existing path). While it runs the chat is
    not said (a pass, the pushback, the catch phrase, the rut song wait or lapse), nor a near miss's whoop;
  - **anything above the chat cuts it off**: the line being spoken stops (`Chatter.songCut`, which `main.js`
    `cutLine()` reads every frame before anything new is said: `Sound.stopSong()` fades it in 0.03 s and
    `hud.unsay()` takes the subtitle away), the remaining turns are abandoned and the interrupting line (the
    ouch, the shout) is said at once. That includes the player's own "hup" on a bonk and "whoo" after big air
    when chatter decides to say one (about one bonk in three): the request listed bonks and air among what
    interrupts; if conversations are cut too often by them, that is the rule to relax (`_add`). A friend
    pulling up at a steep drop, the menu or a pause end it after the turn being said. A conversation that was
    cut off counts as played;
  - each conversation is played once, in a shuffled order, before any is played again, and never the same
    one twice running (`_nextConvo`; the bag outlives a ride). Deterministic for a seed, with its own random
    stream (`vrng`), so no other chatter sequence moved; `main.js` salts it with the clock
    (`setConvo(mode, Date.now())`) so each visit starts on another one.
- **The player's character speaks its turns.** This is a deliberate exception to "the player's own character
  only makes noises", like the catch phrase and the rut song: the owner asked for conversations between these
  three, and the player is one of them.
- **Switches**: `?convo=0` no conversations; `?convo=N` (1 to 10) plays conversation N about 5 s into the
  ride (`CONVO.soon`; it only waits for whoever is talking, and still needs the three riders and their
  sprites), then the usual cycle. `__tf.chatter.setConvo('3')` does the same in the console.
- **Tests**: `tests/chatter.test.mjs` (the table; order of turns and the gap; the three in any seat and nobody
  else; the gates; nothing bigger just before; cut off by a fall of any of the three, by a shout, by
  steep-drop talk, not by a near miss; chat kept out; pause; the cycle, determinism, the salt; the switches;
  every turn in the real `voices.json` word for word).
- **Checked headless**, twice. With the test harness (player on autopilot with two `buddy.js` friends, the
  real `voices.json` as the bank): `?convo=1` gave the hello at 2.5 s, then the five turns of conversation 1
  at 5.0, 8.0, 9.9, 12.6 and 14.4 s (Gent, Rootbeer, HowLau, Rootbeer, Gent); with a staged fall 0.8 s into a
  third line the line was cut, the ouch came in the same frame and no further turn followed. In the real game
  loop (headless Chromium, `__tf.run` on the autopilot at 18 mph, the indexed lines copied into
  `sound.voiceLines` since nothing decodes without a tap, subtitles read from `hud.say`): `?convo=1` showed the
  five subtitles in order from 4.5 s;
  `?convo=5` with a fall staged at 7 s cut the first line (sound stopped, subtitle gone) and HowLau's "Shake it
  off, float on." followed at 8.3 s; `?convo=0` had none in 2 minutes; Michelle with HowLau and Gent had none.
  Unforced, at 18 mph the first came at 63.5 s (conversation 1, all five turns) and the next at 293.8 s, cut
  1.5 s in by something above the chat that had no subtitle (which one was not logged); at 13 mph the first came at 80.5 s (conversation 4, all five).
- **How often the three are together** (the same 6 minute runs): at 18 mph both friends were within 25 m all
  the time; at 13 mph (Redwood's speed until one is picked) only 13% of the time, within 40 m 36%, because
  the friends ride ahead and wait. A conversation waits for such a moment, so a slow rider hears fewer (and its
  later turns from further away: `Sound.say` plays a speaker beyond 46 m at 35%). **If conversations turn out too rare, `CONVO.near`,
  `CONVO.first` / `CONVO.again` and the bonk / air rule above are the numbers.**
- **Not verified**: nobody has heard them (no audio here): the voices, the accents (Gent's British delivery,
  whether each line sounds like its speaker's older lines), the acting, the timing of the back-and-forth, the
  0.35 s gap, the fade when one is cut. Decoding of the joined sprites was checked in headless Chromium only,
  not Safari. Recording: `docs/voices.md`.

The scripts (speaker: line), in table order:

1. Gent: I say, how do you two know each other? / Rootbeer: I married his sister. / HowLau: Best thing that
   ever happened to him. / Rootbeer: He is not wrong. / Gent: Splendid! A family that floats together.
2. HowLau: So, got trails like this back in England? / Gent: We have lanes, old chap. And a great deal of
   mud. / Rootbeer: Mud we can find you, buddy. / Gent: How terribly kind.
3. Rootbeer: How's the weather treating you? / Gent: Sunshine! Twice in one week! I may faint. / HowLau:
   Hang in there, my man. / Gent: At home we would call this a miracle.
4. Gent: I say, when do we stop for tea? / HowLau: Tea? We brought trail mix. / Gent: Trail mix. Good
   heavens. / Rootbeer: There is root beer in the truck, buddy. / Gent: Now you are simply showing off.
5. HowLau: Hey, I am telling my sister you ate it last week. / Rootbeer: That was a controlled dismount. /
   HowLau: You rolled into a bush, my man. / Gent: A controlled bush, surely. / Rootbeer: Thank you. See? He
   gets it.
6. Gent: Remind me. What is the pushback, again? / Rootbeer: The board lifts its nose and says, easy there. /
   HowLau: And then you ease off. Unlike this guy. / Rootbeer: Hey, I ease off. Eventually. / Gent: Rather
   like my old horse.
7. Rootbeer: You keep drifting left, buddy. / Gent: Force of habit. At home we ride on the proper side. /
   HowLau: Out here, the proper side is the one with no tree on it. / Gent: Noted, old bean.
8. Rootbeer: Dinner at our place after this. Your sister is making lasagna. / HowLau: She learned that from
   me, you know. / Rootbeer: She says the opposite, buddy. / Gent: I shall judge for myself. Twice, if I may.
9. Gent: I believe I have the hang of this bonking business. / HowLau: Preload, then pop, right on the rock. /
   Gent: Preload, pop. And if one misses the rock? / Rootbeer: Then you find out how soft the dirt is. / Gent:
   Most reassuring. Thank you both.
10. Rootbeer: So, what do you think of our trails? / Gent: Marvellous! I may never go home. / HowLau: Told
    you. Best dirt in the world. / Gent: I shall write to everyone in England. They will be furious.
