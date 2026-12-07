---
name: publish
description: Ship the current Trail Float build so the owner can try it - rebuild, update the claude.ai artifact, commit and push. Use after every user-visible change (the owner wants a fresh link each time), and when asked to deploy, publish, push or update the page.
---

# Publish a build

The owner follows along by playing. After each user-visible change: test, build, publish,
push, then reply with the link and a short list of what changed. `tools/ship.mjs` does
everything but the Artifact call (`node tools/ship.mjs --help`).

## 1. Verify and commit

Anything visual needs a screenshot first (`playtest` skill). Commit: the title screen shows
`build <short commit>`, and `ship.mjs` refuses a dirty tree (a dirty build is marked `+`).

## 2. Test, build and get the files map

Fetch what the artifact serves now, then diff against it (this sends only changed files):

1. Artifact tool: `action: "read"`, `url` below, `path: "sw-manifest.json"`, `out_dir` the scratchpad.
2. `node tools/ship.mjs --against <scratchpad>/sw-manifest.json`

Without `--against` it diffs against the last `--mark-published` (in the main checkout's
`tools/data/last-published.json`), or lists every file if there is none. It runs
`tools/testsum.mjs` (skip with `--no-test` only if you just ran it) and `npm run build:artifact`
(`.glb` riders become `.glb.wasm`; the host serves no `.glb`), and prints the build id, any
host-limit warning (16 MB a file, 255 files / 64 MB a publish) and the `files` JSON:
`sw-manifest.json` always, `sw.js` when it changed, removed files as `null`.

Read the map before publishing: each entry should be something this change touched. A file you did
not expect (a big asset, a rider), or a `null` you did not mean, is a stop: find out why first.

## 3. Publish

The game lives at **https://claude.ai/artifact/SiWtMoF7RhGQQYa3fYfs9R**. Artifact tool,
publish: `file_path` `<repo>/dist/artifact.html`, `root` `<repo>/dist`, `files` the printed
map, `url` the link above (read it first in a new conversation; omit when this conversation
already published it), `label` a few words naming the change. Never leave out
`sw-manifest.json`: a stale one keeps phones on the old files.

Then read it back: Artifact tool `action: "read"`, `url` the link above, `path: "sw-manifest.json"`;
its `build` must be the short commit `ship.mjs` printed (`build <commit> on <branch>`). A different id means the publish did not land: do not send the link.

## 4. Mark and push

```bash
node tools/ship.mjs --mark-published   # remember this build as the baseline
node tools/ship.mjs --push             # git push -u origin HEAD:<branch>; git push origin HEAD:main
```

The owner wants every change on `main` (fast-forward only; never force). If `main` moved,
merge `origin/main`, test and ship again. Pushing to `main` redeploys GitHub Pages
(https://thescootai.github.io/trail-float/, `.github/workflows/pages.yml`, about a minute):
check `gh run list --limit 1` finished before saying the page is updated.

## 5. Tell the owner

Lead with the link and the build id. Then what changed, in plain words, and anything you
could not test (frame rate, audio, touch, gamepad). Keep `CLAUDE.md` (short entries; detail in
`docs/features/`) and `README.md` current in the same change when you added a module, tool, control or convention.
