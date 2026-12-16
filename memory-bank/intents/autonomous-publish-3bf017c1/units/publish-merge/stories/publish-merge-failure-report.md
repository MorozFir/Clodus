---
id: publish-merge-failure-report
unit: publish-merge
intent: autonomous-publish-3bf017c1
status: complete
priority: must
created: 2026-12-15T16:58:31.000Z
assigned_bolt: publish-merge-command-3bf017c1
implemented: true
---

# Story: publish-merge-failure-report

Requirement: FR-6

## User Story

As the developer, I want a failed publish or merge to stop with a precise report, so that I can finish delivery by hand without guessing the state.

## Acceptance Criteria

- [ ] **AC-1**: A failure of `publish --confirm` or `pr merge --confirm` exits non-zero and prints the finished steps, the failed step with the `pr_tool`/git error, the MR/PR URL when it exists and the remaining commands.
- [ ] **AC-2**: No command retries with other flags, force-pushes, rebases, closes or edits the MR/PR after a failure; the MR/PR stays open.
- [ ] **AC-3**: Re-running `publish --intent --confirm` when the topic branch is already pushed at the same commit and an open MR/PR from topic to target exists skips those steps and creates no second MR/PR.
- [ ] **AC-4**: Re-running `publish --intent --confirm` when the remote topic branch differs from the local tip by a non-fast-forward fails without force.
