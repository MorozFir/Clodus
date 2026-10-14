---
id: complexity-command
unit: model-resolution
intent: model-selection
status: complete
priority: must
created: 2026-10-09T12:52:00.000Z
assigned_bolt: model-resolution-cli
implemented: true
---

# Story: complexity-command

## User Story

**As a** bolt owner
**I want** `aidlc-models complexity --bolt <id> [--risk <flags>] [--set <level> --reason <text>]` writing the `models.complexity` block of `bolt.md`
**So that** the level, its inputs and any human override are stored with the bolt

Requirement: FR-3

## Acceptance Criteria

- [ ] **Given** a bolt with the upstream complexity block, **When** the command runs, **Then** `models.complexity` holds level, source `rubric`, score, risk and rationale; other frontmatter keys and the body are unchanged
- [ ] **Given** `--set high --reason "..."`, **When** the command runs, **Then** level is `high`, source `override`, `override_reason` stored
- [ ] **Given** `--set` without `--reason`, **When** the command runs, **Then** exit 5
- [ ] **Given** a frozen bolt, **When** the command runs, **Then** exit 5: the level of a started bolt is not changed

## Technical Notes

- Frontmatter editing via `src/shared/frontmatter.ts` (round-trip preserving).

## Dependencies

### Requires
- complexity-rubric
- resolve-command

### Enables
- bolt-plan-complexity-step

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Bolt without upstream block | level `medium`, source `defaulted` |

## Out of Scope

- Assessing complexity from code size
