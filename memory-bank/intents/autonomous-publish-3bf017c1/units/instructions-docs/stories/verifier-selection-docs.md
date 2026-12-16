---
id: verifier-selection-docs
unit: instructions-docs
intent: autonomous-publish-3bf017c1
status: complete
priority: must
created: 2026-12-16T09:00:00.000Z
assigned_bolt: instructions-docs-guide-3bf017c1
implemented: true
---

# Story: verifier-selection-docs

Requirement: FR-10

## User Story

As a developer reading the docs, I want the verifier selection described, so that I know when I am asked and why
`aidlc-gate init` refuses a bolt.

## Acceptance Criteria

- [ ] **AC-1**: the verification docs in `docs/en` and `docs/ru` describe `verification.roles`,
  `verification.roles_selected_by`, the reserved values, the refusal of `init` and the role of `default_roles` as the
  suggestion only.
- [ ] **AC-2**: no document states that `default_roles` is used when `bolt.md` has no roles.
- [ ] **AC-3**: en and ru trees have identical content and valid links.
