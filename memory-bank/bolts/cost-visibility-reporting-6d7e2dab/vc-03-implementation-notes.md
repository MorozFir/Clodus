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
