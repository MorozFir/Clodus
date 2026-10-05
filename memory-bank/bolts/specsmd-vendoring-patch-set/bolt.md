---
id: specsmd-vendoring-patch-set
unit: specsmd-vendoring
intent: verification-agents
type: simple-construction-bolt
status: in-progress
stories: [symbolic-ids-patch, stale-paths-patch, agent-frontmatter-patch]
created: 2026-10-05T13:50:00Z
started: 2026-10-05T21:58:19Z
completed: null
current_stage: implement
stages_completed:
  - name: plan
    completed: 2026-10-05T22:00:00Z
    artifact: implementation-plan.md

# Bolt Dependencies (for execution ordering)
requires_bolts: [specsmd-vendoring-pristine-import, specsmd-vendoring-sync-cli]
enables_bolts: [verification-docs-methodology]
requires_units: []
blocks: true

# Complexity Assessment (aggregate of included stories)
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 2

# Execution (project extension, preserved by bolt-complete.cjs)
executor: opus
work_branch: feature/add-verefication-agents--construction--specsmd-vendoring-patch-set--verification-agents
owned_paths:
  - "vendor/specsmd/patches/**"
  - "vendor/specsmd/UPSTREAM.yaml (patches section)"
  - ".specsmd/manifest.yaml"
  - ".specsmd/aidlc/** (mapped files only)"
  - ".claude/commands/specsmd-*.md"
  - ".claude/agents/specsmd-*.md"
---

# Bolt: specsmd-vendoring-patch-set

## Overview

Record the three upstream patches and materialize `.specsmd/aidlc` and `.claude/*/specsmd-*` from pristine + patches.

## Objective

Deliver the stories below as specified in `memory-bank/intents/verification-agents/design.md`; touch only the owned paths listed
in the frontmatter (design section 1). Executor profile: `opus`.

## Stories Included

- **symbolic-ids-patch**: all materialized AI-DLC files to use symbolic ids (`{intent-slug}`, `{unit-slug}`, `{story-slug}`, `{unit-slug}-{bolt-slug}`) (Must)
- **stale-paths-patch**: command and agent files to reference paths that exist in the installed layout (Must)
- **agent-frontmatter-patch**: `.claude/agents/specsmd-*.md` to carry the required `name` frontmatter (Must)

## Bolt Type

**Type**: Simple Construction Bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/simple-construction-bolt.md`

The verified bolt type is produced by this intent and is not available to its own bolts (design 9.4).

## Stages

- [x] **1. plan**: Complete → implementation-plan.md
- [ ] **2. implement**: In progress → source + implementation-walkthrough.md
- [ ] **3. test**: Pending → tests + test-walkthrough.md

## Expected Outputs

- `vendor/specsmd/patches/*.patch`
- Manifest patch entries
- Materialized `.specsmd/**`, `.claude/{commands,agents}/specsmd-*.md`

## Dependencies

### Requires
- specsmd-vendoring-pristine-import
- specsmd-vendoring-sync-cli

### Enables
- verification-docs-methodology

## Work Branch

`feature/add-verefication-agents--construction--specsmd-vendoring-patch-set--verification-agents` (worktree created from `feature/add-verefication-agents`, CLAUDE.md §3).

## Success Criteria

- [ ] All stories implemented
- [ ] All acceptance criteria and edge cases of the stories covered
- [ ] Tests passing (`npm run check` where code exists)
- [ ] Only owned paths changed
- [ ] Code reviewed

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
