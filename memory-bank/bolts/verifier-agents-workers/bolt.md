---
id: verifier-agents-workers
unit: verifier-agents
intent: verification-agents
type: simple-construction-bolt
status: complete
stories:
  - test-author-agent
  - implementer-agent
  - finding-refuter-agent
created: 2026-10-05T13:50:00.000Z
started: 2026-10-05T16:51:04.000Z
completed: "2026-10-05T21:47:14Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-05T16:56:53.000Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-10-05T17:00:07.000Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-10-05T21:47:11.000Z
    artifact: test-walkthrough.md
requires_bolts:
  - verifier-agents-shared-contract
enables_bolts:
  - verifier-agents-calibration
  - verification-docs-loop
requires_units: []
blocks: true
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 1
  testing_scope: 2
executor: opus
work_branch: feature/add-verefication-agents--construction--verifier-agents-workers--verification-agents
owned_paths:
  - .claude/agents/aidlc-test-author.md
  - .claude/agents/aidlc-implementer.md
  - .claude/agents/aidlc-finding-refuter.md
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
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
- [x] **3. test**: Complete → tests + test-walkthrough.md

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

- [x] All stories implemented
- [x] All acceptance criteria and edge cases of the stories covered
- [x] Tests passing (`npm run check` where code exists)
- [x] Only owned paths changed
- [x] Code reviewed: final review of the intent, round 1 (verifier and refuter roles run with a `sonnet` override; 25 candidates, 20 triaged, 12 confirmed findings, all fixed in `verifier-agents-calibration` and `verification-gates-review-fixes`)

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
