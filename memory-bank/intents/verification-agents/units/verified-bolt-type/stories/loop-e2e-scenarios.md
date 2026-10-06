---
id: loop-e2e-scenarios
unit: verified-bolt-type
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verified-bolt-type-wiring
implemented: true
---

# Story: loop-e2e-scenarios

## User Story

**As a** maintainer of the verification loop
**I want** end-to-end scenario tests of the whole loop with scripted role outputs
**So that** gates, ledger, hooks and the bolt type contract work together before real use

## Acceptance Criteria

- [ ] **Given** a temporary git repo with a tiny TS module, a verified bolt and scripted outputs, **When** scenario `clean-pass` runs, **Then** init -> red -> lock -> green -> ingest -> tally -> decide `done` -> complete-check exit 0 -> `bolt-complete.cjs` allowed by hook
- [ ] **Given** scenario `fix-converges`, **When** it runs, **Then** round 1 `fix`, extension lock epoch 2, green, round 2 `done`; finding FIXED
- [ ] **Given** scenario `no-progress`, **When** it runs, **Then** round 2 escalates with `no-progress`
- [ ] **Given** scenario `oscillation`, **When** it runs, **Then** a FIXED fingerprint reappears and decide escalates with `oscillation`
- [ ] **Given** scenario `tamper`, **When** it runs, **Then** a locked test edited by `Bash sed -i` is denied by hook; editing via direct fs write is caught by green with exit 4
- [ ] **Given** scenarios `conflict` and `verifier-failure`, **When** they run, **Then** decide escalates with `conflict` and `verifier-failure` respectively
- [ ] **Given** scenario `premature-complete`, **When** it runs, **Then** the hook denies `bolt-complete.cjs` while complete-check fails

## Technical Notes

- Location `integrations/specsmd/test/e2e/`; part of `npm run check`; hermetic (no network).

## Dependencies

### Requires
- hooks-settings-wiring
- project-verification-config
- decide-termination
- complete-check-gate
- stage-artifact-templates

### Enables
- verification-loop-guide

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Slow CI machine | per-scenario timeout 60 s, documented |
| vitest not installed in fixture | fixture uses the workspace toolchain |

## Out of Scope

- Running real subagents in tests
