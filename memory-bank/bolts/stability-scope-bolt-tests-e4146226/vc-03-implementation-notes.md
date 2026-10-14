---
stage: implement
bolt: stability-scope-bolt-tests-e4146226
created: 2026-10-14T14:30:00Z
---

# Implementation Notes - stability-scope

## Files Changed

- `integrations/specsmd/src/gate/tests/green.ts`: `boltLockedTests` replaces `changedLockedTests`. It reads
  `vc-02-test-plan.md` at `boltPaths(cwd, bolt).testPlanPath`, takes the ids of `plannedTests` and `extensionTests`
  and keeps those equal to `<path>::<name>` of a lock entry, with that entry's names source. The `n/a` reason of the
  stability step is `no bolt tests`. The `revParse`/`hashObject` imports are no longer used and were removed.

## Decisions

- A missing plan (`ENOENT`, `ENOTDIR`) or a `TraceabilityError` gives an empty set (`n/a`); other read errors propagate.
- Duplicate names inside one lock entry produce one id (the entry names are iterated as a set).
- `boltPaths` is imported from `src/gate/loop/paths.ts`; no import cycle (it imports only shared errors and types).

## Deviations

- Conflict c-70f1e1e24874: the adapted fixture of `green-unreported-edge.test.ts` appended a full id as a lock name,
  so the locked id did not match the plan id; resolved `test-wrong` (Egor Morozov, delegated policy), fixture amended,
  lock epoch 2 (amendment).
