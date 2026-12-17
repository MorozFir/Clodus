---
id: hook-mode-umask
unit: bash-guard-hardening
intent: git-workflow-followups-ba4ddd98
status: complete
priority: must
created: 2026-10-11T13:30:00.000Z
assigned_bolt: bash-guard-hardening-parsing-ba4ddd98
implemented: true
---

# Story: hook-mode-umask

## User Story

**As a** developer
**I want** the hook file mode test passes with any checkout umask
**So that** the follow-ups of intent git-workflow-87d7fac1 are closed

## Acceptance Criteria

- [ ] **Given** a checkout with umask 002, **When** src/hook/git-hook-wrappers.test.ts runs, **Then** it passes
- [ ] **Given** a hook file without the executable bit, **When** `aidlc-git hooks status` runs, **Then** it reports the hook as not executable

## Requirements

- FR-2
