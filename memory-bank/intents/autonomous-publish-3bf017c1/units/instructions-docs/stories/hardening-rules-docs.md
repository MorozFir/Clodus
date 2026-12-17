---
id: hardening-rules-docs
unit: instructions-docs
intent: autonomous-publish-3bf017c1
status: complete
priority: must
created: 2026-12-16T09:00:00.000Z
assigned_bolt: instructions-docs-guide-3bf017c1
implemented: true
---

# Story: hardening-rules-docs

Requirement: FR-8

## User Story

As a developer, I want the guard hardening documented, so that a denied line or edit is explained.

## Acceptance Criteria

- [ ] **AC-1**: the hook and guard docs in `docs/en` and `docs/ru` cover two rules. First, the denial of `gh`,
  `glab` and `aidlc-git` lines whose command path, action or `--confirm` word comes from an expansion. Second, the
  denial of session writes that change the autonomy level, with `! aidlc-run autonomy set` as the way to raise it.
- [ ] **AC-2**: the documented limits are named: script files, write targets held in variables, and global options in
  front of the `aidlc-git` command path.
- [ ] **AC-3**: en and ru trees have identical content and valid links.
