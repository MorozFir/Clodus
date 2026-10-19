---
id: subagent-backend-capabilities
unit: bolt-execution
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: bolt-execution-spike-44ef99e2
implemented: true
---

# Story: subagent-backend-capabilities

## User Story

**As a** maintainer of the AI-DLC runner
**I want** the capabilities of Claude Code background subagents verified by experiment or by documentation
**So that** the subagent backend, the question protocol and the decision rules rely on facts, not on assumptions

## Acceptance Criteria

Every answer below is recorded in `memory-bank/bolts/bolt-execution-spike-44ef99e2/evidence/subagent-<question>.md`
with: the question, the answer (`yes`, `no` or `partial` plus the limits), the client version (`claude --version`),
and either an experiment transcript (exact tool calls, parameters and observed output) or a documentation citation
(URL, section and quoted text). An answer without one of the two forms of evidence does not satisfy its criterion.

- [ ] **Given** a background subagent spawned with the Agent tool that returns a result containing a token it was
  given only in its first prompt, **When** the coordinator continues it with `SendMessage` to its agent id after the
  result arrived, **Then** `evidence/subagent-resume.md` states whether the resumed run still knows the token (context
  kept), whether a resume works after a second and a third return, and whether it works after the coordinator
  session is restarted with `--resume`
- [ ] **Given** a subagent spawned by the coordinator, **When** it calls the Agent tool to spawn a nested subagent
  (including an `aidlc-*` verification role), **Then** `evidence/subagent-nested.md` states whether the nested spawn
  is available, whether the nested run's `model` and `effort` are honoured, and whether the `PreToolUse` and
  `SubagentStop` hooks (`aidlc-hook pre-tool-use`, `aidlc-hook subagent-stop`) fire for the nested run with its own
  `agent_id`
- [ ] **Given** two background subagents spawned at the same time with `isolation: "worktree"`, **When** each runs
  `git rev-parse --show-toplevel` and `git branch --show-current` and commits one file, **Then**
  `evidence/subagent-worktree.md` records each worktree path and branch name, the base commit they were created from,
  whether the branch name or base can be chosen by the caller, whether both run concurrently, and what remains
  (`git worktree list`, `git branch --list`) after each one returns with and without changes
- [ ] **Given** the project settings `.claude/settings.json` and a subagent definition with `tools` and
  `permissionMode` in its frontmatter, **When** a background subagent attempts a tool call that is not allowed,
  **Then** `evidence/subagent-permissions.md` states whether the call is prompted, auto-denied or blocks the
  subagent, which settings source applies (parent permission mode, definition `permissionMode`, `tools` allowlist,
  `permissions.allow` / `permissions.deny`), and which combination guarantees that no prompt blocks a background run
- [ ] **Given** a `PreToolUse` hook that dumps its stdin JSON and its environment (`env`) to a file, **When** the same
  Bash call runs in the coordinator and in a background subagent, **Then** `evidence/subagent-hook-input.md` lists the
  fields that differ (`agent_id`, `agent_type`, `cwd`, `session_id`, `transcript_path`) and states whether any
  environment variable set by the coordinator before the spawn is visible to the subagent's hooks
- [ ] **Given** a running background subagent, **When** the coordinator session ends (exit and Ctrl-C), **Then**
  `evidence/subagent-lifetime.md` states whether the subagent stops, whether its worktree and partial commits remain,
  and how the coordinator learns completion of a background subagent (notification text, delay) while it is idle
- [ ] **Given** the answers above, **When** the spike closes, **Then** `spike-exploration.md` of the bolt has one row
  per question (question, answer, evidence file) and every assumption of `requirements.md` "Assumptions" that concerns
  subagents is marked `confirmed` or `refuted` with its mitigation

## Technical Notes

- Assumptions under test: `requirements.md` "Assumptions" rows 1, 2 and 5; the constraint "Claude Code subagents run
  inside the coordinator process" (`requirements.md`, "Technical Constraints").
- Hook input today: `agent_id` is read in `integrations/specsmd/src/hook/input.ts:43`; the human-only guard applies
  only when it is present (`integrations/specsmd/src/hook/bash-rules.ts:870-877`); the subagent stop hook keys outputs
  by `agentId` (`integrations/specsmd/src/hook/subagent-stop.ts:171-219`).
- Role spawns are forced to the resolved model by `integrations/specsmd/src/hook/agent-rules.ts:30-131`; the nested
  experiment checks that this still holds one level down.
- Experiments run in a throw-away repository or a scratch branch; no commit of the experiment reaches the topic branch
  except the evidence files.
- Record the exact Claude Code version: the answers are valid for that version and later answers may differ.

## Dependencies

### Requires
- None

### Enables
- backend-decision-rules
- bolt-runner-contract
- worker-permission-profile
- human-interface: subagent-needs-decision (resume with context), worker-human-only-guard (hook input of subagents)

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| A capability differs between foreground and background subagents | Both are recorded; the answer names the mode it applies to |
| Documentation and experiment disagree | The experiment wins; both are cited and the disagreement is noted |
| A capability works only behind a feature flag or setting | The answer is `partial` and names the flag/setting and its value |
| Resume works but drops tool results or attachments | Answer `partial`, the lost parts are listed |
| Experiment cannot run (missing permission, rate limit) | Criterion stays open; the blocker is recorded, no answer is guessed |

## Out of Scope

- Implementing any backend code (bolt `bolt-execution-runner-44ef99e2`)
- Orca capabilities (story `orca-backend-capabilities`)
- Codex and other non-Claude clients
