---
id: diff-prefix-and-empty-parse-gate
unit: verification-gates
intent: verification-agents
status: complete
priority: must
created: 2026-10-08T12:25:00.000Z
assigned_bolt: verification-gates-review-fixes
implemented: true
---

# Story: diff-prefix-and-empty-parse-gate

## User Story

**As a** bolt owner
**I want** the changed-line computation to give the same result under any user diff configuration and to report a diff it cannot parse
**So that** the green gate does not pass with `n/a: no production lines changed` when production lines changed

## Acceptance Criteria

- [ ] **Given** a repository with `git config diff.mnemonicPrefix true` and a change to `src/x.ts`, **When** `changedProductionLines` runs, **Then** it returns `[['src/x.ts', [2, 3]]]`
- [ ] **Given** `diff.noprefix true` or `diff.srcPrefix`/`diff.dstPrefix` set, **When** `changedProductionLines` runs, **Then** the result is the same
- [ ] **Given** `git diff --name-only` lists files while no line was parsed from the diff text, **When** the green gate runs, **Then** it reports a gate problem and does not pass on `n/a: no production lines changed`
- [ ] **Given** a diff without prefixes in its input (`--no-prefix` text), **When** `parseAddedLines` runs, **Then** paths are taken as they are

## Technical Notes

- Origin: final review of the intent, round 1, finding F6 f-2cfff5218d2f. Each criterion is a failing test written before the fix.

## Dependencies

### Requires
- none

### Enables
- none

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| renamed file | the new path is used |
| deleted file and binary file | omitted as before |
| quoted path with non-ASCII bytes | unquoted as before |
| a real change in test files only | no production lines, no problem |

## Out of Scope

- Changes to `integrations/specsmd/src/gate/ledger/validate.ts` and `findings.schema.json`
