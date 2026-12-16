---
id: push-mr-decision-parity
unit: autonomous-guard
intent: autonomous-publish-3bf017c1
status: complete
priority: must
created: 2026-12-15T16:58:31.000Z
assigned_bolt: autonomous-guard-rules-3bf017c1
implemented: true
---

# Story: push-mr-decision-parity

Requirement: FR-5

## User Story

As the developer, I want one rule for push and merge decisions, so that the hook and `aidlc-run decide-allowed` never disagree.

## Acceptance Criteria

- [ ] **AC-1**: Decision kind `push-mr` covers `aidlc-git publish --confirm`, `aidlc-git pr merge --confirm`, `git push`, `gh pr create`, `gh pr merge`, `glab mr create`, `glab mr merge`.
- [ ] **AC-2**: At level `autonomous` only `aidlc-git publish --intent --confirm` and `aidlc-git pr merge --intent --confirm` from the main session with an allowed target are delegated; every other `push-mr` command stays with the human at every level.
- [ ] **AC-3**: A table-driven test over level x caller x command x target asserts the same answer from the hook and from `aidlc-run decide-allowed`.
- [ ] **AC-4**: Raising the autonomy level stays a human decision (existing tests unchanged and passing).
