---
id: write-provenance-manifest
unit: specsmd-vendoring
intent: verification-agents
status: complete
priority: must
created: '2026-10-05T13:50:00Z'
assigned_bolt: specsmd-vendoring-pristine-import
implemented: true
---

# Story: write-provenance-manifest

## User Story

**As a** maintainer of the AI-DLC base
**I want** `vendor/specsmd/UPSTREAM.yaml` describing provenance, files, mapping, patches and overlay
**So that** sync tooling and reviewers know exactly which upstream state the base is built from and how it maps to installed files

## Acceptance Criteria

- [ ] **Given** the pristine copy, **When** the manifest is written, **Then** it follows schema `specsmd-vendor/v1` of design 3.2 with repository, package, version, ref, commit, subdir, tree, npm shasum, git_head, fetched_at
- [ ] **Given** the manifest, **When** `pristine.files` is compared with the copy, **Then** it lists all 66 files sorted with correct sha256 and mode
- [ ] **Given** the manifest, **When** `mapping` is evaluated for every pristine file, **Then** commands map to `.claude/commands/specsmd-{name}.md` and `.claude/agents/specsmd-{name}.md`, all other files to `.specsmd/aidlc/{path}`, and no two sources map to the same target
- [ ] **Given** the manifest, **When** `overlay` and `patches` are inspected, **Then** `overlay` lists the `tdd-verified-construction-bolt` paths of design 3.2 and `patches` is an empty list (filled by the patch-set bolt)

## Technical Notes

- Hashes are produced with a reproducible command recorded in the bolt walkthrough (e.g. `sha256sum` over sorted paths).
- `installed_manifest` and `requirements` sections as in design 3.2.

## Dependencies

### Requires
- import-pristine-upstream

### Enables
- verify-pristine-and-drift
- symbolic-ids-patch

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| A file name with spaces upstream in future versions | YAML keys quoted; mapping placeholders handle any characters except `/` in `{name}` |
| Mapping overlap introduced by edit | manifest validation (verify story) fails with the conflicting target |
| Manifest edited by hand with wrong hash | `aidlc-sync verify` exits 5 |

## Out of Scope

- Automatic generation of the manifest (done by `upgrade` later)
