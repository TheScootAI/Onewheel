#!/bin/bash
# Make a git worktree of this repo ready to work in:  bash tools/wt-setup.sh [--help]
#   * node_modules: a symlink to the main checkout's (a worktree starts with none, or with an
#     empty directory left by an install that failed; both are replaced). If the main checkout
#     has none either, runs `npm install` here.
#   * prints a free dev-server port (5173..5199) and the command to start Vite on it, so two
#     worktrees never fight over :5173.
# Safe to run again. Never touches the main checkout's files.
set -euo pipefail
if [ "${1:-}" = "--help" ] || [ "${1:-}" = "-h" ]; then sed -n '2,8p' "$0"; exit 0; fi

here=$(git rev-parse --show-toplevel)
main=$(cd "$(git rev-parse --git-common-dir)/.." && pwd)
cd "$here"

if [ "$here" != "$main" ]; then
  if [ -L node_modules ] && [ -e node_modules/vite ]; then
    echo "node_modules: already linked to $(readlink node_modules)"
  else
    # an empty or broken node_modules (a failed install, a dangling link) goes
    if [ -d node_modules ] && [ ! -L node_modules ] && [ -n "$(ls -A node_modules 2>/dev/null)" ]; then
      echo "node_modules: a real, non-empty directory is here already; leaving it" >&2
    else
      rm -rf node_modules
      if [ -e "$main/node_modules/vite" ]; then
        ln -s "$main/node_modules" node_modules
        echo "node_modules: linked to $main/node_modules"
      else
        echo "node_modules: the main checkout has none; installing here"
        npm install --no-audit --no-fund
      fi
    fi
  fi
else
  [ -e node_modules/vite ] || npm install --no-audit --no-fund
  echo "node_modules: this is the main checkout"
fi

port=""
for p in $(seq 5173 5199); do
  if ! (exec 3<>/dev/tcp/127.0.0.1/$p) 2>/dev/null; then port=$p; break; fi
done
echo "free port: ${port:-none in 5173..5199}"
echo "dev server: (npx vite --port ${port:-5173} --strictPort > /dev/null 2>&1 &)   (tools/shotset.cjs starts its own)"
