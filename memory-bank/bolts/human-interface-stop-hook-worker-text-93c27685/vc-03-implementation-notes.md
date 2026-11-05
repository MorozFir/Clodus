---
stage: implement
bolt: human-interface-stop-hook-worker-text-93c27685
created: 2026-11-05T18:50:00Z
---

# Implementation Notes - human-interface

## Summary

Finding addressed: the stop hook told a worker session to run `aidlc-gate green` ("Continue with: aidlc-gate green
--bolt <id>"), a command the worker brief reserves for the coordinator. `mainStop` now computes the worker flag once per
call with the existing `isWorker` predicate of `bash-rules.ts`, the same call `coordinatorQuestions` uses (hook input
`agentId`, `role: null`, `env.vars`), and passes it to `stopReason`. For a worker whose next command is run by the
coordinator, the reason tells it to send the coordinator the message `run green` and wait for its reply, and does not
name the command. Every other stop keeps the exact text it had before.

## Files Changed

- [x] `integrations/specsmd/src/hook/session.ts` - `stopReason` takes a worker flag; the constant `COORDINATOR_GREEN`
  recognises the next command `aidlc-gate green`; `mainStop` derives the flag with `isWorker` and its docstring states
  the worker behaviour. Signature of `mainStop` unchanged.
- [x] `memory-bank/bolts/human-interface-stop-hook-worker-text-93c27685/vc-03-implementation-notes.md` - this document.

## Decisions

- **Mapping from the next command, not from the phase**: the worker text applies when the text that `nextCommand`
  returns starts with `aidlc-gate green`. The `checkpoint` mapping of the plan (`CP-A/B/C ready`) was removed after the
  green gate failed changed-branch coverage (8/11 against 0.75): no automatic phase has `checkpoint` as next command, so
  the branches were unreachable and untestable through `mainStop`.
- **Only the middle sentence changes**: the worker text keeps the phase and round sentence and the escalate sentence;
  only `Continue with: <command>.` is replaced by the coordinator instruction. `aidlc-gate escalate` is not one of the
  commands the worker hook rules reserve for the coordinator, so it stays.
- **Worker flag computed before the bolt loop**: the predicate depends only on the hook input and process variables,
  not on the bolt, so it is evaluated once per call. Blocking once per phase entry, the `stop-blocked` history event and
  the `runsElsewhere` skip are unchanged.

## Deviations

The `checkpoint` mapping of the plan interpretation is dropped (see Decisions).

## Conflicts Raised

None.

## Green Gate

- Last green report: none yet; the green gate is run by the coordinator.
- Attempts in this round: 0 green gate runs by this session. Local run of the vitest files
  `stop-hook-worker-text.test.ts`, `session.test.ts` and `stop-hook-coordinator.test.ts`: 3 files, 51 tests passed.
  Typecheck, eslint and prettier were not run locally (outside the permission profile of the bolt); the green gate
  runs them.

## Dependencies Added

None.

## Developer Notes

Deviation from the plan interpretation: the `checkpoint` to `CP-A/B/C ready` mapping is not implemented; a later change
of `AUTOMATIC_PHASES` that makes a checkpoint phase automatic needs it together with a test.
