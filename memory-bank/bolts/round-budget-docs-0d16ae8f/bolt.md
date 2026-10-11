---
id: round-budget-docs-0d16ae8f
unit: round-budget
intent: gate-round-budget-0d16ae8f
type: simple-construction-bolt
status: planned
stories:
  - plan-stage-loop-budget
  - document-round-budget
created: 2026-10-11T13:29:00Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts:
  - round-budget-gate-0d16ae8f
enables_bolts: []
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 2
executor: sonnet
work_branch: fix/gate-round-budget--construction--round-budget-docs--gate-round-budget-0d16ae8f
owned_paths:
  - .specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md
  - docs/en/verification/loop.md
  - docs/ru/verification/loop.md
---

# Bolt: round-budget-docs-0d16ae8f

## Overview

Bolt type template (plan-stage budget, verify-stage controls) and bilingual documentation.

## Stories Included

- **plan-stage-loop-budget**
- **document-round-budget**

## Bolt Type

**Type**: simple-construction-bolt
**Definition**: `.specsmd/aidlc/templates/construction/bolt-types/simple-construction-bolt.md`

## Notes

- Comments bilingual (EN first, RU second); no agent/LLM wording in code, comments or commits (CLAUDE.md §1, §5).
- Conventional Commits, English, no attribution trailers.
