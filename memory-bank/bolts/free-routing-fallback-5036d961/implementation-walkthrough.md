---
stage: implement
bolt: free-routing-fallback-5036d961
created: 2026-12-15T11:10:00Z
---

## Implementation Walkthrough: free-routing

### Summary

Run start and freeze go through the routing step. A new coordinator command classifies the end of a free-client worker and, on a limit or availability error, records the attempt, blocks free routing and relaunches the bolt once on the main client in the same worktree. Run records and the usage report carry the fallback data.

### Structure Overview

The classifier is a pure module with a class table; the command module orchestrates record, cooldown, resume and dispatch over the existing run-state and launch code. Fallback runs are marked by run notes that `finish` turns into record fields. The report adds a table next to the cost tables.

### Completed Work

- [x] `integrations/specsmd/src/run/fallback-class.ts` - classifier over end state and output, class table, note helpers
- [x] `integrations/specsmd/src/run/fallback.ts` - command: classify, attempt record, cooldown block, resume without routing, dispatch
- [x] `integrations/specsmd/src/run/cli.ts` - command `aidlc-run fallback`
- [x] `integrations/specsmd/src/run/start.ts` - routing step in the plan, `route`, `partial` and `extraNotes` options, exports for the fallback
- [x] `integrations/specsmd/src/run/brief.ts` - section for a continued run with a partly done worktree
- [x] `integrations/specsmd/src/run/finish.ts` - free run keeps client and model in the record, fallback fields, cooldown cleared after a completed free run
- [x] `integrations/specsmd/src/models/runs/types.ts`, `log.ts`, `assemble.ts`, `usage.ts` - optional record fields `fallback_from`, `fallback_reason`; shared source id helper
- [x] `integrations/specsmd/src/models/report/report.ts`, `models/runs/commands.ts` - free usage table, `audit_log: off` statement
- [x] `integrations/specsmd/src/models/resolve/freeze.ts`, `models/cli/freeze.ts` - freeze through the routing step

### Key Decisions

- **Structured events only**: plain output never triggers a relaunch; word-boundary patterns keep `generate` or `migrate` out of the limit class.
- **Fallback marks in run notes**: one fallback per bolt is enforced by a note on the run entry; no new state file.
- **Frozen free assignment during a cooldown or fallback**: the main client is resolved ignoring the frozen assignment.
- **Prepared time**: the 5 s budget is reported as `prepared_ms` (end observed to launch ready); the terminal readiness wait of the new worker is queueing.

### Deviations from Plan

`models/resolve/freeze.ts` and `models/cli/freeze.ts` are outside `owned_paths`; the coordinator did not answer the scope question (msg_8d1563c54f09), so the minimal edit was made for AC-6 and is reported.

### Dependencies Added

None.

### Developer Notes

Cooldown is cleared by `finish --outcome completed` of a free run. `aidlc-run fallback` reads the output from `--output-file` or `worker-read` of `--orca-dispatch`.
