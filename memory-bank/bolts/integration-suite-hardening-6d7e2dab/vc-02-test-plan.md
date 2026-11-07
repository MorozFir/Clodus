---
stage: test
bolt: integration-suite-hardening-6d7e2dab
created: 2026-11-06T20:30:00Z
---

# Test Plan - integration-suite

## Summary

Five new test files with ten tests, two of them property tests. Every criterion of `vc-01-plan.md` is automated; no
criterion is manual. No stubs: `stub_files` is empty, and every test drives existing commands (`aidlc-git integrate`,
`aidlc-git integrate --continue`, `aidlc-git intent finish`, `aidlc-gate fix-pass`) or the existing export
`fixPassRefusal`. The git tests use temporary repositories with real git and node probe commands as the suite. The
`fix-pass` tests use the temporary gate project of `gate/loop/test-helpers.ts`. All ten tests fail on the current code
with an assertion failure.

Two test files are not at the paths planned in `vc-01-plan.md`. The bolt permission profile allows writes only under
the bolt `owned_paths`, so each was moved to the nearest owned path. The file names are the only change. The tests and
their triggers are as planned:

- planned `integrations/specsmd/src/gate/loop/fix-pass-high.test.ts` -> `integrations/specsmd/src/gate/loop/commands-fix-pass-high.test.ts`
  (owned glob `gate/loop/commands-fix-pass*.ts`);
- planned `integrations/specsmd/src/run/model-runs-merge.test.ts` -> `integrations/specsmd/src/git/commands/integrate-model-runs-merge.test.ts`
  (owned glob `git/commands/integrate*.ts`; `src/run/**` is not owned). The test drives `aidlc-git integrate`, the step
  that `aidlc-run finish` runs (`integrateRun` in `run/integration.ts`) and that stopped with exit 6 on the run
  records.

## Tests

- `integrations/specsmd/src/git/commands/integrate-suite-error.test.ts` - an invalid `AIDLC_GATE_COMMAND_TIMEOUT_MS`
  in the command env makes the suite step throw after the merge. The topic branch must be back on the pre-merge commit
  with a clean worktree, the bolt worktree and branch must stay at the bolt tip, the exit code must be non-zero and no
  suite command may have run (`suite-error-rolls-back#AC-1`). A rerun with a valid env must run the suite once, on the
  merge commit with parents `[pre-merge, bolt tip]`, while the bolt branch and its worktree still exist (recorded by a
  witness probe). Only after that are the branch and worktree removed (`suite-error-rolls-back#AC-2`).
- `integrations/specsmd/src/git/commands/finish-dirty.test.ts` - a complete intent whose topic worktree has a modified
  tracked file and an untracked file. `intent finish` with no recorded result must exit 3, name both files, run no
  suite command, record no result file for the tip, write no MR/PR file and leave HEAD unchanged
  (`finish-refuses-dirty-pass#AC-1`).
- `integrations/specsmd/src/git/commands/integrate-topic-suite.test.ts` - the bolt commits a `memory-bank/git.yaml`
  whose `suite.commands` replace the topic probe `topic` with the probe `bolt`. Both paths are covered: `--continue`
  on a hand-started `git merge --no-ff --no-commit` in the topic worktree (the staged tree holds the bolt suite), and
  plain `integrate` run from the main work tree, whose checked-out branch configures a third probe `checkout`. In both
  only `topic` may run, on the merge commit, and the integration must complete (`continue-uses-topic-suite#AC-1`).
- `integrations/specsmd/src/gate/loop/commands-fix-pass-high.test.ts`:
  - `fix-pass-accepts-high#AC-1`: after one confirmed review round, `fix-pass` must accept a confirmed `high`
    `logic-error` from the functional role and a confirmed `critical` `robustness` from the edge-case role, and move
    to `extending-tests` with both selected.
  - `fix-pass-accepts-high#AC-2`: confirmed `medium` findings must be refused with exit 2, each refusal naming the
    finding and the gate files unchanged. The findings are a load-bearing `standards-violation` with a rule, a
    `robustness` and a `path-traversal` from the security role.
  - Both have property tests on `fixPassRefusal`.
