---
stage: implement
bolt: model-delegation-executors
created: 2026-10-14T21:30:00Z
---

# Implementation Notes - model-delegation

## Summary

Executor selection, the Orca probe, the launch argument array, the `aidlc-models delegate` command and the `Agent` branch
of the pre-tool-use hook are implemented in place of the stubs. The 81 locked tests of the bolt and the neighbouring
hook, cli and catalogue tests pass; build, typecheck and lint report nothing.

## Files Changed

- [x] `integrations/specsmd/src/models/delegate/types.ts` - stub-only sentinel class removed (no locked test imports it); types and `DelegationError` unchanged.
- [x] `integrations/specsmd/src/models/delegate/executor.ts` - `nativeModelPattern`, `probeOrca` (two commands, 5000 ms timeout each, never throws, one `orca unreachable: <reason>` note) and `selectExecutor` (order of D2).
- [x] `integrations/specsmd/src/models/delegate/orca.ts` - `checkLaunchValue` (model id pattern and no leading dash, exit 5) and `orcaLaunchArgs`, which checks agent, model and non-null effort before building the array.
- [x] `integrations/specsmd/src/models/delegate/delegate.ts` - `delegateStage` (resolution through `resolveForCommand`, interactive flag from the catalogue, probe only when it can matter, brief path, notes) and `launchOrca` (runs the array, failure messages `orca worker-start failed: ...`, exit 1).
- [x] `integrations/specsmd/src/models/delegate/command.ts` - `run` of `delegate`: decision, text output, launch without `--dry-run` for executor `orca`, decision fields merged into the `--json` result.
- [x] `integrations/specsmd/src/hook/agent-rules.ts` - `checkAgentCall`.
- [x] `integrations/specsmd/src/hook/output.ts` - `updateDocument`.
- [x] `integrations/specsmd/src/hook/pre-tool-use.ts` - the `Agent` branch awaits `checkAgentCall` inside a try/catch; an internal error is written to stderr and denies.

`src/hook/types.ts`, `src/hook/hook-cli.ts` and `src/models/cli/main.ts` already carried the additive edits of the test stage and were not changed.

## Decisions

- **Interactive flag from the catalogue stage default** (`stageDefault`): the catalogue is the only place the plan names for the flag.
- **Probe skipped** for interactive stages, when the session model equals the resolved model, and for personal `executor: subagent`.
- **Client descriptor from `effectiveProfile`** for both the command and the hook, so no unreachable "unknown client" branch exists.
- **Hook order**: no active bolt, non-`aidlc-` type or non-`Agent` tool allows first; then layers are loaded (a failure denies with the resolver message, EC-1); a role without a catalogue stage `verify.<role>` allows; the first active bolt is resolved, the others must agree on model and client effort; the model must match the native pattern of the client; then model and effort are compared and completed.
- **Effort check** on a given `effort` that differs from a non-null client effort denies, as D8 describes.
- **Lazy import of `agent-rules.js`** in the `Agent` branch of `pre-tool-use.ts` keeps the module load time of Write and Bash calls within the hook latency budget; an import failure denies like any internal error.
- **Values in deny texts** that are not strings are printed as JSON.

## Deviations

None. `subagent-model-guard-hook#AC-4` stays manual (D9).

## Round 1 fixes

- `f-06f095403e22`: `launchOrca` reports the first non-empty trimmed stderr line of a failed start.
- `f-196e8c0b7d07`: `delegateStage` probes Orca only when the client descriptor `executor_kinds` contains `orca`, in addition to the earlier conditions.
- `f-e3eb20bd0ea2`: `delegateStage` throws `ModelsInputError` (exit 5) for an empty or whitespace-only `--spec` before resolution, so nothing is probed, resolved into argv or run.
- `f-e6e26d187fc2`: the cross-bolt mismatch deny reason in `agent-rules.ts` names model and client effort of each bolt (a null effort prints as `null`).
- D11 (deviation from the first D8 wording, now amended): an `effort` different from a non-null client effort is denied whether or not `model` is given; the implementation already behaved so and a test locks it.
- D12: the end-to-end scenario of the hook with `updatedInput` lives in `test/models-e2e/hook-agent.test.ts`; no production change.

## Conflicts Raised

None.

## Green Gate

- Last green report: not run in this attempt (bolt tests run directly).
- Attempts in this round: 0

## Dependencies Added

None.

## Developer Notes

- No run record is written; `model-delegation-run-records` owns it.
- `launchOrca` refuses a decision without an array; the command never calls it that way.
