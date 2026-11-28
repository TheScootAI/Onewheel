#!/bin/bash
# SessionStart hook for Claude Code cloud sessions: install npm dependencies so the
# tests, the Vite build and the asset tools work as soon as the session opens.
set -euo pipefail

# Only cloud sessions need this; on your own machine you manage node_modules yourself.
if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-.}"

# Run the install only if a file that decides what gets installed has changed since
# the install last succeeded. The hash file lives inside node_modules (git-ignored),
# so it disappears together with the packages.
hashes=node_modules/.session-start.sha256
if ! sha256sum --check --status "$hashes" 2>/dev/null; then
  # Delete the old hashes first, so a failed install runs again next time
  rm -f "$hashes"
  npm install --no-audit --no-fund
  sha256sum .claude/hooks/session-start.sh package.json package-lock.json > "$hashes" || rm -f "$hashes"
fi
