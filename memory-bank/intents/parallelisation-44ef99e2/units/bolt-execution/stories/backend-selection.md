---
id: backend-selection
unit: bolt-execution
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: bolt-execution-runner-44ef99e2
implemented: true
---

# Story: backend-selection

## User Story

**As a** developer running an intent
**I want** the runner to choose the backend of each bolt by a fixed order of settings and rules and to say which rule
chose it
**So that** bolts run in Orca when it is available and preferred, in subagents otherwise, and I can see why

## Acceptance Criteria

- [ ] **Given** no `--backend` flag, **When** `aidlc-run start <bolt-id> --json` runs, **Then** the backend is the first
  match of: (1) the intent setting `execution.backend` in the frontmatter of
  `memory-bank/intents/<intent>/requirements.md`, (2) the project setting `backend` in `memory-bank/execution.yaml`,
  (3) when the setting is absent or `auto`, the rules of `decision-table.md` in order, where a rule that selects `orca`
  applies only when the Orca probe succeeds, (4) `subagent`; and `result.rule` is one of `flag`, `intent-setting`,
  `project-setting`, a decision-table rule id, or `subagent-fallback`
- [ ] **Given** `--backend orca|subagent|session`, **When** `aidlc-run start` runs, **Then** that backend is used and
  `result.rule` is `flag`; `session` is selected only by the flag or by an explicit setting, never by step (3) or (4)
- [ ] **Given** `orca` is forced (flag or setting) and the Orca probe fails, **When** `aidlc-run start` runs, **Then**
  it exits 3 with the probe notes (for example `orca unreachable: binary not found`) and creates nothing; with no
  forced backend and a failed probe the run proceeds on `subagent` with `result.rule: "subagent-fallback"` and the
  probe notes in `result.notes`
- [ ] **Given** `subagent` is forced or selected and the client of the assignment is not `claude-code` (the catalogue
  client has no `subagent` executor kind, `.specsmd/aidlc/model-catalog.yaml:13-24`), **When** `aidlc-run start` runs,
  **Then** it exits 3 naming the client; a decision-table rule `non-claude-client` selects `orca` instead
- [ ] **Given** an intent setting with a value outside `auto|orca|subagent|session`, **When** `aidlc-run start` runs,
  **Then** it exits 5 naming the file and the key, and no fallback to the project setting happens
- [ ] **Given** any started run, **When** the run record is written by `aidlc-run finish`, **Then** it carries the
  backend in `executor` and the rule in the note `backend-rule:<rule>`, so `aidlc-models report` and
  `aidlc-metrics` can group runs by rule
- [ ] **Given** a fixture with Orca reachable and one with Orca unreachable (probe injected, no real Orca), **When** the
  same plan of bolts is started with `backend: auto`, **Then** the tests show the backend and rule of each bolt for both
  fixtures, and the Orca probe is executed at most once per `aidlc-run start` invocation

## Technical Notes

- Existing selection to reuse or replace: `selectExecutor` in `integrations/specsmd/src/models/delegate/executor.ts:136-177`
  (explicit `orca` that cannot run throws `DelegationError`, exit 3) and `probeOrca` (`executor.ts:95-122`). The probe
  uses the binary of `orca-binary-resolution`.
- Personal setting `executor` (`memory-bank/model-selection.local.yaml`, `src/models/config/types.ts:82`) is the
  stage-level predecessor of the project setting; story `stage-delegation-reconcile` decides whether it stays as a
  personal override (then it is step 0 with rule `personal-setting`) or is migrated.
- Rule ids come from `memory-bank/bolts/bolt-execution-spike-44ef99e2/decision-table.md` (story
  `backend-decision-rules`).
- `memory-bank/execution.yaml` schema and defaults: story `execution-limits`; this story reads only `backend`.

## Dependencies

### Requires
- backend-decision-rules
- bolt-runner-contract
- orca-binary-resolution

### Enables
- stage-delegation-reconcile
- execution-limits (shares `memory-bank/execution.yaml`)
- process-metrics: execution-question-metrics (backend and rule per run)

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Intent setting `auto`, project setting `orca` | Intent `auto` wins: decision-table rules apply, rule id reported |
| `memory-bank/execution.yaml` missing | Treated as `backend: auto` |
| Probe times out (5 s) | Probe failed; reason `timed out after 5000 ms` in notes |
| Decision-table rule selects `orca` for a non-Claude client and Orca is unreachable | Exit 3 with rule `non-claude-client` |
| `--dry-run` with Orca reachable | Probe runs; nothing is created |

## Out of Scope

- The decision table itself (story `backend-decision-rules`)
- Binary resolution details (story `orca-binary-resolution`)
- Limits and scheduling (stories `execution-limits`, `bolt-dag-plan`)
