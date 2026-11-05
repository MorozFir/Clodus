---
id: human-interface-question-path-93c27685
unit: human-interface
intent: parallelisation-followups-93c27685
type: tdd-verified-construction-bolt
status: complete
stories:
  - ask-resume-and-delivery
  - question-log-hygiene
created: 2026-10-30T15:00:00.000Z
started: 2026-11-03T02:20:00.000Z
completed: "2026-11-03T03:54:48Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-11-03T02:40:00.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-11-03T03:30:00.000Z
    artifact: vc-02-test-plan.md
requires_bolts:
  - bolt-execution-run-state-93c27685
enables_bolts:
  - process-metrics-questions-93c27685
  - methodology-docs-docs-sync-93c27685
owned_paths:
  - integrations/specsmd/src/run/questions/**
  - integrations/specsmd/testdata/human-interface-question-path-93c27685/**
requires_units: []
blocks: true
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 3
  testing_scope: 2
verification:
  stub_files: []
models:
  complexity:
    level: high
    source: rubric
    score: 10
    risk: []
    rationale: score 10 (3+2+3+2) -> high
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/human-interface-question-path-93c27685
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-human-interface-question-path-93c27685
  base_commit: 1317ce0b3b550a8549744cc96ee188a52f3956b9
---

# Bolt: human-interface-question-path-93c27685

## Overview

Fix resume, delivery and log hygiene of the Orca question path.

## Objective

Fix resume, delivery and log hygiene of the Orca question path. Findings listed for the unit in `requirements.md` are settled by the settlement rule.

## Stories Included

- **ask-resume-and-delivery**: a resumed ask to reuse the stored timeout and retry key, and answers to be deliverable (Must)
- **question-log-hygiene**: questions of one intent only, events committed under lock and branch check (Must)

## Bolt Type

**Type**: tdd-verified-construction-bolt

## Expected Outputs

- resume with stored timeout and key
- deliverable answers
- clean question log
- repro tests that fail before the change, implementation notes with the settlement of every listed finding

## Dependencies

### Bolt Dependencies
- **bolt-execution-run-state-93c27685** (Required)

### Enables
- process-metrics-questions-93c27685
- methodology-docs-docs-sync-93c27685
