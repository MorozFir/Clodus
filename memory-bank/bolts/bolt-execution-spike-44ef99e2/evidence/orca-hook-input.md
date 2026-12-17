# Evidence: orca-hook-input

- **Question**: For a Bash call inside an Orca worker, which hook input fields and which `ORCA_*` / `AIDLC_*`
  variables are visible to a `PreToolUse` hook, and is `agent_id` absent (as for a top-level session)?
- **Answer**: **yes**, measured in an interactive Claude Code session in an Orca terminal launched with a custom
  command (`terminal create --command`); **partial** in that the session was not a supervised Dispatch (sub-worker
  start refused by the depth limit).
  - `agent_id` / `agent_type` are absent for the session's own tool calls — the worker is a top-level session; they are
    present only for its subagents (`a56ff96c1d4807ec2`, `general-purpose`).
  - Fields: `session_id, transcript_path, cwd, scratchpad_dir, prompt_id, permission_mode, effort, hook_event_name,
    tool_name, tool_input, tool_use_id`.
  - Environment: `AIDLC_ROLE=worker` (set in the launch command) is visible to every hook, also those of its
    subagents; `ORCA_TERMINAL_HANDLE` names the worker's own terminal; `CLAUDE_PROJECT_DIR` is the worker's worktree.
  - Absent here but present in this agent-launched worker terminal of `run_feed900113b1`: `ORCA_AGENT_LAUNCH`,
    `ORCA_AGENT_LAUNCH_TOKEN` (set by Orca's agent launch, not by `terminal create`). No variable carries the Task or
    Dispatch id; the dispatched preamble carries them as text.
- **Orca version / binary**: 1.4.230, `orca`; client 2.1.303.

## Transcript

Launch (see `orca-worker-start.md`): `env AIDLC_ROLE=worker PROBE_DUMP_DIR=… claude --model sonnet --permission-mode
dontAsk --settings …/worker-profile.json` in terminal `term_973a2808-dbd2-4439-8aae-bb2d7f525e82`, worktree
`/home/morozfir/orca/workspaces/Clodus/spike-scratch-44ef99e2`. Dump of the first `PreToolUse` (Bash
`echo allowed-probe`, `experiments/raw/dumps-orca`):

```
stdin keys: session_id, transcript_path, cwd, scratchpad_dir, prompt_id, permission_mode, effort, hook_event_name, tool_name, tool_input, tool_use_id
permission_mode: dontAsk     effort: {"level":"medium"}     agent_id: (absent)
env:
  AIDLC_ROLE=worker
  CLAUDE_PROJECT_DIR=/home/morozfir/orca/workspaces/Clodus/spike-scratch-44ef99e2
  CLAUDE_CODE_ENTRYPOINT=cli   CLAUDE_CODE_SESSION_ATTENDED=1   CLAUDE_CODE_CHILD_SESSION=1   CLAUDE_EFFORT=medium
  ORCA_TERMINAL_HANDLE=term_973a2808-dbd2-4439-8aae-bb2d7f525e82
  ORCA_WORKTREE_ID=70ee6ba4-3da2-4bbe-9edc-c9d109677f6e::/home/morozfir/orca/workspaces/Clodus/spike-scratch-44ef99e2
  ORCA_PANE_KEY=<redacted>   ORCA_AGENT_PANE=ce6cc5b5-…:b2c341f4-…   ORCA_TAB_ID=ce6cc5b5-…
  ORCA_CLI_BIN_DIR=/home/morozfir/.config/orca/linux-orca-cli-shim   ORCA_APP_VERSION=1.4.230
  ORCA_AGENT_HOOK_PORT=40743  ORCA_AGENT_HOOK_TOKEN=<redacted>  ORCA_AGENT_HOOK_ENDPOINT=…  ORCA_AGENT_HOOK_ENV=production
  ORCA_AGENT_HOOK_TRANSPORT=raw-json-v1  ORCA_AGENT_HOOK_VERSION=1  ORCA_CLAUDE_PROFILE_POINTER=…  ORCA_IMAGE_PROTOCOL=kitty
  ORCA_RUNTIME_SOURCE_ID=…  ORCA_RUNTIME_SOURCE_INCARNATION=84c0480b-…  ORCA_RUNTIME_SOURCE_PROFILE_PATH=…  ORCA_USER_DATA_PATH=…
  ORCA_OPENCODE_AGENT=opencode  ORCA_AGENT_HOOK_OPENCODE_TUI=1
```

Subagent `PreToolUse` (Bash `echo sub-allowed`): same keys plus `agent_id: a56ff96c1d4807ec2`,
`agent_type: general-purpose`; env identical (`AIDLC_ROLE=worker`).

Comparison with this agent-launched worker terminal (`env | grep ^ORCA_` at 18:31Z): additionally
`ORCA_AGENT_LAUNCH=6915832e-…`, `ORCA_AGENT_LAUNCH_TOKEN=<set>`; `ORCA_TERMINAL_HANDLE=term_82f1b8b6-…`; no
`AIDLC_*` variable (Orca's `worker-start` cannot set one, `orca-worker-start.md`).

## Documentation

`docs-claude-code.md` C6.5/C6.6 (`agent_id`/`agent_type` only inside a subagent or with `--agent`), C6.15 (hooks
inherit the parent environment). The Orca guide documents no environment variable for Dispatch identity; lifecycle
identity is "the exact executable, handle, Task ID, and Dispatch ID in the live preamble".

## Consequence for FR-9 (`worker-human-only-guard`)

`agent_id` cannot detect an Orca worker. Reliable markers, in order: `AIDLC_ROLE=worker` set by the runner's launch
command (requires the two-step custom-argv launch); a live check `orca orchestration check --terminal
$ORCA_TERMINAL_HANDLE --peek --json` whose result names a `dispatchId` (cost: one CLI call per guarded command; this
worker's check returned `"dispatchId":"ctx_44fe652fa3e3"` before it created its own Run). `ORCA_TERMINAL_HANDLE` alone
is not a worker marker (the coordinator's terminal has one too, and child processes inherit it).
