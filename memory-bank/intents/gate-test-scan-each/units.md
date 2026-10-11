---
intent: gate-test-scan-each
phase: inception
status: units-decomposed
updated: 2026-10-09T20:09:24Z
---

# gate-test-scan-each - Unit Decomposition

### Unit 1: lock-test-names

**Description**: Test names recorded by the test lock, their source (runner list or static scan), the stability
signal for names the runner does not report, and the documentation.

**Assigned Requirements**: FR-1, FR-2, FR-3, FR-4, FR-5, FR-6

**Stories**: runner-listed-lock-names, lock-names-source-fallback, additive-check-name-source,
go-dynamic-subtest-names, unreported-locked-tests-signal, conditional-skip-lock-markers, go-subtest-owner-ranges,
document-lock-test-names

**Dependencies**: none (intent constraint: merged after `fix/gate-checkpoint-reject`).

## Requirement-to-Unit Mapping

- FR-1..FR-6 -> `lock-test-names`

## Bolt Order

`lock-test-names-runner-list` -> (`lock-test-names-go-subtests` -> `lock-test-names-go-helpers`, `lock-test-names-unreported-signal` -> `lock-test-names-skip-markers`) ->
`lock-test-names-docs`
