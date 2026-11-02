---
id: single-review-enforcement
unit: verification-gate
intent: parallelisation-followups-93c27685
status: complete
priority: must
created: 2026-10-30T15:00:00.000Z
assigned_bolt: verification-gate-single-review-93c27685
implemented: true
---

# Story: single-review-enforcement

## User Story

**As a** coordinator running a tdd-verified bolt
**I want** `aidlc-gate` to run exactly one review round after the green gate
**So that** the review happens once, at the end of the bolt, without a `bolt.md` key

## Acceptance Criteria

- [ ] **Given** a bolt initialised with the new loop, **When** the first review round is complete, **Then** `decide` goes to the report phase (or to the single fix pass of a CP-C `fix` decision)
- [ ] **Given** the first review round is complete, **When** `resume --fix`, `--extra-round` or a budget raise is requested, **Then** the gate refuses it with a named reason and writes nothing
- [ ] **Given** a confirmed `high`/`critical` security finding or a load-bearing `ac-not-met` finding, **When** CP-C is decided `fix`, **Then** one fix pass runs (repro test, implementation, green gate) followed by a re-check of the fixed findings only, not a new review round
- [ ] **Given** the other findings, **When** CP-C is reached, **Then** each is settled as `accepted` (advisory) or `deferred` with follow-up text

## Technical Notes

- Owner of `src/gate/loop/**`; FR-11 points 2 and 3. Spec-wrong conflicts, scope changes and abort stay immediate (point 4).

## Dependencies

### Requires
- none

### Enables
- none
