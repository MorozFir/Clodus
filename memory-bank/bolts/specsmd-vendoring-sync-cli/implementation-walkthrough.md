---
stage: implement
bolt: specsmd-vendoring-sync-cli
created: 2026-10-05T21:50:00Z
---

## Implementation Walkthrough: specsmd-vendoring

### Summary

`aidlc-sync` is implemented as a set of small modules under `integrations/specsmd/src/vendor/` plus a thin entry point.
Every command works on in-memory file maps (pristine, mapped base, patched targets), reads the work tree for
comparison, and changes it only through one staged, all-or-nothing replacement routine. The tool was built test-first;
the real repository confirms pristine integrity (66 files, tree `f668567`) and reports exactly the known local edit of
`memory-bank.yaml` as drift, which the patch-set bolt will record.

### Structure Overview

Layers, bottom to top: patch engine and mapping (pure functions), manifest model, pristine/target construction and
drift detection, staged file changes and locking, commands (`verify`, `materialize`, `patch`, `upgrade`, `status`,
`doctor`), command-line specification, entry point. Shared primitives of `src/shared/` are reused unchanged.

### Completed Work

- [x] `integrations/specsmd/src/vendor/patch.ts` - Myers diff, normalized unified diff writer and parser, strict applier (exact context, no fuzz, no offset)
- [x] `integrations/specsmd/src/vendor/mapping.ts` - data-driven mapping rules, totality and injectivity checks
- [x] `integrations/specsmd/src/vendor/manifest.ts` - `UPSTREAM.yaml` model, validation rules, comment-preserving rewrite
- [x] `integrations/specsmd/src/vendor/pristine.ts` - pristine reading, sha256/mode/set/tree id check
- [x] `integrations/specsmd/src/vendor/targets.ts` - base and target construction, drift, orphans, overlay files
- [x] `integrations/specsmd/src/vendor/context.ts` - validated repository state shared by state-changing commands
- [x] `integrations/specsmd/src/vendor/fs-ops.ts` - sync lock, staged all-or-nothing changes with rollback
- [x] `integrations/specsmd/src/vendor/installed-manifest.ts` - upstream-format `.specsmd/manifest.yaml`
- [x] `integrations/specsmd/src/vendor/verify.ts` - read-only verification report and exit code
- [x] `integrations/specsmd/src/vendor/materialize.ts` - target writing, `--force` backup, `--dry-run`
- [x] `integrations/specsmd/src/vendor/patch-ops.ts` - patch list, record, drop
- [x] `integrations/specsmd/src/vendor/fetch.ts` - git, npm and directory sources with provenance checks
- [x] `integrations/specsmd/src/vendor/upgrade.ts` - per-patch rebase, drift merge, conflict state, continue, abort, dry run
- [x] `integrations/specsmd/src/vendor/upgrade-state.ts` - state file, backups, recorded resolutions
- [x] `integrations/specsmd/src/vendor/status.ts`, `doctor.ts`, `environment.ts` - status and environment diagnostics
- [x] `integrations/specsmd/src/vendor/sync-errors.ts` - typed errors mapped to exit codes 3-6
- [x] `integrations/specsmd/src/vendor/cli.ts`, `integrations/specsmd/src/bin/aidlc-sync.ts` - command specification and entry point
- [x] `integrations/specsmd/src/vendor/test-helpers.ts` - test-only fixture builders (excluded from build and coverage)
- [x] `integrations/specsmd/testdata/specsmd-vendoring-sync-cli/upstream-v1/` - synthetic upstream tree

### Key Decisions

- **Resolutions are persisted**: a conflict resolved by the user is stored in `.aidlc-sync/upgrade/resolutions.json` so
  that later `--continue` rounds replay earlier resolved patches instead of conflicting again.
- **`deleted-upstream` writes nothing**: the work file stays as it is; `--continue` removes the file from the patch.
- **Empty rebased patches are removed** and reported (`dropped_patches`) instead of leaving empty patch files.
- **Installed manifest is idempotent**: an existing file with the same flow, version and tools keeps its `installed_at`.
- **Exit-code priority**: 5 over 6 over 4 when several problems exist; `status` is informational and exits 0.
- **Version label**: the manifest `version` is the ref without a leading `v` (or the registry version for npm).
- **Unknown provenance values** (npm checksum and `gitHead` for `dir` source, commit for `dir`) are recorded as empty
  strings; a warning is printed when the registry cannot confirm a git ref.
- **Network and `npm`** are reached only through `PATH` lookups and the manifest repository URL, so tests substitute
  both locally.

### Deviations from Plan

None in scope. `verifyUnlocked` was added to `verify.ts` so that `upgrade` can verify under its already held lock.

### Dependencies Added

None. Existing `yaml` (runtime) and the toolchain of `node-toolchain-scaffold` are used.

### Developer Notes

- Root `npm run check` now also runs `aidlc-sync verify` once `dist/bin/aidlc-sync.js` exists; it exits 4 until the
  `specsmd-vendoring-patch-set` bolt records the `symbolic-ids` patch (known drift: `.specsmd/aidlc/memory-bank.yaml`).
- Do not run `aidlc-sync materialize --force` before that patch is recorded; it would overwrite the local edit
  (a backup is written to `.aidlc-sync/backup/`).
- `--source dir --from <path>` accepts either the subtree itself or a directory that contains `src/flows/aidlc`.
