---
stage: implement
bolt: cost-visibility-reporting-6d7e2dab
created: 2026-11-07
---

# Implementation Notes - Cost visibility

## Summary

Implemented durable, non-blocking bolt cost warnings and cache usage reporting. Warning evaluation uses persisted run costs, preserves unknown price counts, defaults to USD 20 and crosses only strictly above the configured finite nonnegative threshold. Cache reporting preserves TTL splits, identifies unknown remainders and avoids counting aggregate writes twice.

## Files Changed

- [x] `integrations/specsmd/src/run/cost/warning.ts` - cost evaluation, validated read-only summaries, atomic event persistence under filesystem locking, bounded notification transport and non-blocking capture boundary.
- [x] `integrations/specsmd/src/run/status.ts` - optional bolt selection, bolt enumeration, read-only warning summaries and saved delivery disclosure.
- [x] `integrations/specsmd/src/run/cli.ts` - registration of the status command in the actual command tree.
- [x] `integrations/specsmd/src/run/execution-config.ts` - ordinary enumerable cost configuration with default USD 20 and finite nonnegative validation.
- [x] `integrations/specsmd/src/schema/execution.schema.json` - cost configuration schema.
- [x] `integrations/specsmd/src/models/runs/capture.ts` - warning evaluation after durable usage capture.
- [x] `integrations/specsmd/src/models/runs/commands.ts` - warning evaluation after successful bolt-target record persistence; intent-only recording remains outside bolt evaluation.
- [x] `integrations/specsmd/src/run/finish.ts` - warning evaluation after run record capture and before integration.
- [x] `integrations/specsmd/src/models/runs/types.ts` - optional provider-shaped TTL usage fields.
- [x] `integrations/specsmd/src/models/runs/log.ts` - runtime nested-key/count validation, aggregate contradiction rejection and TTL serialization.
- [x] `integrations/specsmd/src/schema/model-run.schema.json` - optional nested TTL count schema with unknown-key rejection.
- [x] `integrations/specsmd/src/models/runs/transcript.ts` - TTL aggregation across deduplicated messages, preserving split and unsplit write contributions.
- [x] `integrations/specsmd/src/models/runs/usage.ts` - common total input and cache write accounting.
- [x] `integrations/specsmd/src/models/report/report.ts` - model/stage/tier cache metrics, TTL-aware pricing and explicit unknown/notional text disclosures.

The coordinator separately added matching English and Russian cost visibility documentation.

## Decisions

- **One logical warning event**: the event is persisted before delivery is attempted. Concurrent evaluations serialize event creation and delivery under the filesystem lock; later evaluations reuse the event without resending it.
- **Honest delivery state**: saved delivery is sent, undelivered or unknown. An interruption after event persistence can leave delivery unknown. No exactly-once remote delivery or desktop toast guarantee is made.
- **Recorded ownership**: automatic notification resolves the bolt's recorded intent and latest scheduler run, uses its Orca dispatch handle and obtains the owning run from the supported worker-show result. When the worker worktree has no active recorded dispatch, repository worktree discovery finds the coordinator scheduler run by the actual worktree, then requires the same bolt and intent before using its handle. Missing context does not select an unrelated active session. The shared binary resolver and caller environment are used for transport; capture explicitly forwards its supplied environment or the current process environment.
- **Lifecycle independence**: capture, record and finish call the warning boundary only after usage persistence. Warning configuration, storage or notification errors cannot invalidate that successful usage record or prevent subsequent finish integration.
- **Read-only status**: summaries calculate current totals and validate any saved event without creating events, sending notifications or modifying lifecycle state. Status includes unknown counts, threshold, warning state and saved delivery.
- **Compatible totals**: the report retains its existing numeric known-cost subtotal contract and separately counts unknown prices. Text identifies the subtotal and discloses that subscription amounts are notional.
- **TTL accounting**: known five-minute and one-hour writes are priced at input multipliers 1.25 and 2. The unknown TTL remainder uses the backwards-compatible 1.25 estimate; that estimate does not assert an actual TTL or universal invoice rate. Known partial counts remain available, while insufficient cache knowledge and zero denominators produce unknown hit rates.
- **Path handling**: bolt identifiers and repository-relative warning directory components are checked before warning access; symbolic-link event and lock targets are rejected. Notifications use metadata-only argument arrays with bounded subprocess execution.

## Deviations

None. The optional sender environment and internal read-only/non-blocking helpers support the planned interfaces without breaking existing callers.

## Conflicts Raised

- `c-c3a3b3c1fac7`: `integrations/specsmd/src/run/cost/warning.test.ts::bolt cost visibility > notification failure preserves event usage and lifecycle`, criterion `bolt-cost-warning#AC-5`. Five locked callback implementations violated the configured require-await lint rule. The coordinator resolved this as test-wrong; a separate test amendment replaced only those callbacks with semantically equivalent Promise-based forms, and the amended lock restored the implementing phase. No locked tests were edited by the implementation role.

## Green Gate

- No green gate executed by the implementation role.
- After the ownership discovery correction, environment forwarding and Anthropic disclosure clarification, the implementation role ran the package build, typecheck, lint and full format check. All four commands completed with exit code 0.
- Canonical green verification remains pending with the coordinator; no test outcome is claimed here.

## Dependencies Added

None.

## Developer Notes

The lock covers the bounded remote delivery attempt, so simultaneous evaluations can wait for that attempt. An event persisted before process interruption remains durable with unknown delivery and is not automatically resent. Warning metadata is independent of run lifecycle state, and reporting continues to expose unknown pricing and incomplete cache knowledge explicitly.


## Selected Fix Pass - f-4205902beade

