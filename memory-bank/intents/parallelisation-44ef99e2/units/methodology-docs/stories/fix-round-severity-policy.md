---
id: fix-round-severity-policy
unit: methodology-docs
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-20T17:30:00.000Z
assigned_bolt: methodology-docs-skills-44ef99e2
implemented: true
---

# Story: fix-round-severity-policy

## User Story

**As a** developer running verified bolts
**I want** low-severity findings of the edge-case auditor to be settled at CP-C instead of driving fix rounds
**So that** the verification loop stops iterating on minor edge cases (the edge-case role produced 53% of all findings,
62% of the fixed ones and 56% of the findings first seen in rounds 2+ over 47 bolts)

## Acceptance Criteria

- [ ] **Given** `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md`, **When** the
  finding disposition rules are read, **Then** they state that a finding reported only by the `edge-case` role with
  severity `low` is never selected for `resume --fix` / `--extra-round --fix`; it is settled at CP-C as `accepted`
  (advisory) or `deferred` with follow-up text
- [ ] **Given** the coordinator recommendations in `.specsmd/aidlc/skills/construction/bolt-start.md` and the worker
  brief, **When** a decide escalation lists such findings, **Then** the recommended option excludes them from the fix
  round and lists them for CP-C
- [ ] **Given** a low edge-case finding that is also reported by `security` or `functional`, or that is load-bearing
  (ac-not-met), **When** dispositions are proposed, **Then** the rule does not apply and the finding is handled as today
- [ ] **Given** `docs/en/verification/` and `docs/ru/verification/` (updated by methodology-docs-guide-44ef99e2),
  **When** the loop guide is read, **Then** the policy and its reason (measured share of edge-case findings) are
  described with identical content in both languages

## Technical Notes

- Policy, not gate code: `blocking.severities: [critical, high]` in `memory-bank/verification.yaml` already keeps low
  findings from blocking `decide`; the extra rounds came from dispositions that selected them for fix rounds.
- Enforcement in `aidlc-gate resume --fix` is a possible follow-up, not part of this story.

## Dependencies

### Requires
- None

### Enables
- None

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Low edge-case finding is a regression of an earlier fix | Not covered by the rule: handled as a normal finding |
| Developer explicitly asks to fix a low finding | Human decision overrides the policy |

## Out of Scope

- Changing the edge-case auditor prompt or severity rubric
