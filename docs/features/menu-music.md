# Menu music

The owner: "Add some menu music". Standing decision, 2026-12-05: "Forget we ever used suno.  Eleven labs is all we should be using from now on" (all audio generation is ElevenLabs only).

## What plays when
- `src/menumusic.js` (pure, `tests/menumusic.test.mjs`): `musicTarget(state, {tutorial})` is 1 on the title screen (`'menu'`, all four steps) and in the Workshop, 0 while riding, paused, on the Ride over screen and in Learn to ride. `fadeStep` moves the level at 1/`MUSIC_FADE` (1.5 s) a second, monotonic, bounded 0..1.
- `main.js update()` calls `sound.music(musicTarget(...), dt)` every frame (one line). The Workshop's own frame branch does not call it: the music keeps its level there.
- `Sound.music` (audio.js): nothing until `sound.start()` has built the context (the first tap: browsers refuse autoplay), then it fetches `assets/music/menu.mp3` (the first menu frame after that: the title screen is already up), plays it from a blob URL through an `HTMLAudioElement` (`createMediaElementSource`), so memory stays about the file size (1 MB) and no decoded PCM is held. Paused once faded out. A failed fetch or a refused element is silence, never an error.
- Route: element -> gain (`MUSIC_LEVEL` x `?music=`) -> its own duck gain (`_duckBack` ducks it with the bed: `DUCK` 0.4 under any spoken line, the siren's duck) -> a gain at `LEVEL` -> the compressor. It goes ROUND the master's pause mute on purpose: the title screen after a ride is "paused" (`setPaused(true)`), and the music must still play there. `hide()` still silences it (the context is suspended).
- No sound on / off control (the owner removed them). `?music=0` turns the music off, `?music=<n>` multiplies `MUSIC_LEVEL` (0 to 4): for tuning by feel.

## The level
`MUSIC_LEVEL` 0.25 in `menumusic.js`. The file is about -17.4 LUFS (peak -1.8 dBFS); spoken lines are `VOICE_RMS` 0.11 (about -19 dBFS) before the master, so the music sits about 11 dB under a voice, and 4 dB further under it while one is spoken. Nobody has heard it: tune by feel.

## The file
`public/assets/music/menu.mp3`: 76.07 s, 44.1 kHz stereo, 112 kbps, 1.07 MB. The service worker serves it like every other file (the manifest lists every file in `dist`; the page `fetch`es it, so it is stored and kept; no time limit on the download).
- Generated with ElevenLabs `eleven_music_v2_5` (flow N6xKXJxQxfyOt7YznLxY), 2 candidates in one call, 900 credits each (1800 credits, about 33 US cents). Prompt: "Relaxed but upbeat instrumental indie folk with a lo-fi shimmer, about 80 seconds. Warm fingerpicked acoustic guitar leads, light brushed percussion and soft shaker at a mid tempo around 100 BPM, gentle warm bass, and a little airy analog synth pad with subtle shimmer. Adventurous, sunny and chill, like a bike ride through a forest trail. Steady energy throughout, no big build or climax, no vocals, ends in a way that loops smoothly back to the start." The tool's "Instrumental" switch showed Off (lyrics auto): the prompt alone asked for no vocals; nobody has listened to check.
- Candidate A (ended in 0.6 s of silence, -13.8 LUFS) was kept out; B (80.04 s, -15.7 LUFS, no silence, steady) was used. Both stay in the ElevenLabs flow.
- Loop: the last 2 s were crossfaded (`acrossfade`, quarter-sine curves) into the first 2 s, and the file starts at 2 s in, so the end runs into the start with no cut (a 2 s-shorter file than the take). Then -2.3 dB and a limiter at 0.89, mp3 112 kbps. The `loop` attribute of the element repeats it; browsers can leave a small gap at an mp3 loop point (encoder delay), unverifiable here.

## Must not break
- Never plays while riding, paused, over or in the tutorial; never a mute button; starts only after the first tap.
- Audio generation is ElevenLabs only (no Suno).
