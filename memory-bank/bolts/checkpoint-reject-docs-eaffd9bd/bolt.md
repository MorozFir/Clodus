---
id: checkpoint-reject-docs-eaffd9bd
unit: checkpoint-reject
intent: gate-checkpoint-reject-eaffd9bd
type: simple-construction-bolt
status: planned
stories:
  - document-checkpoint-reject
created: 2026-10-09T12:42:17Z
started: null
completed: null
current_stage: null
stages_completed: []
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
owned_paths:
  - .specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md
  - docs/en/verification/loop.md
  - docs/ru/verification/loop.md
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
