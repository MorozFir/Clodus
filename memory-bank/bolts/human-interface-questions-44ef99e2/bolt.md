---
id: human-interface-questions-44ef99e2
unit: human-interface
intent: parallelisation-44ef99e2
type: tdd-verified-construction-bolt
status: complete
stories:
  - question-event-log
  - coordinator-inbox
  - orca-question-bridge
  - subagent-needs-decision
  - pending-question-notification
created: 2026-10-19T18:30:00.000Z
started: 2026-10-20T14:08:23.000Z
completed: "2026-10-28T18:42:29Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-20T14:22:30.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-20T19:18:17.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-20T23:45:15.000Z
    artifact: vc-03-implementation-notes.md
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
  - integrations/specsmd/src/hook/ask-user-question.ts
  - integrations/specsmd/src/hook/ask-user-question.test.ts
  - integrations/specsmd/src/hook/session.ts
  - integrations/specsmd/src/hook/session-questions.test.ts
  - integrations/specsmd/src/hook/pre-tool-use.ts
  - .claude/settings.json
  - integrations/specsmd/test/e2e/settings.test.ts
models:
  complexity:
    level: high
    source: rubric
    score: 11
    risk: []
    rationale: score 11 (3+2+3+3) -> high
    override_reason: null
  pin: null
verification:
  loop:
    max_rounds: 4
    max_extra_rounds: 1
  stub_files:
    - integrations/specsmd/src/run/questions/**
    - integrations/specsmd/src/hook/ask-user-question.ts
    - integrations/specsmd/src/schema/event-log.schema.json
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/human-interface-questions-44ef99e2
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-human-interface-questions-44ef99e2
  base_commit: 0e657d0ef2abbd2588d1533dd3e3da086c3f3c39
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
