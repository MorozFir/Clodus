---
id: stale-paths-patch
unit: specsmd-vendoring
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: specsmd-vendoring-patch-set
implemented: true
---

# Story: stale-paths-patch

## User Story

**As a** user invoking `/specsmd-*-agent` commands
**I want** command and agent files to reference paths that exist in the installed layout
**So that** the agents load their personas, skills and bolt types instead of failing on missing files

## Acceptance Criteria

- [ ] **Given** materialized `.claude/commands/specsmd-*.md` and `.claude/agents/specsmd-*.md`, **When** every referenced path is resolved against the repository, **Then** all referenced files exist (`src/flows/aidlc/agents/` -> `.specsmd/aidlc/agents/`, `.specsmd/skills/` -> `.specsmd/aidlc/skills/`, `.specsmd/bolt-types/` -> `.specsmd/aidlc/templates/construction/bolt-types/`)
- [ ] **Given** the construction command, **When** its skill list is read, **Then** the bolt planning entry points to the inception `bolt-plan` skill
- [ ] **Given** `.specsmd/aidlc/agents/operations-agent.md`, **When** it is read, **Then** it no longer references non-existent `menu.md` and `rollback.md`
- [ ] **Given** the patch, **When** `aidlc-sync verify` runs, **Then** it exits 0 and the manifest lists `stale-paths` after `symbolic-ids`

## Technical Notes

- A test in `src/vendor/` (or a script in the bolt walkthrough) extracts backtick paths from materialized command/agent files and checks existence.

## Dependencies

### Requires
- symbolic-ids-patch

### Enables
- agent-frontmatter-patch

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Path inside a code example that is illustrative | left unchanged if it is clearly an example; recorded in the patch summary |
| Same text in both `.claude/commands` and `.claude/agents` copies | both targets patched identically |

## Out of Scope

- Behavioral changes of upstream skills
