---
stage: implement
bolt: verification-gates-review-fixes
created: 2026-10-08T12:46:00Z
---

## Implementation Walkthrough: verification-gates-review-fixes

### Summary

The confirmed findings of the final review (round 1) were fixed in the hook, gate and sync modules, each test-first:
the failing tests of a story were written and run before its fix. The report validator finding is handled by another
bolt and its files were not touched. The trust model of repository-supplied commands is documented in both languages.

### Structure Overview

- Hook: the shell scanner and the Bash rules (`src/hook/shell.ts`, `src/hook/bash-rules.ts`), the root resolution
  (`src/hook/worktree.ts`) and the launcher (`bin/aidlc-hook`).
- Gate: diff handling and the green and red gates (`src/shared/git.ts`, `src/gate/tests/*`), `ingest` and the lock
  context (`src/gate/loop/*`).
- Sync: containment and link checks (`src/vendor/fs-ops.ts`, `src/vendor/upgrade-state.ts`) used by materialize,
  upgrade and fetch.
- Configuration and documentation: `memory-bank/verification.yaml`, `docs/{en,ru}/verification/configuration.md`.

### Completed Work

- [x] `src/hook/shell.ts` - the scanner emits the `<>` redirect operator; wrapper detection skips options with values
  before `-c` and marks a wrapper with an unknown long option opaque (story shell-wrapper-options-unwrap)
- [x] `src/hook/bash-rules.ts` - `>&`, `N>&` with a file target and `<>` are writes (bash-redirect-write-operators);
  a profile test command is matched against the whole template with checked placeholders
  (test-command-profile-argv-match); `cd`/`pushd`/`popd` flags are skipped and a non-static target makes the working
  directory unknown, after which a relative target is checked in every directory of the work tree
  (cd-tracking-unknown-cwd)
- [x] `src/hook/worktree.ts` - the root moves to the outermost ancestor that holds a bolt state, bounded by
  `CLAUDE_PROJECT_DIR` when `cwd` lies inside it; `listDirectories` enumerates the work tree (hook-root-anchoring)
- [x] `bin/aidlc-hook` - the launcher resolves the root with the same rule (hook-root-anchoring)
- [x] `src/shared/git.ts` - `diffUnified0` fixes the path prefixes (diff-prefix-and-empty-parse-gate)
- [x] `src/gate/tests/parse-diff-lines.ts`, `changed-lines.ts`, `green.ts` - the parsed diff is compared with
  `git diff --name-only`; a mismatch fails the coverage step (diff-prefix-and-empty-parse-gate)
- [x] `src/gate/tests/plan-criteria.ts`, `red.ts`, `src/gate/loop/commands-gates.ts` - the red gate expects the criteria
  of `vc-01-plan.md` (red-gate-plan-criteria-coverage)
- [x] `src/gate/loop/commands-rounds.ts` - `ingest` completes when the ledger already holds the round with the same
  roles and findings (ingest-idempotent-retry)
- [x] `src/gate/loop/context.ts` - the bolt file is checked before the lock directory is created
  (validate-bolt-before-lock)
- [x] `src/vendor/fs-ops.ts`, `upgrade-state.ts`, `materialize.ts`, `upgrade.ts`, `fetch.ts` - state validation,
  containment with link refusal, `.git` excluded from a directory source (upgrade-state-validation,
  sync-symlink-refusal, upgrade-source-dir-excludes-git)
- [x] `memory-bank/verification.yaml` - test support files and runner configuration in `test_globs`
  (test-support-locked-globs)
- [x] `docs/en/verification/configuration.md`, `docs/ru/verification/configuration.md` - section 3.6 and the updated
  rules (trusted-commands-documentation)

### Key Decisions

- **`CLAUDE_PROJECT_DIR` is an upper bound, not the root.** Design 6.1 and the hook story state that it is the session
  root and that the work tree of `cwd` decides; a linked work tree outside the session directory must keep working. The
  variable therefore limits the climb when `cwd` lies inside it. The finding suggested using it as the anchor.
- **Unknown working directory is checked against real directories.** After a `cd` that cannot be followed, a relative
  write target is judged as if the command ran in every directory of the work tree (`.git` and `node_modules` skipped,
  20 000 directories at most; more fails closed).
- **Exact argument match for profile test commands.** `{out}` and `{dir}` must point outside the work tree for a
  read-only role; `{regex}` and `{packages}` never stand for an option.
- **Missing `vc-01-plan.md` adds no expectation.** The loop helpers and end-to-end harness of earlier bolts do not
  write it; an existing file without criteria is a problem.
- **Idempotent `ingest` compares roles and fingerprints.** The ledger is not rewritten on a retry; `fixed` is not
  recomputed (it was settled by the first run).
- **Link refusal is total below the root.** A target, a parent or a working directory that is a symbolic link is
  refused before the first write; the root itself may be reached through a link.

### Deviations from Plan

- `test/e2e/verification-config.test.ts` (wiring bolt) pinned the old `ts` `test_globs` list; its expectation was
  updated to the new list and test cases for the new globs were added. `src/gate/tests/green-diff.test.ts` is a new
  test file (module mock of the diff function).
- `bin/aidlc-hook` and `src/hook/worktree.ts` take the outermost ancestor with a bolt state; a work tree nested in a
  repository that has its own active bolt is judged by the outer repository.

### Dependencies Added

None.

### Developer Notes

- Follow-up, not implemented (review note N3): an integrity hash of `state.json` and `findings.json` checked by
  `complete-check`; the Bash guard remains best effort for these files.
- Design section 4.15 still shows the old `test_globs` example; the design file is not owned by this bolt.
- Open questions of the review that this bolt does not address: the additive-only lock does not detect a changed
  assertion value with the same count; a re-reported ACCEPTED fingerprint is dropped silently; new round-2 low and
  info findings are advisory instead of `suppressed: convergence-low`.
