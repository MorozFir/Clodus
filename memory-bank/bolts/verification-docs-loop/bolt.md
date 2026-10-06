---
id: verification-docs-loop
unit: verification-docs
intent: verification-agents
type: simple-construction-bolt
status: in-progress
stories: [verification-loop-guide, verifier-roles-reference, readme-bilingual-update]
created: 2026-10-05T13:50:00Z
started: 2026-10-06T15:24:53Z
completed: null
current_stage: test
stages_completed:
  - name: plan
    completed: 2026-10-06T15:26:08Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-10-06T15:44:49Z
    artifact: implementation-walkthrough.md

# Bolt Dependencies (for execution ordering)
requires_bolts: [verified-bolt-type-wiring, verifier-agents-security, verifier-agents-functional-edge, verifier-agents-workers]
enables_bolts: []
requires_units: []
blocks: true

# Complexity Assessment (aggregate of included stories)
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 1

# Execution (project extension, preserved by bolt-complete.cjs)
executor: opus
work_branch: feature/add-verefication-agents--construction--verification-docs-loop--verification-agents
owned_paths:
  - "docs/en/verification/**"
  - "docs/ru/verification/**"
  - "README.md"
  - "README.ru.md"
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
- [ ] **3. test**: In progress → tests + test-walkthrough.md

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

- [ ] All stories implemented
- [ ] All acceptance criteria and edge cases of the stories covered
- [ ] Tests passing (`npm run check` where code exists)
- [ ] Only owned paths changed
- [ ] Code reviewed

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
