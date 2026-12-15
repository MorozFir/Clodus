---
id: harness-followups-boundary-fixes-6d7e2dab
unit: harness-followups
intent: harness-guards-6d7e2dab
type: tdd-verified-construction-bolt
status: complete
stories:
  - literal-path-and-reconciliation-boundaries
created: 2026-11-07T16:48:10.000Z
started: 2026-11-07T17:04:38.000Z
completed: "2026-11-07T18:03:00Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-11-07T17:04:38.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-11-07T17:24:02.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-11-07T17:59:34.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-11-07T17:59:34.000Z
    artifact: review-findings.md
  - name: report
    completed: 2026-11-07T18:02:34Z
    artifact: vc-04-verification-report.md
requires_bolts:
  - harness-followups-hardening-6d7e2dab
enables_bolts:
  - harness-followups-coverage-test-extension-6d7e2dab
  - approval-binding-digest-6d7e2dab
  - commit-scans-content-6d7e2dab
  - commit-scans-secrets-6d7e2dab
  - cost-visibility-reporting-6d7e2dab
  - guards-docs-sync-6d7e2dab
  - supply-chain-audit-6d7e2dab
  - supply-chain-notices-6d7e2dab
  - tool-guards-config-protection-6d7e2dab
  - tool-guards-mcp-grant-6d7e2dab
  - tool-guards-mcp-policy-6d7e2dab
owned_paths:
  - integrations/specsmd/src/git/suite/content-boundary*.ts
  - integrations/specsmd/src/git/worktree/git-run*.ts
  - integrations/specsmd/src/git/commands/finish*.test.ts
  - integrations/specsmd/src/git/commands/integrate*.test.ts
  - integrations/specsmd/src/run/launch*.ts
  - integrations/specsmd/src/run/start.ts
requires_units: []
blocks: true
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 2
verification:
  stub_files: []
models:
  complexity:
    level: medium
    source: rubric
    score: 6
    risk:
      - security
    rationale: score 6 (2+1+1+2), risk security -> low+1
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/harness-followups-boundary-fixes-6d7e2dab
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-harness-followups-boundary-fixes-6d7e2dab
  base_commit: 87a1be07ee880ed633114c4bf7c77b3c5f5698bc
---

# Bolt: harness-followups-boundary-fixes-6d7e2dab

## Objective

Fix the three confirmed medium findings of harness-followups-hardening-6d7e2dab before dependent delivery or use of the vulnerable prepared-launch path. Developer approved all three deferrals and current CP-C on 2026-11-07T16:48:10Z (reply: yes).

## Findings

- f-9d4f79c6bcb2: preserve raw NUL-delimited literal Git paths.
- f-a56b2662215e: prevent outside-file disclosure from reconciliation symlinks and untrusted records.
- f-4da85bd9af98: generate bounded evidence-identity and tracked/trust/index-state property tests.

## Boundaries

No production policy expansion, new dependency, skip, threshold change, severity rewrite or repeat review of the prerequisite. Use the supported one-step Codex client for this worker; do not exercise a real vulnerable prepared launch before the security repair. Hermetic sentinel fixtures are permitted.
