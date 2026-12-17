---
id: hooks-settings-wiring
unit: verified-bolt-type
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verified-bolt-type-wiring
implemented: true
---

# Story: hooks-settings-wiring

## User Story

**As a** team member running a verified bolt
**I want** `.claude/settings.json` hooks for `PreToolUse`, `SubagentStop`, `Stop`, `SessionStart` calling `aidlc-hook`
**So that** phase and role rules are enforced in every session of the repository

## Acceptance Criteria

- [ ] **Given** `.claude/settings.json`, **When** it is read, **Then** it matches design 6.1 (events, matchers, commands via `$CLAUDE_PROJECT_DIR`, timeouts)
- [ ] **Given** a session with no active verified bolt, **When** files are edited and commands run, **Then** no hook output and no denials
- [ ] **Given** an E2E fixture with phase `implementing`, **When** an edit of a locked test is simulated through the hook command line, **Then** the documented deny JSON is returned
- [ ] **Given** existing settings keys (if any), **When** the file is written, **Then** they are preserved

## Technical Notes

- The hook commands must work from worktrees (hook resolves root from `cwd`).

## Dependencies

### Requires
- phase-write-guard-hook
- bash-command-guard-hook
- verifier-output-stop-hook
- session-resume-context-hook
- bolt-type-stages-and-checkpoints

### Enables
- loop-e2e-scenarios

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| `dist/` not built | launcher fail-closed rule applies |
| User-level settings also define hooks | both run; ours are independent |

## Out of Scope

- Permission allowlists for unrelated tools
