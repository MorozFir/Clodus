---
id: worker-role-refusal
unit: publish-merge
intent: autonomous-publish-3bf017c1
status: complete
priority: must
created: 2026-12-15T16:58:31.000Z
assigned_bolt: publish-merge-command-3bf017c1
implemented: true
---

# Story: worker-role-refusal

Requirement: FR-5

## User Story

As the developer, I want `aidlc-git` itself to refuse publish and merge under a worker role, so that the restriction holds whatever shell line carried the call.

## Acceptance Criteria

- [ ] **AC-1**: `aidlc-git publish --confirm` (intent, release, hotfix) and `aidlc-git pr merge --confirm` under a worker role (`isWorkerRole` of `AIDLC_ROLE`) exit with the worker-role refusal before any git or `pr_tool` call and before any file write.
- [ ] **AC-2**: The dry-run forms without `--confirm` stay available under a worker role.
- [ ] **AC-3**: `AIDLC_ROLE=coordinator` and an unset `AIDLC_ROLE` are not refused.
