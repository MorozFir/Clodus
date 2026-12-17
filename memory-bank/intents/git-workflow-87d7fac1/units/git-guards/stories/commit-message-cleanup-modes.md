---
id: commit-message-cleanup-modes
unit: git-guards
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-10T14:26:00.000Z
assigned_bolt: git-guards-bash-rules-87d7fac1
implemented: true
---

# Story: commit-message-cleanup-modes

## User Story

**As a** repository owner
**I want** commit messages validated after the same cleanup git applies in the calling context
**So that** the guard and the hook neither reject valid commits nor miss forbidden text

## Acceptance Criteria

- [ ] **Given** `git commit -m` or `-F` checked by the Bash guard (cleanup mode `message`), **When** the message has body lines starting with `#`, **Then** they are part of the body: forbidden patterns apply to them and they satisfy `commit.body_required`
- [ ] **Given** a message file checked by the `commit-msg` hook with git cleanup mode `strip` (editor default), **When** comment lines `# ...` precede the subject or appear in the body, **Then** they are removed before validation, as git does; the first remaining non-blank line is the subject
- [ ] **Given** the scissors line `<comment-char> ------------------------ >8 ------------------------` with the configured `core.commentChar`, **When** the mode strips comments, **Then** text from the scissors line on is ignored; in mode `message` it is validated
- [ ] **Given** `commit.forbidden_patterns` containing a pattern anchored with `^` or `$`, **When** any message is validated, **Then** the pattern is applied per line (multiline flag), so a trailer on any body line is found
- [ ] **Given** `validateCommitMessage(text, config, { cleanup })`, **When** it is called without a mode, **Then** the default is `message` (the strictest: nothing is removed)

## Requirements

- FR-15, FR-16, FR-17, FR-21

## Technical Notes

- Follow-up of findings f-82c8661c94c4, f-aa5af5a4e6de, f-1323d4ae8aa9 (deferred at round 2 of bolt
  `git-cli-foundation-87d7fac1`); related round 2 advisories f-be76f508fd46, f-dfbb214484aa.
- Extends `validateCommitMessage` in `integrations/specsmd/src/git/rules/commit-message.ts` (owned by git-cli; changed
  here because this bolt is its first consumer).

## Dependencies

### Requires
- validate-commit-messages

### Enables
- commit-message-guard
- repository-git-hooks
