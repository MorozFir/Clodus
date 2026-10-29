---
stage: explore
bolt: bolt-execution-spike-44ef99e2
created: 2026-10-19T19:05:00Z
time_box: 4h
---

## Spike Exploration: capabilities of the subagent and Orca backends

Versions under test: Claude Code `2.1.303` (`claude --version`), Orca `1.4.230` (`orca --version`, Linux AppImage).
Answers are valid for these versions. Evidence files: `evidence/`; scripts, hook dumps and receipts:
`experiments/` (`experiments/raw/` holds the hook dumps with secrets redacted). Documentation citations:
`evidence/docs-claude-code.md` (Claude Code docs and CHANGELOG, fetched 2026-10-19), the version-matched Orca guide
(`orca skills get orchestration --full`).

### Research Questions

| # | Question | Answer | Evidence |
|---|----------|--------|----------|
| 1 | Resume a returned background subagent with context (2nd, 3rd return, after coordinator `--resume`) | yes | `evidence/subagent-resume.md` |
| 2 | Nested subagent spawn incl. `aidlc-*` role; model/effort honoured; hooks with own `agent_id` | yes (depth 3 default; nested `updatedInput` applies) | `evidence/subagent-nested.md` |
| 3 | Two concurrent `isolation: "worktree"` subagents: path, branch, base, caller control, leftovers | partial (concurrent and isolated; base = `origin/<default>`, branch `worktree-agent-<id>`, no caller control) | `evidence/subagent-worktree.md` |
| 4 | Disallowed tool call in a background subagent: prompt/deny/block; settings sources; no-prompt combination | partial (deny always wins; parent bypass/acceptEdits/auto override; `dontAsk` denies; `default` prompts) | `evidence/subagent-permissions.md` |
| 5 | Hook input fields and env: coordinator vs subagent | yes (only `agent_id`/`agent_type` differ; env = process env) | `evidence/subagent-hook-input.md` |
| 6 | Coordinator ends while a background subagent runs; leftovers; completion notification while idle | yes/partial (subagent dies within 1 s; worktree and commits stay, locked; notification starts a turn) | `evidence/subagent-lifetime.md` |
| 7 | `orca` / `orca-ide` resolution inside/outside Orca; terminal marker; `ORCA_CLI_COMMAND`, `ORCA_DEV_REPO_ROOT` | partial (WSL/dev variables not observable) | `evidence/orca-binary.md` |
| 8 | `worker-start` extra client args / env; working argv | partial (no such flags; custom argv via `terminal create --command` + `worker-start --terminal`, second step not verified) | `evidence/orca-worker-start.md` |
| 9 | Worker with permission profile: prompt or deny without prompt | yes (`--permission-mode dontAsk --settings <profile>`) | `evidence/orca-permissions.md` |
| 10 | `reply` wakes an idle worker; delay; workaround | partial (blocking ask: 14 s round trip; idle wake: no, per coordinator observation; workaround `terminal send`) | `evidence/orca-reply-wake.md` |
| 11 | `check --wait` returns on ask/escalation/worker_done; timeout; replay; visibility | partial (timeout and type filter measured; returns and replay per coordinator observation) | `evidence/orca-check-wait.md` |
| 12 | Coordinator terminal replaced: delivery target; takeover | partial (mailboxes are Run/Dispatch; `run-use` rebinds; not reproduced) | `evidence/orca-coordinator-handle.md` |
| 13 | Hook input and `ORCA_*`/`AIDLC_*` env in a worker; `agent_id` absent | yes (session in an Orca terminal; not a supervised Dispatch) | `evidence/orca-hook-input.md` |

### Options Investigated

- **Bolt as background subagent, roles nested inside it**: Pros: nesting, hooks and model forcing work one level down
  (Q2); resume with context gives mid-bolt questions (Q1); no Orca needed. Cons: lives only as long as the coordinator
  process (Q6); `isolation: worktree` unusable for a bolt (Q3); permission profile depends on the coordinator's mode
  (Q4); every subagent result enters the coordinator context.
- **Bolt as background subagent, roles spawned by the coordinator**: Pros: works even with `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH=1`.
  Cons: the bolt must be split at every role hand-off (stage boundaries); more coordinator context. Kept as fallback
  only.
- **Bolt in an Orca worker (two-step custom-argv launch), roles as subagents inside the worker**: Pros: own process
  and terminal, survives coordinator restarts, `dontAsk` profile + `AIDLC_ROLE=worker` marker (Q8, Q9, Q13). Cons: no
  Orca sub-workers (depth limit 1, Q8); idle workers are not woken by `reply` (Q10); `worker-start --terminal`
  ownership of a custom-argv terminal not yet verified.
- **Bolt in an Orca worker launched by `worker-start --agent claude`**: Pros: one call. Cons: no settings, permission
  mode or env can be passed (Q8) — the worker inherits the user's default mode, which reproduces the permission-prompt
  stall unless the user's own settings are `dontAsk`.

### Prototype Notes

