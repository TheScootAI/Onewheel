# Rider characters: how each look is built

Moved out of `CLAUDE.md` ("How the owner works", where the decisions and the owner's words stay).
Change a look in its `tools/rider_<name>.mjs`, never in the `.glb`.

- **Bolt, Ranger and Pixie** (the owner: "Add three more characters", 2026-11-29) are made
  the same way, each by its own `tools/rider_<name>.mjs` restyle step, with the helpers they
  share (`kit(doc)`: prefix-tolerant joint lookup, joint positions from the inverse bind
  matrices, `jointBox`, `addRigid` gear; `paintThrough`, `neutral`, `blob`, `grid`) in
  `tools/rider_kit.mjs`. **Bolt** is Mixamo's X Bot (`Xbot.glb`): simplified from 49k to 20k
  triangles, white shell, emissive blue joints, a glowing visor that follows the shell.
  **Ranger** is the Ready Player Me model (like Gent and Rootbeer): campaign hat with a
  pinched crown, red buffalo-check flannel painted through the mesh (symmetric in x, since
  the coat's halves share texture space), khaki trousers, brown boots, painted brown hair,
  no moustache, an ochre day pack and a blue bedroll rigid on `Spine2`. **Pixie** is
  Michelle recoloured texel by texel (classified by colour and by where on the body the
  texel shows): hot pink trousers, white top, violet hair, mint glasses and headphones,
  white knee pads rigid on the shins. Her hair is her own ("Pixie is just a clone of
  Michelle. She needs a different hair style"): a spiky violet **pixie cut**, not Michelle's
  two puffs. The puffs are pulled in just under the scalp (Michelle's hair surface is also
  the back of her skull, so it is collapsed, not cut, and stays closed), and one mesh of
  about 120 tapered, ridged locks (1.5k triangles, vertex coloured dark violet to lilac) is
  laid over it, rigid on `Head`: combed out from a crown whorl, short at the back and sides,
  choppy on top, a fringe swept to her left, wisps at the nape. The headphone band is lifted
  2.4 cm to sit over it. Her crown is lower than Michelle's puffs, so `skin.js` (which scales
  by full height) draws her about 3% larger. Each was chosen to read differently from behind (what
  the chase camera sees). They have no voices until `voices.json` has an entry for them: a
  character without one is silent (`useVoices` skips it, `Chatter._can` returns false).
- **HowLau** (display name exactly "HowLau"; id and file `howlau`) is a friend of the owner's,
  dressed from a photo the owner sent ("Make a character called HowLau for him"). Only the
  outfit comes from the photo: face, skin tone and proportions are the Ready Player Me base's.
  `tools/rider_howlau.mjs`: a round blue skate helmet (shell with a lip, six vents, a small
  red three-dot emblem, a red chin strap laid on the head with `surfaceOf` + `ribbon`), a
  blue-grey heather quarter-zip (dark collar and zip, black elbow-pad sleeves painted round
  both elbows, hard caps rigid on the forearms), a red roundel on the left chest (a flat
  textured patch placed with `rayHit` and skinned with `addLike`: the coat's halves share
  texture space and its chest is a few big triangles), navy cargo shorts with a yellow and
  black checkered race plate "59" painted on the **left** thigh (the photo has it on the
  same side as his watch; the trouser legs have their own texture space), black hard-cap
  knee pads, a black watch on the left cuff, black crew socks, navy shoes with pale soles,
  short black hair, no moustache. The base has no legs under its trousers, so below the
  shorts the trouser legs are narrowed to a calf and repainted as pad sleeve, skin (the
  body texture's own colour, normal map flattened there) and sock. The "59" and the roundel
  are SVG paths rendered by sharp (no fonts). Ids whose label is not the id with a capital
  first letter go in `RIDER_NAMES` in `main.js` (`riderLabel`: toasts and subtitles).
