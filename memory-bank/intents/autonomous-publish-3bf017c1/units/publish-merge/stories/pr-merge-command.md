---
id: pr-merge-command
unit: publish-merge
intent: autonomous-publish-3bf017c1
status: complete
priority: must
created: 2026-12-15T16:58:31.000Z
assigned_bolt: publish-merge-command-3bf017c1
implemented: true
---

# Story: pr-merge-command

Requirement: FR-2

## User Story

As the main session of an intent, I want `aidlc-git pr merge --intent <id> [--confirm]`, so that the MR/PR of the intent is merged into its target branch only when its head is the verified commit.

## Acceptance Criteria

- [ ] **AC-1**: Without `--confirm` the command prints the preconditions with their state and the exact `pr_tool` merge command, makes no remote write and exits 0 when all preconditions hold, non-zero otherwise.
- [ ] **AC-2**: With `--confirm` it checks in order: exactly one open MR/PR from `topic_branch` to `target_branch` of the intent; its head SHA equals the local topic tip and the remote topic tip; a passing suite result exists for that SHA in `<git-common-dir>/aidlc/suite-results/<sha>.json`; the MR/PR is mergeable without conflicts; the CI gate (story `pr-merge-ci-gate`) holds. The first failed check stops the command with a non-zero exit and names the check.
- [ ] **AC-3**: A missing suite result is refused with a message that names `aidlc-git intent finish` as the command that produces it; the command does not run the suite itself.
- [ ] **AC-4**: When all checks hold it runs `gh pr merge <number> --merge --match-head-commit <sha>` (`glab mr merge` equivalent for `pr_tool: glab`) and prints the MR/PR URL and the merge commit.
- [ ] **AC-5**: The argument vector of the merge call never contains `--admin`, `--auto`, `--squash`, `--rebase` or `--delete-branch`.
- [ ] **AC-6**: An intent without a `git:` block, an unknown intent id or a target equal to the topic branch is refused before any `pr_tool` call.
