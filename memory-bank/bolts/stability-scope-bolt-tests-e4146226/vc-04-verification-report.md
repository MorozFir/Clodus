---
stage: report
bolt: stability-scope-bolt-tests-e4146226
created: 2026-10-14T14:35:00Z
---

# Verification Report - stability-scope

Written from `aidlc-gate report --bolt stability-scope-bolt-tests-e4146226 --json`; the finding list is in
`review-findings.md`.

## Summary

- **Bolt**: stability-scope-bolt-tests-e4146226
- **Base commit**: 282cd5aa0034b02ac498b459ab7d471b48801089
- **Reviewed tree**: 41d96ec14cd6ce52586bc4f032f76c0ce5a3925f
- **Rounds**: 1 (extra rounds granted: 0)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 0 FIXED, 2 REFUTED, 3 ACCEPTED

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 5 | 0 | escalate, then done | decision-needed; clean after dispositions |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass; 10 of 10 planned tests `assertion` | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 0 | pass (lock epoch 2) | `verification/gates/green-0-1.json` |

- Changed-line coverage: 0.9375 (threshold 0.8)
- Stability runs: 3 over 10 bolt tests, flaky tests: none
- Mutation (advisory): not configured

## Findings by Status

### OPEN

None.

### FIXED

None.

### REFUTED

- f-d3ffd97268c7 (medium): plan ids are matched to locked ids without Go name canonicalization; refuted
  (not-required-by-spec: the contract requires exact equality of repository-relative ids).
- f-ca5aecb6c2db (low): no test for a repeated name inside one lock entry; refuted (unreachable lock shape).

### ACCEPTED

- f-079379637224 (low, deferred): the stability set is read from a test plan the implementing session can edit after
  CP-B. Follow-up: record the planned and extension ids (or a hash) of `vc-02-test-plan.md` in the lock and have green
  use the recorded set; refuse plan edits after locking except through an extension or amendment. Approved by Egor
  Morozov.
- f-48ad554ef35f (low, accepted): the malformed-block and ENOTDIR branches of the `n/a` rule have no test. Approved by
  Egor Morozov.
- f-cdeef0c395a4 (info, accepted): the property samples few partitions. Approved by Egor Morozov.

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 344 files | CP-B Egor Morozov |
| 2 | amendment | c-70f1e1e24874 (test-wrong) | `integrations/specsmd/src/gate/tests/green-unreported-edge.test.ts` | Egor Morozov |

## Residual Risks

- f-079379637224: the plan is not bound to the lock; tracked as the deferred follow-up above.

## Manual Criteria

None.

## CP-C Decision

- Approved by Egor Morozov (delegated policy, recommended option 1 "Approve").
