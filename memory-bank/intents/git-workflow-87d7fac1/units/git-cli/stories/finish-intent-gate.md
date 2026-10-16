---
id: finish-intent-gate
unit: git-cli
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-cli-delivery-87d7fac1
implemented: true
---

# Story: finish-intent-gate

## User Story

**As a** developer
**I want** `aidlc-git intent finish <intent-id>` to refuse an incomplete intent and prepare the MR/PR to `dev`
**So that** only complete, documented and clean intents reach `dev`

## Acceptance Criteria

- [ ] **Given** all units and bolts complete and integrated, no unmerged work branch, mirrored docs, clean diff, **When** it runs, **Then** exit 0 and the MR/PR title and body file is written
- [ ] **Given** an incomplete bolt, an unintegrated bolt or an unmerged work branch, **When** it runs, **Then** exit 3 listing each
- [ ] **Given** a file changed in `docs/en/` without the same name in `docs/ru/` (or the reverse), **When** it runs, **Then** exit 3 naming the file
- [ ] **Given** an `agent_mention_patterns` match in the diff to `<remote>/<base>` outside the allowed paths, **When** it runs, **Then** exit 3 with file, line and pattern

## Requirements

- FR-10

## Technical Notes

- Allowed paths: `.claude/`, `.specsmd/`, `memory-bank/`, `CLAUDE.md`, `CLAUDE.local.md`.

## Dependencies

### Requires
- integrate-work-branch

### Enables
- prepare-and-publish-pr
