# Next up (read this first in a new session)

The owner's standing to-do after the 2026-11-30 work, in the owner's words. Delete an item when it is done.

1. **Look at the Blender-made riders and say what is still off** (the owner: "yes try it on Rootbeer's face and pads and redo the Howlau model after we restart"; "Do rootbeer first"). Both are done (2026-11-30) and the owner has not seen them yet: Rootbeer (moustache mesh removed, a short grey-white beard painted, knee pads and elbow guards modelled in Blender: `docs/features/rootbeer.md`, "The pads") and HowLau (a quarter-zip shell, helmet, guards, watch: `docs/features/characters.md`).
   - Left on Rootbeer if the owner asks: square-framed sunglasses instead of the wrap-around band, real logos on the pads and helmet stickers, a tanned skin tone, a face shaped like his (the base's is kept). Left on HowLau: a likeness face, the real crest and helmet emblem, the open-zip V collar, pad logos.
   - The owner's photos are NOT in the repo (public repo, likenesses): ask the owner to attach them again for any redo.
   - Blender: start it with `bash tools/blender_up.sh` (it needs `blender xvfb python3-numpy python3-requests` and `uv`; if the container was rebuilt, install them first: lines in `docs/blender.md`, with what bit the first time). Scripted `blender -b` also works without the MCP.
   - Budget: the owner allows a little extra for character models ("If there is one thing to up the budget on slightly i would say it is the character models if need be"); keep the rider rig and the `.glb` -> `.glb.wasm` pipeline (`tools/build_riders.mjs`); check from the chase camera, the back, the riding pose and the ragdoll.
   - The cloud has no GPU and the installs vanish with the container.