The selected high finding concerns generated warning metadata reaching the real integration cleanliness check as an untracked file. Only this finding is addressed; the deferred partial-TTL and oracle-strength findings remain outside this fix pass.

- `integrations/specsmd/src/run/integration.ts` now persists only the validated warning path before invoking the actual integration command. The existing path-only commit helper leaves other staged paths outside that commit; the normal cleanliness guard still rejects unrelated dirty files.
- Persistence uses a stricter local metadata validator because the existing private, file-based warning reader does not enforce an exact key set or timestamp; reusing it would permit unrelated payload fields into an automatic commit. Metadata validation requires the exact warning fields, matching bolt, finite nonnegative counts, an integer unknown count, a valid timestamp, a supported delivery state and an actual threshold crossing. Directory, file and lock symlinks are rejected before persistence.
- When both topic and incoming isolated branch have independently created a warning, the committed regular-file blob from the incoming branch is validated and used unchanged on topic before the metadata-only commit. Identical bytes on both sides avoid add/add conflicts without changing the incoming branch or its tip. A single valid snapshot is retained; its recorded delivery is not promoted or resent.
- Default integration steps capture the actual coordinator root immutably. Incoming metadata uses that root’s recorded run branch, rather than assuming scheduler state lives in the topic worktree. The nullable branch fallback uses HEAD in the recorded source worktree, matching committed completion provenance. Standalone default steps reuse the existing integration domain resolvers, including recorded bolt metadata and supported legacy branch resolution; no branch name is guessed. Public step-call objects remain unchanged. Sources are queried with git argument arrays and read as committed data; no file or completion script from the incoming worktree is executed.
- An already-integrated retry persists any new valid local warning before the existing early return and does not require the removed incoming branch or worktree.
- No ignore, trust, verification threshold, test or suite configuration was changed by this implementation. No dependency was added.

The first fix-pass static checks passed build, typecheck and full formatting, while lint identified unsafe timestamp matcher annotations in the two locked additive tests. Conflict c-596402ecf3f6 recorded that test-only blocker; a separate epoch-4 amendment added lint-safe annotations without changing matcher behavior, and the coordinator restored the implementing phase. Latest static verification after the coordinator-root provenance correction: package build, typecheck, lint and full format check all completed with exit code 0. The implementation role has not executed tests, red, lock or green commands for this pass; the coordinator owns the canonical green window.

## Recovery validation - 2026-11-09

- Resumed the existing implementing phase, round 1, lock epoch 4, without changing the snapshot, selected findings, thresholds, suite scope or attempt budget. All pre-existing dirty changes and immutable gate attempts were retained.
- The prior green-1-1 passed tests and three stability runs but failed its coverage command when a real Git fixture could not write a ref lock under /tmp. The precise underlying cause is unproven; this is not assertion or out-of-memory evidence.
- Full format:check passed under the required outer memory guard, exit 0, sampled peak process-tree RSS 299 MiB. Static diff whitespace validation passed.
- Supported green-1-2 ran under the same outer guard, with disk TMPDIR and the existing shared test-run lock; the observed full Vitest command included --maxWorkers=2. Tamper, build, typecheck and lint passed. Green returned exit 3 with problems ["test command timed out"]; the full test step had exit_status null, and stability, coverage and mutation were skipped after failure. No passing test-suite or fix validation result is inferred.
- Guard log: run/recovery-green-20261109.log, started 2026-11-09T11:23:03Z, finished 2026-11-09T11:34:06Z, exit 3, sampled peak RSS 1825 MiB, final MemAvailable 12324 MiB. No memory-abort or admission refusal occurred.
- The configured gate command timeout is 600000 ms. A further broad retry or timeout/snapshot modification was not attempted; coordinator direction is required. Human final CP-C and bolt completion remain pending.

### Authorized bounded timeout continuation

Coordinator authorization msg_3686f363a970 permits exactly one supported green retry with command-local AIDLC_GATE_COMMAND_TIMEOUT_MS=1800000. The required two-worker, disk-temp execution exceeded the previous 600000 ms bound without memory pressure (peak 1825 MiB, no guard abort); this resource procedure is the reason for the longer runtime bound. The timeout resolver reads this supported environment override per command and never snapshots it. No tests, suite scope, thresholds, attempt/review/fix-pass budget, snapshot or memory-guard limits are modified.

Before launch, all recorded prior gate/Vitest PIDs (166742, 168368, 168379, 168380, 319053, 321757) were absent from /proc; no Vitest or exact prior report-path process remained. The supported reclaimedSlots check returned [], and the common-directory test-run slot had no holder record. No process, lock or temporary content was removed.

### Recovery green result

The authorized green-1-3 completed at 2026-11-09T12:07:24Z with exit 0, failing_tests [], flaky_tests [], problems [], and reviewed_tree 9c937c84d4f105ac1a211ba4d97f865c01352e43. Tamper, build, typecheck, lint, full tests and coverage passed; stability passed three runs of 27 tests with zero unreported identities. Changed-line coverage is 512/586 (0.8737 >= 0.8); changed-branch coverage is 155/197 (0.7868 >= 0.75). Mutation was skipped because it is not configured. The gate marked f-4205902beade FIXED and returned phase reporting without a new review round.

The outer guard completed with exit 0, sampled peak process-tree RSS 1819 MiB and final MemAvailable 12135 MiB; no memory abort occurred. Command-local AIDLC_GATE_COMMAND_TIMEOUT_MS=1800000 was the sole authorized execution override; the mandatory guard still set disk TMPDIR, two workers, admission 4096 MiB, stop 3072 MiB and tree RSS 6144 MiB. Raw guard samples and CLI result are retained as recovery-green-resources.jsonl, and the original timeout samples/result as recovery-timeout-resources.jsonl. Full format checking also passed before these attempts. Human final CP-C remains pending.
