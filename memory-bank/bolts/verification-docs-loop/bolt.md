---
id: verification-docs-loop
unit: verification-docs
intent: verification-agents
type: simple-construction-bolt
status: complete
stories:
  - verification-loop-guide
  - verifier-roles-reference
  - readme-bilingual-update
created: 2026-10-05T13:50:00.000Z
started: 2026-10-06T15:24:53.000Z
completed: "2026-10-06T15:47:34Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-06T15:26:08.000Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-10-06T15:44:49.000Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-10-06T15:47:01.000Z
    artifact: test-walkthrough.md
requires_bolts:
  - verified-bolt-type-wiring
  - verifier-agents-security
  - verifier-agents-functional-edge
  - verifier-agents-workers
enables_bolts: []
requires_units: []
blocks: true
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 1
executor: opus
work_branch: feature/add-verefication-agents--construction--verification-docs-loop--verification-agents
owned_paths:
  - docs/en/verification/**
  - docs/ru/verification/**
  - README.md
  - README.ru.md
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: verification-docs-loop

## Overview

Write the bilingual loop guide, roles/configuration reference and README files.

## Objective

Deliver the stories below as specified in `memory-bank/intents/verification-agents/design.md`; touch only the owned paths listed
in the frontmatter (design section 1). Executor profile: `opus`.

## Stories Included

- **verification-loop-guide**: a bilingual guide to the test-first verified construction loop (Must)
- **verifier-roles-reference**: a bilingual reference of verifier/worker roles, `aidlc-gate` commands, exit codes, hooks and `memory-bank/verification.yaml` (Must)
- **readme-bilingual-update**: `README.md` and `README.ru.md` describing the project, the AI-DLC base and the verification loop with links to docs (Must)

## Bolt Type

**Type**: Simple Construction Bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/simple-construction-bolt.md`

The verified bolt type is produced by this intent and is not available to its own bolts (design 9.4).

## Stages

- [x] **1. plan**: Complete → implementation-plan.md
- [x] **2. implement**: Complete → source + implementation-walkthrough.md
- [x] **3. test**: Complete → tests + test-walkthrough.md

## Expected Outputs

- `docs/{en,ru}/verification/{loop,roles,configuration}.md`
- `README.md`, `README.ru.md`

## Dependencies

### Requires
- verified-bolt-type-wiring
- verifier-agents-security
- verifier-agents-functional-edge
- verifier-agents-workers

### Enables
- None (terminal bolt)

## Work Branch

`feature/add-verefication-agents--construction--verification-docs-loop--verification-agents` (worktree created from `feature/add-verefication-agents`, CLAUDE.md §3).

## Success Criteria

- [x] All stories implemented
- [x] All acceptance criteria and edge cases of the stories covered
- [x] Tests passing (`npm run check` where code exists)
- [x] Only owned paths changed
- [x] Code reviewed: final review of the intent, round 1 (verifier and refuter roles run with a `sonnet` override; 25 candidates, 20 triaged, 12 confirmed findings, all fixed in `verifier-agents-calibration` and `verification-gates-review-fixes`)

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
