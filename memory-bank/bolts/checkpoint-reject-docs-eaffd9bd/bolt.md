---
id: checkpoint-reject-docs-eaffd9bd
unit: checkpoint-reject
intent: gate-checkpoint-reject-eaffd9bd
type: simple-construction-bolt
status: in-progress
stories:
  - document-checkpoint-reject
created: 2026-10-09T12:42:17Z
started: 2026-10-09T21:57:13Z
completed: null
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-10T12:42:49Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-10-10T12:42:49Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-10-10T12:43:49Z
    artifact: test-walkthrough.md
requires_bolts:
  - checkpoint-reject-gate-eaffd9bd
enables_bolts: []
requires_units: []
blocks: true
complexity:
  avg_complexity: 1
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 1
executor: sonnet
work_branch: fix/gate-checkpoint-reject--construction--checkpoint-reject-docs--gate-checkpoint-reject-eaffd9bd
owned_paths:
  - .specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md
  - docs/en/verification/loop.md
  - docs/ru/verification/loop.md
  - docs/en/verification/configuration.md
  - docs/ru/verification/configuration.md
  - memory-bank/intents/verification-agents/design.md
---

# Bolt: checkpoint-reject-docs-eaffd9bd

## Overview

Bolt type definition and bilingual loop guides describe the reject command.

## Stories Included

- **document-checkpoint-reject**: the bolt type definition and the loop guides to describe the reject command (Must, FR-5)

## Expected Outputs

- `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md`
- `docs/en/verification/loop.md`
- `docs/ru/verification/loop.md`

## Dependencies

- **checkpoint-reject-gate-eaffd9bd** (Required): Planned
