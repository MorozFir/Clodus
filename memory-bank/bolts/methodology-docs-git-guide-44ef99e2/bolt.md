---
id: methodology-docs-git-guide-44ef99e2
unit: methodology-docs
intent: parallelisation-44ef99e2
type: simple-construction-bolt
status: complete
stories:
  - git-model-guide
created: 2026-10-20T17:15:00.000Z
started: "2026-10-20T14:20:00Z"
completed: "2026-10-20T14:23:49Z"
current_stage: null
stages_completed: []
requires_bolts:
  - git-model-integration-44ef99e2
enables_bolts:
  - methodology-docs-guide-44ef99e2
requires_units: []
blocks: false
complexity:
  avg_complexity: 1
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 1
owned_paths:
  - docs/en/git/**
  - docs/ru/git/**
  - docs/en/methodology/**
  - docs/ru/methodology/**
  - docs/en/aidlc/methodology.md
  - docs/ru/aidlc/methodology.md
  - docs/en/verification/loop.md
  - docs/ru/verification/loop.md
  - README.md
  - README.ru.md
models:
  complexity:
    level: low
    source: rubric
    score: 5
    risk: []
    rationale: score 5 (1+1+2+1) -> low
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/methodology-docs-git-guide-44ef99e2
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-methodology-docs-git-guide-44ef99e2
  base_commit: b4c7b74895395d416be52fcaa55f5a8c7e27b37b
---

# Bolt: methodology-docs-git-guide-44ef99e2

## Objective

Bilingual git model guide: topic branch of the coordinator terminal, target branch, bolt/<id> branches, single merge integration, sync policy, conversion of old git blocks.

## Stories Included

- [ ] **git-model-guide**

## Dependencies

### Requires

- git-model-integration-44ef99e2 (integrated)

### Enables

- methodology-docs-guide-44ef99e2

## Notes

- Split out of the original methodology-docs bolts on 2026-10-20 to raise parallelism; it covers only the git-model
  parts, which are already implemented. Files owned by running bolts (bolt-start.md and the tdd bolt type, owned by
  bolt-execution-runner-44ef99e2) are not touched here.
