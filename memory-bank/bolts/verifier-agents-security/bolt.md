---
id: verifier-agents-security
unit: verifier-agents
intent: verification-agents
type: simple-construction-bolt
status: complete
stories:
  - security-verifier-agent
  - security-checklist-skill
created: 2026-10-05T13:50:00.000Z
started: 2026-10-05T16:50:31.000Z
completed: "2026-10-05T21:44:04Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-05T16:53:37.000Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-10-05T16:59:28.000Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-10-05T21:44:04.000Z
    artifact: test-walkthrough.md
requires_bolts:
  - verifier-agents-shared-contract
enables_bolts:
  - verifier-agents-calibration
  - verification-docs-loop
requires_units: []
blocks: true
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 1
  testing_scope: 2
executor: opus
work_branch: feature/add-verefication-agents--construction--verifier-agents-security--verification-agents
owned_paths:
  - .claude/agents/aidlc-security-verifier.md
  - .claude/skills/aidlc-security-checklist/**
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: verifier-agents-security

## Overview

Author the security verifier role and its checklist skill, adapted from license-compatible sources.

## Objective

Deliver the stories below as specified in `memory-bank/intents/verification-agents/design.md`; touch only the owned paths listed
in the frontmatter (design section 1). Executor profile: `opus`.

## Stories Included

- **security-verifier-agent**: a read-only `aidlc-security-verifier` that finds exploitable security defects introduced by the bolt (Must)
- **security-checklist-skill**: a skill `aidlc-security-checklist` with the checklist, exclusions, precedents and project categories (Must)

## Bolt Type

**Type**: Simple Construction Bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/simple-construction-bolt.md`

The verified bolt type is produced by this intent and is not available to its own bolts (design 9.4).

## Stages

- [x] **1. plan**: Complete → implementation-plan.md
- [x] **2. implement**: Complete → source + implementation-walkthrough.md
- [x] **3. test**: Complete → tests + test-walkthrough.md

## Expected Outputs

- `.claude/agents/aidlc-security-verifier.md`
- `.claude/skills/aidlc-security-checklist/**`

## Dependencies

### Requires
- verifier-agents-shared-contract

### Enables
- verifier-agents-calibration
- verification-docs-loop

## Work Branch

`feature/add-verefication-agents--construction--verifier-agents-security--verification-agents` (worktree created from `feature/add-verefication-agents`, CLAUDE.md §3).

## Success Criteria

- [x] All stories implemented
- [x] All acceptance criteria and edge cases of the stories covered
- [x] Tests passing (`npm run check` where code exists)
- [x] Only owned paths changed
- [x] Code reviewed: final review of the intent, round 1 (verifier and refuter roles run with a `sonnet` override; 25 candidates, 20 triaged, 12 confirmed findings, all fixed in `verifier-agents-calibration` and `verification-gates-review-fixes`)

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
