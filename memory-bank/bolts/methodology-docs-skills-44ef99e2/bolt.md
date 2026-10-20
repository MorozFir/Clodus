---
id: methodology-docs-skills-44ef99e2
unit: methodology-docs
intent: parallelisation-44ef99e2
type: simple-construction-bolt
status: planned
stories:
  - coordinator-loop-skill
  - inception-operations-git-skills
  - project-rules-update
  - fix-round-severity-policy
  - tool-level-enforcement
created: 2026-10-19T18:30:00Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts:
  - bolt-execution-scheduler-44ef99e2
  - human-interface-questions-44ef99e2
  - human-interface-autonomy-44ef99e2
  - git-model-migration-44ef99e2
enables_bolts:
  - methodology-docs-guide-44ef99e2
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 2
owned_paths:
  - .specsmd/aidlc/**
  - .claude/agents/**
  - CLAUDE.md
  - memory-bank/git.yaml
  - memory-bank/intents/*/requirements.md
  - memory-bank/bolts/*/bolt.md
  - memory-bank/standards/coding-standards.md
models:
  complexity:
    level: medium
    source: rubric
    score: 7
    risk: []
    rationale: score 7 (2+1+2+2) -> medium
    override_reason: null
  pin: null
---

# Bolt: methodology-docs-skills-44ef99e2

## Objective

Skills, agents and bolt types drive the coordinator loop, question routing and autonomy; inception and operations work on the topic branch; CLAUDE.md sections 3-4 and `git.yaml` on the new model; `aidlc-git migrate` run on the repository.

## Stories Included

- [ ] **coordinator-loop-skill**
- [ ] **inception-operations-git-skills**
- [ ] **project-rules-update**
- [ ] **fix-round-severity-policy**
- [ ] **tool-level-enforcement**

## Expected Outputs

- updated construction, inception, operations and master skills
- CLAUDE.md sections 3-4
- migrated `git:` blocks

## Dependencies

### Requires

- bolt-execution-scheduler-44ef99e2
- human-interface-questions-44ef99e2
- human-interface-autonomy-44ef99e2
- git-model-migration-44ef99e2

### Enables

- methodology-docs-guide-44ef99e2
