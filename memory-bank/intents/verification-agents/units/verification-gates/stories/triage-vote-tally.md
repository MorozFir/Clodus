---
id: triage-vote-tally
unit: verification-gates
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verification-gates-ledger
implemented: true
---

# Story: triage-vote-tally

## User Story

**As a** orchestrating construction session
**I want** a triage plan of which findings need refuter verdicts and a deterministic tally of those verdicts
**So that** precision filtering is done by independent judgments while counting is done in code

## Acceptance Criteria

- [ ] **Given** OPEN introduced unverified findings, **When** the triage plan is computed, **Then** findings with severity >= medium or a repro are listed with lenses: `independent` by default, `reachability|impact|defenses` for security high/critical
- [ ] **Given** three lens verdicts with two `confirm`, **When** they are tallied, **Then** the finding is `confirmed`
- [ ] **Given** three lens verdicts with two `refute` citing evidence, **When** they are tallied, **Then** the finding becomes REFUTED with the verdict refs in `verification.votes`
- [ ] **Given** a single `predates` verdict, **When** it is tallied, **Then** `verification.status: predates`, advisory
- [ ] **Given** a verdict with `severity_adjustment: lower-one`, **When** it is tallied, **Then** final severity drops one level and never increases
- [ ] **Given** a missing verdict file for a planned (finding, lens), **When** tally runs, **Then** it reports `INVALID-INPUT` naming the missing file

## Technical Notes

- Design 4.7 steps 4-5, 5.6; 2-of-3 majority for lens panels; tie (`unverified` majority) keeps the finding unverified and load-bearing evaluation treats it as not confirmed but flags `needs_decision` if severity is critical.

## Dependencies

### Requires
- ledger-state-machine

### Enables
- decide-termination
- finding-refuter-agent

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Refute verdict without evidence refs | counted as `unverified` |
| More verdicts than planned (retry) | latest per (finding, lens) wins; earlier kept in history |
| Convergence: new low finding in round 2 | not planned for triage |

## Out of Scope

- Spawning refuters (orchestrator)
