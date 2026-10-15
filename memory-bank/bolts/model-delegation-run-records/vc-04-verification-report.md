---
stage: report
bolt: model-delegation-run-records
created: 2026-10-15T22:45:00Z
---

# Verification Report - model-delegation

Written from `aidlc-gate report --bolt model-delegation-run-records --json`. The detailed finding list is in
`review-findings.md`, rendered by the gate.

## Summary

- **Bolt**: model-delegation-run-records
- **Base commit**: 34f434355c76be613e320717cd3b15944a25e00c
- **Reviewed tree**: b6423340128de635c4941734cbb6dd326086db9b (green round 1, attempt 1)
- **Rounds**: 2 (extra rounds granted: 1)
- **Last decision**: done (clean)
- **Findings**: 7 OPEN (all advisory, low), 13 FIXED, 0 REFUTED, 6 ACCEPTED (all deferred)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 17 | 3 | escalate | decision-needed |
| 2 | ok | ok | ok | 9 new (13 fixed) | 0 | done | clean |

Round 1 escalated on four `needs_decision` findings (cache tokens, alias vs full model id). The bolt owner decided
reading B for both (decisions D14-D18 in `vc-01-plan.md`, approved by Egor Morozov, delegated, on the coordinator's
direction) and the extra round was granted with `resume --extra-round`, because a plain resume returns to `deciding`
and escalates again.

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 3 | fail; 9 hook tests classified as panic (missing log file in a helper) | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 0 | pass; 45 not-implemented, 43 assertion | `verification/gates/red-0-2.json` |
| green | 0 | 1 | 3 | fail; `hook-spawn.test.ts` latency test (pre-existing, load) | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 3 | fail; same latency test | `verification/gates/green-0-2.json` |
| green | 0 | 3 | 0 | pass | `verification/gates/green-0-3.json` |
| red | 1 | 1 | 3 | fail; traceability block not valid YAML | `verification/gates/red-1-1.json` |
| red | 1 | 2 | 0 | pass; 13 findings linked, 5 confirmed by failing repro tests | `verification/gates/red-1-2.json` |
| green | 1 | 1 | 0 | pass | `verification/gates/green-1-1.json` |

- Changed-line coverage: 0.8721 (threshold 0.8); changed-branch coverage: 0.9149 (threshold 0.75)
- Flaky tests: none reported by the passing gates
- Mutation: not run
- The latency test `hook-spawn.test.ts::built hook through the launcher > answers within the latency budget ...`
  failed twice under machine load (median of 5 launcher calls over 1500 ms); measured idle on this tree it answers
  in about 150 ms.

## Findings by Status

### OPEN

All advisory (new low findings of round 2); shown for CP-C, not load-bearing:

- `f-0935d1d30bea` (low) Repeated stops with an unreadable transcript append a null-usage record each time
- `f-20bc48a204dc` (low) A partially written line after a short write makes the log unreadable
- `f-3ce46ff3cee9` (low) Hook state file stores absolute home-directory transcript paths in the work tree
- `f-4ede7a0c24b1` (low) Unreadable state file resets the counted ids of every transcript
- `f-90b0839197ba` (low) Record appended but state write failure leaves its messages uncounted
- `f-b48fba3e2bab` (low) Printed quality signal values are never asserted in the text report
- `f-fee938a970db` (low) Marker repair ignores CRLF marker lines and appends a section on every render

### FIXED

All fixed in round 1's fix loop (lock epoch 3, green round 1), confirmed in round 2:

- `f-c612ec35bbca` (high) One subagent run is recorded once per allowed stop with cumulative usage - 3 repro tests
- `f-25eec40051a2` (high) Transcript usage ignores cache tokens, so cost is understated - 5 repro tests
- `f-2c535b4723a2` (high) Input tokens exclude cache creation and cache read tokens - 8 repro tests
- `f-06c3c5181785` (medium) Alias assignment vs full observed id flags every run as a model mismatch - 1 repro test
- `f-cdf88e85b61b` (medium) Assigned alias and observed full model id never compare equal or price alike - 3 repro tests
- `f-b05acabaedce` (medium) Repeated stop of the same subagent records cumulative usage again - 2 repro tests
- `f-f49a61cda4f7` (medium) Unpaired or repeated summary marker makes every render append another section - 4 repro tests
- `f-1d4e3eea6726` (low) Unclipped observed-models and mismatch notes can reject the whole hook record - 2 repro tests
- `f-2873804441d2` (low) Observed model is the last newly seen model - 1 repro test
- `f-4c487ccba1f7` (low) Observed model is the last new model (plan deviation) - 1 repro test
- `f-6d72c3106553` (low) Intent report crashes with ENOENT when memory-bank/bolts is absent - 1 repro test
- `f-cdd39869a9b5` (low) One unterminated or blank line makes the whole run log unreadable - 2 repro tests
- `f-cf06168f7ba4` (info) Summary cells escape the pipe but not line breaks - 1 repro test

