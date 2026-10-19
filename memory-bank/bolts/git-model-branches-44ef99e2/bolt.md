---
id: git-model-branches-44ef99e2
unit: git-model
intent: parallelisation-44ef99e2
type: tdd-verified-construction-bolt
status: complete
stories:
  - intent-start-on-current-branch
  - configurable-target-branch
  - remove-stage-branches
  - short-bolt-branches
  - session-bolt-on-topic
created: 2026-10-19T18:30:00.000Z
started: 2026-10-19T18:32:40.000Z
completed: "2026-10-19T22:19:09Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-19T18:36:37.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-19T19:14:58.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-19T20:44:51.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-19T22:15:20.000Z
    artifact: review-findings.md
requires_bolts: []
enables_bolts:
  - git-model-integration-44ef99e2
  - bolt-execution-runner-44ef99e2
requires_units: []
blocks: false
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2
owned_paths:
  - integrations/specsmd/src/git/commands/start.ts
  - integrations/specsmd/src/git/commands/start-context.ts
  - integrations/specsmd/src/git/commands/start*.test.ts
  - integrations/specsmd/src/git/commands/commit*.ts
  - integrations/specsmd/src/git/commands/config-init*.ts
  - integrations/specsmd/src/git/config/**
  - integrations/specsmd/src/git/rules/**
  - integrations/specsmd/src/git/state/**
  - integrations/specsmd/src/git/worktree/**
  - integrations/specsmd/src/git/cli.ts
  - integrations/specsmd/src/git/cli*.test.ts
  - integrations/specsmd/src/hook/git-rules.ts
  - integrations/specsmd/src/hook/git-rules*.test.ts
  - memory-bank/git.yaml
  - integrations/specsmd/testdata/git-model-branches-44ef99e2/**
  - integrations/specsmd/src/shared/cli.ts
  - integrations/specsmd/src/shared/cli*.test.ts
  - integrations/specsmd/src/git/commands/integrate.ts
  - integrations/specsmd/src/git/commands/integrate-resolve.ts
  - integrations/specsmd/src/git/commands/topic-file.ts
  - integrations/specsmd/src/git/commands/flow.ts
  - integrations/specsmd/src/git/commands/publish.ts
  - integrations/specsmd/src/git/commands/status.ts
  - integrations/specsmd/src/git/finish/checks.ts
  - integrations/specsmd/src/git/ids/check.ts
  - integrations/specsmd/src/schema/git-config.schema.json
  - integrations/specsmd/src/git/**/*.test.ts
  - integrations/specsmd/src/git/test-helpers.ts
  - integrations/specsmd/src/hook/git-*.test.ts
  - integrations/specsmd/test/vendored-git-wiring-inception.test.ts
models:
  complexity:
    level: high
    source: rubric
    score: 9
    risk:
      - public-interface
    rationale: score 9 (3+2+2+2), risk public-interface -> medium+1
    override_reason: null
  pin: null
git:
  provider: orca
  branch: feature/parallelisation--construction--git-model-branches--parallelisation-44ef99e2
  worktree: /home/morozfir/orca/workspaces/Clodus/feature-parallelisation-construction-git-model-branches-parallelisation-44ef99e2
  base_commit: 45337f11eda9ad6883c08e1daa1cbf100577d792
  integrated_commit: b339174a2f19c5ce5aaf7753c2eb4c9bc1096987
---

# Bolt: git-model-branches-44ef99e2

## Objective

`intent start` on the developer's branch, configurable target, no stage branches, `bolt/<bolt-id>` branches only for isolated bolts, session bolts on the topic branch with a working gate.

## Stories Included

- [ ] **intent-start-on-current-branch**
- [ ] **configurable-target-branch**
- [ ] **remove-stage-branches**
- [ ] **short-bolt-branches**
- [ ] **session-bolt-on-topic**

## Expected Outputs

- `aidlc-git intent start`, `bolt start --isolated`
- `git.yaml`: `target_branch`, `bolt_branches`
- branch rules and hook classifier for `bolt/<id>`

## Dependencies

### Requires

- None

### Enables

- bolt-execution-runner-44ef99e2
- git-model-integration-44ef99e2
