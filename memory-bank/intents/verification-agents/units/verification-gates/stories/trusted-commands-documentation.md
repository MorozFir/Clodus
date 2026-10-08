---
id: trusted-commands-documentation
unit: verification-gates
intent: verification-agents
status: complete
priority: should
created: 2026-10-08T12:25:00.000Z
assigned_bolt: verification-gates-review-fixes
implemented: true
---

# Story: trusted-commands-documentation

## User Story

**As a** bolt owner
**I want** `docs/en/verification/configuration.md` and `docs/ru/verification/configuration.md` to state that commands of `memory-bank/verification.yaml` and bolt overrides are trusted repository input
**So that** a reviewer of a change to those files knows that they decide which programs `aidlc-gate` runs

## Acceptance Criteria

- [ ] **Given** the configuration reference in both languages, **When** it is read, **Then** it states that the test, build, lint, coverage and mutation commands of `memory-bank/verification.yaml` and the `verification:` overrides of `bolt.md` are executed by `aidlc-gate` with the rights of the user
- [ ] **Given** the same section, **When** it is read, **Then** it gives review guidance: review changes to these files like code, do not run `aidlc-gate` on an untrusted clone before reading them, commands are argument arrays and are not passed to a shell
- [ ] **Given** both language files, **When** compared, **Then** they have the same structure and content, and no agent or model words appear outside agent-specific locations

## Technical Notes

- Origin: final review of the intent, round 1, finding N4. Each criterion is a failing test written before the fix.

## Dependencies

### Requires
- none

### Enables
- none

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| the section is linked from the table of contents of the file if one exists |  |

## Out of Scope

- Changes to `integrations/specsmd/src/gate/ledger/validate.ts` and `findings.schema.json`
