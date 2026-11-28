#!/bin/bash
# PostToolUse hook (Edit / Write). Reads the hook JSON on stdin.
#   * any edited .js / .mjs / .cjs file is syntax-checked;
#   * edits to code the headless tests cover (physics, buddy, ragdoll, land, util, input, the tests
#     themselves) run `npm test` (about half a second).
# On failure it exits 2 with the reason on stderr, which Claude Code feeds back to Claude.
set -uo pipefail

f=$(jq -r '.tool_input.file_path // .tool_response.filePath // empty')
[ -n "$f" ] && [ -f "$f" ] || exit 0
case "$f" in
  */node_modules/* | */dist/*) exit 0 ;;
  *.js | *.mjs | *.cjs) ;;
  *) exit 0 ;;
esac

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0

if ! out=$(node --check "$f" 2>&1); then
  echo "Syntax error in $f:" >&2
  echo "$out" | head -20 >&2
  exit 2
fi

case "$f" in
  */src/rider/physics.js | */src/rider/buddy.js | */src/rider/ragdoll.js | */src/rider/dims.js | */src/world/land.js | */src/util.js | */src/input.js | */src/adapt.js | */tests/*)
    [ -d node_modules ] || exit 0
    if ! out=$(npm test --silent 2>&1); then
      echo "Headless tests failed after editing ${f##*/} (run: npm test):" >&2
      echo "$out" | grep -E "^not ok|message:|^# (pass|fail)" | head -30 >&2
      exit 2
    fi
    ;;
esac
exit 0
