# Rootbeer: the owner's character

Rootbeer is the owner (their name for it; it was first labelled "You"). The owner sent a photo of
themselves on the trail and asked: "Use this photo as reference and try the new technique", then
"Replace the old Rootbeer with this look". The id, file name (`public/assets/rider/rootbeer.glb`),
voice, catch phrase, rail-guard colour and place in the pickers did not change: only the look.
The previous look (black hoodie with a red roundel, olive trousers, blue shoes) is in git history.

Made by `tools/rider_rootbeer.mjs` (`restyleAsOwner`), a restyle step that
`tools/build_riders.mjs` runs on the Ready Player Me sample character (`readyplayer.me.glb`, the
same base as Gent, Ranger and HowLau). Change the look there, never in the `.glb`:

```
node tools/build_riders.mjs <dir with readyplayer.me.glb> public/assets/rider rootbeer
```

As with HowLau only the outfit comes from the photo; the face, skin tone and proportions are the
base's, with greying salt-and-pepper hair painted on the scalp, the base's moustache in grey and
light grey stubble painted on the jaw (the photo has short grey stubble).

## What he wears, and how each part is made

| Part | How |
| --- | --- |
| Black skate helmet with a short visor lip | HowLau's round shell, lip and a brim strip, rigid on `Head` (all rigid gear is one mesh: see Budget) |
| Vents, about 20 stickers, an action camera on the front | vertex-coloured: oval and rounded-square patches on the shell, some two-tone; the camera a mount, body, lens and glass made of `blob`s, kept under the shell's top (`skin.js` scales by full height) |
| Black chin strap | `surfaceOf` + `ribbon`, as HowLau's |
| Dark wrap-around sunglasses | the old Rootbeer's band and arms |
| Black short-sleeved T-shirt, crew neck | the coat cut at the hip (`TEE_HEM`); its high collar and bow tie dropped above a neckline and the edge levelled; its button dropped (its texels are shared with the forearms); painted black cotton |
| Big grey italic "XR" on the chest | an SVG drawn with paths (no fonts), rendered by sharp to an RGBA texture, on a 6 x 16 patch whose every vertex is dropped onto the chest with `rayHit` (frontmost cloth within 1 cm, so it never sinks into a fold); `addLike` skins it like the cloth; alpha MASK |
| Bare arms below the sleeve, black elbow-pad sleeves, wrist guards with a red strap | the body has no arms under the coat, so the coat's sleeve IS the arm: painted by distance along the arm bones (`alongArm` in `rider_kit.mjs`: `SLEEVE`, `ELBOW`, `GUARD`, `STRAP`), but only where the cloth follows the arm bones (`armWeight`: skin weight on the arm joints above 0.5); narrowed below the sleeve (pads and guards less; only vertices with arm weight 0.85 and up move), a slight flare and a darker band just above the hem make a cuff, normal map flattened below it; hard elbow caps rigid on the forearms; the hands painted as guards with vertex colours |
| Light grey cargo shorts to the knee, pockets, rolled hem | the trousers' texture as neutral grey; pockets and seams painted through the mesh by angle round each thigh |
| Race plate "51" on the **left** thigh | SVG (yellow, checkered border, white panel, black 51) painted through the trouser texture on the left leg only (`PLATE_SIDE` 1). In the photo the plate is on the leg on the right of the picture (his left; the photo is not mirrored: the XR and 51 read correctly), and sheet B agrees |
| Black knee pads, skin, white ankle socks, navy high-top collar | the trouser legs below the hem ARE the shins (the base has no legs there): painted in bands (`PAD_LOW`, `SOCK`, `COLLAR`), narrowed to a calf and widened again at the shoe collar, normal map flattened; hard knee caps rigid on the shins |
| Navy high-tops, yellow side stripe, white soles, toe band and laces | painted through the shoe texture by position on each foot |

The coat's halves share texture space, so everything painted on the T-shirt is symmetric in x
(both arms alike); anything off-centre or wider than the centre strip is a patch mesh.

## Budget

The owner on spending: "If there is one thing to up the budget on slightly i would say it is the
character models if need be".

| | triangles | meshes | `.glb` | the rider in a Low frame (z 120, solo, colour + shadow) |
| --- | --- | --- | --- | --- |
| old Rootbeer | 14,017 | 11 | 1.10 MB | 22 draw calls, 28k triangles |
| HowLau (for comparison) | 18,431 | 18 | 1.21 MB | |
| new Rootbeer | 17,495 | 11 | 1.34 MB | 22 draw calls, 35.0k triangles |

All the rigid gear (helmet, stickers, camera, chin strap, sunglasses, elbow and knee caps) is ONE
vertex-coloured mesh with per-vertex joints (`addRigidParts` in `rider_kit.mjs`); as separate
meshes it cost 14 more draw calls (36). The pad caps are `blob`s with n = 5 (n = 8 cost 1.9k more
triangles and 0.07 MB). Measured in software rendering; frame time on a phone not
measured.

## Checking it

Free-camera views round the standing rider (`?rider=rootbeer&friends=&z=120&nopost`, aim `t.view`
from the shoulder bones), the chase camera at 844 x 390 and 390 x 664, and a crash. The test suite
covers the ragdoll and rider logic; nothing tests the look.

**The armpit seam (fixed 2026-11-30).** The owner: "Need to fix my shirt. Looks like i cut out
under the arms." The arm test was only geometric (within 16 cm of the arm's axis and past
`SLEEVE` along it), and near the armpit the torso's side and back panel is as close to the axis as
the sleeve's underside. So a wedge of the torso under each arm was painted skin and pulled in
toward the arm axis with the sleeve, and the sleeve (which ended at s 0.135, above the armpit's
crease at about s 0.19) read as a separate flap with skin and background under it. Now the skin
weights decide what is arm (`armWeight` in `rider_kit.mjs`; `paintThrough` interpolates it per
texel), the sleeve runs to `SLEEVE` 0.208, past the crease, and the elbow-pad sleeve starts at
0.238. The build warns if skin is painted on cloth that partly follows the torso, if such a vertex
is narrowed, or if the crease (the farthest vertex with arm weight 0.2 to 0.9) passes the hem.
Lesson: tell arm from torso by what the cloth is skinned to, never by distance from a bone.

Not like the photo (known): the face is the base's (with its big moustache, greyed); the elbow and
knee pads are simple caps; the stickers are plain shapes, not real logos; the chin strap is buckled
rather than hanging loose.

## Moved out of CLAUDE.md (2026-11-30)

The old Rootbeer entry, word for word (the look it describes is gone; it is in git):

  - The rider **Rootbeer** is the owner (their name for it; it was first labelled
    "You"), built from a photo they sent (dark brimmed helmet,
    sunglasses, greying moustache, black hoodie with a red roundel, olive trousers, black
    knee pads, fingerless wrist guards with a red strap, blue shoes with white soles).
    It is generated by `tools/rider_rootbeer.mjs`; change the look there, not in the `.glb`.

The helpers in `tools/rider_kit.mjs`, as the Bolt, Ranger and Pixie entry listed them: they
share (`kit(doc)`: prefix-tolerant joint lookup, joint positions from the inverse bind
matrices, `jointBox`, `addRigid` gear; `paintThrough`, `neutral`, `blob`, `grid`) in
`tools/rider_kit.mjs`. Added for this look: `addRigidParts` (several joints, one mesh, vertex
colours), `alongArm`, `armWeight`, `svgPixels`, `lcg`, `noise2`.
