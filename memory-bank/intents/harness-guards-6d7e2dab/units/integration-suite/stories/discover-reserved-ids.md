---
id: discover-reserved-ids
unit: integration-suite
intent: harness-guards-6d7e2dab
status: complete
priority: must
created: 2026-11-06T20:18:18.000Z
assigned_bolt: integration-suite-discover-stability-6d7e2dab
implemented: true
---

# Story: discover-reserved-ids

## User Story

**As a** developer
**I want** model discovery to behave the same for every candidate id
**So that** a random test failure never rolls back an unrelated bolt

## Acceptance Criteria

- [ ] **Given** the failing property run, **When** it is analysed, **Then** the counterexample is recorded in `vc-03-implementation-notes.md`
- [ ] **Given** the candidate ids `__proto__`, `constructor` and `prototype`, **When** `aidlc-models discover` runs, **Then** each has one defined outcome, proved by example tests with fixed inputs
- [ ] **Given** a stored id, **When** the client catalogue is read back, **Then** no object prototype changes
- [ ] **Given** the file `discover.test.ts`, **When** it runs 20 times in a row, **Then** every run passes

## Technical Notes

- Property test: `integrations/specsmd/src/models/cli/discover.test.ts:688`. Recorded seed from 2026-10-16: -1702337130.
- Use an object without a prototype or a `Map` where ids become keys; decide in the plan whether reserved ids are rejected or stored.

## Dependencies

### Requires
- none

### Enables
- none
