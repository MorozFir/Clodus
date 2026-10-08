---
id: bash-command-guard-hook
unit: verification-gates
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verification-gates-hooks
implemented: true
---

# Story: bash-command-guard-hook

## User Story

**As a** bolt owner
**I want** `aidlc-hook pre-tool-use` for `Bash` to block guarded writes, premature completion, human-only commands in subagents and non-allowlisted commands of read-only roles
**So that** the main bypass routes around the write guard are closed (best effort, backed by the lock)

## Acceptance Criteria

- [ ] **Given** a verified bolt whose `complete-check` fails, **When** `node .specsmd/aidlc/scripts/bolt-complete.cjs <id>` is requested, **Then** deny with the failing conditions
- [ ] **Given** a subagent (`agent_id` present), **When** it runs `aidlc-gate checkpoint`, `finding accept`, `resume`, `abort` or `conflict resolve`, **Then** deny
- [ ] **Given** phase `implementing`, **When** a command writes to a test path (`>`, `tee`, `sed -i`, `rm`, `mv`, `cp`, `git checkout --`, `git restore`, `git stash`, `git reset --hard`, `git apply`, `patch`), **Then** deny
- [ ] **Given** `agent_type: aidlc-edge-case-auditor`, **When** it runs `npm install`, **Then** deny; `git diff`, `rg`, profile test commands and `aidlc-gate status` are allowed
- [ ] **Given** no active verified bolt, **When** any command runs, **Then** allow

## Technical Notes

- Command parsing: split on `;`, `&&`, `||`, `|`, newlines; tokenize with quote handling; documented as heuristic (design 10.1 risk 1).

## Dependencies

### Requires
- complete-check-gate
- phase-write-guard-hook

### Enables
- hooks-settings-wiring

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Command via `bash -c '...'` or `eval` | inner string inspected once; unparsable -> deny for read-only roles, allow otherwise with warning |
| Interpreter one-liners (`node -e`, `python -c`) writing files | not detected; lock hash is the backstop (documented) |
| Upstream `bolt-complete.cjs` for a non-verified bolt | allowed |

## Out of Scope

- Full shell semantics
