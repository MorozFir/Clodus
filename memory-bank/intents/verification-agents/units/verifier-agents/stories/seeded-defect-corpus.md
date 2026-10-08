---
id: seeded-defect-corpus
unit: verifier-agents
intent: verification-agents
status: complete
priority: should
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verifier-agents-calibration
implemented: true
---

# Story: seeded-defect-corpus

## User Story

**As a** maintainer of the verification loop
**I want** a seeded-defect corpus with clean controls and expected findings
**So that** verifier quality is measured instead of assumed

## Acceptance Criteria

- [ ] **Given** `memory-bank/verification-calibration/corpus/`, **When** it is listed, **Then** it has at least 10 seeded fixtures (SQL/command injection, path traversal, missing authorization, prompt injection via retrieved content, off-by-one, unhandled error path, silent fallback, unmet criterion, tautological test, race) and at least 3 clean controls
- [ ] **Given** each fixture, **When** it is read, **Then** it contains a mini story with criteria, a base and a changed state (diff), and `expected.yaml` with expected role, category, location and severity range
- [ ] **Given** the corpus, **When** it is checked, **Then** fixtures are small (< 300 changed lines) and in Go or TS

## Technical Notes

- Design 5.9; research R2 §6.9, R3 §3.6 item 10. Fixtures are data under memory-bank, not compiled by the main build.

## Dependencies

### Requires
- security-verifier-agent
- functional-verifier-agent
- edge-case-auditor-agent
- finding-refuter-agent
- test-author-agent

### Enables
- verifier-calibration-run

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Fixture accidentally contains two defects | both listed in `expected.yaml` |
| Clean control triggers a valid but unseeded finding | label reviewed by a human and corpus updated |

## Out of Scope

- Large real-world benchmarks
