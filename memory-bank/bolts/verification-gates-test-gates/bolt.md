---
id: verification-gates-test-gates
unit: verification-gates
intent: verification-agents
type: simple-construction-bolt
status: in-progress
stories: [verification-config-profiles, red-gate-failure-classification, test-lock-and-tamper-check, green-gate-changed-line-coverage]
created: 2026-10-05T13:50:00Z
started: 2026-10-05T16:50:00Z
completed: null
current_stage: implement
stages_completed:
  - name: plan
    completed: 2026-10-05T16:56:00Z
    artifact: implementation-plan.md

# Bolt Dependencies (for execution ordering)
requires_bolts: [node-toolchain-scaffold]
enables_bolts: [verification-gates-loop-control]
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
work_branch: feature/add-verefication-agents--construction--verification-gates-test-gates--verification-agents
owned_paths:
  - "integrations/specsmd/src/gate/tests/**"
  - "integrations/specsmd/src/schema/{verification-config,test-lock,gate-report}.schema.json"
  - "integrations/specsmd/testdata/verification-gates-test-gates/**"
---

# Bolt: verification-gates-test-gates

## Overview

Implement config loading, red gate classification, test lock with tamper checks and the green gate with changed-line coverage.

## Objective

Deliver the stories below as specified in `memory-bank/intents/verification-agents/design.md`; touch only the owned paths listed
in the frontmatter (design section 1). Executor profile: `sonnet`.

## Stories Included

- **verification-config-profiles**: `memory-bank/verification.yaml` (`aidlc-verification/v1`) loaded, validated and merged with bolt overrides (Must)
- **red-gate-failure-classification**: `red` to run planned (or finding-linked) tests and prove each fails for an accepted reason (Must)
- **test-lock-and-tamper-check**: locked tests (`test-lock.json`) with additive-only epochs and tamper detection (Must)
- **green-gate-changed-line-coverage**: `green` to run tamper check, build, typecheck, lint, full tests, stability reruns, changed-line coverage and optional mutation (Must)

## Bolt Type

**Type**: Simple Construction Bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/simple-construction-bolt.md`

The verified bolt type is produced by this intent and is not available to its own bolts (design 9.4).

## Stages

- ✅ **1. plan**: Complete → implementation-plan.md
- ⏳ **2. implement**: In progress → source + implementation-walkthrough.md
- [ ] **3. test**: Pending → tests + test-walkthrough.md

## Expected Outputs

- `integrations/specsmd/src/gate/tests/**`
- Schemas `verification-config`, `test-lock`, `gate-report`
- Parser fixtures

## Dependencies

### Requires
- node-toolchain-scaffold

### Enables
- verification-gates-loop-control

## Work Branch

`feature/add-verefication-agents--construction--verification-gates-test-gates--verification-agents` (worktree created from `feature/add-verefication-agents`, CLAUDE.md §3).

## Success Criteria

- [ ] All stories implemented
- [ ] All acceptance criteria and edge cases of the stories covered
- [ ] Tests passing (`npm run check` where code exists)
- [ ] Only owned paths changed
- [ ] Code reviewed

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
