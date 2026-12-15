---
id: resolve-free-routing
unit: free-routing
intent: free-model-routing-5036d961
status: complete
priority: must
created: 2026-12-15T08:21:39.000Z
assigned_bolt: free-routing-resolve-5036d961
implemented: true
---

# Story: resolve-free-routing

Requirement: FR-2, FR-3, FR-6

## User Story

As a coordinator, I want resolution to pick an `opencode` free model only for simple listed stages, so that main-client usage drops without touching quality gates.

## Acceptance Criteria

- [ ] **AC-1**: Given `enabled: true`, bolt complexity `low`, a listed stage with an Orca executor and a non-empty tier `free`, when `aidlc-models resolve` runs, then it returns client `opencode`, the first free model and no effort.
- [ ] **AC-2**: For any combination of complexity (`low`, `medium`, `high`, defaulted), stage (listed, not listed, excluded) and enabled flag, the result is `opencode` only in the case of AC-1; otherwise the ordinary result, byte-identical to resolution without the block.
- [ ] **AC-3**: Given stage `construction.worker` for a bolt of type `tdd-verified-construction-bolt`, when resolved, then it is not routed (reason `excluded`).
- [ ] **AC-4**: Given `--json`, when resolved, then the output carries `routing: { routed, reason, blocked_until }` with `reason` one of `routed`, `disabled`, `complexity`, `not-listed`, `excluded`, `no-free-model`, `client-unavailable`, `cooldown`.
