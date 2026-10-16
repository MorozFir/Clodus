---
id: availability-probe
unit: model-resolution
intent: model-selection
status: complete
priority: must
created: 2026-10-09T13:40:00.000Z
assigned_bolt: model-resolution-discovery
implemented: true
---

# Story: availability-probe

## User Story

**As a** developer
**I want** an optional probe of each candidate model with one minimal non-interactive call of the client
**So that** only models that actually work for me are used

Requirement: FR-14

## Acceptance Criteria

- [ ] **Given** `--probe` and a descriptor `probe_command` with `{model}`, **When** discover runs, **Then** one call per candidate is made with the id substituted as a single argument and a 60 s timeout; result `ok` or `failed` with the exit code is recorded
- [ ] **Given** no `--probe`, **When** discover runs, **Then** no client call is made and `probe` is `skipped`
- [ ] **Given** some probes fail, **When** discover finishes, **Then** exit 4, results written, failed models listed
- [ ] **Given** probe output, **When** it is recorded, **Then** only the status and exit code are stored, never output text

## Technical Notes

- Module `src/models/discover/probe.ts`; subprocess via `src/shared/exec.ts`.

## Dependencies

### Requires
- model-discovery-command

### Enables
- personal-availability-discovery

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Client binary missing | all probes `failed: not-installed`, exit 4 |

## Out of Scope

- Measuring model quality
