---
id: plan-stage-loop-budget
unit: round-budget
intent: gate-round-budget-0d16ae8f
status: complete
priority: must
created: 2026-10-11T13:29:00.000Z
assigned_bolt: round-budget-docs-0d16ae8f
implemented: true
---

# Story: plan-stage-loop-budget

## User Story

**As a** developer approving a plan
**I want** the plan to state the loop budget and CP-A to ask me about it
**So that** the budget fits the size and risk of the bolt from the start

## Acceptance Criteria

- [ ] **Given** the tdd-verified bolt type template, **When** read, **Then** stage 1 lists a mandatory "Loop budget" section in vc-01-plan.md (max_rounds, max_extra_rounds, justification) and the CP-A summary includes it
- [ ] **Given** CP-A approval, **When** the budget differs from the project defaults, **Then** the template instructs to write it to the `verification.loop` override in bolt.md before `aidlc-gate init`
- [ ] **Given** the verify stage of the template, **When** read, **Then** it describes `budget` and `resume --extra-round --fix` as the human ways to continue after budget exhaustion or decide done

## Dependencies

### Requires
- fix-round-on-selected-findings

### Enables
- document-round-budget
