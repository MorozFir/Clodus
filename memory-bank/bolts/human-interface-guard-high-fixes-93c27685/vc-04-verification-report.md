---
stage: report
bolt: human-interface-guard-high-fixes-93c27685
created: 2026-11-03T16:45:00Z
---

# Verification Report - human-interface

## Summary

- **Bolt**: human-interface-guard-high-fixes-93c27685
- **Base commit**: 185a2bc2ef442d815e18e4fd5c8f71445e672f1a
- **Reviewed tree**: 7939ddadfa36c77e26d15a0dcacde39c232feaba
- **Review round**: 1 (fix passes used: 0 of 1)
- **Recommendation records**: CP-A (plan) and CP-B (tests), recorded by the coordinator with rule `single-review.recommendation`, reason `review after bolt end`; no gate resume, no conflict
- **Last decision**: done (single-round)
- **Findings**: 5 OPEN, 0 FIXED, 0 REFUTED, 0 ACCEPTED

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 5 | 0 | done | single-round |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass (planned tests failed with assertion class) | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 0 | pass | `verification/gates/green-0-1.json` |

- Changed-line coverage: 0.9865
- Failing tests at green: none
- Closure of the two target findings: f-b2cca47e5002 (sed label ended at `}`) and f-4964e6c868b2 (`resolveCoordinatorRoot` fallback to the bolt worktree) are closed by the locked tests of epoch 1 (5 tests, all failed before the change); see `vc-03-implementation-notes.md`.

## Findings by Status

### OPEN

- f-0ebf1edd39f9 (high, edge-case, origin introduced, tally `predates`): a sed label ended by CR, VT or FF hides a `w`/`e` command; neither label reading stops at these characters. Open: gap exists at `base_commit` in `labelEnd`; not a regression of the `}` case.
- f-45c73cae0411 (medium, advisory): a relative `git.topic_worktree` that resolves inside the bolt worktree is returned as coordinator root. Open: predates the change, needs a hand-edited requirements value.
- f-72362571037b (low, confirmed): AC-1 tests use empty labels only; named labels before `}` and a blank before the label are untested.
- f-9ce8d7674a96 (low, confirmed, needs decision): AC-3 wording does not say whether a trusted topic without a named existing topic worktree is refused (implemented) or resolved through `git worktree list`.
- f-e85a0b50b3c9 (high, security, advisory): same CR/VT/FF label gap as f-0ebf1edd39f9, reported by the security role; confidence 0.65, depends on GNU `read_label` behaviour not checked in this environment.

### FIXED

None.

### REFUTED

None.

### ACCEPTED

None.

### Pre-existing

- f-0ebf1edd39f9 (tally `predates`), f-e85a0b50b3c9, f-45c73cae0411.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 640 files | CP-B recommendation |

## Residual Risks

- A raw CR, VT or FF after a sed label may still hide a write or run command from the worker read rule (f-0ebf1edd39f9, f-e85a0b50b3c9); the same class existed before the bolt.
- Relative `git.topic_worktree` values (f-45c73cae0411) may return a path inside the bolt worktree.
- Shell quoting `$'...'` is not decoded by the guard (reported as an open question by the edge-case role, outside the diff).

## Manual Criteria

None.

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt human-interface-guard-high-fixes-93c27685 --name report --approved-by <human>`, then run `aidlc-gate complete-check --bolt human-interface-guard-high-fixes-93c27685` and `node .specsmd/aidlc/scripts/bolt-complete.cjs human-interface-guard-high-fixes-93c27685`
2 - **Fix pass**: `aidlc-gate fix-pass --bolt human-interface-guard-high-fixes-93c27685 --finding <f-id>[,<f-id>...] --approved-by <human>`
3 - **Accept**: `aidlc-gate finding accept --bolt human-interface-guard-high-fixes-93c27685 --finding <f-id> --kind accepted --rationale <text> --approved-by <human>`
4 - **Defer**: `aidlc-gate finding accept --bolt human-interface-guard-high-fixes-93c27685 --finding <f-id> --kind deferred --follow-up <text> --rationale <text> --approved-by <human>`
