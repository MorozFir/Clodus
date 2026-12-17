---
id: verification-docs-methodology
unit: verification-docs
intent: verification-agents
type: simple-construction-bolt
status: complete
stories:
  - aidlc-methodology-guide
  - vendoring-upgrade-guide
created: 2026-10-05T13:50:00.000Z
started: 2026-10-06T02:47:08.000Z
completed: "2026-10-06T03:06:41Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-06T02:48:42.000Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-10-06T03:03:40.000Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-10-06T03:06:38.000Z
    artifact: test-walkthrough.md
requires_bolts:
  - specsmd-vendoring-patch-set
enables_bolts: []
requires_units: []
blocks: true
complexity:
  avg_complexity: 1
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 1
executor: opus
work_branch: feature/add-verefication-agents--construction--verification-docs-methodology--verification-agents
owned_paths:
  - docs/en/aidlc/**
  - docs/ru/aidlc/**
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: verification-docs-methodology

## Overview

Write the bilingual AI-DLC methodology and vendoring/upgrade guides.

## Objective

Deliver the stories below as specified in `memory-bank/intents/verification-agents/design.md`; touch only the owned paths listed
in the frontmatter (design section 1). Executor profile: `opus`.

## Stories Included

- **aidlc-methodology-guide**: a bilingual guide explaining how the AI-DLC methodology works in this repository (Must)
- **vendoring-upgrade-guide**: a bilingual guide for the vendored base, patch set and `aidlc-sync` (Must)

## Bolt Type

**Type**: Simple Construction Bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/simple-construction-bolt.md`

The verified bolt type is produced by this intent and is not available to its own bolts (design 9.4).

## Stages

- [x] **1. plan**: Complete → implementation-plan.md
- [x] **2. implement**: Complete → source + implementation-walkthrough.md
- [x] **3. test**: Complete → tests + test-walkthrough.md

## Expected Outputs

- `docs/en/aidlc/{methodology,vendoring}.md`
- `docs/ru/aidlc/{methodology,vendoring}.md`

## Dependencies

### Requires
- specsmd-vendoring-patch-set

### Enables
- None (terminal bolt)

## Work Branch

`feature/add-verefication-agents--construction--verification-docs-methodology--verification-agents` (worktree created from `feature/add-verefication-agents`, CLAUDE.md §3).

## Success Criteria

- [x] All stories implemented
- [x] All acceptance criteria and edge cases of the stories covered
- [x] Tests passing (`npm run check` where code exists)
- [x] Only owned paths changed
- [x] Code reviewed: final review of the intent, round 1 (verifier and refuter roles run with a `sonnet` override; 25 candidates, 20 triaged, 12 confirmed findings, all fixed in `verifier-agents-calibration` and `verification-gates-review-fixes`)

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
