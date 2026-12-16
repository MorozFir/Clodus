---
id: pr-merge-ci-gate
unit: publish-merge
intent: autonomous-publish-3bf017c1
status: complete
priority: must
created: 2026-12-15T16:58:31.000Z
assigned_bolt: publish-merge-command-3bf017c1
implemented: true
---

# Story: pr-merge-ci-gate

Requirement: FR-3

## User Story

As the developer, I want the CI requirement of a merge to be configured in `memory-bank/git.yaml`, so that a project without CI can merge on the local suite and a project with CI never merges on red or missing checks.

## Acceptance Criteria

- [ ] **AC-1**: `merge_request.require_ci` (boolean, default `true`) and `merge_request.ci_wait_ms` (positive integer, default `1800000`) are loaded and validated; an invalid value is refused with the key name.
- [ ] **AC-2**: A check with conclusion failure, cancelled, timed out or action required stops the merge with a non-zero exit that names the check.
- [ ] **AC-3**: Pending checks are polled with an interval of at least 10 s until all finish or `ci_wait_ms` elapses; elapsed time stops the merge and names the pending checks.
- [ ] **AC-4**: No checks with `require_ci: true` stops the merge and names the key; no checks with `require_ci: false` satisfies the gate.
- [ ] **AC-5**: All checks successful (or skipped / neutral) satisfies the gate.
- [ ] **AC-6**: `memory-bank/git.yaml` of this project sets `require_ci: false` with a bilingual comment.
