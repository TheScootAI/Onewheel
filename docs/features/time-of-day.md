# Time of day

The full write-up, moved verbatim from CLAUDE.md (its "Features" entry there keeps the rules that must not break). Paths are from the repository root.

Day (the default, unchanged) or Sunset (golden hour), baked into shader text at boot from a preset.
Code: `src/timeofday.js`, `env.js`, `post.js`; `tests/timeofday.test.mjs`.

**Time of day** (the owner: "The ride should be at sunset time too"; `src/timeofday.js`, pinned by
`tests/timeofday.test.mjs`). **Day** is the default and is exactly what it was: the `day` preset
holds the old numbers (the test writes them out), every sunset-only line of GLSL is left out of
the text rather than set to nothing, and a check of every compiled program's source and of the
lights, fog and exposure at four views (meadow and great lake on High, the TV tower, Low) found
day unchanged. **Sunset** is golden hour: the sun 10 degrees up at azimuth 25 (it was 8.5 and 35 until "Golden hour" below; ahead and to the
LEFT of a rider heading +z, so the ride heads into the glow), orange light (`sun`), blue-violet
shade (`hemiSky`), a dusky mauve haze turning deep orange toward the sun (`fog`, `fogSun`, a
wider and stronger `scatter` lobe), a deep blue zenith, an orange-rose band above the horizon
(`band`), dark purple far ranges with the disc drawn behind them (`discBehindHills`: it sets
into the hills when they are high there; its glow is drawn in front), orange cloud tops.
- **Sky colours are dark on purpose.** The first palette (fog 0.4, 0.3, 0.42) came out pale
  lavender and bleached: these are linear values, and sRGB encoding plus ACES lifts and
  desaturates them. `?nopost` happens to show the sky shader's raw linear values (it has no
  tone mapping chunk), which is a quick preview of how much richer darker values look. Judge
  the palette with post on.
- **How.** The title screen's **Time** pick sits under Detail in the settings step (`#timePick`, `data-time`),
  is remembered in `tf-time`, and `?time=sunset` / `?time=day` force it. The light is baked into
  shader text at boot (`env.js` builds `sunDir`, `COLORS`, `SUN_INTENSITY`, `HEMI_INTENSITY` and
  `ATMOSPHERE_GLSL` from `TIME`), so a change reloads like a preset. `timeofday.js` decides
  `TIME` when the module loads (imports are evaluated before `main.js` runs a line), from
  `location` and `localStorage`; in Node it is day. Everything that already took its light from
  `env.js` follows by itself: fog, sky, the PMREM environment made from the sky, water and the
  great lake's glitter (`skyBandGlsl` is the one copy of the band, used by the sky and the
  water's reflection), the impostors' light uniforms (the atlas is baked unlit, so near and far
  trees still agree), landmarks' far fog, the sun shafts' direction. The rest reads `TIME`
  directly: exposure (`main.js`), bloom strength, shaft strength (`rays`: the whole low sky is
  bright, and at full strength the shafts washed the picture white; `rayLum` raises the threshold
so only the sun's own glow feeds them; `rayFade` fades them out before the march's reach ends,
which showed as a ring in the sky with the sun at the edge of the picture) and tint (`post.js`),
the water's glint (`glint`: lower, or the orange sun clipped to white on the lake), shadow
  bias (`env.js`), the board's light bars (`led`, `makeBoard`; the Workshop's bench board passes
  1, and the Workshop draws at exposure 1), and the share of their own colour wildlife and
  passers-by keep unlit (`shadeGlow`, so a deer against the low sun is not a black shape).
- **To add another time** (dawn, night): a preset in `TIME_PRESETS` with every field of `day`
  (the test checks), a button in `#timePick`. A night would need lights that do not exist.
- Cost (draw calls, triangles, microseconds; software GL): `docs/measurements.md`, "Time of day".
- **Checked** in screenshots on Low and High (list in `docs/measurements.md`, "Time of day: what was checked"); **not checked**: colour on a phone's screen, the haze at distance while riding, frame rate. Into the sun on High the bloom still glares round the disc.
