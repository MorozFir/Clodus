---
id: git-model-migration-44ef99e2
unit: git-model
intent: parallelisation-44ef99e2
type: tdd-verified-construction-bolt
status: complete
stories:
  - git-block-migration
  - legacy-path-removal
created: 2026-10-19T18:30:00.000Z
started: 2026-10-20T12:26:29.000Z
completed: "2026-10-20T23:23:43Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-20T13:55:26.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-20T14:23:05.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-20T23:01:52.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-20T23:18:09.000Z
    artifact: review-findings.md
  - name: report
    completed: 2026-10-20T23:23:05.000Z
    artifact: vc-04-verification-report.md
requires_bolts:
  - git-model-integration-44ef99e2
enables_bolts:
  - methodology-docs-skills-44ef99e2
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2
owned_paths:
  - integrations/specsmd/src/git/migrate/**
  - integrations/specsmd/src/git/commands/migrate*.ts
  - integrations/specsmd/src/git/cli.ts
  - integrations/specsmd/src/git/commands/**
  - integrations/specsmd/src/git/state/**
  - integrations/specsmd/src/git/finish/**
  - integrations/specsmd/testdata/git-model-migration-44ef99e2/**
  - integrations/specsmd/src/git/ids/check.ts
  - integrations/specsmd/src/hook/git-rules.ts
  - integrations/specsmd/src/git/**/*.test.ts
  - integrations/specsmd/src/git/test-helpers.ts
  - integrations/specsmd/src/hook/git-*.test.ts
  - integrations/specsmd/test/**
  - integrations/specsmd/src/git/ids/ids.ts
models:
  complexity:
    level: high
    source: rubric
    score: 8
    risk:
      - data-migration
    rationale: score 8 (2+2+2+2), risk data-migration -> medium+1
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/git-model-migration-44ef99e2
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-git-model-migration-44ef99e2
  base_commit: a07659498be51008bc1e79cd0cc7fd7730b31d4f
---

# Bolt: git-model-migration-44ef99e2

## Objective

`aidlc-git migrate [--dry-run]` for `git:` blocks of intents and bolts and legacy intents, integration of historical bolts from their merges, removal of the legacy path. The migration is run on the repository by `methodology-docs-skills`.

## Stories Included

- [ ] **git-block-migration**
- [ ] **legacy-path-removal**

## Expected Outputs

- `aidlc-git migrate`
- legacy code path removed

## Dependencies

### Requires

- git-model-integration-44ef99e2

### Enables

- methodology-docs-skills-44ef99e2

### Model Usage

<!-- aidlc-models:summary:start -->
| Stage | Executor | Tier | Model | Effort | Runs | Tokens | Cost |
| --- | --- | --- | --- | --- | --- | --- | --- |
| construction.tdd.plan | session | deep | opus | high | 2 | unknown | unknown |
| construction.tdd.report | session | fast | opus | low | 1 | unknown | unknown |
| verify.edge-case-auditor | subagent | deep | claude-opus-5-5 | high | 1 | 6650836 | 4.7441 |
| verify.finding-refuter | subagent | deep | claude-opus-5-5 | high | 7 | 3673483 | 3.6106 |
| verify.functional-verifier | subagent | deep | claude-opus-5-5 | high | 1 | 8329394 | 5.4725 |
| verify.implementer | subagent | deep | claude-opus-5-5 | high | 2 | 16611798 | 10.1748 |
| verify.security-verifier | subagent | deep | claude-opus-5-5 | high | 1 | 1839433 | 1.6435 |
| verify.test-author | subagent | deep | claude-opus-5-5 | high | 7 | 66912975 | 35.1819 |
<!-- aidlc-models:summary:end -->
