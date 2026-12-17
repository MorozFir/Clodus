---
id: bolt-worker-model-default
unit: bolt-execution
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-20T18:00:00.000Z
assigned_bolt: bolt-execution-effort-44ef99e2
implemented: true
---

# Story: bolt-worker-model-default

## User Story

**As a** developer running bolts through workers and role subagents
**I want** the whole-bolt worker to run on the standard tier (sonnet) with effort medium by default
**So that** the chat that only drives methodology steps and records state does not consume the most expensive model; the expensive models are left to the roles that need them

## Acceptance Criteria

- [ ] **Given** the built-in catalogue, **When** `aidlc-models resolve --stage construction.worker --bolt <id>` runs for bolts of complexity low, medium and high, **Then** each resolves to the standard tier (`sonnet` for claude-code) with effort `medium`
- [ ] **Given** a project rule `stages.construction.worker: { tier: deep, effort: high }`, **When** resolve runs, **Then** the project rule wins
- [ ] **Given** `aidlc-run start <bolt> --backend orca`, **When** the launch argv is built, **Then** it uses the model and effort resolved for `construction.worker` (verified after bolt-execution-runner-44ef99e2 integrates; manual check at CP-C if the runner is not yet integrated)

## Technical Notes

- The `construction.worker` stage key is introduced by bolt-execution-runner-44ef99e2 (CP3 #13); this story fixes its default.

## Dependencies

### Requires
- None

### Enables
- None
