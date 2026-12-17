---
stage: test
bolt: verification-gates-review-fixes
created: 2026-10-08T12:50:00Z
---

## Test Report: verification-gates-review-fixes

### Summary

- **Tests**: 2045/2045 passed in 94 files (`npm run check` at the repository root, exit 0)
- **Coverage**: workspace 95.59% statements, 89.86% branches, 99.12% functions (thresholds 80/75); `bash-rules.ts` 93.8%,
  `shell.ts` 98.39%, `worktree.ts` 95.91%, `fs-ops.ts` 94.36%, `upgrade-state.ts` 97.76%, `plan-criteria.ts` 100%
- **Checks**: typecheck, eslint with zero warnings, prettier check, vitest with coverage, and
  `aidlc-sync verify` (drift 0) pass
- **Test-first evidence**: before each fix the tests of the story were run and failed for the intended reason: 15 of 69
  `shell.test.ts` tests (`<>` not scanned, options before `-c` not skipped); 28 of 290 `bash-rules.test.ts` tests
  (`>&` allowed, extra arguments of the test command allowed, state file reachable after `cd -P` or a computed `cd`);
  9 `worktree.test.ts`, 3 `pre-tool-use.test.ts` and 3 launcher tests (nested repository moved the root);
  4 `git.test.ts` and 4 `changed-lines.test.ts` tests (`mnemonicPrefix` gave an empty change list); the green gate test
  passed as 'no production lines changed' before the check existed; 2 `commands-gates.test.ts` tests (red passed with an
  omitted criterion); 4 `commands-rounds.test.ts` tests (retry failed on round order, exit 2); 6 `context.test.ts`
  tests (the directory of a mistyped bolt was created); 7 `verification-config.test.ts` cases (globs); 52 sync tests
  (state accepted `../victim.txt`, writes followed links, `.git` copied). No existing test was deleted or weakened; one
  exact-list expectation was updated to the new `test_globs` (see the walkthrough).

### Test Files

- [x] `src/hook/shell.test.ts`, `src/hook/bash-rules.test.ts` - redirect operators, exact test command arguments, `cd`
  handling, wrappers
- [x] `src/hook/worktree.test.ts`, `src/hook/pre-tool-use.test.ts`, `src/hook/hook-spawn.test.ts` - root anchoring
  in the library, the hook and the launcher
- [x] `src/shared/git.test.ts`, `src/gate/tests/changed-lines.test.ts`, `parse-diff-lines.test.ts`,
  `green-diff.test.ts` - diff independence from git configuration and the mismatch check
- [x] `src/gate/tests/plan-criteria.test.ts`, `red.test.ts`, `src/gate/loop/commands-gates.test.ts` - plan criteria
- [x] `src/gate/loop/commands-rounds.test.ts`, `context.test.ts` - ingest retry and bolt validation before the lock
- [x] `src/vendor/fs-ops.test.ts`, `upgrade-state.test.ts`, `materialize.test.ts`, `upgrade.test.ts` - sync
- [x] `test/e2e/verification-config.test.ts` - project `test_globs`

### Acceptance Criteria Validation

- ✅ **bash-redirect-write-operators** AC-1..AC-4: `bash-rules.test.ts` "redirect operators that create files": the
  table of 12 operators for a worker and a verifier, the exact form of the finding (`managed by aidlc-gate`), read-only
  denial naming the target; EC descriptor targets, `/dev/null`, `&>`/`&>>`
- ✅ **hook-root-anchoring** AC-1..AC-5: `worktree.test.ts` "findWorktreeRoot with a nested repository" (10 cases:
  nested, several levels, planted state, `.git` file, no state, linked work tree outside the session, bound by
  `CLAUDE_PROJECT_DIR`, missing project directory, environment default, symlinked `cwd`); `pre-tool-use.test.ts` "a
  repository nested in the work tree does not move the root" (Write test, Write state, Bash redirect, unguarded file);
  `hook-spawn.test.ts` "launcher inside a nested repository" (build run, fail-closed without build, project directory,
  inert without bolt)
- ✅ **test-command-profile-argv-match** AC-1..AC-4: `bash-rules.test.ts` "test commands of the profile need the exact
  argument list" (output inside the work tree, extra arguments, dash placeholders, Go `-exec`/`-o`, allowed forms)
- ✅ **cd-tracking-unknown-cwd** AC-1..AC-5: `bash-rules.test.ts` "cd with options and with a target that is not
  static" (flags, computed targets, bare `cd`, `popd`, glob, fail-closed guarded glob, unguarded name allowed, absolute
  target, static target, outside the work tree, role writes)
- ✅ **shell-wrapper-options-unwrap** AC-1..AC-4: `shell.test.ts` "wrappers" (13 unwrapped forms, 2 opaque, 7 plain)
- ✅ **diff-prefix-and-empty-parse-gate** AC-1..AC-4: `changed-lines.test.ts`, `git.test.ts`,
  `parse-diff-lines.test.ts` "diffMismatch", `green-diff.test.ts`
- ✅ **red-gate-plan-criteria-coverage** AC-1..AC-5: `plan-criteria.test.ts`, `red.test.ts` "criteria of the plan
  document", `commands-gates.test.ts` "red with the criteria of vc-01-plan.md" (exit 3 naming `s#AC-3`)
- ✅ **upgrade-state-validation** AC-1..AC-5: `upgrade-state.test.ts` "readState" (paths, types, kinds, hunks, extra
  fields), `upgrade.test.ts` "--abort refuses a state that lists a path outside the repository"
- ✅ **sync-symlink-refusal** AC-1..AC-4: `fs-ops.test.ts` "applyChanges and symbolic links", `materialize.test.ts`
  "symbolic links", `upgrade-state.test.ts` "backup and restore"
- ✅ **ingest-idempotent-retry** AC-1..AC-3: `commands-rounds.test.ts` "ingest after a partial failure"
- ✅ **test-support-locked-globs** AC-1..AC-3: `test/e2e/verification-config.test.ts` (ts and go profiles, production
  files not locked); the file passes `parseVerificationConfig`
- ✅ **validate-bolt-before-lock** AC-1..AC-2: `context.test.ts`
- ✅ **upgrade-source-dir-excludes-git** AC-1..AC-2: `upgrade.test.ts` "dir source excludes .git"
- ✅ **trusted-commands-documentation** AC-1..AC-3: section 3.6 in both configuration files, same structure and
  content; no agent wording outside agent-specific locations (checked with a search of the changed files)

### Issues Found

- The task asked for `CLAUDE_PROJECT_DIR` as the anchor of the hook root; design 6.1 and the existing test "ignores
  CLAUDE_PROJECT_DIR" say it is the session root and not the work tree, so it is used only as an upper bound (see the
  walkthrough).
- Prettier reports four schema JSON files under `src/schema/`; they are outside the `format:check` globs and were not
  changed.

### Notes

- Review note N3 (state and ledger integrity hash in `complete-check`) is recorded as a follow-up and not implemented.
- The seven review items not listed in the stories (calibration bolt status, additive-only lock, silent ACCEPTED
  fingerprint, advisory round-2 findings, brace expansion, `abort` ordering, `breakStale` race) are not addressed here.
