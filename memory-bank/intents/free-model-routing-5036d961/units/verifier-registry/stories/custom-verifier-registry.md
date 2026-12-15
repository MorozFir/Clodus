---
id: custom-verifier-registry
unit: verifier-registry
intent: free-model-routing-5036d961
status: complete
priority: must
created: 2026-12-15T08:29:27.000Z
assigned_bolt: verifier-registry-selection-5036d961
implemented: true
---

# Story: custom-verifier-registry

Requirement: FR-8

## User Story

As a developer, I want verifier roles to come from a registry, so that a new verifier works in the gate without code changes.

## Acceptance Criteria

- [ ] **AC-1**: Given `verifiers` in `memory-bank/verification.yaml` with a custom entry `{ id, agent, description }`, when the config is validated, then it passes; built-in ids are present implicitly and cannot be redefined; ids are kebab-case and unique.
- [ ] **AC-2**: Given a registered custom role, when its findings report is validated, then `findings.schema` accepts its role id; `ledger` and `loop-state` accept it; ledger rendering orders built-ins first, then custom ids alphabetically.
- [ ] **AC-3**: Given a custom role, when the hook checks its writes, then it gets the same read-only rule as built-in verifiers with its single output path for the current round.
- [ ] **AC-4**: Given a custom role, when its model is resolved, then stage `verify.<id>` exists with default `{ tier: standard }`, overridable in `model-selection.yaml`; run capture records the role id.
- [ ] **AC-5**: Given no `verifiers` key, when any existing gate, ledger or resolve test runs, then behaviour is unchanged.
- [ ] **AC-6**: `aidlc-gate verifier check --id <id>` verifies that the registry entry, the agent definition file and the model stage exist and that the agent definition declares no tool beyond read-only tools and `Write`; exit code non-zero with the missing item named.
