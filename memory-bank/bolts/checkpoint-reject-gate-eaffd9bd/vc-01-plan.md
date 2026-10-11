---
stage: plan
bolt: checkpoint-reject-gate-eaffd9bd
created: 2026-10-09T12:50:40Z
---

# Plan - checkpoint-reject

## Objective

Add `aidlc-gate checkpoint --reject --reason <text> --approved-by <human>` for the checkpoints `plan`, `tests` and
`report`. At CP-B (`tests`, phase `locking`) the reject returns the bolt to `test-authoring` with the unapproved lock
archived; at CP-A and CP-C it only records the rejection. Stories: reject-tests-checkpoint,
reject-plan-and-report-checkpoints, record-checkpoint-rejection, guard-checkpoint-reject.

## Criteria

Copied verbatim from the story files.

### reject-tests-checkpoint

- `reject-tests-checkpoint#AC-1`: **Given** phase `locking`, lock epoch 1 and no `tests` checkpoint, **When** `checkpoint --bolt <id> --name tests --reject --reason <text> --approved-by <human>` runs, **Then** exit 0, phase `test-authoring`, `verification/test-lock.json` moved to `verification/gates/test-lock-rejected-<round>-<n>.json`, lock epoch 0, `lock_pending` false
- `reject-tests-checkpoint#AC-2`: **Given** a reject followed by changed tests, **When** `red` and `lock` run, **Then** both pass and the new lock is epoch 1 with the hashes of the changed tests
- `reject-tests-checkpoint#AC-3`: **Given** one red attempt before the reject and `max_red_attempts: 3`, **When** red runs after the reject, **Then** the attempt number is 2 (the counter is not reset)
- `reject-tests-checkpoint#AC-4`: **Given** phase other than `locking`, or the `tests` checkpoint already recorded, **When** the reject runs, **Then** exit 2 naming the required phase; state and lock unchanged
- `reject-tests-checkpoint#AC-5`: **Given** `--reason` or `--approved-by` missing or blank, **When** it runs, **Then** exit 2; nothing changed
- `reject-tests-checkpoint#AC-6`: **Given** a full sequence reject -> red -> lock -> checkpoint tests -> green, **When** it runs on a fixture bolt, **Then** green passes without tamper (exit 0)
- Edge cases: `none`

### reject-plan-and-report-checkpoints

- `reject-plan-and-report-checkpoints#AC-1`: **Given** phase `planning` and no `plan` checkpoint, **When** `checkpoint --name plan --reject --reason r --approved-by h` runs, **Then** exit 0, phase `planning`, `plan` checkpoint not recorded
- `reject-plan-and-report-checkpoints#AC-2`: **Given** phase `reporting` and no `report` checkpoint, **When** `--name report --reject` runs, **Then** exit 0, phase `reporting`, `report` checkpoint not recorded
- `reject-plan-and-report-checkpoints#AC-3`: **Given** a rejected `plan`, **When** `checkpoint --name plan --approved-by h` runs, **Then** exit 0 and the checkpoint is recorded
- `reject-plan-and-report-checkpoints#AC-4`: **Given** a wrong phase for the named checkpoint, **When** the reject runs, **Then** exit 2; nothing changed
- Edge cases: `none`

### record-checkpoint-rejection

- `record-checkpoint-rejection#AC-1`: **Given** any successful reject, **When** `verification/state.json` is read, **Then** the history has an entry `checkpoint-rejected` with checkpoint name, approver, reason and time, and the state validates against `loop-state.schema.json`
- `record-checkpoint-rejection#AC-2`: **Given** a CP-B reject, **When** `aidlc-gate status --json` runs, **Then** `next` is `aidlc-gate red --bolt <id>`
- `record-checkpoint-rejection#AC-3`: **Given** a state file written before this change (no rejections), **When** it is loaded, **Then** it is valid
- `record-checkpoint-rejection#AC-4`: **Given** a bolt with rejections in its history, **When** `report` and `complete-check` run, **Then** they behave as without rejections
- Edge cases: `none`

### guard-checkpoint-reject

- `guard-checkpoint-reject#AC-1`: **Given** a role run (subagent), **When** it runs `aidlc-gate checkpoint --bolt b --name tests --reject --reason r --approved-by h`, **Then** the Bash guard denies it with the human-only message
- `guard-checkpoint-reject#AC-2`: **Given** the main session, **When** it runs the same command, **Then** allowed
- Edge cases: `none`

## Scope

Profile: `ts`

- `production_globs`: profile default `integrations/specsmd/src/**/*.ts`; also changed outside the globs if needed:
  `integrations/specsmd/src/schema/loop-state.schema.json` (expected unchanged, see interpretation 2).
