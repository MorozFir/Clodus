---
id: verification-loop-guide
unit: verification-docs
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verification-docs-loop
implemented: true
---

# Story: verification-loop-guide

## User Story

**As a** developer running a verified bolt
**I want** a bilingual guide to the test-first verified construction loop
**So that** I know what happens at each stage, what I approve at checkpoints and how escalations work

## Acceptance Criteria

- [ ] **Given** `docs/{en,ru}/verification/loop.md`, **When** they are compared, **Then** identical structure and content
- [ ] **Given** the guide, **When** it is read, **Then** it explains the five stages, loop phases, red/green gates, test lock and tamper detection, findings ledger states, termination rules, checkpoints and escalation options with a diagram
- [ ] **Given** the guide, **When** it is read, **Then** it includes an end-to-end usage example (from bolt planning to `bolt-complete.cjs`) consistent with the E2E `fix-converges` scenario
- [ ] **Given** the guide, **When** it is searched, **Then** no agent/LLM/assistant wording; roles are described as verifier/worker roles

## Technical Notes

- Open question Q6 decides whether role definition paths may be named; default: name config paths, neutral words.

## Dependencies

### Requires
- loop-e2e-scenarios
- bolt-type-stages-and-checkpoints
- review-findings-render

### Enables
- readme-bilingual-update

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Term that would name an agent, model or assistant | replaced with neutral wording ("verifier role", "review stage") per CLAUDE.md §1 |
| Behavior differs between design and implementation | document implementation; open a bolt-replan note |

## Out of Scope

- Calibration internals
