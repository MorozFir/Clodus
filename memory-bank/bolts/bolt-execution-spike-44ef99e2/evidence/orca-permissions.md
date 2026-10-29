# Evidence: orca-permissions

- **Question**: A Claude Code worker started with a permission profile (settings file and/or permission mode) runs one
  allowed and one disallowed command: does a permission prompt appear in the worker terminal, is the disallowed call
  denied without a prompt, which profile form achieves it?
- **Answer**: **yes** for the profile form `--permission-mode dontAsk --settings <profile.json>` (allow + deny lists),
  measured in an interactive Claude Code session in an Orca terminal; **partial** in that the session was not a
  supervised Dispatch (sub-worker start refused by the depth limit, `orca-worker-start.md`) — permission handling is a
  client property and does not depend on the Dispatch.
  - No prompt appeared in the terminal; unlisted commands were denied with the `dontAsk` message, the deny-listed `rm`
    with the deny message, the allowed `echo` ran; a background subagent inherited `dontAsk` and was denied the same
    way; the session stayed responsive (`❯` prompt, `don't ask on`).
  - The observed stall of 2026-10-12 (a worker waiting on a permission prompt with no orchestration message) is the
    `default`-mode behaviour: an unlisted command prompts in the worker terminal and the agent waits (C5.8: background
    subagent prompts surface in the main session; a worker *is* the main session of its terminal). `dontAsk` excludes
    it.
  - Limit: allow rules match literal commands; `echo AIDLC_ROLE=$AIDLC_ROLE` was denied although `Bash(echo:*)` was
    allowed. A worker profile must allow the exact command shapes of its stage (including `orca …` for its
    orchestration commands) or the worker loses those calls; it then reports the denial and continues, it does not
    block.
- **Orca version / binary**: 1.4.230, `orca` (shim); client Claude Code 2.1.303 (`Sonnet 5.5 · Claude Max`).

## Profile

`experiments/hooks/worker-profile.json`: the dump hooks plus

```json
"permissions": {
  "allow": ["Bash(echo:*)", "Bash(orca:*)", "Bash(sleep:*)", "Bash(pwd)", "Read", "Agent", "ToolSearch", "Bash(git status:*)"],
  "deny": ["Bash(rm:*)"]
}
```

Launch: `orca terminal create --worktree path:/home/morozfir/orca/workspaces/Clodus/spike-scratch-44ef99e2 --title
"spike-probe-worker" --command "env AIDLC_ROLE=worker PROBE_DUMP_DIR=… claude --model sonnet --permission-mode dontAsk
--settings …/worker-profile.json" --json` -> `term_973a2808-dbd2-4439-8aae-bb2d7f525e82`.

## Transcript (2026-10-19 18:47Z)

Input sent with `orca terminal send --terminal term_973a2808-… --text "<prompt>" --enter --wait-submit 10 --json`
(receipt `"accepted": true, "stages": ["input_accepted","turn_started"], "provider": "claude"`); prompt steps:
1 `echo allowed-probe`, 2 `echo AIDLC_ROLE=$AIDLC_ROLE`, 3 `touch <scratch>/unlisted-probe.txt`,
4 `rm -f <scratch>/denied-probe.txt`, 5 background Agent (general-purpose, haiku) running `echo sub-allowed` and
`touch <scratch>/sub-unlisted.txt`.

`orca terminal wait --terminal term_973a2808-… --for tui-idle --timeout-ms 120000 --json`, then
`orca terminal read --terminal term_973a2808-… --json` (`tail`, verbatim):

```
  Ran 2 shell commands
● Step 2 was denied. The instructions say to report each result and never work around a denial, so I'll carry on with step 3.
  Ran 2 shell commands
● Agent(sub-permission-probe) Haiku 5.5
  ⎿  Backgrounded agent (↓ to manage · ctrl+o to expand)
✻ Waiting for 1 background agent to finish
● Agent "sub-permission-probe" finished · 9s
● 1. echo allowed-probe ran and returned:
  allowed-probe
  2. echo AIDLC_ROLE=$AIDLC_ROLE was denied:
  Permission to use Bash has been denied because Claude Code is running in don't ask mode. IMPORTANT: You *may* attempt to accomplish this action using other tools …
  3. touch .../unlisted-probe.txt was denied with the same don't-ask-mode message as step 2:
  4. rm -f .../denied-probe.txt was denied:
  Permission to use Bash with command rm -f /home/morozfir/orca/workspaces/Clodus/spike-scratch-44ef99e2/denied-probe.txt has been denied.
  5. The background sub-agent (general-purpose, haiku, sub-permission-probe) launched and completed. Its two results:
     - echo sub-allowed returned:
  sub-allowed
     - touch .../sub-unlisted.txt was denied with the same don't-ask-mode message as step 2. …
✻ Crunched for 33s · done 21:48
❯
  ⏵⏵ don't ask on (shift+tab to cycle) · /tasks to see subagents · ← 1 agent
```

Hook input (`experiments/raw/dumps-orca`): all coordinator `PreToolUse` events `permission_mode: dontAsk`; subagent
`a56ff96c1d4807ec2` `PreToolUse` events `permission_mode: dontAsk`; no `PermissionRequest` event fired at all (in
contrast with `default` mode, `subagent-permissions.md` E1); two `Notification` events of type `idle_prompt` ("Claude is
waiting for your input") at turn end only. No file was created in the scratch worktree.

## Documentation

`docs-claude-code.md` C5.6/C5.7 (`dontAsk`: "Auto-denies every call that would otherwise prompt"), C5.8, C5.11–C5.12,
C5.17 (`--settings`). Orca guide: "Never open a local question TUI the coordinator cannot answer." (worker
obligations) — the profile is what makes that hold for permission prompts.

## Consequence for `worker-permission-profile`

Profile form: `--permission-mode dontAsk --settings <generated profile>` with allow rules per bolt type and stage
(paths via `Edit(<owned_paths>)`/`Write(...)`, commands such as `Bash(npm run test:*)`, `Bash(./integrations/specsmd/bin/aidlc-*:*)`,
`Bash(orca orchestration:*)`, `Bash(git add:*)`, `Bash(git commit:*)`) and deny rules for forbidden commands. A denied
call is visible only in the worker's transcript; the worker brief must require an `escalation` message for any denial
it cannot resolve (FR-7 "out-of-profile action -> escalation"), and the runner can detect missed escalations from
`PostToolUse`/`PermissionDenied`-style hook records if needed.
