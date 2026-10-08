---
id: test-support-locked-globs
unit: verification-gates
intent: verification-agents
status: complete
priority: should
created: 2026-10-08T12:25:00.000Z
assigned_bolt: verification-gates-review-fixes
implemented: true
---

# Story: test-support-locked-globs

## User Story

**As a** bolt owner
**I want** the `ts` and `go` profiles of `memory-bank/verification.yaml` to include test support files and runner configuration in `test_globs`
**So that** an edit to a test helper, a harness or the runner config is guarded and hashed like a test

## Acceptance Criteria

- [ ] **Given** the effective config of the `ts` profile, **When** `globMatchAny(test_globs, path)` is evaluated for `integrations/specsmd/src/hook/test-helpers.ts`, `integrations/specsmd/test/e2e/harness.ts` and `integrations/specsmd/vitest.config.ts`, **Then** it is true
- [ ] **Given** the effective config of the `go` profile, **When** `globMatchAny(test_globs, path)` is evaluated for `internal/x/testdata/a.json` and `internal/x/x_test.go`, **Then** it is true
- [ ] **Given** the config is loaded, **When** it is validated, **Then** it is accepted and the project checks pass

## Technical Notes

- Origin: final review of the intent, round 1, finding F11 f-8e7936647cc7. Each criterion is a failing test written before the fix.

## Dependencies

### Requires
- none

### Enables
- none

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| a production file whose name merely contains `test` (`src/latest.ts`) | not matched |

## Out of Scope

- Changes to `integrations/specsmd/src/gate/ledger/validate.ts` and `findings.schema.json`
