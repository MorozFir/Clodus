---
id: specsmd-vendoring-pristine-import
unit: specsmd-vendoring
intent: verification-agents
type: simple-construction-bolt
status: planned
stories: [import-pristine-upstream, write-provenance-manifest]
created: 2026-10-05T13:50:00Z
started: null
completed: null
current_stage: null
stages_completed: []

# Bolt Dependencies (for execution ordering)
requires_bolts: []
enables_bolts: [specsmd-vendoring-patch-set]
requires_units: []
blocks: false

# Complexity Assessment (aggregate of included stories)
complexity:
  avg_complexity: 1
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 1

# Execution (project extension, preserved by bolt-complete.cjs)
executor: sonnet
work_branch: feature/add-verefication-agents--construction--specsmd-vendoring-pristine-import--verification-agents
owned_paths:
  - "vendor/specsmd/aidlc/**"
  - "vendor/specsmd/UPSTREAM.yaml (initial)"
  - ".gitattributes"
---

# Bolt: specsmd-vendoring-pristine-import

## Overview

Import upstream `src/flows/aidlc` v0.1.74 byte-identically and write the provenance manifest.

## Objective

Deliver the stories below as specified in `memory-bank/intents/verification-agents/design.md`; touch only the owned paths listed
in the frontmatter (design section 1). Executor profile: `sonnet`.

## Stories Included

- **import-pristine-upstream**: only upstream `src/flows/aidlc` at `v0.1.74` copied byte-identically into `vendor/specsmd/aidlc/` (Must)
- **write-provenance-manifest**: `vendor/specsmd/UPSTREAM.yaml` describing provenance, files, mapping, patches and overlay (Must)

## Bolt Type

**Type**: Simple Construction Bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/simple-construction-bolt.md`

The verified bolt type is produced by this intent and is not available to its own bolts (design 9.4).

## Stages

- [ ] **1. plan**: Pending → implementation-plan.md
- [ ] **2. implement**: Pending → source + implementation-walkthrough.md
- [ ] **3. test**: Pending → tests + test-walkthrough.md

## Expected Outputs

- `vendor/specsmd/aidlc/` (66 files)
- `vendor/specsmd/UPSTREAM.yaml`
- `.gitattributes`

## Dependencies

### Requires
- None

### Enables
- specsmd-vendoring-patch-set

## Work Branch

`feature/add-verefication-agents--construction--specsmd-vendoring-pristine-import--verification-agents` (worktree created from `feature/add-verefication-agents`, CLAUDE.md §3).

## Success Criteria

- [ ] All stories implemented
- [ ] All acceptance criteria and edge cases of the stories covered
- [ ] Tests passing (`npm run check` where code exists)
- [ ] Only owned paths changed
- [ ] Code reviewed

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
