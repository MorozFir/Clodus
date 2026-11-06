---
stage: plan
bolt: integration-suite-hardening-6d7e2dab
created: 2026-11-06T19:20:00Z
---

# Plan - integration-suite

## Objective

Close the deferred findings of `integration-suite-run-6d7e2dab` and two defects of the flow (FR-19): an error in the suite step of `aidlc-git integrate` rolls the merge back, `aidlc-git intent finish` records no pass from a dirty worktree, `integrate` (also with `--continue`) runs the suite commands of the topic branch as they were before the merge, `aidlc-gate fix-pass` accepts any confirmed high or critical finding, and run records merge without a conflict. Stories: suite-error-rolls-back, finish-refuses-dirty-pass, continue-uses-topic-suite, fix-pass-accepts-high, model-runs-merge-without-conflict.

## Criteria

### suite-error-rolls-back

- `suite-error-rolls-back#AC-1`: **Given** the suite step throws after the merge, **When** `aidlc-git integrate` runs, **Then** the topic branch returns to the pre-merge commit and the bolt worktree and branch stay
- `suite-error-rolls-back#AC-2`: **Given** a rerun after such an error, **When** `aidlc-git integrate` runs, **Then** the suite runs before the bolt branch is removed
- Edge cases: `none`

### finish-refuses-dirty-pass

- `finish-refuses-dirty-pass#AC-1`: **Given** uncommitted changes in the topic worktree, **When** `aidlc-git intent finish` needs a suite run, **Then** it refuses and names the files
- Edge cases: `none`

### continue-uses-topic-suite

- `continue-uses-topic-suite#AC-1`: **Given** a bolt that changes `suite.commands`, **When** `aidlc-git integrate --continue` runs, **Then** the commands of the topic branch before the merge are used
- Edge cases: `none` (technical note of the story: the plain `integrate` path is checked for the same behavior; planned as `continue-uses-topic-suite#AC-1` coverage of both paths)

### fix-pass-accepts-high

- `fix-pass-accepts-high#AC-1`: **Given** a confirmed high finding of any category, **When** `aidlc-gate fix-pass` runs, **Then** it is accepted
- `fix-pass-accepts-high#AC-2`: **Given** a medium finding that is not `ac-not-met`, **When** `aidlc-gate fix-pass` runs, **Then** it is refused as before
- Edge cases: `none`

### model-runs-merge-without-conflict

- `model-runs-merge-without-conflict#AC-1`: **Given** run records appended on the topic and on the bolt branch, **When** `aidlc-run finish` integrates, **Then** no conflict stops it and all records stay
- Edge cases: `none`

## Scope

Profile: `ts`

- `production_globs`: profile default `integrations/specsmd/src/**/*.ts` plus `.gitattributes` (override in `bolt.md`; the file is an owned path of the bolt and the union merge attribute is production behavior of the integration)
- `test_globs`: profile defaults
- `stub_files`: none; every change is made inside existing functions, the tests drive the CLI (`runGitCli`, `aidlc-gate fix-pass`, `aidlc-run finish`) and need no new export
- Public interfaces touched:
  - `aidlc-git integrate` and `aidlc-git integrate --continue` (`integrations/specsmd/src/git/commands/integrate.ts`): error handling of the suite step, source of `suite.commands`
  - `aidlc-git intent finish` (`integrations/specsmd/src/git/commands/finish.ts`): refusal on a dirty worktree
  - `aidlc-gate fix-pass` (`integrations/specsmd/src/gate/loop/commands-fix-pass.ts`): `fixPassRefusal` eligibility rule and message
  - `.gitattributes`: `merge=union` for `memory-bank/bolts/*/model-runs.jsonl`

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `suite-error-rolls-back#AC-1` | `integrations/specsmd/src/git/commands/integrate-suite-error.test.ts` :: suite step error after the merge | trigger: invalid `AIDLC_GATE_COMMAND_TIMEOUT_MS` in the command env makes `runSuite` throw after the merge; asserts topic HEAD equals pre-merge commit, worktree and branch exist, non-zero exit |
| `suite-error-rolls-back#AC-2` | same file :: rerun after a suite step error | second run with a valid env runs the probe command before the branch and worktree are removed (probe call precedes removal; branch removed only after) |
| `finish-refuses-dirty-pass#AC-1` | `integrations/specsmd/src/git/commands/finish-dirty.test.ts` :: refuses with uncommitted changes | exit 3, the file names are in the problem text, no result file recorded for the tip, no suite command ran |
| `continue-uses-topic-suite#AC-1` | `integrations/specsmd/src/git/commands/integrate-topic-suite.test.ts` :: continue uses topic commands; plain integrate uses topic commands | the bolt changes `memory-bank/git.yaml` `suite.commands`; the probe label of the topic command runs, the one of the bolt does not |
| `fix-pass-accepts-high#AC-1` | `integrations/specsmd/src/gate/loop/fix-pass-high.test.ts` :: accepts confirmed high of category other than security/ac-not-met | |
| `fix-pass-accepts-high#AC-2` | same file :: refuses medium not ac-not-met | |
| `model-runs-merge-without-conflict#AC-1` | `integrations/specsmd/src/run/model-runs-merge.test.ts` :: records from both branches merge | real git repository with the repository `.gitattributes`; asserts merge exit 0 and the union of lines |

## Properties

- `fix-pass-accepts-high#AC-1`: For any confirmed finding with severity `high` or `critical` and confidence >= 0.7 that is load-bearing, `fixPassRefusal` SHALL return `null` whatever its category and reporters.
- `fix-pass-accepts-high#AC-2`: For any finding with severity below `high` and category other than `ac-not-met`, `fixPassRefusal` SHALL return a refusal.

## Security Surface

- Entry points: CLI arguments `--intent`, `--bolt`, `--continue`, `--skip-suite`; `--finding` of `aidlc-gate fix-pass`; the environment of the command (`AIDLC_GATE_COMMAND_TIMEOUT_MS`).
- Trust boundaries: the bolt branch content is untrusted for the check that gates it: `suite.commands` must come from the topic commit before the merge, never from the merged tree; `.gitattributes` of the merged tree must not select the merge driver of the merge that brings it in (the union driver applies to the model run records only).
- Sinks: `git reset --hard` of the rollback, execution of suite commands without a shell, `git status` output shown in refusal text (file names are quoted through `oneLine`), the suite result file in the common git directory (a result proves a tip commit, so no result is written for a dirty worktree).

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: 1 (project default kept)
- Justification: five small stories with seven criteria on four existing modules; the risk is the trust of the suite gate (security), covered by the single review round and one fix pass; the default is enough.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `production_globs` | `integrations/specsmd/src/**/*.ts`, `.gitattributes` | `.gitattributes` is an owned path implemented in stage 3 after the tests are locked; without the glob the hook denies the write in phase `implementing` |
| `stub_files` | `[]` | no new export is needed by the tests |

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist. Constraints taken from the code: a failed suite returns the topic branch to the pre-merge commit and keeps the bolt worktree and branch (`rollbackFailedSuite`); the suite commands of `integrate` come from the configuration loaded before the merge (comment of `suiteOnMerge`); the skip of the suite stays human-only.
