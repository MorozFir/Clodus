---
id: cooldown-state
unit: free-routing
intent: free-model-routing-5036d961
status: complete
priority: must
created: 2026-12-15T08:21:39.000Z
assigned_bolt: free-routing-resolve-5036d961
implemented: true
---

# Story: cooldown-state

Requirement: FR-5

## User Story

As a coordinator, I want `opencode` skipped for a while after its limit is hit, so that new stages do not repeat failing requests.

## Acceptance Criteria

- [ ] **AC-1**: Given `blocked_until` in the future in `memory-bank/model-selection.state.yaml`, when a routable stage is resolved, then the main client is returned with reason `cooldown` and the time.
- [ ] **AC-2**: Given `blocked_until` in the past, a missing file or a corrupt file, when resolved, then routing behaves as without cooldown and resolution does not fail.
- [ ] **AC-3**: Given a block command (used by the fallback), when it runs, then the file is written atomically (temp file + rename) with `blocked_until = now + cooldown_minutes` and the reason; two concurrent writers leave a valid file.
- [ ] **AC-4**: Given a successful `opencode` run is recorded, when the state is updated, then the block is cleared.
- [ ] **AC-5**: The state file is listed in `.gitignore` and never staged by `aidlc-git commit`.
