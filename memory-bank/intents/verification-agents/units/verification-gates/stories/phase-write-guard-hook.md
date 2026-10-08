---
id: phase-write-guard-hook
unit: verification-gates
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verification-gates-hooks
implemented: true
---

# Story: phase-write-guard-hook

## User Story

**As a** bolt owner
**I want** `aidlc-hook pre-tool-use` to deny file writes that the current phase or caller role does not allow
**So that** tests, state files and production code are protected structurally, not by prompt wording

## Acceptance Criteria

- [ ] **Given** no active verified bolt, **When** any write tool call is checked, **Then** it is allowed with no output
- [ ] **Given** phase `implementing`, **When** `Edit` targets a file matching `test_globs`, **Then** deny with a reason naming the conflict command
- [ ] **Given** phase `test-authoring`, **When** `Write` targets a production file not in `stub_files`, **Then** deny
- [ ] **Given** any phase, **When** a write targets `verification/state.json`, `findings.json`, `test-lock.json`, `conflicts.json` or `gates/**`, **Then** deny with `managed by aidlc-gate`
- [ ] **Given** phase `verifying` and `agent_type: aidlc-security-verifier`, **When** it writes `round-<r>/security.json`, **Then** allow; writing any other path is denied
- [ ] **Given** hook input with `cwd` in a worktree, **When** the hook resolves paths, **Then** rules use that worktree's memory-bank, not `CLAUDE_PROJECT_DIR`

## Technical Notes

- Rule table design 6.3; output format `hookSpecificOutput.permissionDecision`; contract tests spawn the built hook with JSON fixtures.

## Dependencies

### Requires
- loop-state-and-phases
- test-lock-and-tamper-check

### Enables
- hooks-settings-wiring

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Path with `..` or symlink into tests | canonicalized before matching |
| Several active bolts | most restrictive rule wins |
| Hook internal error with an active bolt | deny guarded writes (fail-closed), allow others |
| `NotebookEdit` and `MultiEdit` | same rules as `Edit` |

## Out of Scope

- Blocking reads
