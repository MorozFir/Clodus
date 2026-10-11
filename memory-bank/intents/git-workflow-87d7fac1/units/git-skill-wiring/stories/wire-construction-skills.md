---
id: wire-construction-skills
unit: git-skill-wiring
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-skill-wiring-skills-87d7fac1
implemented: true
---

# Story: wire-construction-skills

## User Story

**As a** construction agent
**I want** fixed `aidlc-git` calls in construction skills and `bolt-complete.cjs`
**So that** bolts start, commit and integrate through the CLI

## Acceptance Criteria

- [ ] **Given** `bolt-start` step 6, 9, 10, **When** it is read, **Then** `bolt start`, `aidlc-git commit`, completion commit and `integrate --bolt`
- [ ] **Given** `bolt-complete.cjs` on a bolt with a `git:` block, **When** it completes, **Then** it calls the completion commit and `integrate --bolt` and reports their exit codes
- [ ] **Given** `bolt-replan` splitting or renaming a bolt that has a recorded branch, **When** it is read, **Then** explicit steps: keep the old bolt branch until integrated or abandoned with confirmation; new ids through `id new` / `id check`

## Requirements

- FR-18

## Technical Notes

- None

## Dependencies

### Requires
- wire-inception-skills

### Enables
- None
