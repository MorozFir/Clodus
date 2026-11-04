---
id: ansi-c-quoting-in-sed-rule
unit: human-interface
intent: parallelisation-followups-93c27685
status: planned
priority: must
created: 2026-11-05T08:00:00.000Z
assigned_bolt: human-interface-ansi-c-quoting-93c27685
implemented: false
---

# Story: ansi-c-quoting-in-sed-rule

## User Story

**As a** maintainer of the worker command guard and the question path
**I want** ANSI-C quoted words decoded or refused by the sed read rule
**So that** a worker cannot reach a write or a tree it must not reach

## Acceptance Criteria

- [ ] **Given** a worker command `sed -n` whose script or option is written as `$'...'` (for example `$':x\re\x20touch\x20/tmp/pwned'`, `$'#\nw/tmp/out'`, `-e p $'-i'`), **When** the worker read rule checks it, **Then** the command is refused (f-413b69fdd1b9)
- [ ] **Given** `sed -n` commands without `$'`, **When** checked, **Then** the result is unchanged

## Technical Notes

- `parseCommandLine` in `integrations/specsmd/src/hook/shell.ts` and `bashProblem` in `integrations/specsmd/src/hook/worker-profile.ts` do not decode ANSI-C quoting. Either decode `$'...'` or reject `$'` in the sed read rule. Finding recorded in `memory-bank/bolts/human-interface-sed-whitespace-93c27685/review-findings.md`.

## Dependencies

### Requires
- none

### Enables
- none
