---
id: record-and-rebase-patches
unit: specsmd-vendoring
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: specsmd-vendoring-sync-cli
implemented: true
---

# Story: record-and-rebase-patches

## User Story

**As a** maintainer of the AI-DLC base
**I want** `aidlc-sync patch record|list|drop` to capture local changes of upstream-named files as named, ordered patches
**So that** every in-place change is explicit, reviewable and carried across upgrades

## Acceptance Criteria

- [ ] **Given** a hand edit of a materialized file, **When** `patch record symbolic-ids --files <target>` runs, **Then** the patch file is created or replaced, manifest `targets`, `base_sha256`, `result_sha256`, `summary`, `rationale` are updated, and `verify` exits 0
- [ ] **Given** a later patch that touches the same file, **When** recording an earlier patch for that file is attempted, **Then** it exits 2 explaining that the change must be recorded in the last patch touching the file
- [ ] **Given** recorded patches, **When** `patch list --json` runs, **Then** it prints id, order, targets and hashes
- [ ] **Given** a patch that later patches depend on, **When** `patch drop` runs, **Then** it exits 2; otherwise the patch is removed and `materialize` is required (reported)
- [ ] **Given** a recorded patch file, **When** it is inspected, **Then** paths are `a/<target>`/`b/<target>`, 3 lines of context, LF endings, no `index` lines

## Technical Notes

- Patch ids are kebab-case and unique (CLAUDE.md §4 style).
- Diff generation via in-process Myers diff or `git diff --no-index` followed by normalization; round-trip property test `apply(diff(a,b), a) == b`.

## Dependencies

### Requires
- materialize-from-pristine

### Enables
- upgrade-with-three-way-merge
- symbolic-ids-patch
- stale-paths-patch
- agent-frontmatter-patch

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| File without trailing newline | patch encodes `\ No newline at end of file` and applies exactly |
| Binary target | refused with exit 2 (AI-DLC targets are text) |
| Recording with no difference | no-op, exit 0, message |

## Out of Scope

- Sharing patches upstream
