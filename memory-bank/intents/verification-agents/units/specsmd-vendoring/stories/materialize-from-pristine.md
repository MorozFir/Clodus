---
id: materialize-from-pristine
unit: specsmd-vendoring
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: specsmd-vendoring-sync-cli
implemented: true
---

# Story: materialize-from-pristine

## User Story

**As a** developer setting up or repairing a workspace
**I want** `aidlc-sync materialize` to write all mapped targets from pristine + patches and the upstream-format `.specsmd/manifest.yaml`
**So that** installed AI-DLC files are reproducible without the interactive upstream installer

## Acceptance Criteria

- [ ] **Given** a repository with pristine, manifest and patches and no `.specsmd/`, **When** `aidlc-sync materialize` runs, **Then** all mapped targets are written, `.specsmd/manifest.yaml` has `flow: aidlc`, `version`, `installed_at`, `tools: [claude]`, and `verify` then exits 0
- [ ] **Given** a drifted target, **When** materialize runs without `--force`, **Then** it exits 4, lists drifted paths and writes nothing
- [ ] **Given** a drifted target, **When** materialize runs with `--force`, **Then** the target is overwritten and the previous content is saved under `.aidlc-sync/backup/`
- [ ] **Given** overlay files and unmapped files, **When** materialize runs, **Then** they are never written or deleted
- [ ] **Given** `--dry-run`, **When** materialize runs, **Then** it prints the planned writes and changes no file

## Technical Notes

- Writes are staged in `.aidlc-sync/` and moved into place only after all targets are built (design 3.5).
- Strict patch applier: exact context match, no fuzz; `base_sha256`/`result_sha256` checked.

## Dependencies

### Requires
- verify-pristine-and-drift

### Enables
- upgrade-with-three-way-merge
- symbolic-ids-patch

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Target directory missing (after `specsmd uninstall`) | directories created |
| Concurrent run | second run blocked by `vendor/specsmd/.lock` |
| Disk full during staging | work tree untouched, staging removed, exit 1 |

## Out of Scope

- Installing tools other than `claude`
