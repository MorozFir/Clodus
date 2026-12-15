---
unit: verifier-registry
intent: free-model-routing-5036d961
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-12-15T08:29:27.000Z
updated: 2026-12-15T08:29:27.000Z
---

# Unit Brief: verifier-registry

## Purpose

Let the developer choose which verifier roles review a bolt and add new verifier roles through a skill.

## Scope

Registry of verifier roles in `memory-bank/verification.yaml` (built-in `security`, `functional`, `edge-case` plus
custom entries), per-bolt selection `verification.roles`, `default_roles`, `required_roles`; replace the fixed role
list in gate loop, ledger, schemas (`findings`, `ledger`, `loop-state`), hook role rules, model catalogue coverage and
run capture with the registry; `aidlc-gate verifier check`; skill `aidlc-verifier-create` and bilingual docs.
Out of scope: changing the review protocol, refuter lenses or triage rules.

## Assigned Requirements

FR-8, FR-9

## Stories

- verifier-selection (Must)
- custom-verifier-registry (Must)
- verifier-create-skill (Must)

## Dependencies

None functionally. Scheduled after `free-routing-fallback-5036d961` to avoid overlapping changes in `src/models/**`.
