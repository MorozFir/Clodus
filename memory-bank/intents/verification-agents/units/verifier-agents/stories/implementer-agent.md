---
id: implementer-agent
unit: verifier-agents
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verifier-agents-workers
implemented: true
---

# Story: implementer-agent

## User Story

**As a** orchestrating construction session
**I want** an `aidlc-implementer` role that makes locked tests pass with a general solution and reports spec/test conflicts
**So that** implementation does not bend tests and conflicts reach a human

## Acceptance Criteria

- [ ] **Given** the definition, **When** its frontmatter is parsed, **Then** `name: aidlc-implementer`, tools `Read, Grep, Glob, Edit, Write, Bash`, `model: sonnet`, `maxTurns: 120`
- [ ] **Given** the prompt, **When** it is reviewed, **Then** it contains the general-solution block, explains why tests are read-only, and instructs `aidlc-gate conflict ...` then stop
- [ ] **Given** the prompt, **When** it is reviewed, **Then** it contains no verifier rubric, no `verify with a subagent` and no `double-check` instruction
- [ ] **Given** the prompt, **When** it is reviewed, **Then** it requires coding standards: bilingual comments, error wrapping, no agent wording in code

## Technical Notes

- Design 5.7; research R2 §6.8.

## Dependencies

### Requires
- verifier-common-protocol

### Enables
- bolt-type-stages-and-checkpoints

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Green gate fails repeatedly | role reports remaining failures; orchestrator escalates after `max_green_attempts` |
| Test requires behavior outside story scope | conflict, not implementation |

## Out of Scope

- Choosing architecture beyond the plan
