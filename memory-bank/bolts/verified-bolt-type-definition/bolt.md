---
id: verified-bolt-type-definition
unit: verified-bolt-type
intent: verification-agents
type: simple-construction-bolt
status: in-progress
stories: [bolt-type-stages-and-checkpoints, stage-artifact-templates, bolt-type-selection-policy]
created: 2026-10-05T13:50:00Z
started: 2026-10-05T14:15:20Z
completed: null
current_stage: test
stages_completed:
  - name: plan
    completed: 2026-10-05T14:15:57Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-10-05T14:23:46Z
    artifact: implementation-walkthrough.md

# Bolt Dependencies (for execution ordering)
requires_bolts: []
enables_bolts: [verified-bolt-type-wiring]
requires_units: []
blocks: false

# Complexity Assessment (aggregate of included stories)
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 1
  testing_scope: 1

# Execution (project extension, preserved by bolt-complete.cjs)
executor: opus
work_branch: feature/add-verefication-agents--construction--verified-bolt-type-definition--verification-agents
owned_paths:
  - ".specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md"
  - ".specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt/**"
  - "CLAUDE.md (bolt type rule only)"
---

# Bolt: verified-bolt-type-definition

## Overview

Write the overlay bolt type `tdd-verified-construction-bolt`, its stage templates and the selection rule.

## Objective

Deliver the stories below as specified in `memory-bank/intents/verification-agents/design.md`; touch only the owned paths listed
in the frontmatter (design section 1). Executor profile: `opus`.

## Stories Included

- **bolt-type-stages-and-checkpoints**: the overlay bolt type `tdd-verified-construction-bolt.md` describing five stages, the internal verify/fix loop, checkpoints and gate commands (Must)
- **stage-artifact-templates**: templates `vc-01-plan`, `vc-02-test-plan`, `vc-03-implementation-notes`, `vc-04-verification-report` (Must)
- **bolt-type-selection-policy**: a documented, data-only selection of `tdd-verified-construction-bolt` (Must)

## Bolt Type

**Type**: Simple Construction Bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/simple-construction-bolt.md`

The verified bolt type is produced by this intent and is not available to its own bolts (design 9.4).

## Stages

- [x] **1. plan**: Complete → implementation-plan.md
- [x] **2. implement**: Complete → source + implementation-walkthrough.md
- [ ] **3. test**: Pending → tests + test-walkthrough.md

## Expected Outputs

- `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md`
- Template folder with four `vc-0N-*-template.md`
- One rule in `CLAUDE.md`

## Dependencies

### Requires
- None

### Enables
- verified-bolt-type-wiring

## Work Branch

`feature/add-verefication-agents--construction--verified-bolt-type-definition--verification-agents` (worktree created from `feature/add-verefication-agents`, CLAUDE.md §3).

## Success Criteria

- [ ] All stories implemented
- [ ] All acceptance criteria and edge cases of the stories covered
- [ ] Tests passing (`npm run check` where code exists)
- [ ] Only owned paths changed
- [ ] Code reviewed

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
