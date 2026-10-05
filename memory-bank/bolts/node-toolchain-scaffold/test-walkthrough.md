---
stage: test
bolt: node-toolchain-scaffold
created: 2026-10-05T16:44:00Z
---

## Test Report: node-toolchain

### Summary

- **Tests**: 263/263 passed (13 test files)
- **Coverage**: 95.95% statements, 89.38% branches, 97.93% functions, 95.95% lines (`src/shared`; thresholds 80/75)
- **Checks**: `npm ci` exit 0 and builds `dist/`; `npm run check` (root) exit 0: typecheck, lint with zero warnings, format check, vitest with coverage

### Test Files

- [x] `src/shared/exit-codes.test.ts`, `errors.test.ts` - code tables of design 3.7 and 7.3, typed errors and exit mapping
- [x] `src/shared/cli.test.ts` - usage errors (exit 2), help, dispatch, JSON result object, error mapping, log level handling
- [x] `src/shared/log.test.ts` - level resolution, filtering, stderr-only output
- [x] `src/shared/exec.test.ts` - literal metacharacters, result fields, timeout with process group kill, spawn failure, output limit
- [x] `src/shared/git.test.ts` - temporary repositories: tree id with temporary index, merge-file, diffs, hashing, cleanliness
- [x] `src/shared/fs-atomic.test.ts` - interrupted and killed writes, lock exclusion, timeout, stale locks, unwritable directories
- [x] `src/shared/frontmatter.test.ts` - byte-identical round trip, key order, errors with file and line, encoding error
- [x] `src/shared/hash.test.ts`, `glob.test.ts` - hashing vectors and bytes, glob table of 79 cases, brace expansion
- [x] `src/shared/launchers.test.ts` - argument and exit code pass-through, root resolution, missing `dist/`, hook fail-closed, start-up overhead
- [x] `src/shared/typescript-strictness.test.ts` - implicit `any`, unchecked index access, optional property types, compiler options
- [x] `src/shared/upstream-scripts.test.ts` - script dependency ranges, scripts run without module errors, `bolt-complete.cjs` smoke test

### Acceptance Criteria Validation

- ✅ **workspace-scaffold / npm ci builds dist**: `npm ci` exit 0, `integrations/specsmd/dist/` created, no test files in `dist/`
- ✅ **workspace-scaffold / npm run check**: passes (root and workspace)
- ✅ **workspace-scaffold / package.json**: private, `type: module`, three `bin` entries, `yaml` only runtime dependency (manual inspection)
- ✅ **workspace-scaffold / strictness**: `typescript-strictness.test.ts` (implicit any 7006, unchecked index 2322, optional property 2375, options)
- ✅ **workspace-scaffold / .gitignore**: `node_modules/`, `integrations/specsmd/dist/`, `.aidlc-sync/` present
- ✅ **upstream-script-dependencies / status-integrity**: `upstream-scripts.test.ts` "runs status-integrity.cjs without a module resolution error"
- ✅ **upstream-script-dependencies / ranges**: "declares fs-extra and js-yaml in root dependencies with the upstream ranges"
- ✅ **upstream-script-dependencies / smoke**: "completes a bolt in a temporary memory-bank using the repository node_modules" (bolt in `in-progress`; a planned bolt is rejected by the upstream script, covered by a separate test)
- ✅ **shared-cli-primitives / unknown option**: `cli.test.ts` "prints usage to stderr and exits 2 for an unknown option"
- ✅ **shared-cli-primitives / no shell**: `exec.test.ts` "passes shell metacharacters literally and reports the full result"
- ✅ **shared-cli-primitives / atomic write**: `fs-atomic.test.ts` "never exposes a partial file when the process is killed between write and rename"
- ✅ **shared-cli-primitives / lock**: "waits up to the timeout and then fails with a typed error", "excludes a second process, times out, and recovers after the holder is killed", "replaces a lock whose pid is not alive"
- ✅ **shared-cli-primitives / frontmatter**: "returns identical bytes when nothing changed", "keeps body bytes and key order after a field update"
- ✅ **shared-cli-primitives / tree id**: `git.test.ts` "leaves the real index untouched", "returns the tree id of a directory using a temporary index"
- ✅ **Edge cases**: timeout (`exec.test.ts`), malformed frontmatter and non-UTF-8 (`frontmatter.test.ts`, `hash.test.ts`), unwritable lock directory (`fs-atomic.test.ts`), `--json` with an error (`cli.test.ts`), `dist/` missing (`launchers.test.ts`)
- ✅ **Launcher start-up overhead < 150 ms**: `launchers.test.ts` "adds little start-up time over bare node"

### Issues Found

- Four test expectations were corrected while implementing, none weakened: the logger record ends with a newline; the multi-conflict merge input had hunks too close for git to keep separate; the module list for the child-process tests lacked `exit-codes`; the strictness sample needed ES module resolution.
- `bolt-complete.cjs` requires `status: in-progress`, so the story wording "one planned bolt" is exercised with an `in-progress` fixture.
- `npm audit`: 3 moderate advisories in dev-only vitest 3 tooling; the fix requires vitest 5 (Node 22).

### Notes

The read-only directory lock test is skipped when tests run as root.
