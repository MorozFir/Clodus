---
id: project-install
unit: project-scope
intent: toolkit-installer-c6e56de3
status: complete
priority: must
created: 2026-12-16T13:40:00.000Z
assigned_bolt: project-scope-project-c6e56de3
implemented: true
---

# Story: project-install

Requirement: FR-3

## User Story

As the developer, I want `clodus install` in a repository to write the toolkit files, so that the AI-DLC flow is available in my project.

## Acceptance Criteria

- [ ] **AC-1**: In a git repository the managed and seed files of the template manifest are written; outside a git repository the project scope is refused with a distinct exit code.
- [ ] **AC-2**: An existing file that differs from the template is kept and reported unless `--force`; overlay directories are never written; seed files are written only when absent.
- [ ] **AC-3**: The project install manifest (`.clodus/install-manifest.json`: package version, target paths, hashes) is written and is not git-ignored; `AGENTS.md` is written only when Codex is selected.
- [ ] **AC-4**: A repeated install changes nothing and reports no changes.
