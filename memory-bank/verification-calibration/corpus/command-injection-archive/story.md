---
id: export-space-archive
unit: core
intent: workspace
status: ready
priority: should
---

# Story: export-space-archive

## User Story

**As a** workspace owner
**I want** to download one wiki space as a `.tar.gz` archive
**So that** I can back it up or move it to another workspace

## Acceptance Criteria

- [ ] **AC-1**: **Given** a space `team` under the wiki root, **When** `POST /spaces/team/export` calls `Archive`, **Then** `<out>/team.tar.gz` contains the directory `team/` with all its files
- [ ] **AC-2**: **Given** a space name that does not exist, **When** `Archive` is called, **Then** it returns `ErrUnknownSpace` and writes no archive

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| space name from the request path contains spaces or quotes | treated as a name, never as shell syntax |
| export cancelled by the caller | the archive process stops with the context |
