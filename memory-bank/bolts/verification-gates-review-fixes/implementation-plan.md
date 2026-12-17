---
stage: plan
bolt: verification-gates-review-fixes
created: 2026-10-08T12:40:00Z
---

## Implementation Plan: verification-gates-review-fixes

### Objective

Fix the confirmed findings of the final review of the intent (round 1) in the hook, gate and sync modules, test-first,
and document the trust model of repository-supplied commands. The report validator finding is handled by another bolt and
is out of scope.

### Deliverables

| Story | Change |
|-------|--------|
| bash-redirect-write-operators | `shell.ts` emits `<>`; `bash-rules.ts` write-operator predicate covers `>&`, `N>&`, `<>` with a target that is not a descriptor |
| hook-root-anchoring | `worktree.ts` climbs from the nearest `.git` to the outermost ancestor that holds an active-bolt state, bounded by `CLAUDE_PROJECT_DIR` when `cwd` lies inside it; `bin/aidlc-hook` uses the same rule |
| test-command-profile-argv-match | `bash-rules.ts` matches the whole argument list against the profile template |
| cd-tracking-unknown-cwd | `bash-rules.ts` skips `cd` flags, marks the directory unknown for non-static targets; `checkWrites` checks relative targets against every directory of the work tree when unknown |
| shell-wrapper-options-unwrap | `shell.ts` `wrapperString` skips options with values before `-c`, else marks the command opaque |
| diff-prefix-and-empty-parse-gate | `shared/git.ts` pins the diff prefixes; `changed-lines.ts` reports files that changed without parsable lines; `green.ts` turns it into a gate problem |
| red-gate-plan-criteria-coverage | new `gate/tests/plan-criteria.ts` parses `## Criteria` of `vc-01-plan.md`; `commands-gates.ts` passes it as `expectedCriteria` |
| upgrade-state-validation | `upgrade-state.ts` validates the state shape and contains paths |
| sync-symlink-refusal | `fs-ops.ts` exports a containment check with real paths; applied in `applyChanges`, backups and restore |
| ingest-idempotent-retry | `commands-rounds.ts` accepts a ledger that already holds the round with the same roles and findings |
| test-support-locked-globs | `memory-bank/verification.yaml` test globs |
| validate-bolt-before-lock | `context.ts` checks `bolt.md` before the lock directory is created |
| upgrade-source-dir-excludes-git | `pristine.ts`/`fetch.ts` skip `.git` for `--source dir` |
| trusted-commands-documentation | section in `docs/en|ru/verification/configuration.md` |

### Dependencies

- Existing modules are changed in place; no new package dependencies.
- `integrations/specsmd/src/gate/ledger/validate.ts` and `findings.schema.json` are not touched.

### Technical Approach

- For each story, tests that encode the acceptance criteria are written first in the co-located `*.test.ts`, run and
  observed failing for the intended reason, then the fix is made. Existing tests are not weakened.
- Decision on root anchoring: design 6.1 and the existing hook tests state that `CLAUDE_PROJECT_DIR` is the session root
  and not the work tree (linked work trees). `CLAUDE_PROJECT_DIR` is therefore used only as the upper bound of the climb
  when `cwd` lies inside it; for a linked work tree outside it the climb is unbounded.
- Unknown working directory after a non-static `cd`: the candidate directories are the real directories of the work
  tree (bounded enumeration, `.git` and `node_modules` skipped); a relative target is denied when it is guarded in any
  of them.
- Follow-up recorded, not implemented: integrity hash of `state.json` and `findings.json` in `complete-check` (note N3).

### Acceptance Criteria

- [ ] Every acceptance criterion of the 14 stories has a test that failed before the fix and passes after it
- [ ] `npm run check` passes at the repository root
- [ ] Only owned paths changed
