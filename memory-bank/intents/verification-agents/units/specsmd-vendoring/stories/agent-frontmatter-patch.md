---
id: agent-frontmatter-patch
unit: specsmd-vendoring
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: specsmd-vendoring-patch-set
implemented: true
---

# Story: agent-frontmatter-patch

## User Story

**As a** Claude Code user loading project subagents
**I want** `.claude/agents/specsmd-*.md` to carry the required `name` frontmatter
**So that** the subagent loader accepts the upstream agent files

## Acceptance Criteria

- [ ] **Given** each `.claude/agents/specsmd-<x>.md`, **When** its frontmatter is parsed, **Then** it has `name: specsmd-<x>` matching the file name and the original `description`
- [ ] **Given** `.claude/commands/specsmd-*.md`, **When** they are compared with the agent copies, **Then** only the frontmatter `name` line differs
- [ ] **Given** the patch set, **When** `aidlc-sync doctor` runs, **Then** no `.claude/agents/*.md` file is reported for missing `name`

## Technical Notes

- Patch order: `symbolic-ids`, `stale-paths`, `agent-frontmatter` (design 3.4).

## Dependencies

### Requires
- stale-paths-patch

### Enables
- aidlc-methodology-guide
- vendoring-upgrade-guide

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Upstream adds `name` itself in a later version | upgrade conflict or empty rebased patch; empty patch is dropped with a message |
| New upstream command file | doctor flags it until the patch is extended |

## Out of Scope

- Adding `tools`/`model` restrictions to upstream agents
