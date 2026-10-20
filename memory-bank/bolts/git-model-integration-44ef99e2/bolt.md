---
id: git-model-integration-44ef99e2
unit: git-model
intent: parallelisation-44ef99e2
type: tdd-verified-construction-bolt
status: complete
stories:
  - single-merge-integration
  - integration-state-from-git
  - upstream-sync-policy
  - integration-conflict-on-topic
created: 2026-10-19T18:30:00.000Z
started: 2026-10-19T22:22:13.000Z
completed: "2026-10-20T12:21:00Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-19T22:26:32.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-20T00:48:30.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-20T10:16:20.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-20T12:20:09.000Z
    artifact: review-findings.md
requires_bolts:
  - git-model-branches-44ef99e2
enables_bolts:
  - git-model-migration-44ef99e2
requires_units: []
blocks: false
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2
owned_paths:
  - integrations/specsmd/src/git/commands/integrate*.ts
  - integrations/specsmd/src/git/commands/status*.ts
  - integrations/specsmd/src/git/commands/finish*.ts
  - integrations/specsmd/src/git/commands/sync*.ts
  - integrations/specsmd/src/git/commands/pr*.ts
  - integrations/specsmd/src/git/finish/**
  - integrations/specsmd/src/git/commands/start.ts
  - integrations/specsmd/src/git/cli.ts
  - integrations/specsmd/src/git/state/**
  - integrations/specsmd/testdata/git-model-integration-44ef99e2/**
  - integrations/specsmd/src/git/rules/branch-names.ts
  - integrations/specsmd/src/git/ids/check.ts
  - integrations/specsmd/src/git/messages/templates.ts
  - integrations/specsmd/src/hook/git-rules.ts
  - integrations/specsmd/src/git/commands/commit-files.ts
  - integrations/specsmd/src/git/commands/topic-file.ts
  - integrations/specsmd/src/git/**/*.test.ts
  - integrations/specsmd/src/git/test-helpers.ts
  - integrations/specsmd/src/hook/git-*.test.ts
  - integrations/specsmd/test/**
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
verification:
  stub_files:
    - integrations/specsmd/src/git/state/integration.ts
    - integrations/specsmd/src/git/state/verify-loop.ts
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/git-model-integration-44ef99e2
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-git-model-integration-44ef99e2
  base_commit: 86e190751b6c0f648c440e350f9501b820452fcb
  integrated_commit: 0976292bf11ee784cec98ae6dd46e623dd7cb297
---

# Bolt: git-model-integration-44ef99e2

## Objective

One `--no-ff` merge commit with `Bolt:` trailer per integration, no record commit, integration state from git, no branch-name parsing, `sync` policy, conflicts resolved on the topic branch.

## Stories Included

- [ ] **single-merge-integration**
- [ ] **integration-state-from-git**
- [ ] **upstream-sync-policy**
- [ ] **integration-conflict-on-topic**

## Expected Outputs

- `aidlc-git integrate` without record commit
- `aidlc-git sync`
- status, dependency check and finish from git

## Dependencies

### Requires

- git-model-branches-44ef99e2

### Enables

- git-model-migration-44ef99e2
