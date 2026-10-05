---
id: import-pristine-upstream
unit: specsmd-vendoring
intent: verification-agents
status: complete
priority: must
created: '2026-10-05T13:50:00Z'
assigned_bolt: specsmd-vendoring-pristine-import
implemented: true
---

# Story: import-pristine-upstream

## User Story

**As a** maintainer of the AI-DLC base
**I want** only upstream `src/flows/aidlc` at `v0.1.74` copied byte-identically into `vendor/specsmd/aidlc/`
**So that** the base is auditable against upstream and every local change is visible as a patch

## Acceptance Criteria

- [ ] **Given** an upstream clone at tag `v0.1.74`, **When** `src/flows/aidlc` is copied to `vendor/specsmd/aidlc/`, **Then** the directory contains exactly the 66 upstream files including `commands/`
- [ ] **Given** the committed copy, **When** the tree id of `vendor/specsmd/aidlc` is computed (`git rev-parse HEAD:vendor/specsmd/aidlc`), **Then** it equals `f668567c50ee8a072de711bc4b239e97fcb359df`
- [ ] **Given** the npm tarball `specsmd@0.1.74`, **When** `package/flows/aidlc` is compared with the copy, **Then** `diff -r` reports no differences
- [ ] **Given** the repository, **When** it is searched for other upstream directories, **Then** no upstream file outside `src/flows/aidlc` is vendored

## Technical Notes

- Add `.gitattributes` entry `vendor/specsmd/** -text` so line endings and bytes are preserved.
- Commit message `chore(vendor): import specsmd aidlc flow v0.1.74`; no attribution trailers.
- Do not modify `.specsmd/` or `.claude/` in this story.

## Dependencies

### Requires
- None

### Enables
- write-provenance-manifest
- symbolic-ids-patch

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Executable bits differ (scripts) | modes copied exactly; tree id check catches deviations |
| Tag re-pointed upstream | commit must equal `3a96c7402e3e53803f6e9548fd6cc6f6c41bfdc6`; mismatch stops the import |
| Network unavailable | import from the npm tarball and verify the tree id locally |

## Out of Scope

- Materialization into `.specsmd/` (sync CLI and patch-set stories)
