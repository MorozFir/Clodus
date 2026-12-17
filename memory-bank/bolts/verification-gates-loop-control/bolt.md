---
id: verification-gates-loop-control
unit: verification-gates
intent: verification-agents
type: simple-construction-bolt
status: complete
stories:
  - loop-state-and-phases
  - decide-termination
  - complete-check-gate
  - spec-test-conflict-channel
created: 2026-10-05T13:50:00.000Z
started: 2026-10-05T22:05:00.000Z
completed: "2026-10-06T03:02:55Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-05T22:20:00.000Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-10-06T02:55:00.000Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-10-06T03:00:00.000Z
    artifact: test-walkthrough.md
requires_bolts:
  - verification-gates-ledger
  - verification-gates-test-gates
enables_bolts:
  - verification-gates-hooks
  - verifier-agents-calibration
requires_units: []
blocks: true
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2
executor: sonnet
work_branch: feature/add-verefication-agents--construction--verification-gates-loop-control--verification-agents
owned_paths:
  - integrations/specsmd/src/gate/loop/**
  - integrations/specsmd/src/bin/aidlc-gate.ts
  - integrations/specsmd/src/schema/loop-state.schema.json
  - integrations/specsmd/testdata/verification-gates-loop-control/**
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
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
- ✅ **2. implement**: Complete → source + implementation-walkthrough.md
- ✅ **3. test**: Complete → tests + test-walkthrough.md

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

- [x] All stories implemented
- [x] All acceptance criteria and edge cases of the stories covered
- [x] Tests passing (`npm run check` where code exists)
- [x] Only owned paths changed
- [x] Code reviewed: final review of the intent, round 1 (verifier and refuter roles run with a `sonnet` override; 25 candidates, 20 triaged, 12 confirmed findings, all fixed in `verifier-agents-calibration` and `verification-gates-review-fixes`)

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
