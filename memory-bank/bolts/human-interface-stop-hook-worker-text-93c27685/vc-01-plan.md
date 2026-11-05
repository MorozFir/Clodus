---
stage: plan
bolt: human-interface-stop-hook-worker-text-93c27685
created: 2026-11-05T15:45:00Z
---

# Plan - human-interface

## Objective

`stopReason` / `mainStop` (`integrations/specsmd/src/hook/session.ts`) stops telling a worker session (`AIDLC_ROLE=worker`)
to run a gate command that only the coordinator runs. For such a step the feedback tells the worker to send the
coordinator message that asks for the command and to wait. Story: `stop-hook-worker-text`.

## Criteria

### stop-hook-worker-text

- `stop-hook-worker-text#AC-1`: **Given** a worker session (`AIDLC_ROLE=worker`) that stops in a phase whose next command is run by the coordinator (for example `aidlc-gate green` in phase implementing), **When** the stop hook blocks, **Then** the feedback tells the worker to send the coordinator message that asks for that command and to wait, and does not tell it to run the command
- `stop-hook-worker-text#AC-2`: **Given** a worker session in a phase whose next command the worker runs itself, or a session that executes a bolt itself (no worker marker), **When** the stop hook blocks, **Then** the feedback is unchanged
- Edge cases: `none`

Interpretation fixed for the tests:

- Worker session: `isWorker(...)` of `bash-rules.ts` for the hook input and `env.vars` (`AIDLC_ROLE` other than `coordinator`
  or a role run `agentId`), the same predicate as the gate refusal.
- Commands the coordinator runs (from the worker brief): `aidlc-gate green` and `aidlc-gate checkpoint`. The message for
  `green` is `run green`; for `checkpoint --name plan|tests|report` it is `CP-A ready`, `CP-B ready`, `CP-C ready`.
  Only `green` is reachable in an automatic phase today; the mapping covers `checkpoint` so that a later change of
  `AUTOMATIC_PHASES` does not bring the defect back.
- Worker-run commands (`ingest`, `tally`, `decide`, `red`, `lock`, `render`, `complete-check`, `phase`): feedback unchanged.
- "Unchanged" means the exact text of `stopReason` before this bolt.

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default); the change is confined to
  `integrations/specsmd/src/hook/session.ts`
- `test_globs`: profile defaults; new tests in `integrations/specsmd/src/hook/stop-hook-worker-text.test.ts`; fixtures,
  if any, under `integrations/specsmd/testdata/human-interface-stop-hook-worker-text-93c27685/`
- `stub_files`: `[]` (behaviour change of the existing `mainStop`; tests compile without stubs and fail with class
  `assertion`)
- Public interfaces touched: `mainStop(input, env): Promise<StopDecision>` (behaviour only, signature unchanged)

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `stop-hook-worker-text#AC-1` | `integrations/specsmd/src/hook/stop-hook-worker-text.test.ts` :: tells a worker in phase implementing to send 'run green' and wait | reason names the message, does not contain `Continue with` or `aidlc-gate green` |
| `stop-hook-worker-text#AC-1` | `integrations/specsmd/src/hook/stop-hook-worker-text.test.ts` :: treats a role run (agent id) like a worker | `isWorker` predicate |
| `stop-hook-worker-text#AC-1` | `integrations/specsmd/src/hook/stop-hook-worker-text.test.ts` :: still blocks once per phase entry for a worker | state mutation and history unchanged in kind |
| `stop-hook-worker-text#AC-2` | `integrations/specsmd/src/hook/stop-hook-worker-text.test.ts` :: keeps the original text for a worker in verifying, triaging, deciding, extending-tests | exact text with `Continue with:` |
| `stop-hook-worker-text#AC-2` | `integrations/specsmd/src/hook/stop-hook-worker-text.test.ts` :: keeps the original text for a session without a worker marker in phase implementing | `AIDLC_ROLE` unset and `coordinator` |

## Properties

- `stop-hook-worker-text#AC-1`: For any round, a blocking feedback to a worker session in phase implementing SHALL contain the message `run green` and SHALL NOT contain `Continue with: aidlc-gate green`.
- `stop-hook-worker-text#AC-2`: For any automatic phase other than implementing, and any round, the feedback SHALL be identical for a worker session and for a session without a worker marker.

## Security Surface

- Entry points: Stop hook input (`cwd`, `agentId`) and `env.vars` (`AIDLC_ROLE`) read from the harness.
- Trust boundaries: none new; the worker predicate is the existing `isWorker`.
- Sinks: none added; only the text of the block reason changes.
- Not applicable: network, shell execution, new file writes.

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: 1 (project default)
- Justification: one function changed in one file, two acceptance criteria, no new sink; the default single fix pass is
  sufficient. The default is kept.

## Loop Overrides

none

## Domain Model (optional)

Not applicable.

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist: none. The `runsElsewhere` skip of
`human-interface-stop-hook-coordinator-93c27685` stays.
