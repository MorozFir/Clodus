---
id: test-command-profile-argv-match
unit: verification-gates
intent: verification-agents
status: complete
priority: must
created: 2026-10-08T12:25:00.000Z
assigned_bolt: verification-gates-review-fixes
implemented: true
---

# Story: test-command-profile-argv-match

## User Story

**As a** bolt owner
**I want** the read-only allowlist to accept a profile test command only when the whole argument list matches the template
**So that** extra arguments such as an output path cannot turn an allowed test command into a file write

## Acceptance Criteria

- [ ] **Given** `agent_type: aidlc-security-verifier` and an active bolt, **When** `npx vitest run --reporter=json --outputFile=memory-bank/bolts/<bolt>/verification/state.json` is checked, **Then** deny
- [ ] **Given** the same role, **When** `npx vitest run --coverage --coverage.reporter=lcov --coverage.reportsDirectory=<dir>` with a directory that differs from the placeholder value, or `go test -exec <program>` or `go test -o <file>` is checked, **Then** deny
- [ ] **Given** the argument list of the profile `test` or `test_selected` command with each placeholder replaced by one non-option token, **When** it is checked, **Then** allow
- [ ] **Given** the profile command followed by any extra argument, **When** it is checked by a read-only role, **Then** deny

## Technical Notes

- Origin: final review of the intent, round 1, finding F4 f-e9e87f63dfe8. Each criterion is a failing test written before the fix.

## Dependencies

### Requires
- none

### Enables
- none

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| placeholder replaced by a token that starts with `-` | deny |
| a placeholder token embedded in a longer argument (`--outputFile={out}`) | the prefix before the placeholder must match and the value must not escape (`..`, absolute path outside the gate directories) |
| `{packages}` that expands to several words | each word is a non-option token |
| a profile command whose `test_selected` is null | only `test` is matched |

## Out of Scope

- Changes to `integrations/specsmd/src/gate/ledger/validate.ts` and `findings.schema.json`
