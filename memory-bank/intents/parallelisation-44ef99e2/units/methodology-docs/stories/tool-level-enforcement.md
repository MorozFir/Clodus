---
id: tool-level-enforcement
unit: methodology-docs
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-20T17:30:00.000Z
assigned_bolt: methodology-docs-skills-44ef99e2
implemented: true
---

# Story: tool-level-enforcement

## User Story

**As a** developer planning bolts that restrict what workers may do
**I want** the methodology to require enforcement inside the tool that performs the protected action, with text
guards over shell commands treated as best effort
**So that** verification does not iterate on an open-ended list of shell obfuscations (bolt
human-interface-autonomy-44ef99e2 needed 4 rounds on the Bash-line guard before the gate-level refusal was planned)

## Acceptance Criteria

- [ ] **Given** `memory-bank/standards/coding-standards.md`, **When** the security/enforcement guidance is read,
  **Then** it states: a restriction on an action is enforced by the program that performs the action (for example
  `aidlc-gate` refusing human-only commands under `AIDLC_ROLE=worker`); a guard that parses command text (hook
  denylist) is a defense-in-depth layer and its obfuscation-only bypasses are documented limits, not fix-round
  findings
- [ ] **Given** the inception skills `units.md` / `bolt-plan.md`, **When** a unit or bolt introduces an access
  restriction, **Then** the skill asks for the tool-level enforcement point to be planned in the same bolt
- [ ] **Given** the tdd-verified bolt type disposition rules, **When** a security or edge-case finding is a bypass of a
  text guard that requires deliberate obfuscation and the tool-level enforcement exists or is planned, **Then** the
  recommended disposition is `accepted` as a documented limit with a reference to the enforcement point
- [ ] **Given** `docs/en` and `docs/ru` (methodology-docs-guide-44ef99e2), **When** the security section is read,
  **Then** the principle is described with identical content in both languages

## Technical Notes

- Reference case: findings f-7cb8a7899bef, f-89a410cbffac, f-be8eb5d37d4d, f-03d51c139a11, f-fac8eb31064e of
  human-interface-autonomy-44ef99e2 and the gate-level refusal planned in bolt-execution-runner-44ef99e2.

## Dependencies

### Requires
- bolt-execution / bolt-runner-contract (gate-level refusal as the reference implementation)

### Enables
- None

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| No tool-level enforcement point exists yet | The text-guard finding stays a normal finding until it is planned |

## Out of Scope

- Removing the existing hook guards
