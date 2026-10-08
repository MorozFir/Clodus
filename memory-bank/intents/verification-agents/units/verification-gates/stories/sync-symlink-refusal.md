---
id: sync-symlink-refusal
unit: verification-gates
intent: verification-agents
status: complete
priority: should
created: 2026-10-08T12:25:00.000Z
assigned_bolt: verification-gates-review-fixes
implemented: true
---

# Story: sync-symlink-refusal

## User Story

**As a** bolt owner
**I want** `aidlc-sync` to refuse a write when the target or an existing parent directory is a symbolic link or resolves outside the real root
**So that** a cloned repository that contains a symlink such as `.specsmd -> /outside` cannot make sync write outside the work tree

## Acceptance Criteria

- [ ] **Given** a repository with the symlink `.specsmd -> <tmp>/outside`, **When** `aidlc-sync materialize --force` runs, **Then** it fails and nothing is written under `outside`
- [ ] **Given** a target path whose parent is a symlink to a directory inside the repository, **When** `applyChanges` runs, **Then** it refuses
- [ ] **Given** the backup, stage, rollback and restore paths of an upgrade, **When** one of them resolves through a symlink, **Then** the operation is refused before any write
- [ ] **Given** no symlinks, **When** sync runs, **Then** behavior is unchanged

## Technical Notes

- Origin: final review of the intent, round 1, finding F9 f-0297b64a66db. Each criterion is a failing test written before the fix.

## Dependencies

### Requires
- none

### Enables
- none

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| the root itself reached through a symlink (`/tmp` on some systems) | accepted; only components below the root are checked |
| dangling symlink as a target | refuse |
| a file target that is itself a symlink | refuse |

## Out of Scope

- Changes to `integrations/specsmd/src/gate/ledger/validate.ts` and `findings.schema.json`
