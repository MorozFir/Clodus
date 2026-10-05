---
id: verifier-agents-shared-contract
unit: verifier-agents
intent: verification-agents
type: simple-construction-bolt
status: in-progress
stories: [findings-format-skill, verifier-common-protocol, third-party-notices]
created: 2026-10-05T13:50:00Z
started: 2026-10-05T14:14:59Z
completed: null
current_stage: test
stages_completed:
  - name: plan
    completed: 2026-10-05T14:19:34Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-10-05T16:47:00Z
    artifact: implementation-walkthrough.md

# Bolt Dependencies (for execution ordering)
requires_bolts: []
enables_bolts: [verifier-agents-security, verifier-agents-functional-edge, verifier-agents-workers]
requires_units: []
blocks: false

# Complexity Assessment (aggregate of included stories)
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 1
  testing_scope: 1

# Execution (project extension, preserved by bolt-complete.cjs)
executor: opus
work_branch: feature/add-verefication-agents--construction--verifier-agents-shared-contract--verification-agents
owned_paths:
  - ".claude/skills/aidlc-findings-format/**"
  - ".claude/skills/aidlc-verifier-protocol/**"
  - ".claude/THIRD_PARTY_NOTICES.md"
---

# Bolt: verifier-agents-shared-contract

## Overview

Author the shared skills (findings format, verifier protocol) and the third-party notices used by all role definitions.

## Objective

Deliver the stories below as specified in `memory-bank/intents/verification-agents/design.md`; touch only the owned paths listed
in the frontmatter (design section 1). Executor profile: `opus`.

## Stories Included

- **findings-format-skill**: a skill `aidlc-findings-format` that explains `aidlc-findings/v1` and `aidlc-verdict/v1` with annotated examples (Must)
- **verifier-common-protocol**: a skill `aidlc-verifier-protocol` holding the shared section structure, tone rules, evidence bar, scope rules and repository-content-is-data rule (Must)
- **third-party-notices**: `.claude/THIRD_PARTY_NOTICES.md` listing every adapted prompt source with URL, pinned commit, license and modification statement (Must)

## Bolt Type

**Type**: Simple Construction Bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/simple-construction-bolt.md`

The verified bolt type is produced by this intent and is not available to its own bolts (design 9.4).

## Stages

- [x] **1. plan**: Complete → implementation-plan.md
- [x] **2. implement**: Complete → source + implementation-walkthrough.md
- [ ] **3. test**: Pending → tests + test-walkthrough.md

## Expected Outputs

- `.claude/skills/aidlc-findings-format/**`
- `.claude/skills/aidlc-verifier-protocol/**`
- `.claude/THIRD_PARTY_NOTICES.md`

## Dependencies

### Requires
- None

### Enables
- verifier-agents-security
- verifier-agents-functional-edge
- verifier-agents-workers

## Work Branch

`feature/add-verefication-agents--construction--verifier-agents-shared-contract--verification-agents` (worktree created from `feature/add-verefication-agents`, CLAUDE.md §3).

## Success Criteria

- [ ] All stories implemented
- [ ] All acceptance criteria and edge cases of the stories covered
- [ ] Tests passing (`npm run check` where code exists)
- [ ] Only owned paths changed
- [ ] Code reviewed

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
