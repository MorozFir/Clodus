---
stage: report
bolt: bolt-execution-effort-93c27685
created: 2026-11-03T00:00:00Z
---

# Verification Report - bolt-execution

## Summary

- **Bolt**: bolt-execution-effort-93c27685
- **Base commit**: d2e6da9df40c2a664d6c4f33ab5b587350cbd245
- **Reviewed tree**: 072a9085e61c6d9152450363b1730328a14c85cc
- **Review round**: 1 (fix passes used: 0 of 1)
- **Recommendation records**: CP-A (plan, 2026-11-02T14:21:06Z), CP-B (tests, 2026-11-02T15:04:51Z), procedural conflict c-867d2e860a4c resolved `test-wrong` (2026-11-02T20:59:10Z); all `approved_by: recommendation`, reason `review after bolt end`
- **Last decision**: done (single-round)
- **Findings**: 3 OPEN, 0 FIXED, 0 REFUTED, 0 ACCEPTED

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 3 | 0 | done | single-round |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 3 | fail; three planned tests passed on the old code | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 0 | pass | `verification/gates/red-0-2.json` |
| green | 0 | 1 | 0 | pass (lock epoch 2) | `verification/gates/green-0-1.json` |

- Changed-line coverage: 1 (threshold 0.8); changed-branch coverage: not reported by the gate
- Stability runs: per green report, flaky tests: none reported
- Mutation (advisory): not run

## Findings by Status

### OPEN

- `f-963469f52b46` (medium, edge-case, `effort-per-model#AC-1`): effort chosen from the model list may have no client mapping, `client_effort` is null. Confirmed by the refuter (independent lens); not load-bearing.
- `f-87419efd562e` (low, functional, `effort-per-model#AC-2`, needs decision): the doctor table flags cell shows effort notes for every row, not only error rows. Deviation recorded in `vc-03-implementation-notes.md`.
- `f-3adeb7cca9f9` (low, functional, `effort-per-model#AC-2`): doctor error row of a discovered, failed stage is not tested for the replacement note. Confirmed by the refuter; the code carries the note on that path.

### FIXED

None

### REFUTED

None

### ACCEPTED

None

### Pre-existing

None

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | tests of the bolt | CP-B recommendation |
| 2 | amendment | c-867d2e860a4c | `integrations/specsmd/src/models/catalog/coverage.test.ts` | recommendation (coordinator) |

## Residual Risks

- f-963469f52b46: a model effort list may name an effort that the client map lacks; `client_effort` is then null. Tracked as the open finding above.
- Findings of the settlement rule (`requirements.md`, FR-7): f-b593735701bd fixed (per-model effort lists honoured), f-b618f51a0048 fixed (doctor fallback rows carry the replacement note), f-d26d01b64b6f already closed (`ORPHAN_EXEMPT_KEYS` empty since e88a069f; stale exemptions are now reported by `checkCoverage`).
- Not run by the worker: `npm run format:check` (refused by the worker profile); run in the coordinator environment.

## Manual Criteria

none

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt bolt-execution-effort-93c27685 --name report --approved-by <human>`, then run
    `aidlc-gate complete-check --bolt bolt-execution-effort-93c27685` and
    `node .specsmd/aidlc/scripts/bolt-complete.cjs bolt-execution-effort-93c27685`
2 - **Fix pass**: not applicable; no confirmed `high`/`critical` security finding and no load-bearing `ac-not-met` finding
3 - **Accept**: `aidlc-gate finding accept --bolt bolt-execution-effort-93c27685 --finding <f-id> --kind accepted --rationale <text> --approved-by <human>`
4 - **Defer**: `aidlc-gate finding accept --bolt bolt-execution-effort-93c27685 --finding <f-id> --kind deferred --follow-up <text> --rationale <text> --approved-by <human>`
