---
unit: specsmd-vendoring
intent: verification-agents
phase: inception
status: complete
unit_type: cli
default_bolt_type: simple-construction-bolt
created: 2026-10-05T13:50:00.000Z
updated: 2026-10-08T18:04:21.000Z
---

# Unit Brief: specsmd-vendoring

## Purpose

Keep only the AI-DLC part of upstream specs.md in the repository as a pristine, provenance-pinned copy, and make the
installed AI-DLC files reproducible from it (pristine + mapping + recorded patches) and upgradable by per-patch
3-way merge (design section 3).

## Scope

### In Scope
- `vendor/specsmd/aidlc/` (pristine v0.1.74), `vendor/specsmd/UPSTREAM.yaml`, `vendor/specsmd/patches/*.patch`.
- `aidlc-sync` commands `status`, `verify`, `doctor`, `materialize`, `patch list|record|drop`,
  `upgrade [--continue|--abort]`.
- Patches `symbolic-ids`, `stale-paths`, `agent-frontmatter`; materialized `.specsmd/aidlc/**`,
  `.specsmd/manifest.yaml`, `.claude/{commands,agents}/specsmd-*.md`.

### Out of Scope
- Overlay content (bolt type, subagents, hooks) — other units.
- Upstream installer flows for tools other than `claude`.
- Upstream dashboard and VS Code extension.

---

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-1 | Vendored pristine AI-DLC upstream with provenance | Must |
| FR-2 | Sync tool with verification, materialization and 3-way upgrade | Must |
| FR-3 | Recorded upstream patch set | Must |

---

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| UpstreamPin | pinned upstream source | repository, version, ref, commit, subdir, tree, npm checksum |
| PristineFile | file of the pristine copy | path, sha256, mode |
| MappingRule | pristine path -> target paths | from pattern, to patterns |
| Patch | named ordered unified diff | id, file, targets, base/result sha256, summary, rationale |
| OverlayGlob | project-owned path inside materialized trees | glob |
| Drift | working file differs from target | path, kind (missing, modified) |
| UpgradeState | conflict-resolution state | ref, completed patches, pending patch, conflicted files |

### Key Operations
| Operation | Description | Inputs | Outputs |
|-----------|-------------|--------|---------|
| verify | integrity + drift + collisions | manifest, work tree | report, exit code |
| materialize | write targets | pristine, mapping, patches | files |
| upgrade | per-patch rebase onto new upstream | ref, source | files, manifest or conflict state |
| recordPatch | capture local diff as named patch | patch id, files | patch file, manifest entry |

---

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 10 |
| Must Have | 10 |
| Should Have | 0 |
| Could Have | 0 |

### Stories

| Story ID | Title | Priority | Status |
|----------|-------|----------|--------|
| import-pristine-upstream | Import pristine upstream AI-DLC flow | Must | Complete |
| write-provenance-manifest | Provenance manifest | Must | Complete |
| verify-pristine-and-drift | Verify pristine integrity and drift | Must | Complete |
| materialize-from-pristine | Materialize installed files | Must | Complete |
| upgrade-with-three-way-merge | Upgrade by per-patch 3-way merge | Must | Complete |
| record-and-rebase-patches | Record, list and drop patches | Must | Complete |
| sync-doctor-checks | Status and doctor checks | Must | Complete |
| symbolic-ids-patch | Symbolic ids patch | Must | Complete |
| stale-paths-patch | Stale paths patch | Must | Complete |
| agent-frontmatter-patch | Subagent frontmatter patch | Must | Complete |

---

## Dependencies

### Depends On
| Unit | Reason |
|------|--------|
| node-toolchain | shared CLI primitives, launcher, build |

### Depended By
| Unit | Reason |
|------|--------|
| verification-docs | documents vendoring and upgrade |

### External Dependencies
| System | Purpose | Risk |
|--------|---------|------|
| github.com/fabriqaai/specs.md | upstream source | Medium (network, tag moves) |
| npm registry `specsmd` | provenance cross-check | Low |
| git `>=2.40` | `merge-file`, `write-tree` | Low |

---

## Technical Context

### Suggested Technology
TypeScript, `git merge-file -p --diff3`, temporary `GIT_INDEX_FILE` for tree ids, in-process strict patch applier.

### Integration Points
| Integration | Type | Protocol |
|-------------|------|----------|
| upstream repository | fetch | git clone (sparse, depth 1) / npm pack / local dir |
| `.specsmd/manifest.yaml` | file | upstream installer format |

### Data Storage
| Data | Type | Volume | Retention |
|------|------|--------|-----------|
| pristine copy | files in git | 66 files | permanent, per upgrade |
| `.aidlc-sync/` | staging, git-ignored | per run | deleted after success/abort |

---

## Constraints

- Pristine files are never edited; tree id must equal upstream.
- Sync never writes overlay or unmapped files.
- Patch-set bolt materializes files owned by other units' overlay only through manifest `overlay` entries.

---

## Success Criteria

### Functional
- [ ] `aidlc-sync verify` passes on the repository after the patch-set bolt.
- [ ] Synthetic upgrade fixtures produce expected clean merges and conflicts.

### Non-Functional
- [ ] `verify` < 5 s; interrupted commands leave no partial writes.

### Quality
- [ ] Code coverage > 80% for `src/vendor`
- [ ] All acceptance criteria met
- [ ] Code reviewed and approved

---

## Bolt Suggestions

| Bolt | Type | Stories | Objective |
|------|------|---------|-----------|
| specsmd-vendoring-pristine-import | simple-construction-bolt | import-pristine-upstream, write-provenance-manifest | Pristine copy + manifest |
| specsmd-vendoring-sync-cli | simple-construction-bolt | verify-pristine-and-drift, materialize-from-pristine, upgrade-with-three-way-merge, record-and-rebase-patches, sync-doctor-checks | `aidlc-sync` CLI |
| specsmd-vendoring-patch-set | simple-construction-bolt | symbolic-ids-patch, stale-paths-patch, agent-frontmatter-patch | Recorded patches, materialized files |

---

## Notes

The current local edit of `.specsmd/aidlc/memory-bank.yaml` is the first content of the `symbolic-ids` patch; it must
be captured before any `materialize` run overwrites it.
