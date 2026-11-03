---
stage: report
bolt: human-interface-question-path-93c27685
created: 2026-11-03T05:00:00Z
---

# Verification Report - human-interface

## Summary

- **Bolt**: human-interface-question-path-93c27685
- **Base commit**: 1317ce0b3b550a8549744cc96ee188a52f3956b9
- **Reviewed tree**: a9e820ce076213e49399ad9fdeb0f7c279998443
- **Review round**: 1 (fix passes used: 0 of 1)
- **Recommendation records**: CP-A (2026-11-03T02:14:11Z) and CP-B (2026-11-03T02:43:14Z), rule `single-review.recommendation`, reason `review after bolt end`; no gate resume, no conflict
- **Last decision**: done (single-round)
- **Findings**: 8 OPEN, 0 FIXED, 0 REFUTED, 0 ACCEPTED

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 8 | 0 | done | single-round |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 3 | fail (back-off test passed on re-run, timeout-bound test classified `timeout`) | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 3 | fail (same two tests) | `verification/gates/red-0-2.json` |
| red | 0 | 3 | 0 | pass | `verification/gates/red-0-3.json` |
| green | 0 | 1 | 3 | fail: `models/cli/discover.test.ts` property test (outside the bolt) | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 0 | pass | `verification/gates/green-0-2.json` |

- Changed-line coverage: 0.9814 (threshold 0.8)
- Stability runs and mutation: as recorded in `green-0-2.json`

## Findings by Status

### OPEN

All eight are advisory (no load-bearing finding). Recommendation at CP-C per finding:

- f-4f42982202c5 (low, confirmed): `--timeout-ms` with 11 or more digits refused without naming the bound. Recommend accept (message-only).
- f-f52fe959a242 (low, confirmed, needs decision): a question-row reply without `asker_handle` made final, beyond the plan. Recommend accept: redelivery would only repeat the reply; behaviour is recorded in the implementation notes.
- f-6a81362005b2 (info, needs decision): redelivery wakes a terminal named by the event log, not by Orca. Recommend accept: the stored handle comes only from an earlier Orca reply and is validated as a handle form; the plan states this rule.
- f-ac759645feaf (low): boolean fields `replied`, `final` lack a prefix. Recommend accept: names fixed in the plan as log-line fields.
- f-cf1a86d6fa02 (info): resume of a died ask ignores an explicit `--timeout-ms` without a note. Recommend accept: required by `ask-resume-and-delivery#AC-1`.
- f-60f8de079909 (low, pre-existing): reply with unknown outcome not marked replied. Recommend defer: follow-up in the Orca bridge owner's next pass.
- f-83d6249b5e82 (low, pre-existing): idle wait exceeding the call timeout counts as unknown and wakes a busy asker. Recommend defer, same follow-up.
- f-69ac25d77a80 (low, pre-existing): `--redeliver` of a pre-change failed reply line posts the reply again. Recommend accept: legacy lines carry no `replied` marker; no such line exists in repository logs.

### FIXED

None in the review ledger. The eight FR-4 findings of the previous review are settled in the implementation notes (seven `fixed`, f-edecbaeb2f26 fixed for `answer`/`inbox` and accepted for the autonomy commands).

### REFUTED

None.

### ACCEPTED

None yet (settled at CP-C).

### Pre-existing

f-60f8de079909, f-69ac25d77a80, f-83d6249b5e82.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 630 files | CP-B recommendation (coordinator) |

## Residual Risks

- Real Orca behaviour is checked against a fake: whether the retry-key hash includes more than question and timeout, and whether `terminal send` reports `accepted`, is not confirmed against Orca 1.4.230.
- An answer to a worker blocked in ask shows `pending` until `--confirm-delivery` or until `inbox --undelivered` lists it after 600 s (accepted at CP-A).
- A question of another intent is skipped, not routed to its log (documented limit).
- `notify.command` is not validated in the autonomy commands (outside owned paths).

## Manual Criteria

- `question-log-hygiene#AC-4`: the settlement table of `vc-03-implementation-notes.md` lists each of the eight finding ids with exactly one state; the functional verifier raised the two-state wording of f-edecbaeb2f26 as an open question. Pending CP-C.

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt human-interface-question-path-93c27685 --name report --approved-by <human>`, then `aidlc-gate complete-check` and `node .specsmd/aidlc/scripts/bolt-complete.cjs human-interface-question-path-93c27685`
2 - **Fix pass**: not applicable, no load-bearing finding
3 - **Accept**: `aidlc-gate finding accept --bolt human-interface-question-path-93c27685 --finding <f-id> --kind accepted --rationale <text> --approved-by <human>`
4 - **Defer**: same with `--kind deferred --follow-up <text>`
