---
stage: report
bolt: model-resolution-core
created: 2026-10-14T18:40:00Z
---

# Verification Report - model-resolution-core

Written from `aidlc-gate report --bolt model-resolution-core --json`. The detailed finding list is in
`review-findings.md`, rendered by the gate.

## Summary

- Stories: `complexity-rubric`, `layered-precedence-merge`, `constraint-clamping`, `unavailable-model-fallback`,
  `bolt-assignment-freeze` (FR-3, FR-6, FR-7).
- Base commit `f334614b7dadddc47063de46791e469b4af90ca0`; final reviewed tree `270b443474e92ef72d38a0c274b3f0f1ed9d0a71`.
- Checkpoints: CP-A (plan) and CP-B (tests) approved by Egor Morozov (delegated, recommended option).
- Rounds: 2 (one extra round used, `extra_rounds_used: 1`). Decision of the last round: `done` (`clean`).
- Findings: 19 total; FIXED 11, ACCEPTED 8 (2 accepted, 6 deferred), OPEN 0, REFUTED 0. No open load-bearing finding,
  no open decision, no open conflict.
- Deferred finding `f-5f3b72e843b4` of bolt `model-config-schema`: handled by D9 (`tierCandidates` returns `[]` for a
  missing tier, `unsupported: true`, or a tier without `models`), test
  `integrations/specsmd/src/models/resolve/availability.test.ts::availability fallback > unsupported tier without models is treated as empty`.

## Rounds

| Round | security | functional | edge-case | Decision | Reasons | Open LB |
|-------|----------|------------|-----------|----------|---------|---------|
| 1 | ok | ok | ok | escalate | `decision-needed` | 0 |
| 2 | ok | ok | ok | done | `clean` | 0 |

Round 1: 13 findings (5 medium, 8 low); 8 triaged, all confirmed; `f-00820611ab6b` and `f-2fa1399e9596` needed a
decision. Egor Morozov (delegated) granted the extra round and took decisions D12-D17 (`vc-01-plan.md`, "Round 1
Decisions"). During the fix, the implementer met a contradiction between an epoch 1 test and D12; it was recorded as
conflict `c-ebddd7e6bef8` and resolved `test-wrong` (lock amendment epoch 3).
Round 2: 11 round 1 findings reported resolved and marked FIXED by ingest; 6 new findings (1 medium confirmed, 5
advisory low/info).

## Gate Results

| Gate | Round | Attempt | Result | Lock epoch | Changed-line coverage | Report |
|------|-------|---------|--------|------------|-----------------------|--------|
| red | 0 | 1 | pass (planned; 55 of 55 `not-implemented`) | - | - | `verification/gates/red-0-1.json` |
| green | 0 | 1 | pass, exit 0 | 1 | 0.9594 | `verification/gates/green-0-1.json` |
| red | 1 | 1 | pass (findings; 11 linked, `f-764ba5fa4614` not reproduced) | - | - | `verification/gates/red-1-1.json` |
| green | 1 | 1 | pass, exit 0 | 3 | 0.9652 | `verification/gates/green-1-1.json` |

## Test Lock

- Epoch 1: 384 files (acceptance tests of the five stories).
- Epoch 2 (extension): `resolve-findings.test.ts`, `bolt-findings.test.ts`, `freeze-findings.test.ts` for the 12
  round 1 findings listed in `vc-02-test-plan.md` "Extensions" (387 files).
- Epoch 3 (amendment, conflict `c-ebddd7e6bef8`, approved by Egor Morozov): `resolve.test.ts`, expected effort
  provenance of the definition path changed from `catalogue` to `tier_effort`.

## Findings by Status

- FIXED (11): `f-00820611ab6b`, `f-2c124b0b5f7d`, `f-2f7396639d28`, `f-2fa1399e9596`, `f-4bdc0166eefc`,
  `f-50dc06865d28`, `f-6ab258e6f2bc`, `f-799f2b6d98ef`, `f-c7c932cf2f95`, `f-ef1c693e86c6`, `f-f015b6248e82`.
- ACCEPTED, accepted (2): `f-764ba5fa4614` (low; epoch 2 tests guard layer order), `f-c38ab1ef05a0` (info; directory
  fsync of the exclusive write).
- ACCEPTED, deferred (6):
  - `f-de6043f7f488` (medium, confirmed in round 2): the no-discovery path drops the `dropped:` note of a rejected
    explicit model; the selected model is correct. No extra round was left (`no extra round left: 1 of 1 used`).
    Follow-up: bolt `model-resolution-cli`.
  - `f-08711a3c1662` (low): freeze and read follow a symlinked `models/` or `assignment.json`. Follow-up: bolt
    `model-resolution-cli` (lstat guard).
  - `f-0ad91d573339` (info): the frozen file's `bolt` field is not compared with the requested bolt. Follow-up: bolt
    `model-resolution-cli`.
  - `f-a32bc594cc22` (low): `risk: null` fails while a null complexity block defaults. Follow-up: bolt
    `model-resolution-cli` (complexity command).
  - `f-f964e9e29bfe` (low): non-EEXIST link failure rethrown without the target path. Follow-up: bolt
    `model-resolution-cli`.
  - `f-8e6efecf638c` (low): `MODEL_ID_PATTERN` in `src/models/config/check.ts` (owned by `model-config-schema`) admits a
    leading `-`; this bolt rejects it locally for pin and frozen ids. Follow-up: model-config.

## Residual Risks

The six deferred findings above. None is load-bearing; no production caller of `freezeBolt`,
`readFrozenAssignment` or `resolveStage` exists before bolt `model-resolution-cli`.

## Manual Criteria

None.

## Decisions Delegated to the Orchestrator (recorded as Egor Morozov)

1. CP-A approve (plan, D1-D11).
2. CP-B approve (55 acceptance tests, red-0-1, lock epoch 1).
3. Round 1 escalation `decision-needed`: extra round granted; D12-D17 by recommended option.
4. Conflict `c-ebddd7e6bef8`: `test-wrong` (D12 supersedes the provenance part of D7).
5. CP-C dispositions: 2 accepted, 6 deferred (above).
6. CP-C approve.

## CP-C Options

1 - **Approve**: record CP-C, run `aidlc-gate complete-check` and `bolt-complete.cjs`
2 - **Fix now**: not available (no extra round left)
3 - **Accept / defer**: done for all remaining findings
