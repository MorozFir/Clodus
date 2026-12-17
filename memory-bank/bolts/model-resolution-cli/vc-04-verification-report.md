---
stage: report
bolt: model-resolution-cli
created: 2026-10-14T19:55:00Z
---

# Verification Report - model-resolution-cli

Written from `aidlc-gate report --bolt model-resolution-cli --json`. The detailed finding list is in
`review-findings.md`, rendered by the gate.

## Summary

- Stories: `resolve-command`, `doctor-command`, `complexity-command`, `legacy-executor-pin` (FR-3, FR-6, FR-11,
  FR-12), plus the `freeze` command of the bolt objective and the five findings carried from
  `model-resolution-core` (`f-de6043f7f488`, `f-08711a3c1662`, `f-0ad91d573339`, `f-a32bc594cc22`,
  `f-f964e9e29bfe`; criteria `carried-findings#AC-1..5`, decisions D14-D18, all covered by passing locked tests).
- Base commit `0a3cb92ca836faacafd359e74b13cf0ac80a7e1d`; final reviewed tree `1851ce259e7ee4805013f8741b82f73d605b82eb`.
- Checkpoints: CP-A (plan) and CP-B (tests) approved by Egor Morozov (delegated, recommended option).
- Rounds: 2 (`extra_rounds_used: 1`). Decision of the last round: `done` (`clean`).
- Findings: 18 total, all low; FIXED 10, REFUTED 1, ACCEPTED 7 (1 accepted, 6 deferred), OPEN 0. No open
  load-bearing finding, no open decision, no open conflict.

## Rounds

| Round | security | functional | edge-case | Decision | Reasons | Open LB |
|-------|----------|------------|-----------|----------|---------|---------|
| 1 | ok | ok | ok | escalate | `decision-needed` | 0 |
| 2 | ok | ok | ok | done | `clean` | 0 |

Round 1: 13 low findings; 12 triaged (10 confirmed, `f-4f69c2dc090f` refuted, `f-dae8af43b826` predates); four needed
a decision. Egor Morozov (delegated) granted the extra round, deferred `f-970fd6cad5a8` and took decisions D21-D29
(`vc-01-plan.md`, "Round 1 Decisions"). Round 2: the 10 fixed findings were reported resolved and marked FIXED by
ingest; 5 new advisory low findings, settled by D30 and deferrals ("Round 2 Decisions").

## Gate Results

| Gate | Round | Attempt | Result | Lock epoch | Changed-line coverage | Report |
|------|-------|---------|--------|------------|-----------------------|--------|
| red | 0 | 1 | pass (planned; 50 of 50: 43 `not-implemented`, 7 `assertion`) | - | - | `verification/gates/red-0-1.json` |
| green | 0 | 1 | pass, exit 0 | 3 | 0.9188 | `verification/gates/green-0-1.json` |
| red | 1 | 1 | pass (findings; 10 linked, `f-35a98a31cad9` not reproduced) | - | - | `verification/gates/red-1-1.json` |
| green | 1 | 1 | pass, exit 0 | 4 | 0.9256 | `verification/gates/green-1-1.json` |

## Test Lock

- Epoch 1: 413 files (acceptance tests of the four stories, the freeze command and the carried findings).
- Epoch 2 (amendment, conflict `c-f029d7722e3b`, `test-wrong`, approved by Egor Morozov): `complexity.test.ts`,
  rubric rationale `-> medium+1` (design section 4) instead of `-> high`.
- Epoch 3 (amendment, conflict `c-ed4f6cacb8d2`, `test-wrong`, approved by Egor Morozov): `carried-findings.test.ts`,
  frozen-path check on `verify.implementer` (a stage of the tdd-verified bolt type) instead of `master.route`.
- Epoch 4 (extension): `round1-findings.test.ts`, `freeze-round1-findings.test.ts` for the round 1 findings
  (415 files).

## Findings by Status

- FIXED (10): `f-27279a3f2d89`, `f-321359990129`, `f-518524a7410c`, `f-5c856f621f01`, `f-61bd8069d5a0`,
  `f-6660349d84c4`, `f-7137f36c4a9d`, `f-d5e5df8c287c`, `f-d6cca16db7dd`, `f-dae8af43b826`.
- REFUTED (1): `f-4f69c2dc090f` (pin-reader warnings in resolve/freeze; not required by the spec).
- ACCEPTED, accepted (1): `f-35a98a31cad9` (not reproduced; extension test asserts the full deciding layer).
- ACCEPTED, deferred (6):
  - `f-970fd6cad5a8`: launcher runs the build of the work tree containing `$PWD`, as all `aidlc-*` launchers do.
    Follow-up: root resolution of all launchers.
  - `f-1c9b3b6c0c7c`, `f-faac6f0a7496`: `freeze --force` refuses an unreadable `assignment.json` (D30). Follow-up:
    hint in the error.
  - `f-1d84cfda9fec`: future `discovered_at` silences the staleness warning. Follow-up: `model-resolution-discovery`.
  - `f-e10b7f9b203f`: unlistable bolts directory drops doctor warnings. Follow-up: warning for the listing failure.
  - `f-f11e68adfaa7`: linked `memory-bank` or `memory-bank/bolts` ancestor is followed. Follow-up: decide whether
    a linked memory bank is supported; otherwise realpath check.

## Residual Risks

The six deferred findings above, all low. Deferred finding `f-8e6efecf638c` of `model-resolution-core`
(`MODEL_ID_PATTERN`, owned by model-config) is unchanged and stays with its follow-up.

## Manual Criteria

None.

## Deviations

- D22: doctor warnings are printed on stdout under `Warnings:` and also kept on the stderr log, because epoch 1
  tests read them from stderr.
- `readBoltPin` gained an optional `client`; `BoltModels` gained optional `legacyPin` and `notes`
  (`vc-03-implementation-notes.md`).

## Decisions Delegated to the Orchestrator (recorded as Egor Morozov)

1. CP-A approve (plan, D1-D20).
2. CP-B approve (50 acceptance tests, red-0-1, lock epoch 1).
3. Conflicts `c-f029d7722e3b` and `c-ed4f6cacb8d2`: `test-wrong`.
4. Round 1 escalation `decision-needed`: extra round granted; D21-D29; `f-970fd6cad5a8` deferred.
5. Round 2 escalation `decision-needed`: D30, four deferrals, one acceptance (no extra round left).
6. CP-C approve.

## CP-C Options

1 - **Approve**: record CP-C, run `aidlc-gate complete-check` and `bolt-complete.cjs`
2 - **Fix now**: not available (no extra round left)
3 - **Accept / defer**: done for all remaining findings
