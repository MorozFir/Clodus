---
id: sync-doctor-checks
unit: specsmd-vendoring
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: specsmd-vendoring-sync-cli
implemented: true
---

# Story: sync-doctor-checks

## User Story

**As a** developer diagnosing a workspace
**I want** `aidlc-sync status` and `aidlc-sync doctor`
**So that** I see the pinned version, patches, drift and environment problems in one place

## Acceptance Criteria

- [ ] **Given** a healthy repository, **When** `status --json` runs, **Then** it prints version, commit, tree, patch ids with target counts, drift count 0, overlay count and no pending upgrade
- [ ] **Given** missing `node_modules`, **When** `doctor` runs, **Then** it exits 5 naming `fs-extra`/`js-yaml` as unresolvable from `.specsmd/aidlc/scripts/`
- [ ] **Given** a `.claude/agents/*.md` file without `name` frontmatter, **When** `doctor` runs, **Then** it reports the file and exits 4
- [ ] **Given** Node or git below the minimum, **When** `doctor` runs, **Then** it exits 5 with the detected and required versions
- [ ] **Given** a pending upgrade state, **When** `status` runs, **Then** it reports the pending patch and conflicted files

## Technical Notes

- `doctor` = `verify` + environment checks of design 3.5.

## Dependencies

### Requires
- verify-pristine-and-drift
- upstream-script-dependencies

### Enables
- vendoring-upgrade-guide

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Overlay file named `specsmd-*` | doctor reports it (installer would delete it) |
| Not inside a git work tree | exit 5 with message |

## Out of Scope

- Repairing problems automatically
