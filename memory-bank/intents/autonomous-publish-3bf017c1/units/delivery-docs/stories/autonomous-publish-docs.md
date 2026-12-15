---
id: autonomous-publish-docs
unit: delivery-docs
intent: autonomous-publish-3bf017c1
status: complete
priority: must
created: 2026-12-15T16:58:31.000Z
assigned_bolt: delivery-docs-guide-3bf017c1
implemented: true
---

# Story: autonomous-publish-docs

Requirement: FR-8

## User Story

As the developer, I want the rules and documentation to describe autonomous publish and merge, so that no document contradicts the behavior.

## Acceptance Criteria

- [ ] **AC-1**: CLAUDE.md section 3: push, MR/PR creation and merge into the target branch are done by the developer, or by the main session of an intent at level `autonomous` through `aidlc-git publish` and `aidlc-git pr merge`; release, hotfix and targets in `main` stay human-only.
- [ ] **AC-2**: The comment of `memory-bank/autonomy.yaml` lists push/MR/merge of an intent as delegated at `autonomous` and release/hotfix as human-only.
- [ ] **AC-3**: `docs/en` and `docs/ru`: `git/workflow.md` (publish section, new `pr merge`, CI keys), `git/cli.md`, `git/hooks.md` (rule `human-only`), `execution/human-interface.md`, `guards.md` updated with identical content.
- [ ] **AC-4**: No document states that push and MR/PR are human-only at every level; links resolve.