- `integrations/specsmd/src/git/commands/integrate-model-runs-merge.test.ts` - a fixture repository whose base commit
  carries the real `.gitattributes` of this repository and a `model-runs.jsonl` with one record. The topic and bolt
  branches each append a different record. `aidlc-git integrate` must exit 0 with a merge of `[topic tip, bolt tip]`,
  and the merged file must keep the base record first and contain exactly the three records
  (`model-runs-merge-without-conflict#AC-1`).

The `fix-pass-accepts-high#AC-2` behavior (a refusal) is unchanged by the story. Its tests fail now for one reason
only: the refusal text still states the former rule ("... or a confirmed high/critical security finding"). That text
is wrong once any confirmed high or critical finding is eligible. The tests assert that the refusal no longer contains
`high/critical security finding`. Everything else in them already holds.

## Stubs

None (`stub_files: []`).

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`: the vitest full name joins the
describe and test titles with ` > `; Go uses `TestName/subtest`. Every criterion from `vc-01-plan.md` appears under
`criteria` with either `tests` or a `manual` reason. `criteria` stays a flat map keyed by criterion reference however
many criteria the bolt has; it is not split or paginated. Write `properties: []` when there are no property tests and
`extensions: {}` until the verify loop adds entries.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "suite-error-rolls-back#AC-1": { tests: ["integrations/specsmd/src/git/commands/integrate-suite-error.test.ts::integrate with an error in the suite step > suite-error-rolls-back#AC-1 suite step error after the merge returns the topic branch to the pre-merge commit and keeps the bolt worktree and branch"] }
  "suite-error-rolls-back#AC-2": { tests: ["integrations/specsmd/src/git/commands/integrate-suite-error.test.ts::integrate with an error in the suite step > suite-error-rolls-back#AC-2 rerun after a suite step error runs the suite before the bolt branch and worktree are removed"] }
  "finish-refuses-dirty-pass#AC-1": { tests: ["integrations/specsmd/src/git/commands/finish-dirty.test.ts::intent finish with uncommitted changes in the topic worktree > finish-refuses-dirty-pass#AC-1 refuses with uncommitted changes, names the files, runs no suite command and records no result for the tip"] }
  "continue-uses-topic-suite#AC-1": { tests: ["integrations/specsmd/src/git/commands/integrate-topic-suite.test.ts::integrate takes the suite commands of the topic branch before the merge > continue-uses-topic-suite#AC-1 continue uses topic commands when the bolt changes suite.commands", "integrations/specsmd/src/git/commands/integrate-topic-suite.test.ts::integrate takes the suite commands of the topic branch before the merge > continue-uses-topic-suite#AC-1 plain integrate uses topic commands when the bolt changes suite.commands"] }
  "fix-pass-accepts-high#AC-1": { tests: ["integrations/specsmd/src/gate/loop/commands-fix-pass-high.test.ts::fix-pass eligibility of confirmed high findings > fix-pass-accepts-high#AC-1 accepts confirmed high and critical findings of categories other than security and ac-not-met", "integrations/specsmd/src/gate/loop/commands-fix-pass-high.test.ts::fixPassRefusal properties > fix-pass-accepts-high#AC-1 property: a confirmed load-bearing high or critical finding is accepted whatever its category and reporters"] }
  "fix-pass-accepts-high#AC-2": { tests: ["integrations/specsmd/src/gate/loop/commands-fix-pass-high.test.ts::fix-pass eligibility of confirmed high findings > fix-pass-accepts-high#AC-2 refuses medium findings that are not ac-not-met and names each refused finding", "integrations/specsmd/src/gate/loop/commands-fix-pass-high.test.ts::fixPassRefusal properties > fix-pass-accepts-high#AC-2 property: a finding below high that is not ac-not-met is refused naming the finding"] }
  "model-runs-merge-without-conflict#AC-1": { tests: ["integrations/specsmd/src/git/commands/integrate-model-runs-merge.test.ts::run records under the repository .gitattributes > model-runs-merge-without-conflict#AC-1 records from both branches merge without a conflict and all records stay"] }
properties:
  - { ref: "fix-pass-accepts-high#AC-1", test: "integrations/specsmd/src/gate/loop/commands-fix-pass-high.test.ts::fixPassRefusal properties > fix-pass-accepts-high#AC-1 property: a confirmed load-bearing high or critical finding is accepted whatever its category and reporters" }
  - { ref: "fix-pass-accepts-high#AC-2", test: "integrations/specsmd/src/gate/loop/commands-fix-pass-high.test.ts::fixPassRefusal properties > fix-pass-accepts-high#AC-2 property: a finding below high that is not ac-not-met is refused naming the finding" }
extensions:
  "f-8c94ceb2df07": { tests: ["integrations/specsmd/src/git/suite/topic-suite.test.ts::topic suite validation root > accepts an absolute worktree root beside the repository outside temporary extraction", "integrations/specsmd/src/git/suite/topic-suite.test.ts::topic suite validation root > rejects an absolute worktree root outside the repository parent even inside the temporary parent"], epoch: 2 }
  "f-f16c2ae61f49": { tests: ["integrations/specsmd/src/git/suite/topic-suite.test.ts::topic suite validation root > accepts an absolute worktree root beside the repository outside temporary extraction", "integrations/specsmd/src/git/suite/topic-suite.test.ts::topic suite validation root > rejects an absolute worktree root outside the repository parent even inside the temporary parent"], epoch: 2 }
```

