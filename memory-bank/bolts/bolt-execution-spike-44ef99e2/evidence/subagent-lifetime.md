# Evidence: subagent-lifetime

- **Question**: When the coordinator session ends (exit, Ctrl-C) while a background subagent runs, does the subagent
  stop, do its worktree and partial commits remain, and how does the coordinator learn of a background subagent's
  completion while it is idle (notification text, delay)?
- **Answer**: **yes / partial**.
  - The subagent stops with the coordinator process: SIGINT (Ctrl-C) and SIGHUP (terminal closed) end the session
    within about 1 s and the subagent's running tool is killed; no `SubagentStop` hook fires; the rest of its work never
    runs (E1). The documented interactive `/exit` path shows a `Background work is running` dialog and either cleans the
    work up or moves it to a background session (`Move to background and exit`) (C7.1–C7.4) — not run here.
  - Its worktree and the commits made before the signal remain; the worktree stays `locked` (E1), so a later
    `git worktree remove` needs `--force --force`.
  - Completion while idle: the coordinator gets a `<task-notification>` that starts a new turn (E2: the coordinator's
    turn had ended — `Stop` hook fired — and the notification started the next turn about 2 s after the subagent's
    `SubagentStop`). The notification text (verbatim, E3): `<task-notification><task-id>…</task-id>…<status>completed</status><summary>Agent "<description>" finished</summary><note>A task-notification fires each time this agent stops with no live background children of its own. …</note><result>…</result><usage>…</usage>[<worktree>…</worktree>]</task-notification>`.
  - After a restart, a subagent that died with the previous process appears as a "didn't finish" note and is not
    resumed automatically (C2.7, C7.10); a subagent that had finished can be continued (`subagent-resume.md` E2).
- **Client version**: 2.1.303.

## E1 — signal to a headless coordinator while its background subagent runs (2026-10-19 18:55Z)

Script `experiments/lifetime.sh <repo> <dumps> <out> <signal> <delay> <tag>`: starts
`run-headless.sh … -p --model haiku --dangerously-skip-permissions --output-format json "Lifetime probe. Call the Agent
tool once with subagent_type general-purpose, model haiku, run_in_background true, isolation worktree, … prompt: 'Run
these Bash commands one by one: (a) echo first > <tag>-1.txt && git add … && git commit -q -m \"chore(probe): <tag>
first\" ; (b) python3 -c \"import time; time.sleep(45)\" ; (c) date -u +%T > <repo>/../marker-<tag>.txt ; (d) … second
commit'"`, then after 30 s sends the signal to the session process.

Two runs in parallel, started 18:55:29:

```
signal INT to 232106 at 18:55:59    session exit=0   at 18:56:00
signal HUP to 232104 at 18:55:59    session exit=129 at 18:56:00
```

Hook events of the INT run (`experiments/raw/dumps-lint`): `SessionStart` 18:55:30, `PreToolUse Agent` 18:55:36,
`SubagentStart a2a7f58df20129692` 18:55:36, `Stop` (coordinator turn end) 18:55:38, `PreToolUse Bash` (commit)
18:55:40, `PreToolUse Bash` (sleep) 18:55:42 — then nothing: no `SubagentStop`. The HUP run (`dumps-lhup`) is the same
(sleep started 18:55:47). The `-p` output holds only the first turn: `"The background agent is running. I'll report its
result when the completion notification arrives."`.

Check at 18:57:17 (sleep would have ended at about 18:56:27–18:56:32):

```
no marker files
…/scratch-repo/.claude/worktrees/agent-a1fb2e12d7ee38446  c3d7aba [worktree-agent-a1fb2e12d7ee38446] locked
…/scratch-repo/.claude/worktrees/agent-a2a7f58df20129692  9ac9d91 [worktree-agent-a2a7f58df20129692] locked
worktree-agent-a1fb2e12d7ee38446: c3d7aba chore(probe): hup first / ef1f4cf chore(scratch): init
worktree-agent-a2a7f58df20129692: 9ac9d91 chore(probe): int first / ef1f4cf chore(scratch): init
pgrep -af 'time.sleep' -> no probe process
```

Cleanup: `git worktree remove --force --force` and `git branch -D` of both.

(A first attempt at 18:43Z is not evidence: the subagent's `sleep 45` was refused by the client's blocking-sleep rule,
so it ended early, and the script signalled a child process; the script was corrected — raw files removed.)

## E2 — completion while the coordinator is idle (headless, `experiments/raw/dumps-h1`)

```
183526.55 Stop          (coordinator turn ended while subagent a66fe48af719a3719 still ran)
183533.65 SubagentStop  agent_id=a66fe48af719a3719
183535.53 Stop          (second coordinator turn, started by the notification, finished)
```

The final `-p` result has `"origin":{"kind":"task-notification","producer":"session-task",…}`: the notification
started the second turn. The `-p` process waited for the background subagent before exiting.

## E3 — interactive coordinator (this session)

Every background spawn of this session produced a `<task-notification>` (see `subagent-resume.md` E1 for the full
text) that arrived between tool rounds; the notification of a worktree subagent adds
`<worktree><worktreePath>…</worktreePath><worktreeBranch>…</worktreeBranch></worktree>` (`subagent-worktree.md`). In
the interactive Orca probe terminal the TUI showed `✻ Waiting for 1 background agent to finish` and then
`● Agent "sub-permission-probe" finished · 9s` before the main turn continued (`orca-permissions.md`).

## Documentation

`docs-claude-code.md` Q7: C7.1 ("Background tasks are automatically cleaned up when Claude Code exits."), C7.3
(`Background work is running` dialog), C7.5–C7.7 (supervisor of `claude --bg` sessions keeps background subagents
across process restarts), C7.10, C7.11 (Ctrl+X Ctrl+K stops background subagents); Q1 C1.2 (completion notification
in a later turn). Signal behaviour (SIGINT/SIGHUP) is not documented; the experiment fills it.

## Consequence for the runner

A subagent-backend bolt lives exactly as long as the coordinator process: the runner must record each run (agent id,
worktree, branch, last stage) in `run-state.json` before the spawn, treat runs without completion after a coordinator
restart as `interrupted`, and offer restart of the bolt from its last committed stage; `cleanup` must handle locked
worktrees (`--force --force`). Requirement constraint "Claude Code subagents run inside the coordinator process" is
**confirmed** (nested Bash PPID = coordinator `CLAUDE_PID`, `subagent-nested.md` E1).
