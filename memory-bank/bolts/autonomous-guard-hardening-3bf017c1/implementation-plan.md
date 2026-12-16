---
stage: plan
bolt: autonomous-guard-hardening-3bf017c1
created: 2026-12-15T22:00:00Z
---

## Implementation Plan: autonomous-guard

### Objective

Deny push-mr commands with words known only at run time and deny session writes that change the autonomy level. The
full plan (criteria, design, security surface) is `vc-01-plan.md`, written before the bolt type changed from
`tdd-verified-construction-bolt` to `simple-construction-bolt` by developer decision.

### Deliverables

- Unreadable push-mr classification in `src/autonomy/publish-policy.ts`, used by the hook and `decide-allowed`.
- Level write guard `src/hook/autonomy-level-guard.ts` for native writes and Bash writes.
- Tests already written from the criteria (`vc-02-test-plan.md`).

### Dependencies

- `autonomous-guard-rules-3bf017c1`: push-mr predicate (integrated).

### Technical Approach

Sections "Design" of `vc-01-plan.md`.

### Acceptance Criteria

- [ ] `expanded-push-mr-words-denied#AC-1..AC-4`
- [ ] `autonomy-level-write-guard#AC-1..AC-4`
