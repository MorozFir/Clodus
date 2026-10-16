---
stage: report
bolt: model-delegation-executors
created: 2026-10-14T21:55:00Z
---

# Verification Report - model-delegation

Written from `aidlc-gate report --bolt model-delegation-executors --json`. The detailed finding list is in
`review-findings.md`, rendered by the gate.

## Summary

- **Bolt**: model-delegation-executors
- **Base commit**: 901c17b4d3abb941728ba2685e33422b2431acef
- **Reviewed tree**: fb43571168b5cd94eb7e604d44ae6c1792750e74 (green-1-1)
- **Rounds**: 2 (extra rounds granted: 1)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 4 FIXED, 0 REFUTED, 6 ACCEPTED (2 accepted, 4 deferred); 9 low, 1 info; no load-bearing finding
  in any round

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 7 (6 low, 1 info) | 0 | escalate | decision-needed |
| 2 | ok | ok | ok | 3 new (low, advisory); 4 fixed | 0 | done (after dispositions) | decision-needed, then clean |

Round 1 escalated for `f-2a5befbc2a6f` and `f-2e678f24d980` (decision needed); decided by plan D11/D12, extra round
granted, four low findings fixed. Round 2 escalated for the same two findings (not reproduced, still open); they were
accepted, the three new round-2 advisory findings deferred, and `decide` returned `done` (`clean`).

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 3 | fail: 81 planned tests `missing` (test ids lacked the ` > ` separator) | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 0 | pass: 81/81 (55 not-implemented, 26 assertion) | `verification/gates/red-0-2.json` |
| green | 0 | 1 | 3 | fail: step test - `hook-spawn.test.ts` latency budget, `test/e2e/oscillation.test.ts` (load-sensitive; pass in isolation) | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 0 | pass (after lazy loading of the Agent rules) | `verification/gates/green-0-2.json` |
| red | 1 | 1 | 0 | pass --findings: linked f-06f095403e22, f-196e8c0b7d07, f-e3eb20bd0ea2, f-e6e26d187fc2; not reproduced f-2a5befbc2a6f, f-2e678f24d980 | `verification/gates/red-1-1.json` |
| green | 1 | 1 | 0 | pass | `verification/gates/green-1-1.json` |

- Changed-line coverage: 0.9453 (threshold 0.8) at green-1-1; 0.9443 at green-0-2
- Stability runs: 3, 90 tests, unreported 0; flaky tests: none
- Mutation (advisory): not configured

## Findings by Status

### OPEN

None.

### FIXED

- `f-06f095403e22` low - worker-start failure drops stderr when its first line is blank; repro
  `delegate-extra.test.ts::delegate failed start > ...`; fixed in round 1 (verified resolved in round 2)
- `f-196e8c0b7d07` low - Orca is probed for clients whose profile has no orca executor kind; repro
  `delegate-extra.test.ts::delegate probe for a client without the orca kind > ...`; round 1
- `f-e3eb20bd0ea2` low - empty `--spec` resolves to the working directory; repro `delegate-extra.test.ts::delegate empty spec > ...` (4 tests); round 1
- `f-e6e26d187fc2` low - cross-bolt deny names models only; repro
  `agent-rules-extra.test.ts::checkAgentCall active bolts that differ only in effort > ...`; round 1

### REFUTED

None.

### ACCEPTED

- `f-2a5befbc2a6f` low, accepted - plan D11: the stricter deny of an effort mismatch without a model is kept, D8
  amended, locked by `agent-rules-extra.test.ts`; approved by Egor Morozov (delegated)
- `f-2e678f24d980` low, accepted - plan D12: `test/models-e2e/hook-agent.test.ts` runs the hook entry against fixture
  layers; approved by Egor Morozov (delegated)
- `f-5659302e4c78` info, deferred - wording of `executor-selection#AC-2`; follow-up: next inception of model-selection
  qualifies AC-2 ("personal executor auto or subagent") and adds a criterion for an explicit `executor: orca` with Orca
  unreachable (exit 3); approved by Egor Morozov (delegated)
- `f-46262292a8bd` low, deferred - the model completion answers `permissionDecision: allow`, which skips user
  permission rules on `Agent` calls of `aidlc-*` roles; follow-up: `model-delegation-aidlc-wiring`, before enabling the
  `Agent` matcher, decides between `ask` and omitting the decision and adjusts `updateDocument`; approved by Egor
  Morozov (delegated)
- `f-556717bcb723` low, deferred - exit 3 after an unreachable probe drops the probe reason; follow-up: next code change
  of `src/models/delegate` adds the probe notes to the `DelegationError` message; approved by Egor Morozov (delegated)
- `f-bdb6736ac4f9` low, deferred - a failed lazy import of the Agent rules denies every `Agent` call; follow-up: next
  code change of `src/hook/pre-tool-use.ts` checks the `aidlc-` prefix and active bolts before the import; approved
  by Egor Morozov (delegated)

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 422 files | CP-B Egor Morozov (delegated) |
| 2 | extension | f-06f095403e22, f-196e8c0b7d07, f-2a5befbc2a6f, f-2e678f24d980, f-e3eb20bd0ea2, f-e6e26d187fc2 | `agent-rules-extra.test.ts`, `delegate-extra.test.ts`, `src/models/delegate/test-helpers.ts`, `test/models-e2e/hook-agent.test.ts` | gate |
| 3 | amendment | conflict `c-d4c73631d496` (test-wrong) | `src/models/cli/resolve.test.ts` | Egor Morozov (coordinator-approved shared amendment, plan D15) |

## Residual Risks

- The `Agent` guard is inactive until `.claude/settings.json` routes `Agent` to `aidlc-hook pre-tool-use`
  (`model-delegation-aidlc-wiring`); `f-46262292a8bd` must be settled there before the matcher is enabled.
- Noted by the round-2 functional review (not a finding): once the matcher is enabled, `aidlc-*` `Agent` calls in a
  repository whose role stages cannot be resolved are denied (EC-1 requires this); the wiring bolt should check the
  rollout against `memory-bank/model-selection.yaml` and the definition fallback.
- The internal-error deny branch of the `Agent` path in `pre-tool-use.ts` is not reached by a test.
- Deferred low findings `f-556717bcb723`, `f-bdb6736ac4f9`: diagnostics and failure scope on a broken installation;
  tracked by their follow-ups.

## Manual Criteria

- `subagent-model-guard-hook#AC-4` (`.claude/settings.json` matcher includes `Agent`): deferred to
  `model-delegation-aidlc-wiring` by the coordinator decision of 2026-10-14 (plan D9); the matcher currently is
  `Edit|Write|MultiEdit|NotebookEdit|Bash`. Recorded at CP-C as deferred.

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt model-delegation-executors --name report --approved-by <human>`,
    then run `aidlc-gate complete-check --bolt model-delegation-executors` and
    `node .specsmd/aidlc/scripts/bolt-complete.cjs model-delegation-executors`
2 - **Fix now**: no extra round left (`loop.max_extra_rounds` 1 used); no medium finding exists
3 - **Accept**: `aidlc-gate finding accept ... --kind accepted`
4 - **Defer**: `aidlc-gate finding accept ... --kind deferred --follow-up <text>`

CP-C decision: option 1, approved by Egor Morozov (delegated decision policy: recommended option; no medium and no
load-bearing finding, so no extra round is needed).
