---
id: human-interface-questions-44ef99e2
unit: human-interface
intent: parallelisation-44ef99e2
type: tdd-verified-construction-bolt
status: planned
stories:
  - question-event-log
  - coordinator-inbox
  - orca-question-bridge
  - subagent-needs-decision
  - pending-question-notification
created: 2026-10-19T18:30:00Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts:
  - bolt-execution-spike-44ef99e2
  - human-interface-autonomy-44ef99e2
enables_bolts:
  - methodology-docs-skills-44ef99e2
requires_units: []
blocks: false
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 3
  testing_scope: 3
owned_paths:
  - integrations/specsmd/src/run/questions/**
  - integrations/specsmd/src/schema/event-log.schema.json
  - integrations/specsmd/testdata/human-interface-questions-44ef99e2/**
models:
  complexity:
    level: high
    source: rubric
    score: 11
    risk: []
    rationale: score 11 (3+2+3+3) -> high
    override_reason: null
  pin: null
---

# Bolt: human-interface-questions-44ef99e2

## Objective

Question events and coordinator event log, `aidlc-run ask|inbox|answer`, Orca bridge with wake, subagent `needs-decision` protocol, replay after restart, notification of pending questions.

## Stories Included

- [ ] **question-event-log**
- [ ] **coordinator-inbox**
- [ ] **orca-question-bridge**
- [ ] **subagent-needs-decision**
- [ ] **pending-question-notification**

## Expected Outputs

- `aidlc-run ask|inbox|answer`
- `events.jsonl` format

## Dependencies

### Requires

- bolt-execution-spike-44ef99e2
- (replanned 2026-10-20) bolt-execution-runner-44ef99e2 no longer required: seam contract `src/run/questions/commands.ts` exports `runQuestionsCommand(argv, ctx)`; the runner registers it in `aidlc-run`
- human-interface-autonomy-44ef99e2

### Enables

- methodology-docs-skills-44ef99e2
