---
id: bash-redirect-write-operators
unit: verification-gates
intent: verification-agents
status: complete
priority: must
created: 2026-10-08T12:25:00.000Z
assigned_bolt: verification-gates-review-fixes
implemented: true
---

# Story: bash-redirect-write-operators

## User Story

**As a** bolt owner
**I want** `aidlc-hook pre-tool-use` to treat `>&`, `N>&<file>` and `<>` redirects with a file target as writes
**So that** a guarded file cannot be created or truncated through a redirect form that the scanner emits but the rule table ignores

## Acceptance Criteria

- [ ] **Given** an active bolt and `agent_type: aidlc-security-verifier`, **When** the command `cat a >& memory-bank/bolts/<bolt>/verification/state.json` is checked, **Then** deny
- [ ] **Given** phase `implementing` and a worker, **When** `echo x >& <locked test file>`, `echo x 2>&1 >& <locked test file>` or `exec 3<> <locked test file>` is checked, **Then** deny, as for `>`
- [ ] **Given** any redirect operator of the table `>`, `>>`, `>|`, `&>`, `&>>`, `N>`, `N>>`, `>&`, `N>&`, `<>`, `N<>` with a guarded target, **When** the command is checked, **Then** the decision equals the decision for `>`
- [ ] **Given** a read-only role, **When** a command contains `>& <file>` or `<> <file>`, **Then** deny with a message naming the redirect target

## Technical Notes

- Origin: final review of the intent, round 1, finding F2 f-ef93c0007aee. Each criterion is a failing test written before the fix.

## Dependencies

### Requires
- none

### Enables
- none

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| `2>&1`, `>&2`, `>&-`, `2>&-`, `<&0`, `3>&2-` (descriptor targets) | not a write, allowed as before |
| `>& /dev/null` and `<> /dev/null` | not a write (sink files) |
| `&> file` and `&>> file` | still writes |

## Out of Scope

- Changes to `integrations/specsmd/src/gate/ledger/validate.ts` and `findings.schema.json`
