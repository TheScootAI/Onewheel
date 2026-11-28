---
name: publish
description: Ship the current Trail Float build so the owner can try it - rebuild, update the claude.ai artifact, commit and push. Use after every user-visible change (the owner wants a fresh link each time), and when asked to deploy, publish, push or update the page.
---

# Publish a build

The owner follows along by playing. After each user-visible change: test, build, publish,
commit, push, then reply with the link and a short list of what changed.

## 1. Verify first

`npm test`, plus a screenshot for anything visual (see the `playtest` skill).

## 2. Commit, then build for the artifact host

Commit first: the title screen shows `build <short commit>` and a build made from an
uncommitted tree is marked with a `+`.

```bash
npm run build:artifact
```

This runs the Vite build and writes `dist/artifact.html` (the page without
`<html>/<head>/<body>`, as the host wraps it) and `dist/artifact-files.json` (every asset
path). Rider `.glb` files are renamed to `.glb.wasm` because the host does not serve
`.glb`; the bundle is built to ask for that name.

## 3. Update the artifact

The game lives at **https://claude.ai/artifact/SiWtMoF7RhGQQYa3fYfs9R**.

Publish `dist/artifact.html` with the Artifact tool:

- `file_path`: `<repo>/dist/artifact.html`, `root`: `<repo>/dist`
- `url`: the link above when working from a new conversation (read the artifact first, as
  the tool requires); omit it when this conversation already published it
- `files`: a map `{ "assets/app.js": "assets/app.js", ... }`. Files you leave out are
  kept, so send **only what changed**: `assets/app.js` for a code change, plus any new or
  regenerated asset. Map a path to `null` to delete an asset that no longer exists.
  **Always include `sw-manifest.json`** (and `sw.js` when it changed): the service worker
  serves stored files by the hashes in that manifest, so a stale one keeps the old files.
- `label`: a few words naming the change

To build the map for new assets:

```bash
node -e "const f=require('./dist/artifact-files.json');const m={};for(const p of f)if(/app\.js$|\/props\/|^sw-manifest\.json$/.test(p))m[p]=p;console.log(JSON.stringify(m))"
```

Host limits: 16 MB per file, served types only (`.js .json .wasm .webp .png .jpg` and
similar; no `.glb`, `.bin` or archives). Geometry therefore ships as JSON
(`assets/props/props.json`) and rigged characters as `.glb.wasm`.

## 4. Push

Push the working branch, then
fast-forward `main` to it (`git push origin HEAD:main`): the owner asked for every change
to go to `main`, and each push there redeploys GitHub Pages
(https://thescootai.github.io/Onewheel/) through `.github/workflows/pages.yml`. The
deploy takes about a minute; check the run finished before saying the page is updated.

## 5. Tell the owner

Lead with the link and the build id from the title screen (`git rev-parse --short HEAD`).
Then what changed, in plain words, and anything you could not test
(frame rate, audio, touch, gamepad). Keep `CLAUDE.md` and `README.md` current in the same
change when you added a module, tool, control or convention.