### REFUTED

None.

### ACCEPTED

All `deferred`, approved by Egor Morozov (delegated; no fix round left after the extra round):

- `f-22c4d0039fcf` (medium) Baseline repricing looks up the alias candidate literally in the price table. Follow-up:
  apply the D15 price lookup to the baseline candidate in `report.ts` with a repro test.
- `f-b086e99d85d5` (medium) Concurrent stops overwrite each other's entries in `model-runs.state.json`. Follow-up:
  serialise state updates (lock plus re-read-merge) with a two-process test.
- `f-0603e7c7d3cf` (low) Concurrency test runs record calls in one process only. Follow-up: two-process test.
- `f-9e964a08c55e` (low) Lock failure on a verifier stop is recorded as outcome completed. Follow-up: record
  `failed` or unknown when `mutateState` throws.
- `f-c27ed817e258` (low) Malformed state.json or findings.json reads as a clean bolt. Follow-up: report unreadable
  verification data.
- `f-c57e4bcdeefc` (low) Intent report silently drops bolts whose bolt.md cannot be parsed. Follow-up: warn and list
  skipped bolts.

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 88 acceptance tests in 7 files | CP-B Egor Morozov |
| 2 | amendment | `c-fe2ca997d518` (test-wrong: `--input-tokens=-1`), shared `resolve.test.ts` amendment | `record.test.ts`, `resolve.test.ts` | Egor Morozov |
| 3 | extension | 13 findings of round 1 | `subagent-usage.test.ts`, `report.test.ts`, `log.test.ts`, `record.test.ts`, `summary.test.ts`, `transcript.test.ts` | gate (red --findings) |
| 4 | amendment | `c-81a30e4eb754` (test-wrong: fixture cache figure was a decoy for the superseded reading of D7) | `transcript.test.ts`, `subagent-usage.test.ts` | Egor Morozov |

## Deviations

- **Manual repair of verification state (approved by Egor Morozov, coordinator message `msg_4362b691e9ea`, option a)**:
  the round-2 functional output was rejected because the orchestrator prompt gave `base_commit` as the short hash; the
  role was marked `failed` and the round was ingested before the failure was noticed, and the gate offers no re-ingest
  path. One-time edit: the round-2 entry of `findings.json` `rounds` and of `state.json` `round_stats` removed, the
  escalation cleared and the phase set to `verifying`; the functional verifier was re-run with the full SHA and the
  round was ingested, triaged, tallied and decided normally. A backup of the pre-repair state was kept outside the
  repository.
- Two green runs were killed by the host's low-memory reaper before recording an attempt; re-runs were approved by
  the coordinator.

## Residual Risks

- Concurrent SubagentStop hooks of one bolt can lose state-file entries (`f-b086e99d85d5`, deferred); the effect is a
  re-count of one transcript's usage, visible as duplicate token totals.
- `model-runs.state.json` contains absolute transcript paths (`f-3ce46ff3cee9`, advisory); it is not committed in
  this bolt and should be ignored or keyed by a hash in a follow-up.
- Cache pricing uses fixed multipliers (1.25 write, 0.1 read of the input price) because the project price table has
  only `input` and `output`; projects with other cache prices get approximate costs.
- No project price table exists yet (`memory-bank/model-selection.yaml` absent), so real records carry
  `cost_usd: null` until one is added.
- `aidlc-models summary` is not yet wired into `bolt-complete.cjs`; that wiring belongs to bolt
  `model-delegation-aidlc-wiring`.

## Manual Criteria

- `run-record-log#EC-1`, `subagent-usage-capture#EC-1`, `bolt-model-summary#EC-1`, `cost-quality-report#EC-1`: covered
  by automated tests (traceability block); no manual check needed.
- Real-use check: the built hook recorded this bolt's own subagent runs in `model-runs.jsonl`; records written after
  green round 1 carry cache figures and no false `model-mismatch` notes for alias assignments.

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt model-delegation-run-records --name report --approved-by <human>`,
    then run `aidlc-gate complete-check --bolt model-delegation-run-records` and
    `node .specsmd/aidlc/scripts/bolt-complete.cjs model-delegation-run-records`
2 - **Fix now**: no extra round left (`loop.max_extra_rounds` 1 used)
3 - **Accept**: `aidlc-gate finding accept --bolt model-delegation-run-records --finding <f-id> --kind accepted --rationale <text> --approved-by <human>`
4 - **Defer**: `aidlc-gate finding accept --bolt model-delegation-run-records --finding <f-id> --kind deferred --follow-up <text> --rationale <text> --approved-by <human>`
