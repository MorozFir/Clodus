---
id: verifier-agents-functional-edge
unit: verifier-agents
intent: verification-agents
type: simple-construction-bolt
status: in-progress
stories: [functional-verifier-agent, edge-case-auditor-agent, edge-case-taxonomy-skill]
created: 2026-10-05T13:50:00Z
started: 2026-10-05T16:50:13Z
completed: null
current_stage: test
stages_completed:
  - name: plan
    completed: 2026-10-05T16:56:35Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-10-05T21:43:01Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-10-05T21:51:18Z
    artifact: test-walkthrough.md

# Bolt Dependencies (for execution ordering)
requires_bolts: [verifier-agents-shared-contract]
enables_bolts: [verifier-agents-calibration, verification-docs-loop]
requires_units: []
blocks: true

# Complexity Assessment (aggregate of included stories)
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 1
  testing_scope: 2

# Execution (project extension, preserved by bolt-complete.cjs)
executor: opus
work_branch: feature/add-verefication-agents--construction--verifier-agents-functional-edge--verification-agents
owned_paths:
  - ".claude/agents/aidlc-functional-verifier.md"
  - ".claude/agents/aidlc-edge-case-auditor.md"
  - ".claude/skills/aidlc-edge-case-taxonomy/**"
---

# Bolt: verifier-agents-functional-edge

## Overview

Author the functional verifier and edge-case auditor roles and the edge-case taxonomy skill.

## Objective

Deliver the stories below as specified in `memory-bank/intents/verification-agents/design.md`; touch only the owned paths listed
in the frontmatter (design section 1). Executor profile: `opus`.

## Stories Included

- **functional-verifier-agent**: a read-only `aidlc-functional-verifier` that checks conformance to acceptance criteria and standards and the quality of the test oracle (Must)
- **edge-case-auditor-agent**: a read-only `aidlc-edge-case-auditor` that finds bugs and unhandled logic cases in changed code (Must)
- **edge-case-taxonomy-skill**: a skill `aidlc-edge-case-taxonomy` with boundary classes, silent-failure patterns, property templates and a do-not-report list (Must)

## Bolt Type

**Type**: Simple Construction Bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/simple-construction-bolt.md`

The verified bolt type is produced by this intent and is not available to its own bolts (design 9.4).

## Stages

- [x] **1. plan**: Complete → implementation-plan.md
- [x] **2. implement**: Complete → source + implementation-walkthrough.md
- [x] **3. test**: Complete → tests + test-walkthrough.md

## Expected Outputs

- `.claude/agents/aidlc-functional-verifier.md`
- `.claude/agents/aidlc-edge-case-auditor.md`
- `.claude/skills/aidlc-edge-case-taxonomy/**`

## Dependencies

### Requires
- verifier-agents-shared-contract

### Enables
- verifier-agents-calibration
- verification-docs-loop

## Work Branch

`feature/add-verefication-agents--construction--verifier-agents-functional-edge--verification-agents` (worktree created from `feature/add-verefication-agents`, CLAUDE.md §3).

## Success Criteria

- [x] All stories implemented
- [x] All acceptance criteria and edge cases of the stories covered
- [x] Tests passing (`npm run check` where code exists)
- [x] Only owned paths changed
- [ ] Code reviewed

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
