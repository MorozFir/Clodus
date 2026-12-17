---
id: verification-gates-review-fixes
unit: verification-gates
intent: verification-agents
type: simple-construction-bolt
status: complete
stories:
  - bash-redirect-write-operators
  - hook-root-anchoring
  - test-command-profile-argv-match
  - cd-tracking-unknown-cwd
  - shell-wrapper-options-unwrap
  - diff-prefix-and-empty-parse-gate
  - red-gate-plan-criteria-coverage
  - upgrade-state-validation
  - sync-symlink-refusal
  - ingest-idempotent-retry
  - test-support-locked-globs
  - validate-bolt-before-lock
  - upgrade-source-dir-excludes-git
  - trusted-commands-documentation
created: 2026-10-08T12:25:00.000Z
started: 2026-10-08T12:30:00.000Z
completed: "2026-10-08T12:50:14Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-08T12:42:00.000Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-10-08T12:47:00.000Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-10-08T12:50:10.000Z
    artifact: test-walkthrough.md
requires_bolts:
  - verified-bolt-type-wiring
  - verification-docs-loop
enables_bolts: []
requires_units: []
blocks: false
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 3
  testing_scope: 3
executor: sonnet
work_branch: feature/add-verefication-agents--construction--verification-gates-review-fixes--verification-agents
owned_paths:
  - docs/en/verification/configuration.md
  - docs/ru/verification/configuration.md
  - integrations/specsmd/bin/aidlc-hook
  - integrations/specsmd/src/gate/loop/commands-gates.test.ts
  - integrations/specsmd/src/gate/loop/commands-gates.ts
  - integrations/specsmd/src/gate/loop/commands-rounds.test.ts
  - integrations/specsmd/src/gate/loop/commands-rounds.ts
  - integrations/specsmd/src/gate/loop/context.test.ts
  - integrations/specsmd/src/gate/loop/context.ts
  - integrations/specsmd/src/gate/tests/changed-lines.test.ts
  - integrations/specsmd/src/gate/tests/changed-lines.ts
  - integrations/specsmd/src/gate/tests/green-diff.test.ts
  - integrations/specsmd/src/gate/tests/green.ts
  - integrations/specsmd/src/gate/tests/parse-diff-lines.test.ts
  - integrations/specsmd/src/gate/tests/parse-diff-lines.ts
  - integrations/specsmd/src/gate/tests/plan-criteria.test.ts
  - integrations/specsmd/src/gate/tests/plan-criteria.ts
  - integrations/specsmd/src/gate/tests/red.test.ts
  - integrations/specsmd/src/gate/tests/red.ts
  - integrations/specsmd/src/hook/bash-rules.test.ts
  - integrations/specsmd/src/hook/bash-rules.ts
  - integrations/specsmd/src/hook/hook-spawn.test.ts
  - integrations/specsmd/src/hook/pre-tool-use.test.ts
  - integrations/specsmd/src/hook/shell.test.ts
  - integrations/specsmd/src/hook/shell.ts
  - integrations/specsmd/src/hook/worktree.test.ts
  - integrations/specsmd/src/hook/worktree.ts
  - integrations/specsmd/src/shared/git.test.ts
  - integrations/specsmd/src/shared/git.ts
  - integrations/specsmd/src/vendor/fetch.ts
  - integrations/specsmd/src/vendor/fs-ops.test.ts
  - integrations/specsmd/src/vendor/fs-ops.ts
  - integrations/specsmd/src/vendor/materialize.test.ts
  - integrations/specsmd/src/vendor/materialize.ts
  - integrations/specsmd/src/vendor/upgrade-state.test.ts
  - integrations/specsmd/src/vendor/upgrade-state.ts
  - integrations/specsmd/src/vendor/upgrade.test.ts
  - integrations/specsmd/src/vendor/upgrade.ts
  - integrations/specsmd/test/e2e/verification-config.test.ts
  - memory-bank/verification.yaml
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: verification-gates-review-fixes

## Overview

Fixes of the confirmed findings of the final review of the intent `verification-agents` (round 1), except the finding on
the report validator (fixed by a separate bolt).

## Objective

Deliver the stories below as specified in `memory-bank/intents/verification-agents/design.md`; touch only the owned paths
listed in the frontmatter (design section 1). Every fix is test-first: the failing test of the story is written and
observed to fail for the intended reason before the fix. Executor profile: `sonnet`.

## Stories Included

- **bash-redirect-write-operators**: `>&`, `N>&<file>` and `<>` with a file target are writes (Must)
- **hook-root-anchoring**: the hook root cannot be moved by a nested repository; launcher included (Must)
- **test-command-profile-argv-match**: a profile test command is allowed to read-only roles only with the exact argument list (Must)
- **cd-tracking-unknown-cwd**: `cd` options are skipped; an unknown directory fails closed for guarded paths (Must)
- **shell-wrapper-options-unwrap**: `bash <options> -c` is unwrapped or opaque (Should)
- **diff-prefix-and-empty-parse-gate**: changed lines independent of the diff prefix configuration; an unparsable diff is a gate problem (Must)
- **red-gate-plan-criteria-coverage**: the red gate expects the criteria of `vc-01-plan.md` (Must)
- **upgrade-state-validation**: the upgrade state is validated on read and its paths are contained (Must)
- **sync-symlink-refusal**: sync refuses writes through symlinks (Should)
- **ingest-idempotent-retry**: ingest completes when the ledger already holds the round with identical reports (Should)
- **test-support-locked-globs**: test helpers and runner config are locked with the tests (Should)
- **validate-bolt-before-lock**: `--bolt` is validated before the lock is taken (Should)
- **upgrade-source-dir-excludes-git**: `upgrade --source dir` excludes `.git` (Should)
- **trusted-commands-documentation**: trust model of repository-supplied commands documented in both languages (Should)

## Bolt Type

**Type**: Simple Construction Bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/simple-construction-bolt.md`

The verified bolt type is produced by this intent and is not available to its own bolts (design 9.4).

## Stages

- [x] **1. plan**: Complete → implementation-plan.md
- [x] **2. implement**: Complete → source + implementation-walkthrough.md
- [x] **3. test**: Complete → tests + test-walkthrough.md

## Expected Outputs

- Fixed hook, gate and sync modules with the failing-first tests of every story
- `memory-bank/verification.yaml` with extended `test_globs`
- `docs/en/verification/configuration.md` and `docs/ru/verification/configuration.md` with the trust model section

## Dependencies

### Requires
- verified-bolt-type-wiring
- verification-docs-loop

### Enables
- none

## Work Branch

`feature/add-verefication-agents--construction--verification-gates-review-fixes--verification-agents` (worktree created from `feature/add-verefication-agents`, CLAUDE.md §3).

## Success Criteria

- [x] All stories implemented
- [x] All acceptance criteria and edge cases of the stories covered
- [x] Tests passing (`npm run check` where code exists)
- [x] Only owned paths changed
- [x] Code reviewed: fixes of the confirmed findings of the final review of the intent, round 1 (verifier and refuter roles run with a `sonnet` override; 25 candidates, 20 triaged, 12 confirmed findings, all fixed in `verifier-agents-calibration` and `verification-gates-review-fixes`); each fix has its failing-first test, no second review round

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
- Not changed by this bolt: `integrations/specsmd/src/gate/ledger/validate.ts` and `integrations/specsmd/src/schema/findings.schema.json`.
- Follow-up, not implemented here: an integrity hash of `state.json` and `findings.json` checked by `complete-check`
  (review note N3).
