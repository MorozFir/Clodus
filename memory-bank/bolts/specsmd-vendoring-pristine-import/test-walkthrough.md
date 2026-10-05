---
stage: test
bolt: specsmd-vendoring-pristine-import
created: 2026-10-05T14:15:54Z
---

## Test Report: specsmd-vendoring

### Summary

- **Tests**: 12/12 checks passed (`verify-pristine-import.sh`, full mode including `HEAD` tree id)
- **Coverage**: not applicable (no executable source; data and provenance import)
- **Test-first evidence**: before the import the check reported `RESULT: 11 check(s) failed` (the vacuous executable-bit
  check was then fixed to require the copy, giving 12 of 12 failing); after the import and the manifest, 12/12 pass.
- **Negative checks** (temporary mutations, reverted): wrong sha256 in the manifest fails `manifest-2`; mapping
  collision fails `manifest-3`; a modified pristine file fails `import-2`, `import-3` and `manifest-2`.
- **Repository checks**: no `package.json`, lint or build exist on this branch; nothing further to run.

### Test Files

- [x] `memory-bank/bolts/specsmd-vendoring-pristine-import/verify-pristine-import.sh` - acceptance check of both stories

### Acceptance Criteria Validation

- ✅ **import-pristine-upstream / 66 files incl. `commands/`**: `AC import-1` (two checks)
- ✅ **tree id equals `f668567c50ee8a072de711bc4b239e97fcb359df`**: `AC import-2` (working tree and `git rev-parse HEAD:vendor/specsmd/aidlc`)
- ✅ **`diff -r` against tarball `package/flows/aidlc`**: `AC import-3`
- ✅ **no other upstream directory vendored**: `AC import-4`
- ✅ **`.gitattributes` entry and executable bits (edge cases)**: `.gitattributes contains ...`, `Edge: executable bits equal to upstream`
- ✅ **manifest schema and upstream fields**: `AC manifest-1`
- ✅ **66 sorted files, correct sha256 and mode**: `AC manifest-2`
- ✅ **mapping total and injective, commands to `.claude/{commands,agents}`**: `AC manifest-3`
- ✅ **overlay lists and empty `patches`**: `AC manifest-4`, `Manifest: installed_manifest and requirements sections`
- ✅ **Tag re-pointed edge case**: source clone verified at commit `3a96c7402e3e53803f6e9548fd6cc6f6c41bfdc6` and npm `gitHead` equal

### Issues Found

None.

### Notes

The check fetches the tarball with `npm pack` unless `SPECSMD_PACKAGE_DIR` points to an extracted `package` directory.
`aidlc-sync verify` (exit code 5 on a wrong hash) is delivered by the sync CLI bolt; this bolt covers the equivalent
manifest checks only.
