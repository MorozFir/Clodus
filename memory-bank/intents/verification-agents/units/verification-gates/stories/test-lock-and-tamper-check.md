---
id: test-lock-and-tamper-check
unit: verification-gates
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verification-gates-test-gates
implemented: true
---

# Story: test-lock-and-tamper-check

## User Story

**As a** bolt owner
**I want** locked tests (`test-lock.json`) with additive-only epochs and tamper detection
**So that** the implementer cannot weaken the approved oracle unnoticed

## Acceptance Criteria

- [ ] **Given** a passing red gate, **When** `lock` runs, **Then** epoch 1 records sha256, test names, assertion counts and skip markers for every file matching `test_globs`
- [ ] **Given** a locked test file modified, **When** the tamper check runs, **Then** it reports the file and the gate exits 4
- [ ] **Given** an extension lock (epoch > 1), **When** a test name was removed or an assertion count decreased or a skip marker added, **Then** lock is refused unless an approved amendment for those files exists
- [ ] **Given** an extension adding new tests only, **When** lock runs, **Then** epoch increments with `kind: extension` and linked finding ids
- [ ] **Given** production code containing a string literal of length >= 6 copied from a test file, **When** heuristics run, **Then** a special-casing signal is recorded in the gate report (not a failure)

## Technical Notes

- Design 4.13; assertion/skip patterns from profile.

## Dependencies

### Requires
- red-gate-failure-classification

### Enables
- green-gate-changed-line-coverage
- phase-write-guard-hook
- complete-check-gate

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| New test file created after lock in implementing phase | tamper (added file) |
| Test fixture under `testdata/` changed | tamper (fixtures are part of `test_globs`) |
| Formatting-only change of a test file | still tamper (hash-based); test author must re-lock in an authoring phase |

## Out of Scope

- Semantic diff of tests
