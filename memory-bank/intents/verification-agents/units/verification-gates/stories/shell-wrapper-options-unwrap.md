---
id: shell-wrapper-options-unwrap
unit: verification-gates
intent: verification-agents
status: complete
priority: should
created: 2026-10-08T12:25:00.000Z
assigned_bolt: verification-gates-review-fixes
implemented: true
---

# Story: shell-wrapper-options-unwrap

## User Story

**As a** bolt owner
**I want** the command parser to find the inner string of `bash <options> -c <string>` or to mark the wrapper opaque
**So that** a write hidden behind `bash -o pipefail -c "..."` is judged by the same rules as a plain command

## Acceptance Criteria

- [ ] **Given** `bash --noprofile -c "rm t/a.test.ts"` or `bash -o pipefail -c "rm t/a.test.ts"`, **When** the line is parsed, **Then** the inner `rm` command is exposed
- [ ] **Given** a wrapper with an unknown long option before `-c` (`bash --unknown-option -c "..."`), whose options cannot be read, **When** the line is parsed, **Then** the command is marked `opaque`
- [ ] **Given** a read-only role, **When** an opaque wrapper is checked, **Then** deny
- [ ] **Given** `bash script.sh` or `bash -n script.sh`, **When** the line is parsed, **Then** it stays a plain command and is not unwrapped

## Technical Notes

- Origin: final review of the intent, round 1, finding F12 f-9c73b59ae4de. Each criterion is a failing test written before the fix.

## Dependencies

### Requires
- none

### Enables
- none

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| `-c` combined with other short options (`-lc`, `-ec`) | unwrapped as before |
| `--` before the string | skipped |
| wrapper nested more than one level | opaque as before |
| `bash -c` without a string | plain command, nothing to run |
| `-o name`, `-O name`, `+o name`, `--rcfile file`, `--init-file file` | the value word is skipped |

## Out of Scope

- Changes to `integrations/specsmd/src/gate/ledger/validate.ts` and `findings.schema.json`
