---
id: verifier-agents-security
unit: verifier-agents
intent: verification-agents
type: simple-construction-bolt
status: in-progress
stories: [security-verifier-agent, security-checklist-skill]
created: 2026-10-05T13:50:00Z
started: 2026-10-05T16:50:31Z
completed: null
current_stage: test
stages_completed:
  - name: plan
    completed: 2026-10-05T16:53:37Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-10-05T16:59:28Z
    artifact: implementation-walkthrough.md

# Bolt Dependencies (for execution ordering)
requires_bolts: [verifier-agents-shared-contract]
enables_bolts: [verifier-agents-calibration, verification-docs-loop]
requires_units: []
blocks: true

# Complexity Assessment (aggregate of included stories)
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 1
  testing_scope: 2

# Execution (project extension, preserved by bolt-complete.cjs)
executor: opus
work_branch: feature/add-verefication-agents--construction--verifier-agents-security--verification-agents
owned_paths:
  - ".claude/agents/aidlc-security-verifier.md"
  - ".claude/skills/aidlc-security-checklist/**"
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
- [ ] **3. test**: In progress → tests + test-walkthrough.md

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

- [ ] All stories implemented
- [ ] All acceptance criteria and edge cases of the stories covered
- [ ] Tests passing (`npm run check` where code exists)
- [ ] Only owned paths changed
- [ ] Code reviewed

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
