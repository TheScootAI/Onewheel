# Characters: Bolt, Ranger, Pixie, HowLau

Moved verbatim from CLAUDE.md (its 'Decisions already made' keeps a short entry with the owner's quotes). Paths are from the repository root. Rootbeer is in `docs/features/rootbeer.md`.

**Parts made in Blender (2026-11-30, first used for Rootbeer's pads).** A restyle step can take
hard gear from a small `.glb` that a Blender script fitted to the character's own limbs:
`tools/rootbeer_pads.py` -> `tools/data/rootbeer_pads.glb`, read by `tools/rider_rootbeer.mjs`
(its step 9), which mirrors it, colours it and hangs each part on a bone through `addRigidParts`.
The look stays defined by the `.mjs`; the `.glb` in `public/` is still never edited by hand, and a
build needs no Blender. The recipe and its limits are in `docs/features/rootbeer.md`, "The pads";
Blender itself in `docs/blender.md`. To drop a base's moustache: `K.nodeOf('Wolf3D_Beard').dispose()`.

  - **Bolt, Ranger and Pixie** (the owner: "Add three more characters", 2026-11-29) are made
    the same way, each by its own `tools/rider_<name>.mjs` restyle step, with the helpers they
    share (`kit(doc)`, `addRigid`, `addLike`, `paintThrough`, ...) in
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
    dressed from a photo the owner sent ("Make a character called HowLau for him"), and redone
    on 2026-11-30 from a second photo ("Here is Howlau") with Blender, as the owner had asked
    ("redo the Howlau model"). The photos are not in the repo (a private likeness; nothing of
    them is projected into a texture). Outfit, gear and build come from the photo; the face is the
    Ready Player Me base's with its own `mouthSmile` shape baked in (the morph targets are then
    dropped: the game never drives them), rounder cheeks, a warmer skin (`TAN`), black brows and hair.
    - **What was wrong before** (seen side by side with the photo): the helmet was bright blue
      and sat high like a bowl; the top was the base's blazer, waistcoat and bow tie repainted
      blue-grey (lapels, buttons and a tail showed) with a plain roundel; the pads were small
      rounded caps with grey painted strap lines; half the race plate was round the side of the thigh.
    - **Two files.** `tools/rider_howlau_blender.py` (run with `blender -b --python ... --
      <readyplayer.me.glb> tools/data/howlau_parts.json`; a third argument under `xvfb-run` writes
      preview renders) models, in Blender 4.0: the **pullover** (the blazer's outline sampled,
      convex slabs of the torso and of each arm split by skin weight, a stand collar, all
      voxel-remeshed into one shell, smoothed, cut open at hem, cuffs and neck, decimated to 3.6k
      triangles, 6% wider and 13% deeper in the body, lifted clear of the shorts, weights from the
      blazer's nearest vertices, smart-projected UVs with nothing mirrored) and the **gear**, each
      part rigid on one joint with a colour: a skate helmet (solidified ellipsoid, eight vent
      holes cut with a boolean, a dark liner, the rim just over the brows, a three-dot emblem),
      elbow guards and knee pads (a pad, a hard cap, a strap above on the upper bone and one below;
      three rivets on a knee cap), a watch with a pale face, a gold ring. `Limb` lays these on a
      limb by casting from its axis outwards (never inwards: a ray from outside hits the body
      beside the arm). The output `tools/data/howlau_parts.json` is committed, so the build needs
      no Blender (a rerun gives the same shapes but not the same bytes: the remesh and the decimation
      are not repeatable to the vertex, so commit the file only when a shape was meant to change). `tools/rider_howlau.mjs` swaps the shell in for the blazer, paints it (charcoal
      heather, zip, black elbow-guard sleeves chosen by `armWeight`, not by distance: the body's
      side is as near the arm bone), adds all the gear plus the red chin strap as ONE mesh with
      vertex colours (`addRigidParts`), and lays a small alpha-masked patch on the left chest: a
      red crest (a plain roundel and shield outline, nobody's real arms) over the wordmark
      "JOHNSON" drawn as strokes. The shorts are as before: navy cargo shorts, the checkered
      race plate "59" on the **left** thigh (now on its front), a black knee sleeve, the trouser
      legs narrowed to bare shins, black crew socks with a grey cuff, dark navy shoes.
    - **Numbers**: 18 meshes and 18,431 triangles before, **10 meshes and 16,748 triangles**
      after (pullover 3,600, gear 3,412, crest 72); the file 1.21 MB -> 1.15 MB. The helmet's top
      is where the old one's was, so `skin.js` draws him the same size.
    - If the pullover's shape changes, the gear must be rebuilt with it (the same script does
      both). The other Blender user of the day kept the MCP's scene; this script runs in its own
      background Blender and names everything `howlau_*`.
    Ids whose label is not the id with a capital first letter go in `RIDER_NAMES` in `main.js`
    (`riderLabel`: toasts and subtitles).
