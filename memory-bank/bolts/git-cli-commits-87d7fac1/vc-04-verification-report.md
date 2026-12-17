---
stage: report
bolt: git-cli-commits-87d7fac1
created: 2026-10-11T00:00:00Z
---

# Verification Report - git-cli

Written from the output of `aidlc-gate report --bolt git-cli-commits-87d7fac1 --json`. The detailed finding list is in
`review-findings.md`.

## Summary

- **Bolt**: git-cli-commits-87d7fac1
- **Base commit**: 6426ba263d7b9475d8bcf3165408f79700a1cc1d
- **Reviewed tree**: 4d82b8d2ccfbead972716d07f787121b62122aea (green-3-1)
- **Rounds**: 4 (extra rounds granted: 1)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 7 FIXED, 0 REFUTED, 14 ACCEPTED (1 accepted, 13 deferred)

## Rounds

| Round | Security | Functional | Edge-case | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|----------|---------|
| 1 | ok | ok | ok | 3 | fix | open-load-bearing |
| 2 | ok | ok | ok | 1 | fix | open-load-bearing |
| 3 | ok | ok | ok | 0 | done | clean |
| 4 (extra) | ok | ok | ok | 0 | done | clean |

Round 4 was granted by Egor Morozov to fix three medium findings (f-acd95368de47, f-39bbec72936b, f-3874bba9822b).

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass; 161 planned tests (144 not-implemented, 17 assertion) | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 0 | pass | `verification/gates/green-0-1.json` |
| red | 1 | 1 | 0 | pass (findings mode) | `verification/gates/red-1-1.json` |
| green | 1 | 1 | 0 | pass | `verification/gates/green-1-1.json` |
| red | 2 | 1 | 0 | pass (findings mode) | `verification/gates/red-2-1.json` |
| green | 2 | 1 | 0 | pass | `verification/gates/green-2-1.json` |
| red | 3 | 1 | 0 | pass (findings mode) | `verification/gates/red-3-1.json` |
| green | 3 | 1 | 0 | pass | `verification/gates/green-3-1.json` |

- Changed-line coverage as reported by the green gates: 0.9396 (green-0-1), 0.938 (green-1-1), 0.9379 (green-2-1),
  0.9387 (green-3-1); gate threshold per `memory-bank/verification.yaml`
- Flaky tests: none in any green run
- Mutation: advisory, not run (no tool configured)

## Findings by Status

### OPEN

None.

### FIXED

- f-1d7d009602e0 (high): `integrate --stage inception` could not run in the layout `topic start` leaves; repro in `integrate-findings.test.ts`, fixed in round 1
- f-b3b5d0e3b82b (high): stage integration of inception could not run from any tree; repro in `integrate-findings.test.ts`, fixed in round 1
- f-767af015f5c8 (medium): operations worktree removed by the topic provider; repro in `integrate-findings.test.ts`, fixed in round 1
- f-8cf8aa0f22cb (high): `status --intent` from the topic worktree refused an intent held only by stage worktrees; repro in `status-findings-sources.test.ts`, fixed in round 2
- f-acd95368de47 (medium): `integrate` removed and deleted the topic or a protected branch named as work branch; repro in `integrate-extra-findings.test.ts`, fixed in the extra round
- f-39bbec72936b (medium): MR/PR body sections bypassed the forbidden-pattern check; repro in `integrate-extra-findings.test.ts`, fixed in the extra round
- f-3874bba9822b (medium): rerun treated an uncommitted `integrated_commit` as a finished record; repro in `integrate-extra-findings.test.ts`, fixed in the extra round

### REFUTED

None.

### ACCEPTED

Approved by Egor Morozov (through the coordinator).

- f-c4d8287daee7 (medium), kind accepted: stage removal provider; resolved by round 1 fix, confirmed by later verifier rounds
- Kind deferred, follow-up "bolt git-cli-delivery-87d7fac1 or a follow-up fix bolt":
  - f-47e8296872f5 (medium): work-branch guard covers only the topic and protected branches, not other topics or other targets' work branches
  - f-002c01c38cf2 (low): failure between merge and record leaves an unrecorded merge that rerun cannot finish
  - f-59a8d1a5b5e9 (low): rerun after a half-done removal is refused as "no worktree"
  - f-78bdd1d9c8a9 (low): MR/PR text refusal is reported as a refused commit message
  - f-90f222fd3c26 (low): commit fails when a stage-path file is staged as added and then deleted; never reproduced (verdicts unverified, then confirm from code reading)
  - f-9899c9e15a01 (low): intent fallback aborts on an unreadable unrelated worktree
  - f-b9d29ae08e82 (low): no rollback when the branch is not contained after the merge
  - f-bc8547cf6577 (low): removal error after merge and record hides that the integration succeeded
  - f-c079ed54d236 (low): intent found only on an unrelated branch tip is reported as legacy
  - f-d27e74b16eb6 (low): unreadable work `bolt.md` silently drops the recorded provider
  - f-da6e99d23d11 (low): branch-tip read failures in status are dropped without a warning
  - f-dd1e650bf393 (low): `integrate` merges and removes any recorded branch that is not the topic or protected
  - f-deb8946ee8e1 (low): repro of f-8cf8aa0f22cb does not isolate the uncommitted-worktree case of `topic start`

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 224 files | CP-B Egor Morozov |
| 2 | extension | f-1d7d009602e0, f-767af015f5c8, f-b3b5d0e3b82b | `integrate-findings.test.ts` | gate |
| 3 | amendment | conflict c-3028e568b9a8 (test-wrong) | `integrate-findings.test.ts` | Egor Morozov |
| 4 | extension | f-8cf8aa0f22cb | `status-findings-sources.test.ts` | gate |
| 5 | extension | f-3874bba9822b, f-39bbec72936b, f-acd95368de47 | `integrate-extra-findings.test.ts` | gate |

Conflict c-3028e568b9a8: two repro tests read the `--json` payload at the top level, while the envelope nests it under
`result`. Resolved `test-wrong` as a procedural conflict by the orchestrator with `--approved-by "Egor Morozov"`; only the
payload lookup changed.

## Residual Risks

- Deferred f-47e8296872f5 (medium) and f-dd1e650bf393 (low): a recorded `git.branch` or `<stage>_branch` that names another
  intent's topic, a release or hotfix branch or another target's work branch is still accepted by `integrate`; it needs a
  value written into the work worktree's own `bolt.md` or `requirements.md`.
- Deferred integrate recovery items (f-002c01c38cf2, f-59a8d1a5b5e9, f-b9d29ae08e82, f-bc8547cf6577): an interrupted run may
  need manual cleanup; the topic is never left half-merged by a failed record.
- The removal through the real Orca runtime is covered only by `FakeOrca`; a smoke run against the real runtime is not part
  of this bolt.
- In `bolt_integration: pr` mode nothing records `integrated_commit`, so status does not report such a bolt as `integrated`.
- Source files of this bolt (`bolt.md`, `requirements.md`) are read in the stage worktrees; `assertRecordCommitted` compares
  whole files, so unrelated uncommitted edits in the topic worktree can cause a misleading refusal on a rerun.

## Manual Criteria

None.

## CP-C Options

1 - **Approve**: recorded by Egor Morozov through the coordinator, followed by `aidlc-gate checkpoint --name report`,
    `aidlc-gate complete-check` and `bolt-complete.cjs`.
