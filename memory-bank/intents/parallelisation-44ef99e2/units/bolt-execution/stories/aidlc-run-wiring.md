---
id: aidlc-run-wiring
unit: bolt-execution
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-28T22:00:00Z
assigned_bolt: bolt-execution-wiring-44ef99e2
implemented: true
---

# Story: aidlc-run-wiring

## User Story

**As a** coordinator driving bolts with `aidlc-run`
**I want** the runner, the scheduler and the question routing to work as one command
**So that** the loop of FR-4 and FR-6 runs end to end instead of through stubs and manual steps

## Acceptance Criteria

- [ ] **Given** `aidlc-run plan|next|state|cleanup`, **When** they run, **Then** they call `runSchedulerCommand` of `src/run/scheduler/commands.ts`; `aidlc-run ask|inbox|answer` call `runQuestionsCommand` of `src/run/questions/commands.ts`; both `commands.stub.ts` files are deleted and no source imports them
- [ ] **Given** `aidlc-run start <bolt>`, **When** the scheduler refuses the bolt (limit, memory, overlapping `owned_paths`, unmet dependency), **Then** start exits with the scheduler's refusal code and message and launches nothing; when admitted, the run is recorded with `recordRun` and the worker handle with `setHandle`
- [ ] **Given** `aidlc-run start <bolt> --resume`, **When** it runs, **Then** it uses `resumeRun` and refuses unless the bolt worktree is registered in `git worktree list` (scheduler residual)
- [ ] **Given** `aidlc-run finish <bolt>` after the worker reported done, **When** it runs, **Then** it completes the bolt record, integrates the bolt branch with `aidlc-git integrate` from the topic worktree (CP3 #11), marks the run integrated (`markFinished` and the integrated status, follow-up f-819d59671d8d), and commits `events.jsonl` with `commitCoordinatorEvents` (CP3 #5); an integration conflict leaves the run finished-not-integrated and prints the `integrate --continue` procedure
- [ ] **Given** `aidlc-git intent finish`, **When** `events.jsonl` has uncommitted lines, **Then** they are committed on the topic branch before the finish checks (CP3 #5)
- [ ] **Given** `memory-bank/execution.yaml`, **When** the scheduler reads limits, **Then** it uses the runner's `loadExecutionConfig` through `limitsFromConfig` (one schema, one loader)

## Technical Notes

- Integration notes of bolt-execution-scheduler-44ef99e2 and human-interface-questions-44ef99e2 (D4) in their bolt directories.
- `.specsmd/aidlc/scripts/bolt-complete.cjs` stays unchanged here (skill-side change in methodology-docs-skills-44ef99e2).

## Dependencies

### Requires
- bolt-runner-contract, bolt-dag-plan, loop-state-resume, coordinator-inbox, question-event-log

### Enables
- coordinator-loop-skill
