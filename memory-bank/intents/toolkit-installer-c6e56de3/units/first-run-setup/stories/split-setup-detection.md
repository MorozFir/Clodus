---
id: split-setup-detection
unit: first-run-setup
intent: toolkit-installer-c6e56de3
status: complete
priority: must
created: 2026-12-16T13:40:00.000Z
assigned_bolt: first-run-setup-master-c6e56de3
implemented: true
---

# Story: split-setup-detection

Requirement: FR-6

## User Story

As a developer, I want the master agent to detect what is not set up, so that I am asked only the missing questions.

## Acceptance Criteria

- [ ] **AC-1**: On activation the master agent runs `clodus doctor --json` and detects missing project setup (no standards, no `project.yaml`) and missing personal setup (no `CLAUDE.local.md` language, no personal model file) separately.
- [ ] **AC-2**: Missing project setup runs `project-init` (project type, standards, `target_branch`, test and coverage policy, verifiers) and writes only committed files.
- [ ] **AC-3**: A clone of an initialized project gets only the personal questions.
