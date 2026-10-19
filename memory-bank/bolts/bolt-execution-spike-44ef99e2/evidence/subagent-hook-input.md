# Evidence: subagent-hook-input

- **Question**: For the same Bash call in the coordinator and in a background subagent, which hook input fields differ
  (`agent_id`, `agent_type`, `cwd`, `session_id`, `transcript_path`), and is an environment variable set by the
  coordinator before the spawn visible to the subagent's hooks?
- **Answer**: **yes, measured**.
  - Differ: only `agent_id` and `agent_type` — present in every hook event fired inside a subagent (`PreToolUse`,
    `SubagentStart`, `SubagentStop`), absent in the coordinator's events; nested subagents carry their own `agent_id`.
    The `effort` field and `CLAUDE_EFFORT` follow the effort of the agent that runs the tool.
  - Same in coordinator and subagent: `session_id` (the coordinator's), `transcript_path` (the coordinator's
    `<session>.jsonl`; the subagent's transcript is only in `SubagentStop.agent_transcript_path`), `cwd` (the session
    cwd), `permission_mode` (unless the subagent's own mode applies, see `subagent-permissions.md`).
  - Environment: the hook process environment is the coordinator **process** environment. A variable present when the
    coordinator process started (`PROBE_LAUNCH_ENV=set-before-launch`) is visible to every hook, coordinator and
    subagent alike. A variable exported in a coordinator Bash call (`export PROBE_COORD_EXPORT=…`) is visible to no
    hook (the Bash tool runs in a child shell). There is no per-subagent environment: an env marker such as
    `AIDLC_ROLE=worker` cannot distinguish a subagent from its coordinator; `agent_id` is the only discriminator.
  - `CLAUDE_ENV_FILE` is set only for `SessionStart` (C6.13–C6.14).
- **Client version**: 2.1.303.

## Experiment (headless coordinator, 2026-10-19 18:35Z)

`run-headless.sh <scratch> dumps-h1 h1.out -p --model haiku --dangerously-skip-permissions --output-format json "…
Step 1: run the Bash command: echo coord-probe. Step 2: run the Bash command: export PROBE_COORD_EXPORT=exported-in-bash;
echo exported. Step 3: call the Agent tool with subagent_type general-purpose, model haiku, effort low, description
sub-probe, prompt: 'Run the Bash command: echo sub-probe. Then call the Agent tool … nested-probe …'"`. The launcher sets
`PROBE_LAUNCH_ENV=set-before-launch` in the environment of the `claude` process. Hook script
`experiments/hooks/dump-hook.sh` writes stdin JSON and the `ORCA_*|AIDLC_*|CLAUDE*|PROBE_*` environment (secrets
redacted) per event to `experiments/raw/dumps-h1/`.

Coordinator `PreToolUse` (Bash `echo coord-probe`), stdin keys:
`session_id, transcript_path, cwd, prompt_id, permission_mode, effort, hook_event_name, tool_name, tool_input, tool_use_id`

Subagent `PreToolUse` (Bash `echo sub-probe`), stdin keys:
`session_id, transcript_path, cwd, prompt_id, permission_mode, agent_id, agent_type, effort, hook_event_name, tool_name, tool_input, tool_use_id`

Values (session id shortened):

| field | coordinator | subagent | nested subagent |
|-------|-------------|----------|-----------------|
| `agent_id` | absent | `a66fe48af719a3719` | `a8bbf70addc349e5b` |
| `agent_type` | absent | `general-purpose` | `general-purpose` |
| `session_id` | `57d5a960-…` | `57d5a960-…` | `57d5a960-…` |
| `transcript_path` | `…/57d5a960-….jsonl` | same | same |
| `cwd` | scratch repository | same | same |
| `permission_mode` | `bypassPermissions` | `bypassPermissions` | `bypassPermissions` |
| `effort` | `{"level":"medium"}` | `{"level":"low"}` | `{"level":"low"}` |
| env `CLAUDE_EFFORT` | `medium` | `low` | `low` |
| env `PROBE_LAUNCH_ENV` | `set-before-launch` | same | same |
| env `PROBE_COORD_EXPORT` | absent | absent | absent |
| env `CLAUDE_PROJECT_DIR` | scratch repository | same | same |

`SubagentStart` keys: `session_id, transcript_path, cwd, prompt_id, agent_id, agent_type, hook_event_name`.
`SubagentStop` keys: `session_id, transcript_path, cwd, prompt_id, permission_mode, agent_id, agent_type, effort,
hook_event_name, stop_hook_active, agent_transcript_path, last_assistant_message, background_tasks, session_crons`.
`SessionStart` env additionally has `CLAUDE_ENV_FILE=/home/morozfir/.claude/session-env/<session>/sessionstart-hook-1.sh`;
no other event has it.

Process environment inherited from the Orca terminal: `ORCA_TERMINAL_HANDLE`, `ORCA_WORKTREE_ID`, `ORCA_CLI_BIN_DIR`
and the other `ORCA_*` variables of the launching terminal are visible to the hooks of the headless session and its
subagents (the launcher removed only the Orca hook transport variables). A process started from an Orca terminal
therefore looks "inside Orca" by environment, whatever its role.

## Additional observation (interactive Orca-terminal session, `experiments/raw/dumps-orca`)

The interactive session emitted `SubagentStop` events with an `agent_id` but **no `agent_type`** after each main turn
(`a1893a5577993f11e`, `a07d2abdb1632dcca`, `a5eab8d2c7ff3d96d`, `a80f751c06950d099`), without a matching
`SubagentStart` or Agent tool call — internal helper agents of the client. `aidlc-hook subagent-stop` keys outputs by
`agent_id` (`integrations/specsmd/src/hook/subagent-stop.ts:171-219`) and must ignore events without `agent_type`.
Interactive input also carries `scratchpad_dir`; `SessionStart` carries `model` and `source`.

## Documentation

`docs-claude-code.md` Q6: C6.1, C6.5 ("`agent_id` and `agent_type` tell your script which agent a hook fired in, such
as a subagent"), C6.6 ("Present when the session uses `--agent` or the hook fires inside a subagent."), C6.8
(SubagentStop fields), C6.13–C6.14 (`CLAUDE_ENV_FILE` only for SessionStart, Setup, CwdChanged, FileChanged), C6.15 ("A
hook process inherits the parent environment"), C6.16 (`$CLAUDE_EFFORT`). Experiment and documentation agree; the
helper-agent `SubagentStop` events are not documented.

## Consequence for the runner and FR-9

The human-only guard can keep keying subagents on `agent_id` (`integrations/specsmd/src/hook/bash-rules.ts:870-877`):
it is present in every subagent hook event and absent in the coordinator. An environment marker works only for Orca
workers (separate process, see `orca-hook-input.md`), never for subagents.
