---
stage: implement
bolt: gate-report-history-attempts-ba4ddd98
created: 2026-10-11T14:40:00Z
---

# Implementation Notes - gate-report-history

## Summary

The report number of `red` and `green` now comes from the highest existing report of the gate in the round, so a counter reset by `resume` never reuses a file name. The three deferred findings of `rejectCheckpoint` and `failAttempt` are fixed in wording and error handling. The eight locked tests pass.

## Files Changed

- [x] `integrations/specsmd/src/gate/loop/context.ts` - gains the shared helper `highestNumbered` (moved from the lifecycle module): scans a directory for `<prefix>N.json`, ignores other names, escapes the prefix, returns 0 when the directory is absent.
- [x] `integrations/specsmd/src/gate/loop/commands-gates.ts` - `red` and `green` take `max(counter, highest existing number of the gate in the round) + 1` as the attempt number; the `attempts` escalation summary reads `<gate> gate failed on attempt N (limit M attempts)`.
- [x] `integrations/specsmd/src/gate/loop/commands-lifecycle.ts` - uses the shared helper; CP-B reject with `lock_pending` false and no lock file raises a condition error (exit 3) naming the repo-relative lock path before anything is archived or changed; when the state save and the lock restore both fail, a `StateInvalidError` (exit 4) is raised whose message holds both error messages and the repo-relative archive path, with an `AggregateError` of both failures as cause.

## Decisions

- **Counter keeps its meaning**: `state.attempts` stays the budget of failures (reset by `resume`, raised by CP-B reject); only the report number uses the directory scan.
- **Helper in `context.ts`**: shared by the gate and lifecycle handlers, avoiding a duplicate scan implementation.
- **Summary wording**: the counter value is presented as an attempt number plus the limit, not as a count of failures.

## Deviations

None

## Conflicts Raised

None

## Green Gate

- Last green report: not yet run by the orchestrator
- Attempts in this round: 0

## Dependencies Added

None

## Developer Notes

The approve path keeps its state-only guard for a missing lock file; it is outside this bolt (plan interpretation 4).
