---
id: bash-guard-hardening-arith-substitution-ba4ddd98
unit: bash-guard-hardening
intent: git-workflow-followups-ba4ddd98
type: tdd-verified-construction-bolt
status: complete
stories:
  - arith-substitution-scan
created: 2026-10-12T12:00:00.000Z
started: 2026-10-12T12:05:00.000Z
completed: "2026-10-11T23:55:12Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-12T12:25:00.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-12T12:50:00.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-12T13:20:00.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-11T23:50:00Z
    artifact: review-findings.md
  - name: report
    completed: 2026-10-11T23:55:12Z
    artifact: vc-04-verification-report.md
requires_bolts:
  - bash-guard-hardening-ambiguous-parens-ba4ddd98
enables_bolts: []
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 1
  testing_scope: 2
executor: sonnet
owned_paths:
  - integrations/specsmd/src/hook/shell.ts
  - integrations/specsmd/src/hook/shell*.test.ts
  - integrations/specsmd/src/hook/git-rules.ts
  - integrations/specsmd/src/hook/git-rules*.test.ts
  - integrations/specsmd/src/hook/bash-rules.ts
  - integrations/specsmd/src/hook/bash-rules*.test.ts
  - integrations/specsmd/src/hook/guard-*.test.ts
git:
  provider: orca
  branch: fix/git-workflow-followups--construction--bash-guard-hardening-arith-substitution--git-workflow-followups-ba4ddd98
  worktree: /home/morozfir/orca/workspaces/Clodus/fix-git-workflow-followups-construction-bash-guard-hardening-arith-substitution-git-workflow-followups-ba4ddd98
  base_commit: 135c83985587bca2a89dd65dc7e782841c0e08df
  integrated_commit: 86186fbc10c69e601650ca1d45f3c1009618516b
---

# Bolt: bash-guard-hardening-arith-substitution-ba4ddd98

## Overview

Bash-exact scanning of arithmetic text in the Bash guard shell parser: no quote-parity toggling, every `$(` and
backtick inside `((`/`$((` is a substitution, adjacent-close rule for `))`; read-only allowlist sees commands in
adjacent-paren subshells. Closes the findings deferred at the round 4 budget escalation of bolt bash-guard-hardening-ambiguous-parens-ba4ddd98.

## Stories Included

- **arith-substitution-scan**: arithmetic text is scanned the way bash reads it, quote characters cannot hide git commands
