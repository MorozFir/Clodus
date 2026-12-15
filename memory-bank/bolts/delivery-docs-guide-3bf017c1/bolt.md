---
id: delivery-docs-guide-3bf017c1
unit: delivery-docs
intent: autonomous-publish-3bf017c1
type: simple-construction-bolt
status: planned
stories:
  - construction-autonomous-delivery
  - autonomous-publish-docs
created: 2026-12-15T16:59:39Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts: []
enables_bolts: []
owned_paths:
  - CLAUDE.md
  - README.md
  - README.ru.md
  - docs/en/**
  - docs/ru/**
  - memory-bank/autonomy.yaml
  - .specsmd/aidlc/agents/construction-agent.md
  - .specsmd/aidlc/skills/construction/bolt-start.md
  - third_party/specsmd/patches/**
  - third_party/specsmd/UPSTREAM.yaml
requires_units: []
blocks: false
complexity:
  avg_complexity: 1
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 1
models:
  complexity:
    level: low
    source: rubric
    score: 4
    risk: []
    rationale: score 4 (1+1+1+1) -> low
    override_reason: null
  pin: null
---

# Bolt: delivery-docs-guide-3bf017c1

## Objective

Construction completion step at level `autonomous` and bilingual documentation of autonomous publish and merge; CLAUDE.md section 3.

## Stories Included

- [ ] **construction-autonomous-delivery**
- [ ] **autonomous-publish-docs**

## Expected Outputs

- Instruction and documentation only: diff, consistency and link checks.
- en and ru trees identical.

## Dependencies

- Requires bolts: none (written from the stories and requirements; command names, keys and rules are fixed there)
- Enables bolts: none
