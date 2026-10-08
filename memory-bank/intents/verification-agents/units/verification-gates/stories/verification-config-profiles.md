---
id: verification-config-profiles
unit: verification-gates
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verification-gates-test-gates
implemented: true
---

# Story: verification-config-profiles

## User Story

**As a** bolt owner
**I want** `memory-bank/verification.yaml` (`aidlc-verification/v1`) loaded, validated and merged with bolt overrides
**So that** gates know which commands, globs, formats, thresholds and loop limits apply

## Acceptance Criteria

- [ ] **Given** the example config of design 4.15, **When** it is loaded, **Then** it validates and resolves the profile by `default_profile` or `detect` files
- [ ] **Given** a bolt `verification` frontmatter override, **When** the effective config is computed, **Then** overrides merge over project values and the snapshot is reproducible
- [ ] **Given** a command given as a string instead of an argument array, **When** the config is validated, **Then** it fails with exit 5 (no shell commands)
- [ ] **Given** placeholders `{out}`, `{dir}`, `{regex}`, `{packages}`, **When** a command is expanded, **Then** only known placeholders are substituted; unknown ones fail validation
- [ ] **Given** a configured tool that is not installed, **When** a gate preflight runs, **Then** it exits 5 naming the command

## Technical Notes

- Library `src/gate/tests/config.ts`; schema `verification-config.schema.json`. Defaults: design 4.15.

## Dependencies

### Requires
- shared-cli-primitives

### Enables
- red-gate-failure-classification
- green-gate-changed-line-coverage
- project-verification-config

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Config file missing | exit 5 with path and hint |
| Two profiles detected | `default_profile` wins; without it exit 5 |
| Threshold out of [0,1] | validation error |

## Out of Scope

- Auto-detecting test frameworks beyond the two profiles