- `experiments/hooks/dump-hook.sh` (+ `dump-settings.json`): dumps hook stdin and a filtered, redacted environment per
  event; reusable for the runner's tests of hook input.
- `experiments/run-headless.sh`: runs a headless Claude Code coordinator in a scratch repository with extra settings,
  removing the Orca hook transport variables so that the probe session reports nothing to the caller's Orca terminal.
- `experiments/lifetime.sh`: signals a headless coordinator while its background subagent sleeps.
- `experiments/hooks/force-model-hook.js`: `updatedInput` rewrite of nested Agent calls.
- `experiments/hooks/worker-profile.json`, `perm-settings.json`, `probe-agents.json`: permission profiles.
- One Orca probe terminal (`terminal create --command`) in a detached scratch worktree, closed and removed afterwards;
  one probe Run `run_551fe7317fd2` (empty, no Tasks) remains — Runs cannot be deleted.

### Assumptions Tested (requirements.md "Assumptions" and "Technical Constraints")

- **Background subagents can be resumed with their context after returning a question** (row 1): **confirmed** —
  Evidence: `subagent-resume.md` (three returns, and after `claude -p --resume`). Mitigation kept for a subagent that
  was still running when the coordinator died: restart the bolt from its last committed stage (`subagent-lifetime.md`).
- **A Claude Code subagent cannot spawn nested subagents** (row 2): **refuted** — Evidence: `subagent-nested.md`
  (depth 2 spawn of `general-purpose` and `aidlc-finding-refuter`, hooks with own `agent_id`, `updatedInput` applied).
  Mitigation no longer needed by default; kept as the fallback when `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH < 2`
  (coordinator spawns the roles, bolt split at stage boundaries).
- **Orca `check --wait` and a Monitor-style wait give event-driven waiting** (row 3): **confirmed** with limits —
  Evidence: `orca-check-wait.md` (blocking wait with type filter and timeout measured; returns on asks observed by the
  coordinator). Mitigation: background `check --wait` with timeout, rolling waits, `--ack` per batch; idle-worker wake
  by `terminal send` (`orca-reply-wake.md`).
- **Permission profiles can be passed to workers on both backends** (row 5): **confirmed with conditions** —
  Evidence: `orca-permissions.md`, `orca-worker-start.md` (Orca: only via custom-argv launch, not `worker-start
  --agent`), `subagent-permissions.md` (subagent: agent definition `permissionMode: dontAsk` applies only while the
  coordinator is in `default`/`dontAsk`/`plan` mode; `permissions.allow`/`deny` are session-wide). Mitigation:
  escalation on denial plus generated allowlists; the runner refuses the subagent backend when the coordinator's mode
  would override the profile (`acceptEdits`/`auto`) unless the human accepts prompts in the coordinator terminal.
- **Claude Code subagents run inside the coordinator process** (Technical Constraints): **confirmed** — Evidence:
  `subagent-nested.md` E1 (nested Bash PPID = coordinator `CLAUDE_PID`), `subagent-lifetime.md` (SIGINT/SIGHUP kill
  the subagent).
- **Historical "integrate bolt" merges identify every integrated bolt** (row 4): not in scope of this spike (unit
  `git-model`).

### Risks Identified

- **Coordinator mode overrides the subagent profile**: Likelihood: H - Impact: H - Mitigation: read the coordinator's
  `permission_mode` (hook input of the coordinator's own tool call, recorded by the runner) and select `orca` or refuse
  `subagent` when it is `acceptEdits`/`auto`; document that the subagent backend expects `default` or `dontAsk`.
- **Hook root resolution in a subagent working in another worktree**: Likelihood: M - Impact: H - Mitigation: test in
  `bolt-execution-runner-44ef99e2`; Bash calls prefixed with `cd <worktree> &&`; `aidlc-hook` resolves the root from
  the command's target paths when `CLAUDE_PROJECT_DIR` is the coordinator's.
- **Idle Orca worker not woken by `reply`**: Likelihood: H - Impact: M - Mitigation: worker keeps `ask` blocking and
  resumes on timeout; coordinator falls back to `terminal send … --wait-submit 30`.
- **`run-create` in a worker terminal re-binds it**: Likelihood: L - Impact: M - Mitigation: only depth-0 coordinators
  create Runs; workers never run `run-create`/`run-use`.
- **Unverified `worker-start --terminal` on a custom-argv terminal**: Likelihood: L - Impact: H - Mitigation: verify
  first in the runner bolt; fallback is `worker-start --agent claude` with the user's settings set to `dontAsk` for
  that worktree (`.claude/settings.local.json` written by the runner).
- **Locked leftover worktrees after a coordinator crash**: Likelihood: M - Impact: L - Mitigation: `cleanup` uses
  `git worktree remove --force --force` for worktrees recorded in `run-state.json` only.
- **Version drift** (CHANGELOG 2.1.302 vs docs on fork mode / foreground nested spawns): Likelihood: M - Impact: M -
  Mitigation: the runner records `claude --version` and `orca --version` in the run record; re-run the probes on
  upgrade.
