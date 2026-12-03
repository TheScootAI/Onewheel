---
name: merge-branch
description: Merge a helper subagent's finished branch into the Trail Float checkout you are working in, find conflicts by line, run the tests and summarise. Use when a helper reports its branch is ready, or when merging origin/main into a working branch.
---

# Merge a helper's branch

```bash
node tools/merge_branch.mjs <branch>                 # merge --no-ff, then node tools/testsum.mjs
node tools/merge_branch.mjs <branch> --tests buddy   # only test files matching "buddy"
node tools/merge_branch.mjs --abort                  # back out of a conflicted merge
```

It refuses when tracked files are modified (untracked worktrees under `.claude/worktrees/`
are ignored), and prints one line per conflicted file with the line ranges of each
`<<<<<<< ... >>>>>>>` hunk (exit 2), or the merge's shortstat and the test summary
(exit 1 on a failing test, with the saved full log path).

## Resolving conflicts

1. Read only the printed line ranges (`Read` with offset / limit), not whole files.
2. Usual cases here: both sides added a bullet to `CLAUDE.md`, a `docs/features/` file or a recipe
   to `playtest` (keep both; a helper's new long feature section in `CLAUDE.md` moves to
   `docs/features/<name>.md` with a short entry left behind, so `tests/docs.test.mjs` keeps it
   under 60 KB); both added an export or an import line (keep both, check for duplicates); numbers in
   docs measured on each side (keep the newer measurement and say so). `voices.json` and the
   `.mp3` sprites: never hand-merge; take the side that built them last and rebuild the other
   speaker with `tools/voice_add.mjs build` (see the `voices` skill).
3. `git add <files> && git commit --no-edit`, then `node tools/testsum.mjs`.
4. Tests fail after a clean merge: fix forward on this branch, or `git reset --hard ORIG_HEAD`
   to undo the merge and send the helper the failing lines (brief-helper's "merge main" message).

## Check the merge against the helper's report

`git diff --stat ORIG_HEAD..HEAD` lists what the merge brought in. Stop and read when it shows a file
the report did not name, lines removed from `CLAUDE.md` or an owner quote, or a new binary asset.
Open the helper's screenshot paths yourself before passing on what they show; a report is a claim
until you have seen its evidence.

## Before telling the owner

Anything user-visible goes out with the `publish` skill (one link a change). Name the
merged branch and the helper's model in the report.
