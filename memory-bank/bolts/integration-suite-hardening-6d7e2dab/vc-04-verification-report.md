---
stage: report
bolt: integration-suite-hardening-6d7e2dab
created: 2026-11-06T21:10:00Z
---

# Verification Report - integration-suite

Values are quoted from `aidlc-gate report --bolt integration-suite-hardening-6d7e2dab --json`; the detailed finding list is in `review-findings.md`.

## Summary

- **Bolt**: integration-suite-hardening-6d7e2dab
- **Base commit**: fb66d35d88e31a6950ff8eed3d61c00561c80e78
- **Reviewed tree**: 7f093019b58efd15ba3fd44b92138ebe4d4aa3b4
- **Review round**: 1 (fix passes used: 0 of 1)
- **Recommendation records**: CP-A (2026-11-06T19:00:09Z) and CP-B (2026-11-06T19:13:37Z), rule `single-review.recommendation`, reason `review after bolt end`, decided by the coordinator
- **Last decision**: done (single-round)
- **Findings**: 9 OPEN, 0 FIXED, 0 REFUTED, 0 ACCEPTED

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 9 | 3 | done | single-round |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass; all ten planned tests failed on assertions | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 3 | fail; changed branch coverage 14/23 = 0.6087 (threshold 0.75) | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 3 | fail; unrelated property test `discover.test.ts` (discover command > any candidate id is rejected exactly when it fails the id pattern) | `verification/gates/green-0-2.json` |
| green | 0 | 3 | 0 | pass | `verification/gates/green-0-3.json` |

- Changed-line coverage: 0.9538 (threshold 0.8); changed-branch coverage: 14/16 = 0.875 (threshold 0.75), as reported by the coordinator for attempt 3
- Stability runs: per configuration; flaky tests: none reported for attempt 3
- Mutation (advisory): not run

## Findings by Status

### OPEN

Load-bearing:

- `f-8c94ceb2df07` (high, edge-case) and `f-f16c2ae61f49` (high, functional), same defect: `suiteCommandsAt` (`topic-suite.ts:38-50`) validates the topic `git.yaml` against a temporary directory, so a valid absolute `worktree_root` makes `aidlc-git integrate` exit 7. Fixtures share `/tmp` with the temporary directory and hide it.
- `f-aaf531fd610b` (low, edge-case, standards violation): file-system errors in `suiteCommandsAt` carry no context and `rm` in `finally` can replace the primary outcome.

Other:

- `f-50d09a4f5bf5` (low, needs decision): the 0.7 confidence bar of `fix-pass` stays; the story text does not state it.
- `f-6e724cee72c1` (low, security): the clean-worktree check of `intent finish` does not see ignored, skip-worktree or assume-unchanged content.
- `f-4efb410a1edf` (low): run record merge test lacks the add/add shape.
- `f-b86911ba92df` (low): dirty-worktree test lacks a staged-only case.

### FIXED

None.

### REFUTED

None; all seven verdicts of the triage were `confirmed`.

### ACCEPTED

None yet.

### Pre-existing

- `f-024b4af89810` (medium, needs decision, advisory): a rerun after a killed or unrestored suite step integrates without a suite result (`integrate.ts:869`, `run/integration.ts:313-319`).
- `f-840d38a116ef` (low, needs decision, advisory): the default suite commands resolve through `Makefile` and `package.json` of the merged tree.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 659 files | CP-B recommendation |

## Residual Risks

- Until `f-8c94ceb2df07`/`f-f16c2ae61f49` are fixed, a project with an absolute `worktree_root` cannot integrate any bolt; nothing is merged in that case.
- `f-024b4af89810` and `f-840d38a116ef` predate the change: the suite gate can be passed by a killed step or by scripts of the merged tree.
- `docs/*/verification/loop.md` describes the former fix-pass rule; the update belongs to `guards-docs-sync`.
- The union merge rule applies to the paths `memory-bank/bolts/*/model-runs.jsonl` once `.gitattributes` is on the topic branch; the integration of this bolt itself may still conflict on its own record file.

## Manual Criteria

None.

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt integration-suite-hardening-6d7e2dab --name report --approved-by <human>`, then run `aidlc-gate complete-check` and `bolt-complete.cjs`
2 - **Fix pass**: `aidlc-gate fix-pass --bolt integration-suite-hardening-6d7e2dab --finding f-8c94ceb2df07,f-f16c2ae61f49,f-aaf531fd610b --approved-by <human>`
3 - **Accept**: `aidlc-gate finding accept ... --kind accepted --rationale <text> --approved-by <human>`
4 - **Defer**: `aidlc-gate finding accept ... --kind deferred --follow-up <text> --rationale <text> --approved-by <human>`
