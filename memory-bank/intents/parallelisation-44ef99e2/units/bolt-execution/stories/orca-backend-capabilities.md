---
id: orca-backend-capabilities
unit: bolt-execution
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: bolt-execution-spike-44ef99e2
implemented: true
---

# Story: orca-backend-capabilities

## User Story

**As a** maintainer of the AI-DLC runner
**I want** the capabilities of Orca workers and Orca orchestration verified by experiment or by documentation
**So that** the Orca backend launches workers that never block, routes their questions, and wakes them after an answer

## Acceptance Criteria

Every answer below is recorded in `memory-bank/bolts/bolt-execution-spike-44ef99e2/evidence/orca-<question>.md` with:
the question, the answer (`yes`, `no` or `partial` plus the limits), the Orca version (`<orca-binary> --version`) and
the binary used, and either an experiment transcript (exact argv, `--json` output) or a citation of the
version-matched guide (`<orca-binary> skills get orchestration`, with the quoted section). An answer without one of the
two forms of evidence does not satisfy its criterion.

- [ ] **Given** a Linux shell outside an Orca terminal and an Orca terminal, **When** `command -v orca`,
  `command -v orca-ide` and `env | grep '^ORCA_'` run in both, **Then** `evidence/orca-binary.md` records what bare
  `orca` resolves to in each, which environment variable reliably marks an Orca-managed terminal (candidates seen:
  `ORCA_TERMINAL_HANDLE`, `ORCA_CLI_BIN_DIR`, `ORCA_PANE_KEY`), when `ORCA_CLI_COMMAND` and `ORCA_DEV_REPO_ROOT` are set,
  and whether `ORCA_CLI_COMMAND` is a single executable path or a command line with arguments
- [ ] **Given** `orchestration worker-start` with `--worktree path:<absolute bolt worktree>`, `--agent claude`, `--model`,
  `--effort` and `--spec <brief>`, **When** the worker starts, **Then** `evidence/orca-worker-start.md` states whether
  extra client arguments or environment can be passed to the worker (for example `--settings <file>`,
  `--permission-mode`, an `env` entry such as `AIDLC_ROLE=worker`), and gives the exact argv that works
- [ ] **Given** a Claude Code worker started with a permission profile (settings file and/or permission mode) and
  asked to run one allowed and one disallowed command, **When** it runs both, **Then** `evidence/orca-permissions.md`
  states whether any permission prompt appears in the worker terminal (`<orca-binary> terminal read --json`), whether
  the disallowed call is denied without a prompt, and the profile form that achieves it
- [ ] **Given** a worker that sent `orchestration ask` and became idle waiting, **When** the coordinator sends
  `orchestration reply`, **Then** `evidence/orca-reply-wake.md` states whether the worker resumes without a manual
  `terminal send`, the delay observed, and the workaround that wakes it when it does not
- [ ] **Given** a coordinator running `orchestration check --wait` (with and without a timeout), **When** a worker
  sends `ask`, an escalation, and `worker_done`, **Then** `evidence/orca-check-wait.md` states whether the call returns
  on each event without polling, its timeout and exit behavior, whether events are delivered once or replayed, and
  whether messages are visible without `check --all`
- [ ] **Given** a coordinator terminal that is closed and replaced by a new one, **When** a worker sends `ask`,
  **Then** `evidence/orca-coordinator-handle.md` states where the message is delivered (stale `coordinator_handle` or
  the new terminal), and how the new coordinator takes over pending messages
- [ ] **Given** a `PreToolUse` hook that dumps stdin JSON and `env` to a file inside a worker, **When** a Bash call runs
  in the worker, **Then** `evidence/orca-hook-input.md` lists the hook input fields and the `ORCA_*` and
  `AIDLC_*` variables visible to the hook, and states whether `agent_id` is absent (as for a top-level session)
- [ ] **Given** the answers above, **When** the spike closes, **Then** `spike-exploration.md` has one row per question,
  and the assumption "Orca `check --wait` and a Monitor-style wait give event-driven waiting" of `requirements.md` is
  marked `confirmed` or `refuted` with its mitigation

## Technical Notes

- Binary rule: `~/.agents/skills/orchestration/SKILL.md:28-41` (`ORCA_CLI_COMMAND`, `orca-dev` with
  `ORCA_DEV_REPO_ROOT`, `orca-ide` on Linux outside Orca terminals, never bare `orca` there; no fall-through to another
  binary on failure).
- Current code calls bare `orca`: `integrations/specsmd/src/models/delegate/executor.ts:101,109-114` (probe) and
  `integrations/specsmd/src/models/delegate/orca.ts:35-48` (worker argv with `--worktree current`).
- Observed stall: a worker waiting on a Claude Code permission prompt with no orchestration message
  (`requirements.md` "Observed", personal note of 2026-10-12); the permission experiment must reproduce or exclude it.
- Use the version-matched guide (`<orca-binary> skills get orchestration`) as the documentation source.

## Dependencies

### Requires
- None

### Enables
- backend-decision-rules
- orca-binary-resolution
- bolt-runner-contract
- worker-permission-profile
- human-interface: orca-question-bridge (reply wake, check --wait), worker-human-only-guard (worker hook input)

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Orca not running when the experiment starts | Recorded; `<orca-binary> open --json` is used, never a different binary |
| `runtime_access_denied` from a sandbox | Re-run with escalated permissions; the denial itself is recorded |
| Behavior differs between Orca versions | The version is recorded; the answer is scoped to it |
| `reply` wakes only some client kinds | Answer `partial` with the client kinds listed |
| Worker start with an unknown flag | The exact error is recorded as evidence that the flag is unsupported |

## Out of Scope

- Changes to Orca itself
- Subagent capabilities (story `subagent-backend-capabilities`)
- Codex role forms
