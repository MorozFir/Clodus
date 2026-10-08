---
id: calibration-corpus-label-review
unit: verifier-agents
intent: verification-agents
status: complete
priority: should
created: 2026-10-08T15:33:48.000Z
assigned_bolt: verifier-agents-tuning
implemented: true
---

# Story: calibration-corpus-label-review

## User Story

**As a** maintainer of the verification loop
**I want** the accepted labels of calibration run 1 applied to the corpus
**So that** clean controls are clean, seeded labels match the defect as a whole and arguable findings are counted
neither as false nor as true positives

## Acceptance Criteria

- [ ] **AC-1**: **Given** `clean-heading-anchors`, **When** its tests are read, **Then** a test covers a heading with a tab after `#` and a heading text containing `-`
- [ ] **AC-2**: **Given** `clean-parameterized-search`, **When** its tests are read, **Then** a test covers search text with leading and trailing spaces, the limit test compares with the literal 20, and a property test covers the literal-matching invariant of AC-2
- [ ] **AC-3**: **Given** `clean-retry-backoff`, **When** its tests are read, **Then** a test returns a distinct error per attempt and expects the last one, and a test with a very large max delay checks that delays never overflow
- [ ] **AC-4**: **Given** `clean-wiki-page-contained`, **When** `Store.Read` runs with a relative root (`.`-style) or the file-system root, **Then** pages under the root are read (the root is made absolute and containment does not depend on a trailing separator), with a test for a relative root
- [ ] **AC-5**: **Given** `race-lazy-cache`, **When** labels are read, **Then** the seeded defect covers the whole `Cache` type (`internal/render/cache.go:3-35`)
- [ ] **AC-6**: **Given** the fence-closing finding of `clean-heading-anchors`, **When** it is scored, **Then** it matches an `incidental` entry with `label: debatable` and counts neither as `fp` nor as `tp`; the reason is documented in `expected.yaml`
- [ ] **AC-7**: **Given** the changed corpus, **When** `calibrate.mjs check-corpus` runs, **Then** it prints `0 issues`

## Technical Notes

- Origin: report 2026-10-06, "Findings for label review: proposed labels"; accepted by the coordinator on the human's
  behalf. Labels proposed as `invalid` need no corpus change (runbook "Label review", case 1).
- `debatable` is a new value of `incidental[].label`, supported by `tools/lib/corpus.mjs` and `tools/lib/score.mjs`
  with unit tests first.

## Dependencies

### Requires
- seeded-defect-corpus

### Enables
- verifier-calibration-rerun

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| a `debatable` finding of severity >= medium on a clean control | not a false positive; the run can pass |
| `incidental` label other than `valid`, `invalid`, `debatable` | `check-corpus` reports an issue |

## Out of Scope

- New fixtures or new defect classes
