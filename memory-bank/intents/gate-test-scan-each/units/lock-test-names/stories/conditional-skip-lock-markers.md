---
id: conditional-skip-lock-markers
unit: lock-test-names
intent: gate-test-scan-each
status: complete
priority: must
created: 2026-10-11T14:33:55.000Z
assigned_bolt: lock-test-names-skip-markers
implemented: true
---

# Story: conditional-skip-lock-markers

## User Story

**As a** bolt owner
**I want** the test lock to treat conditional skips as skip markers and the static scanner to bound suite bodies correctly
**So that** a locked test cannot be disabled through `skipIf`/`runIf` without a lock violation, and scanned names keep their suite prefix

Requirement: FR-4, FR-5 (follow-up of the findings deferred by bolt `lock-test-names-unreported-signal`)

## Acceptance Criteria

- [ ] **Given** a locked plain `it("x")` rewritten as `it.skipIf(true)("x")` (or `test.runIf(false)("x")`, `describe.skipIf(...)`), **When** the additive check runs, **Then** it reports a skip-marker violation for that test (f-5126f70f5e5e)
- [ ] **Given** a test that uses `skipIf`/`runIf` in both the locked and the current epoch, **When** the additive check runs, **Then** no violation is reported
- [ ] **Given** a runner-listed changed file whose tests are all conditionally skipped (the runner lists none), **When** the lock is extended, **Then** the file keeps `names_source: runner` and is not refused as a runner-to-scan change (f-68d382be2b5a)
- [ ] **Given** a `describe`/`describe.each` body that contains a regex literal with `)` or `(`, **When** the static scanner reads the file, **Then** later tests keep the full suite prefix and the ancestor suite is not dropped (f-b4925ff79b7f, f-119f64afa7d6)
- [ ] **Given** the lock command prints text warnings, **When** the tests compare them with the JSON warnings, **Then** they compare message by message, not by count (f-a47582b08ad0)

## Technical Notes

- Skip markers: `DEFAULT_SKIP_PATTERNS` in `integrations/specsmd/src/gate/config.ts` or the scanner; a project override must still be able to extend the list.
- Callback bound in `test-scan.ts` (`jsTests`): lex string, template and regex literals and comments before counting parentheses.

## Dependencies

### Requires
- unreported-locked-tests-signal

### Enables
- document-lock-test-names

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Division operator `a / b` inside a suite body | not taken for a regex literal; bound unchanged |
| `skipIf` added to a test that was already `skip` | no new violation beyond the existing skip marker |