## Properties

- `fix-pass-accepts-high#AC-1`: for any open, confirmed, introduced, non-advisory finding of severity `high` or
  `critical` with confidence >= 0.7, `fixPassRefusal` returns `null` whatever its category and reporters -
  `integrations/specsmd/src/gate/loop/commands-fix-pass-high.test.ts::fixPassRefusal properties > fix-pass-accepts-high#AC-1 property: a confirmed load-bearing high or critical finding is accepted whatever its category and reporters`;
  generator: category from `ac-not-met`, `command-injection`, `path-traversal`, `standards-violation`, `robustness`,
  `logic-error`, `edge-case`, `performance`; severity `high`/`critical`; confidence in [0.7, 1]; any non-empty subset
  of the reporters `security`, `functional`, `edge-case`, `gate`; with or without repro tests; 200 runs.
- `fix-pass-accepts-high#AC-2`: for any finding of severity below `high` and category other than `ac-not-met`,
  `fixPassRefusal` returns a refusal. The refusal names the finding and does not describe the former security-only
  rule -
  `integrations/specsmd/src/gate/loop/commands-fix-pass-high.test.ts::fixPassRefusal properties > fix-pass-accepts-high#AC-2 property: a finding below high that is not ac-not-met is refused naming the finding`;
  generator: the same categories without `ac-not-met`; severity `medium`/`low`/`info`; confidence in [0, 1]; any
  non-empty reporter subset; with or without repro tests; status `OPEN` or `FIXED`; 200 runs.

## Manual Criteria

None.

## Extensions

Fix pass 1 reproduces the shared validation-root defect of `f-8c94ceb2df07` and `f-f16c2ae61f49`.
The new `topic-suite.test.ts` uses a virtual repository beside, rather than beneath, the temporary directory.
Its absolute `worktree_root` is valid for the repository and invalid for temporary extraction; the inverse test
rejects a root under the temporary directory that is outside the real repository parent. Both tests exercise
the public loader with committed YAML returned by the GitRun boundary, without sharing the fixture root with `/tmp`.

- `f-8c94ceb2df07` (epoch 2): validation uses the repository parent - `integrations/specsmd/src/git/suite/topic-suite.test.ts::topic suite validation root > accepts an absolute worktree root beside the repository outside temporary extraction`; `integrations/specsmd/src/git/suite/topic-suite.test.ts::topic suite validation root > rejects an absolute worktree root outside the repository parent even inside the temporary parent`.
- `f-f16c2ae61f49` (epoch 2): the same shared loader regression - `integrations/specsmd/src/git/suite/topic-suite.test.ts::topic suite validation root > accepts an absolute worktree root beside the repository outside temporary extraction`; `integrations/specsmd/src/git/suite/topic-suite.test.ts::topic suite validation root > rejects an absolute worktree root outside the repository parent even inside the temporary parent`.

Six additional passing contract tests preserve default commands when the file is absent, malformed YAML rejection,
suite argument validation, unknown-key rejection, Git branch-name validation, and commit context in blob-read errors.
The final selected test file contains eight tests: the two mapped repros fail on assertions against unchanged
production, while the six preserved-contract cases pass. No properties, manual criteria or stubs were added.
Filesystem fault evidence for the unselected mandatory follow-up is recorded in `f-aaf531fd610b-evidence.md`.
