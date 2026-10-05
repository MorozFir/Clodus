---
id: verification-gates-loop-control
unit: verification-gates
intent: verification-agents
type: simple-construction-bolt
status: in-progress
stories: [loop-state-and-phases, decide-termination, complete-check-gate, spec-test-conflict-channel]
created: 2026-10-05T13:50:00Z
started: 2026-10-05T22:05:00Z
completed: null
current_stage: implement
stages_completed:
  - name: plan
    completed: 2026-10-05T22:20:00Z
    artifact: implementation-plan.md

# Bolt Dependencies (for execution ordering)
requires_bolts: [verification-gates-ledger, verification-gates-test-gates]
enables_bolts: [verification-gates-hooks, verifier-agents-calibration]
requires_units: []
blocks: true

# Complexity Assessment (aggregate of included stories)
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2

# Execution (project extension, preserved by bolt-complete.cjs)
executor: sonnet
work_branch: feature/add-verefication-agents--construction--verification-gates-loop-control--verification-agents
owned_paths:
  - "integrations/specsmd/src/gate/loop/**"
  - "integrations/specsmd/src/bin/aidlc-gate.ts"
  - "integrations/specsmd/src/schema/loop-state.schema.json"
  - "integrations/specsmd/testdata/verification-gates-loop-control/**"
---

# Bolt: verification-gates-loop-control

## Overview

Wire `aidlc-gate`: loop state and phases, termination decision, completion gate, conflict channel, human disposition commands.

## Objective

Deliver the stories below as specified in `memory-bank/intents/verification-agents/design.md`; touch only the owned paths listed
in the frontmatter (design section 1). Executor profile: `sonnet`.

## Stories Included

- **loop-state-and-phases**: `aidlc-gate init|status|phase|checkpoint|expect|ingest|tally|render|report` wired in `src/bin/aidlc-gate.ts` with a validated phase machine in `state.json` (Must)
- **decide-termination**: `decide` to return `done | fix | escalate` with reason codes in the fixed order of design 4.8 (Must)
- **complete-check-gate**: `complete-check` to pass only when every completion condition holds (Must)
- **spec-test-conflict-channel**: `aidlc-gate conflict` to record a SPEC_TEST_CONFLICT and stop the loop for a human decision (Must)

## Bolt Type

**Type**: Simple Construction Bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/simple-construction-bolt.md`

The verified bolt type is produced by this intent and is not available to its own bolts (design 9.4).

## Stages

- ✅ **1. plan**: Complete → implementation-plan.md
- ⏳ **2. implement**: In progress → source + implementation-walkthrough.md
- [ ] **3. test**: Pending → tests + test-walkthrough.md

## Expected Outputs

- `integrations/specsmd/src/gate/loop/**`
- `integrations/specsmd/src/bin/aidlc-gate.ts`
- Schema `loop-state`

## Dependencies

### Requires
- verification-gates-ledger
- verification-gates-test-gates

### Enables
- verification-gates-hooks
- verifier-agents-calibration

## Work Branch

`feature/add-verefication-agents--construction--verification-gates-loop-control--verification-agents` (worktree created from `feature/add-verefication-agents`, CLAUDE.md §3).

## Success Criteria

- [ ] All stories implemented
- [ ] All acceptance criteria and edge cases of the stories covered
- [ ] Tests passing (`npm run check` where code exists)
- [ ] Only owned paths changed
- [ ] Code reviewed

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
