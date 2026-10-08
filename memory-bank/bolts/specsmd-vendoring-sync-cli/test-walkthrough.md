---
stage: test
bolt: specsmd-vendoring-sync-cli
created: 2026-10-05T21:55:00Z
---

## Test Report: specsmd-vendoring

### Summary

- **Tests**: 442/442 passed in the package (`npm run check -w integrations/specsmd`); 8 test files and 148 tests belong to this bolt's `src/vendor`
- **Coverage**: `src/vendor` statements 93.08%, branches 86.85%, functions 98.75% (thresholds 80/75)
- Typecheck (`tsc --noEmit`), lint (zero warnings) and format check pass.
- Test-first: each slice was written against a stub that throws a not-implemented error and observed failing before the
  implementation was added (patch/mapping, manifest, verify, fs-ops/materialize, patch ops, upgrade, status/doctor/cli).

### Test Files

- [x] `integrations/specsmd/src/vendor/patch.test.ts` - diff format, hunk merging, no-EOL and CR handling, strict apply, round-trip property
- [x] `integrations/specsmd/src/vendor/mapping.test.ts` - mapping rules, totality, injectivity
- [x] `integrations/specsmd/src/vendor/manifest.test.ts` - model, validation rules, collisions, comment-preserving rewrite
- [x] `integrations/specsmd/src/vendor/verify.test.ts` - verify exit codes 0/4/5/6, warnings, lock
- [x] `integrations/specsmd/src/vendor/fs-ops.test.ts` - all-or-nothing file replacement
- [x] `integrations/specsmd/src/vendor/materialize.test.ts` - materialize behaviour and failures
- [x] `integrations/specsmd/src/vendor/patch-ops.test.ts` - patch record, list, drop
- [x] `integrations/specsmd/src/vendor/upgrade.test.ts` - upgrade over git, npm and directory sources
- [x] `integrations/specsmd/src/vendor/status.test.ts`, `doctor.test.ts`, `cli.test.ts` - status, doctor, command line

### Acceptance Criteria Validation

verify-pristine-and-drift
- ✅ **Healthy repository, `verify --json` exits 0 with zero drift**: `verify: healthy repository > exits 0 with zero drift ...`, `verify > prints a JSON result with zero drift and exits 0`
- ✅ **Changed pristine byte exits 5 naming the file (sha256 and tree id)**: `verify: pristine integrity > names a pristine file with one changed byte ...`
- ✅ **Hand-edited target exits 4 with `{path, kind: modified, patch_candidates}`**: `verify: drift > reports a hand-edited target as modified with patch candidates`
- ✅ **Deleted target exits 4 with `kind: missing`**: `verify: drift > reports a deleted target as missing`
- ✅ **Patch context mismatch exits 4 naming the patch id**: `names the patch id when a patch context no longer matches its base`, `... base_sha256 does not match ...`
- ✅ **Overlay glob matching a mapped target exits 6 naming the path**: `verify: overlay collisions > names the colliding path`
- ✅ **Edges**: orphan warning, work tree (not HEAD) content, missing manifest exit 5, unresolvable script dependencies warning only

materialize-from-pristine
- ✅ **Fresh workspace writes all targets and the installed manifest; verify exits 0**: `materialize: fresh workspace > writes every mapped target ...`
- ✅ **Drift without `--force` exits 4 and writes nothing**: `materialize: drift > without --force exits 4 ...`
- ✅ **`--force` overwrites and backs up under `.aidlc-sync/backup/`**: `with --force overwrites and saves the previous content ...`
- ✅ **Overlay and unmapped files are never written or deleted**: `materialize: overlay and unmapped files > never writes or deletes ...`
- ✅ **`--dry-run` changes no file**: `materialize: --dry-run > prints the planned writes and changes no file`
- ✅ **Edges**: missing directories recreated, concurrent run blocked by the lock, staging failure leaves the work tree untouched

upgrade-with-three-way-merge
- ✅ **Clean upstream v2: files updated, verify 0, exit 0**: `upgrade: clean rebase > updates pristine, manifest and targets ...`
- ✅ **Rewritten patched hunk: exit 3, diff3 markers, state saved, vendor/ unchanged**: `upgrade: conflicts > exits 3, writes diff3 markers ...`
- ✅ **`--continue` re-records the pending patch and rebases the rest**: `--continue re-records the pending patch ...`
- ✅ **`--abort` restores files and deletes the state**: `--abort restores every touched file and deletes the state`
- ✅ **`--source npm` verifies shasum, integrity, gitHead**: `upgrade: npm source > ...` (tampered shasum, integrity, gitHead: exit 5, nothing written)
- ✅ **`--source dir` without `--expect-tree` exits 2**: `upgrade: dir source > exits 2 without --expect-tree`, `upgrade command > exits 2 for --source dir ...`
- ✅ **`--dry-run` plan and no writes**: `upgrade: --dry-run > ...`
- ✅ **Edges**: drift refused / `--allow-drift`, moved tag exit 5, new upstream file materialized, two conflicting patches on one file, git older than 2.40, overlay collision exit 6, `deleted-upstream`

record-and-rebase-patches
- ✅ **Record into an existing patch updates file, hashes, summary, rationale; verify 0**: `patch record: existing patch > replaces the patch file ...`
- ✅ **Earlier patch with a later patch on the same file exits 2**: `refuses to record into an earlier patch ...`
- ✅ **`patch list --json`**: `patch list > returns id, order, targets and hashes`, `cli > patch list, record ... and drop`
- ✅ **`patch drop` refusal and materialize-required report**: `patch drop > ...`
- ✅ **Patch file format (`a/`, `b/`, 3 context lines, LF, no `index`)**: `patch.test.ts > emits a, b paths ...`, `patch record: new patch > creates the patch ... normalized paths`
- ✅ **Edges**: no trailing newline, binary refused (exit 2), no difference is a no-op; round-trip property `apply(diff(a,b),a)==b`

sync-doctor-checks
- ✅ **`status --json` content**: `status > reports version, commit, tree, patches ...`, `cli > prints status as JSON`
- ✅ **Missing script dependencies exit 5 naming `fs-extra`/`js-yaml`**: `doctor > exits 5 naming fs-extra and js-yaml ...`
- ✅ **Role file without `name` exits 4**: `doctor > reports a role definition file without a name and exits 4`
- ✅ **Node or git below minimum exits 5 with versions**: `doctor > exits 5 with detected and required versions ...`
- ✅ **Pending upgrade reported by `status`**: `status > reports the pending patch and the conflicted files ...`
- ✅ **Edges**: overlay file named `specsmd-*` reported, not inside a git work tree exits 5

### Issues Found

- Fixture hashes and commits that consist only of digits or zeros are parsed by YAML as numbers; fixtures quote
  them, and manifest reading rejects unquoted non-string values with a clear message.
- A resolved conflict of an earlier `--continue` round was lost in later rounds (test
  `stops at the first of two conflicting patches ...`); fixed by persisting resolutions.

### Notes

- Real repository smoke test: `aidlc-sync verify` reports 66 pristine files, tree matching, and one drift
  (`.specsmd/aidlc/memory-bank.yaml`, the local edit to be captured by `specsmd-vendoring-patch-set`); runtime 0.2 s.
- Root `npm run check` exits 4 on that drift until the patch-set bolt lands.
