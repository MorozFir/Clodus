---
stage: implement
bolt: clodus-skeleton-vendor-relocation
created: 2026-10-09T14:00:00Z
---

## Implementation Walkthrough: clodus-skeleton

### Summary

The pristine specs.md copy was moved from `vendor/specsmd/` to `third_party/specsmd/` with `git mv`, and every live reference to the old path was updated. A nested Go module marker was added to the calibration corpus so the root Go module does not compile fixture sources.

### Structure Overview

The `aidlc-sync` tool keeps the location in three constants (lock directory, manifest path, patch directory); the manifest holds the same path in its `pristine.path` and patch `file` fields. Tests build workspaces from the same literals. The `src/vendor/` module directory and the schema id `specsmd-vendor/v1` are unrelated to the relocated path and are unchanged.

### Completed Work

- [x] `third_party/specsmd/{aidlc,patches,UPSTREAM.yaml}` - moved from `vendor/specsmd/` (renames only; file content identical except manifest path fields)
- [x] `third_party/specsmd/UPSTREAM.yaml` - `pristine.path` and patch `file` fields point to `third_party/specsmd/...`
- [x] `integrations/specsmd/src/vendor/{fs-ops,manifest,patch-ops}.ts` - path constants and comments
- [x] `integrations/specsmd/src/vendor/*.test.ts`, `test-helpers.ts` - fixtures, expectations and error-message patterns; four test files reformatted by prettier
- [x] `.gitattributes` - `third_party/specsmd/** -text`
- [x] `README.md`, `README.ru.md` - layout table row
- [x] `docs/en/aidlc/vendoring.md`, `docs/ru/aidlc/vendoring.md` - paths plus a note why the directory is not named `vendor/`
- [x] `memory-bank/intents/researcher-agent/units.md`, `memory-bank/bolts/researcher-agent-integration/bolt.md` - planning paths
- [x] `memory-bank/intents/researcher-agent/units/clodus-skeleton/stories/relocate-specsmd-vendor-dir.md` - added acceptance criterion for `go list/build/vet`
- [x] `memory-bank/verification-calibration/corpus/go.mod` - module `calibrationcorpus`, excludes the fixture corpus from the root module

### Key Decisions

- **Nested module for the corpus**: a root `go.mod` makes `go build/vet ./...` and linters compile `corpus/*/change/**` sources; a `go.mod` at `corpus/` stops this without touching fixtures (decision of 2026-10-09).
- **`src/git/**`, `src/shared/exit-codes.ts`, `package.json` untouched**: concurrent edits on `feature/git-workflow`.
- **`src/shared/git.test.ts` untouched**: `vendor/aidlc` there is a synthetic fixture path, not the relocated directory.

### Deviations from Plan

Added `corpus/go.mod` and the matching acceptance criterion on coordinator instruction.

### Dependencies Added

None.

### Developer Notes

Historical bolt records of the completed vendoring bolts and the verification-agents intent keep `vendor/specsmd` (past state).
