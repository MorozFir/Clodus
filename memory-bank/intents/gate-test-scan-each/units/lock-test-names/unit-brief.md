---
unit: lock-test-names
intent: gate-test-scan-each
phase: inception
status: stories-defined
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-10-09T20:09:24Z
updated: 2026-10-09T20:09:24Z
---

# Unit Brief: lock-test-names

## Purpose

Test names recorded by the test lock of `aidlc-gate`: obtained from the runner list command, with a static fallback
that keeps parametrised levels; source recorded per file; locked names absent from rerun reports reported as
`unreported_tests` instead of flaky.

## Scope

### In Scope
- `src/gate/tests/test-scan.ts`, `lock.ts`, `green.ts`, `config.ts` and the lock, gate-report and verification-config
  schemas
- `commands.list` in `memory-bank/verification.yaml`
- `docs/{en,ru}/verification/`

### Out of Scope
- Command timeout and root vitest configuration (`fix/gate-checkpoint-reject`)
- Emulation of vitest title formatting

## Assigned Requirements

- FR-1, FR-2, FR-3, FR-4, FR-5, FR-6

## Technical Constraints

- `CLAUDE.md`: bilingual comments and docs; verification files written only by `aidlc-gate`.
- Every subprocess as an argument array with the configurable command timeout.
- The documentation bolt overrides the type to `simple-construction-bolt`.

## Bolts

- lock-test-names-runner-list
- lock-test-names-go-subtests
- lock-test-names-unreported-signal
- lock-test-names-skip-markers
- lock-test-names-go-helpers
- lock-test-names-docs

## Story Summary

- **Total Stories**: 8
- **Must Have**: 8

### Stories

- [ ] **runner-listed-lock-names**: the lock records the names the runner lists - Must - Planned
- [ ] **lock-names-source-fallback**: static fallback, `names_source`, `unresolved_titles`, `.each` level kept - Must - Planned
- [ ] **additive-check-name-source**: names compared only within the same source - Must - Planned
- [ ] **go-dynamic-subtest-names**: table-driven Go subtests locked with runner names - Must - Planned
- [ ] **unreported-locked-tests-signal**: `unreported_tests` in the green report - Must - Planned
- [ ] **conditional-skip-lock-markers**: conditional skips as skip markers, regex-aware suite bounds - Must - Planned
- [ ] **go-subtest-owner-ranges**: Go helpers per package, owner ranges, runs without subtests - Must - Planned
- [ ] **document-lock-test-names**: verification guides and `verification.yaml` - Must - Planned
