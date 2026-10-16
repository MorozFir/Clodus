---
id: round-budget-gate-0d16ae8f
unit: round-budget
intent: gate-round-budget-0d16ae8f
type: tdd-verified-construction-bolt
status: complete
stories:
  - raise-loop-budget
  - fix-round-on-selected-findings
created: 2026-10-11T13:29:00.000Z
started: 2026-10-11T13:32:14.000Z
completed: "2026-10-14T16:57:26Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-11T13:34:55.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-11T14:22:00.000Z
    artifact: vc-02-test-plan.md
requires_bolts: []
enables_bolts:
  - round-budget-docs-0d16ae8f
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 2
executor: sonnet
work_branch: fix/gate-round-budget--construction--round-budget-gate--gate-round-budget-0d16ae8f
owned_paths:
  - integrations/specsmd/src/gate/loop/**
  - integrations/specsmd/src/schema/loop-state.schema.json
  - integrations/specsmd/src/hook/bash-rules.ts
  - integrations/specsmd/src/hook/bash-rules.test.ts
  - integrations/specsmd/src/hook/bash-rules-budget.test.ts
  - integrations/specsmd/testdata/round-budget-gate-0d16ae8f/**
verification:
  profile: ts
  loop:
    max_rounds: 3
    max_extra_rounds: 2
  stub_files:
    - integrations/specsmd/src/gate/loop/commands-budget.ts
git:
  provider: orca
  branch: fix/gate-round-budget--construction--round-budget-gate--gate-round-budget-0d16ae8f
  worktree: /home/morozfir/orca/workspaces/Clodus/fix-gate-round-budget-construction-round-budget-gate-gate-round-budget-0d16ae8f
  base_commit: fb32aa9ce4460fbf46575478cc183ff9022ab1bf
  integrated_commit: f4d0110252fbe7f36e32e8cad188db09abf35bf5
---

# Bolt: round-budget-gate-0d16ae8f

## Overview

`aidlc-gate budget` and `resume --extra-round --fix` with state history, decide and report support.

## Stories Included

- **raise-loop-budget**
- **fix-round-on-selected-findings**

## Bolt Type

**Type**: tdd-verified-construction-bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md`

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
