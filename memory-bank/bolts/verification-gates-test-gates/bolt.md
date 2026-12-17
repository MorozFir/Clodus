---
id: verification-gates-test-gates
unit: verification-gates
intent: verification-agents
type: simple-construction-bolt
status: complete
stories:
  - verification-config-profiles
  - red-gate-failure-classification
  - test-lock-and-tamper-check
  - green-gate-changed-line-coverage
created: 2026-10-05T13:50:00.000Z
started: 2026-10-05T16:50:00.000Z
completed: "2026-10-05T21:57:08Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-05T16:56:00.000Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-10-05T21:54:00.000Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-10-05T21:57:00.000Z
    artifact: test-walkthrough.md
requires_bolts:
  - node-toolchain-scaffold
enables_bolts:
  - verification-gates-loop-control
requires_units: []
blocks: true
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2
executor: sonnet
work_branch: feature/add-verefication-agents--construction--verification-gates-test-gates--verification-agents
owned_paths:
  - integrations/specsmd/src/gate/tests/**
  - integrations/specsmd/src/schema/{verification-config,test-lock,gate-report}.schema.json
  - integrations/specsmd/testdata/verification-gates-test-gates/**
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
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
- ✅ **2. implement**: Complete → source + implementation-walkthrough.md
- ✅ **3. test**: Complete → tests + test-walkthrough.md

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

- [x] All stories implemented
- [x] All acceptance criteria and edge cases of the stories covered
- [x] Tests passing (`npm run check` where code exists)
- [x] Only owned paths changed
- [x] Code reviewed: final review of the intent, round 1 (verifier and refuter roles run with a `sonnet` override; 25 candidates, 20 triaged, 12 confirmed findings, all fixed in `verifier-agents-calibration` and `verification-gates-review-fixes`)

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
