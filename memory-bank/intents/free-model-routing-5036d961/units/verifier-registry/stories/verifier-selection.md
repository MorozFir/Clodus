---
id: verifier-selection
unit: verifier-registry
intent: free-model-routing-5036d961
status: complete
priority: must
created: 2026-12-15T08:29:27.000Z
assigned_bolt: verifier-registry-selection-5036d961
implemented: true
---

# Story: verifier-selection

Requirement: FR-8

## User Story

As a developer, I want to choose which verifiers review a bolt, so that review cost matches the bolt.

## Acceptance Criteria

- [ ] **AC-1**: Given `verification.roles: [security, functional]` in `bolt.md`, when the verify stage runs, then exactly these roles are started and the round completes when their reports are present.
- [ ] **AC-2**: Given no `verification.roles`, when `aidlc-gate init` runs, then `default_roles` of `verification.yaml` (default all three built-ins) is snapshotted into the loop state.
- [ ] **AC-3**: Given a selection that omits a role of `required_roles` (default `[security]`), lists an unregistered role, or is empty, when `aidlc-gate init` runs, then it is refused naming the role; nothing is written.
- [ ] **AC-4**: The selected roles are snapshotted at `init`; changing `bolt.md` or the config later does not change the roles of a running loop.
- [ ] **AC-5**: `verifiers_per_bolt` limits concurrency over the selected roles only; status output lists the selected roles.
