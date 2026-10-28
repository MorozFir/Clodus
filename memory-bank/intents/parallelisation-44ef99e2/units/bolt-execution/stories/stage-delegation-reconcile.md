---
id: stage-delegation-reconcile
unit: bolt-execution
intent: parallelisation-44ef99e2
status: complete
priority: should
created: 2026-10-19T18:15:00.000Z
assigned_bolt: bolt-execution-runner-44ef99e2
implemented: true
---

# Story: stage-delegation-reconcile

## User Story

**As a** maintainer of the AI-DLC toolkit
**I want** stage-level delegation (`aidlc-models delegate`) and the bolt runner (`aidlc-run start`) to follow one
documented model with one implementation of probe, selection and launch
**So that** there is no second, unused delegation path that diverges from what the coordinator loop does

## Acceptance Criteria

- [ ] **Given** the bolt, **When** its plan stage ends, **Then** `memory-bank/bolts/bolt-execution-runner-44ef99e2/`
  holds a decision record that states the single model (the bolt is the unit given to a worker; stages run inside the
  worker; which stage-level delegations remain, if any) and, for `aidlc-models delegate`, one of: kept as a
  stage-scoped front end of the runner's selection, or removed
- [ ] **Given** the production sources of `integrations/specsmd/src`, **When** they are searched, **Then** there is one
  Orca probe function, one backend selection function and one Orca launch-argv builder, used by both `aidlc-run start`
  and (if kept) `aidlc-models delegate`; `src/models/delegate/executor.ts` and `src/models/delegate/orca.ts` no longer
  hold their own copies
- [ ] **Given** any launch argv the toolkit produces, **When** it is inspected in tests, **Then** it never contains
  `--worktree current`; a stage-level Orca launch (if kept) names the bolt worktree as `path:<absolute path>`
- [ ] **Given** `aidlc-models delegate` is kept, **When** `aidlc-models delegate --stage <key> --bolt <id> --dry-run
  --json` runs for the same inputs as `aidlc-run start`, **Then** the backend and rule match the runner's for that stage
  and the result carries `rule`; given it is removed, **When** `aidlc-models --help` runs, **Then** `delegate` is not
  listed and its tests (`command.test.ts`, `delegate-extra.test.ts`, `executor.test.ts`, `orca.test.ts`) are removed or
  moved to `src/run/`
- [ ] **Given** the skill and bolt-type texts, **When** `.specsmd/aidlc/skills/construction/bolt-start.md` (section
  "Choose the Executor", lines 174-233) and
  `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md` (executor note, lines 182-185)
  are read, **Then** they describe the one model and the commands that implement it, with no reference to a removed
  command
- [ ] **Given** `src/hook/agent-rules.ts`, which imports `nativeModelPattern` from the delegate module (`:6`), **When**
  the delegate module is changed, **Then** the hook still forces the resolved model and effort of `aidlc-*` roles and
  its existing tests pass unchanged
- [ ] **Given** the personal setting `executor` in `memory-bank/model-selection.local.yaml`, **When** a backend is selected, **Then** it acts as a personal override of the backend preference (`orca` or `subagent`) between the intent setting and `execution.yaml`, and the selection reports rule `personal-override` (CP3 decision 14)

## Technical Notes

- Current stage-level path: `delegateStage` `src/models/delegate/delegate.ts:40-121`, `launchOrca` `:127-162`,
  `selectExecutor` `src/models/delegate/executor.ts:136-177`, `probeOrca` `:95-122`, `orcaLaunchArgs`
  `src/models/delegate/orca.ts:29-48` (`--worktree current` at `:39-40`), command `src/models/delegate/command.ts:26-80`.
- Observed: all 25 recorded runs are `executor: subagent` and no `models/briefs` exist (`requirements.md`
  "Observed"); the stage-level Orca path has no production use.
- Personal setting `executor: auto|orca|subagent` (`src/models/config/personal.ts:33`) is read only by the delegate
  path today; the decision record says whether it becomes a personal override of `backend-selection` or is retired
  (with a migration note for `memory-bank/model-selection.local.yaml`).
- The skill text change here is limited to removing or redirecting the delegation steps; the coordinator loop text is
  written by `coordinator-loop-skill` (unit `methodology-docs`).

## Dependencies

### Requires
- backend-decision-rules
- bolt-runner-contract
- backend-selection
- orca-binary-resolution

### Enables
- methodology-docs: coordinator-loop-skill

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Existing `model-runs.jsonl` lines written by the stage path | Still readable by `aidlc-models report` (schema unchanged) |
| `model-selection.local.yaml` with `executor: orca` after the change | Honoured per the decision record or rejected with exit 5 and a migration hint, never silently ignored |
| Verification role run through Orca (`executor: orca` today) | Covered by the decision record; either the runner path or removal with a documented replacement |

## Out of Scope

- Coordinator loop description in the construction skills (unit `methodology-docs`)
- Changes to the model catalogue other than those needed by the runner
