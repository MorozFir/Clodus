---
stage: plan
bolt: specsmd-vendoring-pristine-import
created: 2026-10-05T14:14:04Z
---

## Implementation Plan: specsmd-vendoring

### Objective

Import upstream `src/flows/aidlc` at `v0.1.74` byte-identically into `vendor/specsmd/aidlc/` and write the provenance
manifest `vendor/specsmd/UPSTREAM.yaml` (schema `specsmd-vendor/v1`, design 3.2).

### Deliverables

- `vendor/specsmd/aidlc/` - 66 files, tree id `f668567c50ee8a072de711bc4b239e97fcb359df`
- `.gitattributes` - `vendor/specsmd/** -text`
- `vendor/specsmd/UPSTREAM.yaml` - upstream, pristine.files (66 sorted entries with sha256 and mode), mapping, empty patches,
  overlay, installed_manifest, requirements
- `memory-bank/bolts/specsmd-vendoring-pristine-import/verify-pristine-import.sh` - executable acceptance check
  (the bolt owns no `src/` or `package.json`; the check is a bolt-local shell script)

### Dependencies

- upstream clone at tag `v0.1.74` (sparse source) and npm tarball `specsmd@0.1.74`: provenance cross-check
- git >= 2.40, node >= 20 (YAML parsing in the check via the `js-yaml` copy resolvable from the session scratchpad)
- Other upstream directories are not vendored (story criterion 4)

### Technical Approach

1. Test first: the check script encodes every acceptance criterion (file count, tree id of the committed path,
   `diff -r` against the tarball, absence of other upstream directories, manifest fields, per-file sha256 and mode,
   mapping totality and injectivity, overlay list, empty patches). It runs before any import and must fail on the
   missing `vendor/specsmd` tree.
2. Import: copy the upstream subdirectory with `cp -a` (modes preserved, no transformation). Commit the copy and
   `.gitattributes` on their own so that `git rev-parse HEAD:vendor/specsmd/aidlc` is checkable.
3. Manifest: hashes from `sha256sum` over `LC_ALL=C sort`-ed relative paths; modes from `git ls-files -s`.
   `fetched_at` is the import time. Reproducible commands are recorded in the implementation walkthrough.
4. Mapping and overlay are copied from design 3.2 verbatim; `patches: []`.
5. Edge cases: tag/commit mismatch aborts the import (commit pinned in the script); network failure falls back to the
   tarball plus a local tree-id computation with a temporary `GIT_INDEX_FILE`.

### Acceptance Criteria

- [ ] 66 files, including `commands/`
- [ ] `git rev-parse HEAD:vendor/specsmd/aidlc` equals `f668567c50ee8a072de711bc4b239e97fcb359df`
- [ ] `diff -r` against tarball `package/flows/aidlc` reports no differences
- [ ] no upstream file outside `src/flows/aidlc` is vendored
- [ ] manifest follows `specsmd-vendor/v1`; `pristine.files` lists 66 sorted entries with correct sha256 and mode
- [ ] mapping is total and injective; commands map to `.claude/commands/specsmd-{name}.md` and `.claude/agents/specsmd-{name}.md`
- [ ] `overlay` lists the `tdd-verified-construction-bolt` paths; `patches` is empty
- [ ] only owned paths changed
