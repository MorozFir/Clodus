---
id: autonomous-publish-allowed
unit: autonomous-guard
intent: autonomous-publish-3bf017c1
status: complete
priority: must
created: 2026-12-15T16:58:31.000Z
assigned_bolt: autonomous-guard-rules-3bf017c1
implemented: true
---

# Story: autonomous-publish-allowed

Requirement: FR-1, FR-5

## User Story

As the main session of an intent at level `autonomous`, I want the hook to allow `aidlc-git publish --intent <id> --confirm` and `aidlc-git pr merge --intent <id> --confirm`, so that I can deliver the intent without a `!` command.

## Acceptance Criteria

- [ ] **AC-1**: Main session, intent level `autonomous` (`aidlc-run autonomy get --intent`), allowed target: both commands are allowed in every launcher form the hook already recognises for `aidlc-git`.
- [ ] **AC-2**: Intent level `supervised` or `assisted`: both commands are denied by rule `human-only` with the current text plus one sentence that level `autonomous` of the intent allows them.
- [ ] **AC-3**: A role run (`agentId` present or a worker `AIDLC_ROLE`): denied at every level with the current role-run text.
- [ ] **AC-4**: `publish --release` and `publish --hotfix` with `--confirm`: denied for the agent at every level.
- [ ] **AC-5**: An `--intent` value that is not a static literal, more than one `--intent`, or a line with more than one publish/merge command: denied.
- [ ] **AC-6**: An intent whose level cannot be read (missing file, invalid key): denied, the message names the reason.
