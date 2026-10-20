---
id: methodology-docs-rules-44ef99e2
unit: methodology-docs
intent: parallelisation-44ef99e2
type: simple-construction-bolt
status: complete
stories:
  - inception-operations-git-skills
  - project-rules-update
created: 2026-10-20T17:15:00.000Z
started: 2026-10-20T14:10:35.000Z
completed: "2026-10-20T14:24:37Z"
current_stage: null
stages_completed: []
requires_bolts:
  - git-model-integration-44ef99e2
enables_bolts:
  - methodology-docs-skills-44ef99e2
requires_units: []
blocks: false
complexity:
  avg_complexity: 1
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 1
owned_paths:
  - .specsmd/aidlc/skills/inception/**
  - .specsmd/aidlc/skills/operations/**
  - .specsmd/aidlc/skills/master/**
  - .specsmd/aidlc/templates/inception/**
  - .specsmd/aidlc/templates/construction/bolt-template.md
  - CLAUDE.md
  - memory-bank/git.yaml
  - third_party/specsmd/UPSTREAM.yaml
  - third_party/specsmd/patches/topic-branch-git-model.patch
  - integrations/specsmd/test/vendored-git-wiring-*.test.ts
  - integrations/specsmd/test/vendored-ids-docs.test.ts
  - integrations/specsmd/src/git/config/project-config.test.ts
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
  branch: bolt/methodology-docs-rules-44ef99e2
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-methodology-docs-rules-44ef99e2
  base_commit: b4c7b74895395d416be52fcaa55f5a8c7e27b37b
---

# Bolt: methodology-docs-rules-44ef99e2

## Objective

Inception, operations and master skills on the topic branch (`intent start`, no stage branches, conversion instead of migrate), CLAUDE.md sections 3-4 and `memory-bank/git.yaml` (`target_branch`, `bolt_branches`) matching the integrated aidlc-git.

## Stories Included

- [ ] **inception-operations-git-skills**
- [ ] **project-rules-update**

## Dependencies

### Requires

- git-model-integration-44ef99e2 (integrated)

### Enables

- methodology-docs-skills-44ef99e2

## Notes

- Split out of the original methodology-docs bolts on 2026-10-20 to raise parallelism; it covers only the git-model
  parts, which are already implemented. Files owned by running bolts (bolt-start.md and the tdd bolt type, owned by
  bolt-execution-runner-44ef99e2) are not touched here.
