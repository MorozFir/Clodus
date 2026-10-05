---
id: verifier-agents-workers
unit: verifier-agents
intent: verification-agents
type: simple-construction-bolt
status: in-progress
stories: [test-author-agent, implementer-agent, finding-refuter-agent]
created: 2026-10-05T13:50:00Z
started: 2026-10-05T16:51:04Z
completed: null
current_stage: test
stages_completed:
  - name: plan
    completed: 2026-10-05T16:56:53Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-10-05T17:00:07Z
    artifact: implementation-walkthrough.md

# Bolt Dependencies (for execution ordering)
requires_bolts: [verifier-agents-shared-contract]
enables_bolts: [verifier-agents-calibration, verification-docs-loop]
requires_units: []
blocks: true

# Complexity Assessment (aggregate of included stories)
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 1
  testing_scope: 2

# Execution (project extension, preserved by bolt-complete.cjs)
executor: opus
work_branch: feature/add-verefication-agents--construction--verifier-agents-workers--verification-agents
owned_paths:
  - ".claude/agents/aidlc-test-author.md"
  - ".claude/agents/aidlc-implementer.md"
  - ".claude/agents/aidlc-finding-refuter.md"
---

# Bolt: verifier-agents-workers

## Overview

Author the worker roles: test author, implementer, finding refuter.

## Objective

Deliver the stories below as specified in `memory-bank/intents/verification-agents/design.md`; touch only the owned paths listed
in the frontmatter (design section 1). Executor profile: `opus`.

## Stories Included

- **test-author-agent**: an `aidlc-test-author` role that writes tests from criteria (stage 2) and failing repro tests from findings (fix loop) (Must)
- **implementer-agent**: an `aidlc-implementer` role that makes locked tests pass with a general solution and reports spec/test conflicts (Must)
- **finding-refuter-agent**: an `aidlc-finding-refuter` role that judges one finding through one lens with cited evidence (Must)

## Bolt Type

**Type**: Simple Construction Bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/simple-construction-bolt.md`

The verified bolt type is produced by this intent and is not available to its own bolts (design 9.4).

## Stages

- [x] **1. plan**: Complete → implementation-plan.md
- [x] **2. implement**: Complete → source + implementation-walkthrough.md
- [ ] **3. test**: In progress → tests + test-walkthrough.md

## Expected Outputs

- `.claude/agents/aidlc-test-author.md`
- `.claude/agents/aidlc-implementer.md`
- `.claude/agents/aidlc-finding-refuter.md`

## Dependencies

### Requires
- verifier-agents-shared-contract

### Enables
- verifier-agents-calibration
- verification-docs-loop

## Work Branch

`feature/add-verefication-agents--construction--verifier-agents-workers--verification-agents` (worktree created from `feature/add-verefication-agents`, CLAUDE.md §3).

## Success Criteria

- [ ] All stories implemented
- [ ] All acceptance criteria and edge cases of the stories covered
- [ ] Tests passing (`npm run check` where code exists)
- [ ] Only owned paths changed
- [ ] Code reviewed

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
