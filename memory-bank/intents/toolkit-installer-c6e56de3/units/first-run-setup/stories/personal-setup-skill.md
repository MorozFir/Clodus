---
id: personal-setup-skill
unit: first-run-setup
intent: toolkit-installer-c6e56de3
status: complete
priority: must
created: 2026-12-16T13:40:00.000Z
assigned_bolt: first-run-setup-master-c6e56de3
implemented: true
---

# Story: personal-setup-skill

Requirement: FR-6

## User Story

As a developer, I want a personal setup step, so that my language, models and preferences are stored only for me.

## Acceptance Criteria

- [ ] **AC-1**: A master skill `personal-setup` asks the language, available clients and models (`aidlc-models discover --personal`), the personal autonomy and worktree provider keys allowed by the key classification.
- [ ] **AC-2**: It writes only `CLAUDE.local.md` and `memory-bank/*.local.yaml`; it never stages them.
- [ ] **AC-3**: Re-running it shows current values and changes only the answered keys.
