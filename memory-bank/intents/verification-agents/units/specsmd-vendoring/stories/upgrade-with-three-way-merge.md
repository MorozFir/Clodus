---
id: upgrade-with-three-way-merge
unit: specsmd-vendoring
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: specsmd-vendoring-sync-cli
implemented: true
---

# Story: upgrade-with-three-way-merge

## User Story

**As a** maintainer updating the AI-DLC base
**I want** `aidlc-sync upgrade --ref <tag>` to rebase every recorded patch onto the new upstream with `git merge-file` and surface conflicts
**So that** upstream updates are taken without losing local patches and without manual re-application

## Acceptance Criteria

- [ ] **Given** a synthetic upstream v2 that changes a file outside patched regions, **When** upgrade runs, **Then** pristine, manifest and targets are updated, the patch still applies, `verify` exits 0, exit 0
- [ ] **Given** upstream v2 that rewrites a patched hunk, **When** upgrade runs, **Then** it exits 3, writes diff3 markers into the target, saves `.aidlc-sync/state.json` with the pending patch id, and leaves vendor/ unchanged
- [ ] **Given** a conflict resolved by the user, **When** `upgrade --continue` runs, **Then** the pending patch is re-recorded from the resolved files and the remaining patches are rebased
- [ ] **Given** a pending conflict, **When** `upgrade --abort` runs, **Then** all touched files are restored from backup and the state is deleted
- [ ] **Given** `--source npm`, **When** upgrade runs, **Then** the tarball checksum and integrity are verified against `npm view` and the recorded `git_head` is checked
- [ ] **Given** `--source dir --from <path>` without `--expect-tree`, **When** upgrade runs, **Then** it exits 2
- [ ] **Given** `--dry-run`, **When** upgrade runs, **Then** it prints added/removed/changed upstream files and per-patch clean/conflict status and writes nothing outside `.aidlc-sync/`

## Technical Notes

- Algorithm steps 1-9 of design 3.5; upstream deletion of a patched file -> conflict kind `deleted-upstream`.
- New upstream file colliding with an overlay glob -> exit 6 before any write.
- Tests: local bare repository as upstream (`file://`), tags v1/v2, no network.

## Dependencies

### Requires
- materialize-from-pristine
- record-and-rebase-patches

### Enables
- vendoring-upgrade-guide

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Drift present | refused unless `--allow-drift`; with it drifted files are merged as ours and reported |
| Tag moved (commit differs from npm gitHead) | exit 5, nothing written |
| Upstream adds a new file | materialized as an unpatched target |
| Two patches touch the same file and both conflict | stops at the first patch; next patch processed after `--continue` |
| git older than 2.40 | doctor/upgrade exit 5 with version message |

## Out of Scope

- Automatic conflict resolution
