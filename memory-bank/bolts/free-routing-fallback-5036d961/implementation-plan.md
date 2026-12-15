---
stage: plan
bolt: free-routing-fallback-5036d961
created: 2026-12-15T10:40:00Z
---

## Implementation Plan: free-routing

### Objective
Route bolt workers through `resolveRouted` at start and freeze, relaunch a failed `opencode` worker once on the main client after a limit or availability error, block `opencode` for the cooldown, record fallbacks and show free usage in the report.

### Deliverables
- `run/fallback-classify.ts`: pure classifier `classifyEnd(end)` over the worker end state and its last output (OpenCode JSON error events); table-driven class patterns (`limit`, `availability`, else `other`).
- `run/fallback.ts` and command `aidlc-run fallback <bolt-id>` (coordinator only): reads the end state (`--orca-dispatch` via `worker-read`, or `--output-file`), classifies, and for a limit/availability class of an `opencode` run without a prior fallback: appends the failed attempt record, writes the cooldown block, resumes the run in the same worktree with ordinary resolution (no routing) and a brief that says the worktree may be partially done, and dispatches the Orca launch; otherwise reports `fallback: false` with the class.
- `run/start.ts`: `makePlan` uses `routeForCommand` (`resolveRouted`); a `route: false` option for the fallback; `renderBrief` gains an optional `partial` section (`run/brief.ts`).
- `run/finish.ts` and `models/runs/*`: record fields `fallback_from` (`opencode/<model>`) and `fallback_reason` (class), taken from run notes of a fallback run; shape, key order and `ALLOWED_KEYS` extended.
- `models/report/*`: usage rows by client and model (`runs`, `successful`, `fallback_runs`, `fell_back`), text and JSON; with `audit_log: off` the report states that records are unavailable.
- Freeze (AC-6): `models/resolve/freeze.ts` and `models/cli/freeze.ts` call `resolveRouted` per stage; outside `owned_paths`, requested from the coordinator (question msg_8d1563c54f09).

### Dependencies
- `free-routing-resolve-5036d961`: `resolveRouted`, `routeForCommand`, `blockFree`, `clearCooldown`, `free_routing` rules.
- Existing `runResume`, `setHandle`, `finishRun`, `appendRunRecord`, `buildReport`.

### Technical Approach
- Classifier input: `{ status, exitCode, output }`; only JSON lines with `type: error` count, so plain test output never triggers a relaunch. Limit: HTTP 429 (`status`/`statusCode`) or the words `rate`, `quota`, `limit`, `too many requests` in type or message (word boundaries). Availability: `provider.no-route`, `model not available/found`, `unreachable`, connection errors. Patterns live in one table; fixtures are captured events.
- Fallback guard: at most one per bolt run - the run entry notes carry `fallback_from:` after a fallback, and a run with that note never relaunches (AC-3). Only a run whose client is `opencode` qualifies (model is a member of the `opencode` free tier of the project rules).
- Order inside the command: classify, append attempt record (note `run-started:<started>` so a later `finish` reuses it), `blockFree`, `resumeRun` with notes `fallback_from:opencode/<model>`, `fallback_reason:<class>`, write brief, dispatch. Elapsed milliseconds from the start of the command to the dispatch are reported (AC-5).
- Success of a free run: `finish --outcome completed` of an `opencode` run calls `clearCooldown`.
- Report: records grouped by `client` and `model`; `audit_log` read through `auditLogEnabled`.

### Acceptance Criteria
- [ ] limit-error-fallback AC-1..AC-6
- [ ] free-usage-report AC-1..AC-3
- [ ] Typecheck, lint, prettier and the affected tests pass; one full run at the end of the bolt.