- `test_globs`: profile defaults.
- `stub_files`: none. The behavior is reached through the existing `aidlc-gate checkpoint` command; before the change
  `--reject` is an unknown option, so the planned tests fail on assertions about exit codes, phases, files and messages.
- Public interfaces touched: `aidlc-gate checkpoint` options `--reject` (boolean) and `--reason` (string, required with
  `--reject`); phase transition `locking -> test-authoring` owned by `checkpoint`; `nextCommand` for `test-authoring`
  after a reject; files `verification/gates/test-lock-rejected-<round>-<n>.json`; history event `checkpoint-rejected`.

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `reject-tests-checkpoint#AC-1` | `integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts` :: `reject-tests-checkpoint AC-1` | |
| `reject-tests-checkpoint#AC-2` | `integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts` :: `reject-tests-checkpoint AC-2` | |
| `reject-tests-checkpoint#AC-3` | `integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts` :: `reject-tests-checkpoint AC-3` | |
| `reject-tests-checkpoint#AC-4` | `integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts` :: `reject-tests-checkpoint AC-4` | |
| `reject-tests-checkpoint#AC-5` | `integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts` :: `reject-tests-checkpoint AC-5` | |
| `reject-tests-checkpoint#AC-6` | `integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts` :: `reject-tests-checkpoint AC-6` | |
| `reject-plan-and-report-checkpoints#AC-1` | `integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts` :: `reject-plan-and-report-checkpoints AC-1` | |
| `reject-plan-and-report-checkpoints#AC-2` | `integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts` :: `reject-plan-and-report-checkpoints AC-2` | |
| `reject-plan-and-report-checkpoints#AC-3` | `integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts` :: `reject-plan-and-report-checkpoints AC-3` | |
| `reject-plan-and-report-checkpoints#AC-4` | `integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts` :: `reject-plan-and-report-checkpoints AC-4` | |
| `record-checkpoint-rejection#AC-1` | `integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts` :: `record-checkpoint-rejection AC-1` | |
| `record-checkpoint-rejection#AC-2` | `integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts` :: `record-checkpoint-rejection AC-2` | |
| `record-checkpoint-rejection#AC-3` | manual | Non-regression: already true before the change, so a planned test cannot fail at red. Covered by an unplanned regression test in the same file (loads a state fixture without rejections) and by the existing state tests; checked at CP-C. |
| `record-checkpoint-rejection#AC-4` | `integrations/specsmd/src/gate/loop/commands-checkpoint-reject.test.ts` :: `record-checkpoint-rejection AC-4` | |
| `guard-checkpoint-reject#AC-1` | manual | Already enforced: the Bash guard treats every `aidlc-gate checkpoint` call as human-only (`src/hook/bash-rules.ts`), so a planned test cannot fail at red. Covered by an unplanned regression test with the `--reject` form in `integrations/specsmd/src/hook/checkpoint-reject-guard.test.ts`; checked at CP-C. |
| `guard-checkpoint-reject#AC-2` | manual | Already allowed in the main session; same regression test as AC-1; checked at CP-C. |

Tests run the gate CLI in process against a fixture bolt in a temporary repository (as `loop-e2e.test.ts` and
`commands-lifecycle.test.ts` do). Assertions check messages and file state, not only exit codes, because before the
change `--reject` already exits 2 as an unknown option.

## Properties

none

## Security Surface

- Entry points: `--reason`, `--approved-by`, `--name`, `--bolt` of `aidlc-gate checkpoint`.
- Trust boundaries: the reason and approver are free text stored in `state.json` history (`detail`); the bolt id is
  validated by the existing context code before any path use.
- Sinks: rename of `verification/test-lock.json` into `verification/gates/` under the gate lock; JSON state write.
- Human-only: the Bash guard already denies `aidlc-gate checkpoint` in role runs (`guard-checkpoint-reject`).

## Loop Overrides

none

## Interpretations Recorded for CP-A

1. `--reason` is required together with `--reject` and is rejected without it; `--reject` with `--reason` blank exits 2.
2. The history entry uses the existing schema: `event: "checkpoint-rejected"`, `from`/`to` phases (equal for CP-A and
   CP-C), `detail: "<name> rejected by <approver>: <reason>"`. No schema change.
3. `<n>` in `test-lock-rejected-<round>-<n>.json` is the 1-based number of CP-B rejections in the round.
4. Rejecting CP-B keeps the red attempt counter of the round; after the reject `lock_epoch` is 0 and `lock_pending`
   false, so the next successful `red` sets `lock_pending` and `lock` writes epoch 1.
5. Three criteria are `manual` (non-regression; already true before the change); unplanned regression tests cover them.

## Prior Decisions

none (`memory-bank/standards/decision-index.md` does not exist)
