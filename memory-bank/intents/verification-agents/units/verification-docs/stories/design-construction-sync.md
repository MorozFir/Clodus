---
id: design-construction-sync
unit: verification-docs
intent: verification-agents
status: complete
priority: must
created: 2026-10-08T17:54:15.000Z
assigned_bolt: verification-docs-design-sync
implemented: true
---

# Story: design-construction-sync

## User Story

**As a** maintainer who starts the next intent on this base
**I want** `design.md` to describe the system as it was built, with every accepted deviation and construction decision
in the section it changes
**So that** the construction contract stays the single reference and does not contradict the code, the documentation
and the calibration results

## Acceptance Criteria

- [ ] **AC-1**: **Given** `memory-bank/bolts/verification-docs-loop/design-deviations.md`, **When** `design.md` is read, **Then** each of its 10 items is described in the section it names (4.3/6.4 second state writer, 4.14 reviewed tree, 4.8 work set `W(r)` and `repro-required`, 4.7/7.2 `decide` sets `extending-tests`, 4.14 surviving mutants under `gate_advisory`, 7.1 additional options, 6.3 tree-wide commands, 6.5 internal error denies every write tool, 4.15 optional profile keys and flat overrides, 5.9 thresholds)
- [ ] **AC-2**: **Given** the stories of `verification-gates-review-fixes`, **When** `design.md` is read, **Then** it states: hook root anchoring with `CLAUDE_PROJECT_DIR` as an upper bound (6.1, 2.2), full-argument matching of profile test commands, `cd` tracking with unknown directory, redirect write operators and shell wrapper options (6.3), fixed diff prefixes and the parse check (4.14), expected criteria of the red gate from `vc-01-plan.md` (4.5/4.12), idempotent `ingest` (4.7), sync containment and link refusal, `.git` excluded from a directory source, validated upgrade state (3.5/3.8), the trust model of repository-supplied commands (4.15), and the `test_globs` of `memory-bank/verification.yaml` in 4.15
- [ ] **AC-3**: **Given** the bolts `verifier-agents-calibration` and `verifier-agents-tuning`, **When** `design.md` is read, **Then** it states: `attack` nullable for non-security roles (8.1), the coverage severity rule and one finding per root cause (5.4), the coverage severity adjustment and the backstop rule of the refuter (5.6), the calibration corpus, results of runs 1 and 2 and the thresholds (5.9), and the human decision that `tdd-verified-construction-bolt` stays the default bolt type although the edge-case role misses the precision threshold
- [ ] **AC-4**: **Given** section 10, **When** it is read, **Then** it lists the follow-ups: integrity hash of `state.json` and `findings.json` (review note N3), pass^3 runs, the proposed labels of the report 2026-10-08, growth of the security seeded set, the role model and `maxTurns` notes of the final review, and the open questions of the review not addressed by the fixes
- [ ] **AC-5**: **Given** every changed section, **When** it is read, **Then** it carries a short note starting with "Changed in construction" that names the source bolt; the text of the decisions table (section 0) and the questions of 10.2 are kept, and their outcome is added, not substituted
- [ ] **AC-6**: **Given** the checks of earlier bolts that read `design.md` (`verifier-agents-shared-contract`, `verifier-agents-security`), **When** they run, **Then** they still pass

## Technical Notes

- Inputs: the final review summary of the intent (round 1), walkthroughs of `verification-gates-review-fixes`,
  `verifier-agents-calibration`, `verifier-agents-tuning`, reports `2026-10-06-calibration.md` and
  `2026-10-08-calibration.md`.

## Dependencies

### Requires
- verification-loop-guide
- calibration-results-docs

### Enables
- inception-construction-closure

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| a deviation changes a JSON contract block read by a check (8.1, 5.6) | the block keeps its keys and enum values; the change is stated in prose after the block |
| a decision was later revised (default bolt type, thresholds) | the original row stays; the revision is a dated note |

## Out of Scope

- Changes to code, role definitions, documentation under `docs/` or README files
