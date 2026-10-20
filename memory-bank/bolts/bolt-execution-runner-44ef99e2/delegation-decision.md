---
bolt: bolt-execution-runner-44ef99e2
story: stage-delegation-reconcile
status: proposed (CP-A)
created: 2026-10-20T13:45:00Z
---

# Decision: one execution model, `aidlc-models delegate` removed

## Model

- The unit given to a worker is the **bolt**. `aidlc-run start <bolt-id>` selects the backend (`orca`, `subagent`,
  `session`) by the ordered decision table (`research/backend-decision-table.md`), creates the bolt worktree with
  `aidlc-git bolt start --isolated`, writes the brief and the permission profile, and prints the launch (`launch` for
  Orca, `spawn` for a subagent). The coordinator runs it; `aidlc-run finish` records the run.
- **Stages run inside the worker** (the session that executes the bolt: Orca worker, bolt subagent, or the
  coordinator for `session`). No stage is delegated to another executor.
- **Roles** (`aidlc-test-author`, `aidlc-implementer`, verifiers, refuter) run as subagents of the bolt executor
  (decision table section 4); an Orca worker cannot start Orca sub-workers (depth limit 1, `evidence/orca-worker-start.md`).
- Remaining stage-level delegations: none.

## `aidlc-models delegate`: removed

Reasons:

1. No production use: all 25 recorded runs before this intent are `executor: subagent`, no `models/briefs` exist
   (`requirements.md`, "Observed").
2. Inside an Orca worker it selects `orca` and the launch is refused by the depth limit (spike finding 13,
   `model-runs.jsonl` of `bolt-execution-spike-44ef99e2`, run of 2026-10-19T19:07:16Z).
3. Its launch used `--worktree current`, which names the coordinator worktree, not the bolt worktree.
4. Keeping it as a stage-scoped front end would need a stage work kind in the decision table that no consumer uses.

What stays: `nativeModelPattern` in `src/models/delegate/executor.ts` (the hook forces role models with it,
`src/hook/agent-rules.ts:6`) and `src/models/delegate/test-helpers.ts` (fixtures of the hook tests). The probe, the
selection and the launch builder exist once, in `src/run/`.

## Personal `executor` (CP3 decision 14)

`executor: orca|subagent` in `memory-bank/model-selection.local.yaml` is a personal backend override of
`aidlc-run start`, applied after the flag and the intent setting and before `memory-bank/execution.yaml` (rule
`personal-override`). `executor: auto` means no override. No migration of the file is needed.

## Verification roles through Orca (`executor: orca` before this bolt)

Replaced: the roles of a bolt run as subagents of the bolt executor. Work that must run in its own Orca process is a
bolt started with `aidlc-run start --backend orca` (or `orca_required` in `memory-bank/execution.yaml`).

## Worker marker: residual risk (runner-plan PC-3)

A worker is recognised by the marker variables `AIDLC_ROLE`, `AIDLC_BACKEND`, `AIDLC_BOLT` and
`AIDLC_COORDINATOR_ROOT` (Orca worker: set by the launch command; subagent worker: the required Bash prefix). The
`PreToolUse` hook denies every Bash command that removes or overrides a marker in shell syntax (`unset`, `env -u`,
`env -i`, an assignment or `export` of a marker, `export -n`), and `aidlc-gate` refuses human decisions while
`AIDLC_ROLE` holds a worker value. Residual risk, accepted: a program that edits its own environment before it starts
`aidlc-gate`, for example an interpreter one-liner (`node -e`, `python -c`) that deletes `AIDLC_ROLE` from its
environment and spawns the gate, is not recognised by the hook, because the hook reads the command text, not the
behaviour of the program. The gate's human-decision refusal then does not apply to that process. The permission
profile limits this: interpreters are not in the allow list of the profile, so under `dontAsk` such a call is denied
unless a verification command of the profile runs it.

## Alternatives

- Keep `delegate` as a stage-scoped front end of `selectBackend`: rejected for reason 4 and because the bolt-start
  skill would keep two executor choices.
- Two-step Orca launch vs settings-local launch: both verified at depth 0 (`probes/two-step-launch.log`); the two-step
  launch is used because the profile file and `AIDLC_ROLE` stay outside the worker-writable worktree.
