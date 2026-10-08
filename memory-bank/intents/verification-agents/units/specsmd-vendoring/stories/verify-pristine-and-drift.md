---
id: verify-pristine-and-drift
unit: specsmd-vendoring
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: specsmd-vendoring-sync-cli
implemented: true
---

# Story: verify-pristine-and-drift

## User Story

**As a** reviewer or CI job
**I want** `aidlc-sync verify` to prove pristine integrity, patch applicability, absence of drift and overlay collisions
**So that** any unrecorded change to upstream-named files is caught before merge

## Acceptance Criteria

- [ ] **Given** a repository whose files equal pristine + mapping + patches, **When** `aidlc-sync verify --json` runs, **Then** it exits 0 and reports zero drift
- [ ] **Given** a pristine file with one changed byte, **When** verify runs, **Then** it exits 5 naming the file (sha256 and tree id mismatch)
- [ ] **Given** a materialized file edited by hand, **When** verify runs, **Then** it exits 4 with a drift entry `{path, kind: modified, patch_candidates}`
- [ ] **Given** a materialized file deleted, **When** verify runs, **Then** it exits 4 with `kind: missing`
- [ ] **Given** a patch whose context no longer matches its base, **When** verify runs, **Then** it exits 4 naming the patch id
- [ ] **Given** an overlay glob matching a mapped target, **When** verify runs, **Then** it exits 6 naming the path

## Technical Notes

- Algorithm: design 3.5 `verify`; tree id via temporary index + `git write-tree --prefix`.
- Manifest validation rules from design 3.2 live in `src/vendor/manifest.ts` and are shared by all commands.
- Tests use temporary git repositories with a synthetic pristine tree (`testdata/specsmd-vendoring-sync-cli/`).

## Dependencies

### Requires
- shared-cli-primitives
- write-provenance-manifest (format only; tests use fixtures)

### Enables
- materialize-from-pristine
- upgrade-with-three-way-merge

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Untracked extra file inside `.specsmd/aidlc/` | warning `orphan`, exit code unaffected |
| Work tree uncommitted changes in vendor/ | verify checks the work tree content, not HEAD |
| Manifest missing | exit 5 with path |
| Script dependencies unresolvable | warning only (error in doctor) |

## Out of Scope

- Fixing drift (materialize, patch record)
