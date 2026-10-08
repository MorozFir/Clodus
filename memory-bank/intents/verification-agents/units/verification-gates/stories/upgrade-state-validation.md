---
id: upgrade-state-validation
unit: verification-gates
intent: verification-agents
status: complete
priority: must
created: 2026-10-08T12:25:00.000Z
assigned_bolt: verification-gates-review-fixes
implemented: true
---

# Story: upgrade-state-validation

## User Story

**As a** bolt owner
**I want** `aidlc-sync` to validate `.aidlc-sync/state.json` when it reads it and to keep every path inside the repository
**So that** `upgrade --abort` and `--continue` cannot delete or write outside the repository from a crafted state file

## Acceptance Criteria

- [ ] **Given** a state with `absent: ["../victim.txt"]`, **When** `aidlc-sync upgrade --abort` runs, **Then** an error is reported and `../victim.txt` is still present
- [ ] **Given** a state with an absolute path, a `..` segment or an empty path in `absent`, `completed`, `drifted`, `pending` or `conflicted[].path`, **When** the state is read, **Then** a provenance error names the field
- [ ] **Given** a state whose fields have the wrong type (`absent` not an array of strings, `allow_drift` not boolean, `source` outside `git|npm|dir`), **When** the state is read, **Then** a provenance error is reported
- [ ] **Given** a valid state written by `aidlc-sync upgrade`, **When** it is read, **Then** it is accepted unchanged
- [ ] **Given** a backup file or a restore target that resolves through a symlink out of the repository, **When** `restoreBackups` runs, **Then** it refuses

## Technical Notes

- Origin: final review of the intent, round 1, finding F8 f-cfa103147c9f. Each criterion is a failing test written before the fix.

## Dependencies

### Requires
- none

### Enables
- none

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| unknown extra fields | ignored |
| missing optional field | default applied as before |
| state file that is not JSON | provenance error as before |

## Out of Scope

- Changes to `integrations/specsmd/src/gate/ledger/validate.ts` and `findings.schema.json`
