#!/bin/sh
# Throw-away probe launcher: runs a headless Claude Code session in the scratch repository with the dump hooks.
# Usage: run-headless.sh <scratch-repo> <dump-dir> <out-file> <claude args...>
# Orca hook variables and the parent session messaging variables are removed so that the probe session reports
# nothing to the Orca terminal of the caller.
repo="$1"; dump="$2"; out="$3"; shift 3
here=$(cd "$(dirname "$0")" && pwd)
cd "$repo" || exit 1
exec env -u ORCA_AGENT_HOOK_PORT -u ORCA_AGENT_HOOK_TOKEN -u ORCA_PANE_KEY -u ORCA_AGENT_PANE \
  -u CLAUDE_CODE_MESSAGING_SOCKET -u CLAUDE_CODE_MESSAGING_TOKEN -u CLAUDECODE -u CLAUDE_CODE_SESSION_ID \
  -u CLAUDE_CODE_CHILD_SESSION -u CLAUDE_PID -u CLAUDE_CODE_SESSION_ATTENDED \
  PROBE_DUMP_DIR="$dump" PROBE_LAUNCH_ENV=set-before-launch \
  claude --settings "${PROBE_SETTINGS:-$here/hooks/dump-settings.json}" "$@" > "$out" 2>&1
