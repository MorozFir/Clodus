---
unit: project-scope
intent: toolkit-installer-c6e56de3
phase: inception
status: complete
unit_type: cli
default_bolt_type: simple-construction-bolt
created: 2026-12-16T13:40:00.000Z
updated: 2026-12-16T13:40:00.000Z
---

# Unit Brief: project-scope

## Purpose

Project files from the template set, project install manifest, upgrade with local-modification detection, `.gitignore` block.

## Scope

`integrations/installer/src/project/`.

## Assigned Requirements

FR-3, FR-4, FR-5

## Dependencies

installer-package

## Stories

- project-install (Must)
- project-upgrade (Must)
- gitignore-block (Must)

Bolt type: `simple-construction-bolt` (developer decision 2026-12-16, overrides CLAUDE.md section 7 for this intent).
