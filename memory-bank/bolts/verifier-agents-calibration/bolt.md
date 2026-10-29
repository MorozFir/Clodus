---
id: verifier-agents-calibration
unit: verifier-agents
intent: verification-agents
type: simple-construction-bolt
status: complete
stories:
  - seeded-defect-corpus
  - verifier-calibration-run
created: 2026-10-05T13:50:00.000Z
started: 2026-10-06T03:12:19.000Z
completed: "2026-10-08T13:26:15Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-06T03:23:54.000Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-10-08T13:23:39.000Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-10-08T13:26:11.000Z
    artifact: test-walkthrough.md
requires_bolts:
  - verifier-agents-security
  - verifier-agents-functional-edge
  - verifier-agents-workers
  - verification-gates-loop-control
enables_bolts: []
requires_units: []
blocks: true
complexity:
  avg_complexity: 2
  avg_uncertainty: 3
  max_dependencies: 2
  testing_scope: 3
executor: opus
work_branch: feature/add-verefication-agents--construction--verifier-agents-calibration--verification-agents
owned_paths:
  - memory-bank/verification-calibration/**
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: verifier-agents-calibration

## Overview

Build the seeded-defect corpus and produce the first calibration report per role.

## Objective

Deliver the stories below as specified in `memory-bank/intents/verification-agents/design.md`; touch only the owned paths listed
in the frontmatter (design section 1). Executor profile: `opus`.

## Stories Included

- **seeded-defect-corpus**: a seeded-defect corpus with clean controls and expected findings (Should)
- **verifier-calibration-run**: a runbook and a first dated calibration report per role (Should)

## Bolt Type

**Type**: Simple Construction Bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/simple-construction-bolt.md`

The verified bolt type is produced by this intent and is not available to its own bolts (design 9.4).

## Stages

- [x] **1. plan**: Complete → implementation-plan.md
- [x] **2. implement**: Complete → source + implementation-walkthrough.md
- [x] **3. test**: Complete → tests + test-walkthrough.md

## Expected Outputs

- `memory-bank/verification-calibration/corpus/**`
- `runbook.md`
- `reports/<date>-calibration.md`

## Dependencies

### Requires
- verifier-agents-security
- verifier-agents-functional-edge
- verifier-agents-workers
- verification-gates-loop-control

### Enables
- None (terminal bolt)

## Work Branch

`feature/add-verefication-agents--construction--verifier-agents-calibration--verification-agents` (worktree created from `feature/add-verefication-agents`, CLAUDE.md §3).

## Success Criteria

- [x] All stories implemented
- [x] All acceptance criteria and edge cases of the stories covered
- [x] Tests passing (`npm run check` where code exists)
- [x] Only owned paths changed (plus coordinator-approved gate fix and notices change)
- [x] Code reviewed: final review of the intent, round 1 (verifier and refuter roles run with a `sonnet` override; 25 candidates, 20 triaged, 12 confirmed findings, all fixed in `verifier-agents-calibration` and `verification-gates-review-fixes`)

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
