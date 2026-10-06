---
id: verification-docs-methodology
unit: verification-docs
intent: verification-agents
type: simple-construction-bolt
status: in-progress
stories: [aidlc-methodology-guide, vendoring-upgrade-guide]
created: 2026-10-05T13:50:00Z
started: 2026-10-06T02:47:08Z
completed: null
current_stage: implement
stages_completed:
  - name: plan
    completed: 2026-10-06T02:48:42Z
    artifact: implementation-plan.md

# Bolt Dependencies (for execution ordering)
requires_bolts: [specsmd-vendoring-patch-set]
enables_bolts: []
requires_units: []
blocks: true

# Complexity Assessment (aggregate of included stories)
complexity:
  avg_complexity: 1
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 1

# Execution (project extension, preserved by bolt-complete.cjs)
executor: opus
work_branch: feature/add-verefication-agents--construction--verification-docs-methodology--verification-agents
owned_paths:
  - "docs/en/aidlc/**"
  - "docs/ru/aidlc/**"
---

# Bolt: verification-docs-methodology

## Overview

Write the bilingual AI-DLC methodology and vendoring/upgrade guides.

## Objective

Deliver the stories below as specified in `memory-bank/intents/verification-agents/design.md`; touch only the owned paths listed
in the frontmatter (design section 1). Executor profile: `opus`.

## Stories Included

- **aidlc-methodology-guide**: a bilingual guide explaining how the AI-DLC methodology works in this repository (Must)
- **vendoring-upgrade-guide**: a bilingual guide for the vendored base, patch set and `aidlc-sync` (Must)

## Bolt Type

**Type**: Simple Construction Bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/simple-construction-bolt.md`

The verified bolt type is produced by this intent and is not available to its own bolts (design 9.4).

## Stages

- [x] **1. plan**: Complete → implementation-plan.md
- [ ] **2. implement**: Pending → source + implementation-walkthrough.md
- [ ] **3. test**: Pending → tests + test-walkthrough.md

## Expected Outputs

- `docs/en/aidlc/{methodology,vendoring}.md`
- `docs/ru/aidlc/{methodology,vendoring}.md`

## Dependencies

### Requires
- specsmd-vendoring-patch-set

### Enables
- None (terminal bolt)

## Work Branch

`feature/add-verefication-agents--construction--verification-docs-methodology--verification-agents` (worktree created from `feature/add-verefication-agents`, CLAUDE.md §3).

## Success Criteria

- [ ] All stories implemented
- [ ] All acceptance criteria and edge cases of the stories covered
- [ ] Tests passing (`npm run check` where code exists)
- [ ] Only owned paths changed
- [ ] Code reviewed

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
