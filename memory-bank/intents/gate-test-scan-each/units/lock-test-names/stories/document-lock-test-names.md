---
id: document-lock-test-names
unit: lock-test-names
intent: gate-test-scan-each
status: complete
priority: must
created: 2026-10-09T20:09:24Z
assigned_bolt: lock-test-names-docs
implemented: true
---

# Story: document-lock-test-names

## User Story

**As a** bolt owner
**I want** the verification guides to describe how the lock obtains test names
**So that** bolt owners and test authors know which test styles the gate supports

Requirement: FR-6

## Acceptance Criteria

- [ ] **Given** `docs/en/verification/` and `docs/ru/verification/`, **When** this bolt completes, **Then** both describe `commands.list` for the ts and go profiles, `names_source`, `unresolved_titles`, `unreported_tests` and the compatibility of existing locks, with identical content in the same files
- [ ] **Given** `memory-bank/verification.yaml`, **When** this bolt completes, **Then** the ts profile sets `commands.list: [npx, vitest, list, "--json={out}"]` and the go profile documents its choice, with bilingual comments

## Technical Notes

- `docs/{en,ru}/verification/configuration.md`, `loop.md`.

## Dependencies

### Requires
- runner-listed-lock-names, go-dynamic-subtest-names, unreported-locked-tests-signal

### Enables
- None

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| none | none |
