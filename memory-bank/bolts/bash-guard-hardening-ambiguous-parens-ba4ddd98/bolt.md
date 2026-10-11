---
id: bash-guard-hardening-ambiguous-parens-ba4ddd98
unit: bash-guard-hardening
intent: git-workflow-followups-ba4ddd98
type: tdd-verified-construction-bolt
status: complete
stories:
  - ambiguous-paren-fail-closed
created: 2026-10-12T10:00:00.000Z
started: 2026-10-11T19:33:13.000Z
completed: "2026-10-11T21:44:51Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-11T19:33:13.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-11T19:36:13.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-11T19:48:43.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-11T21:44:43.000Z
    artifact: review-findings.md
  - name: report
    completed: 2026-10-11T21:44:43.000Z
    artifact: vc-04-verification-report.md
requires_bolts:
  - bash-guard-hardening-parsing-ba4ddd98
enables_bolts: []
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 2
executor: sonnet
owned_paths:
  - integrations/specsmd/src/hook/shell.ts
  - integrations/specsmd/src/hook/shell*.test.ts
  - integrations/specsmd/src/hook/git-rules.ts
  - integrations/specsmd/src/hook/git-rules*.test.ts
  - integrations/specsmd/src/hook/guard-*.test.ts
git:
  provider: orca
  branch: fix/git-workflow-followups--construction--bash-guard-hardening-ambiguous-parens--git-workflow-followups-ba4ddd98
  worktree: /home/morozfir/orca/workspaces/Clodus/fix-git-workflow-followups-construction-bash-guard-hardening-ambiguous-parens-git-workflow-followups-ba4ddd98
  base_commit: ba2e22a6398ef931d3156c0c1a885dec8a619e3e
  integrated_commit: 5ebbb2247bbdd70d3da701a97cbf1ce5843aa8c1
---

# Bolt: bash-guard-hardening-ambiguous-parens-ba4ddd98

## Overview

Fail-closed handling of ambiguous `((` constructs in the Bash guard shell parser; closes the regression and the parser
gaps deferred at the round 4 budget escalation of bolt bash-guard-hardening-parsing-ba4ddd98.

## Stories Included

- **ambiguous-paren-fail-closed**: git commands hidden in ambiguous `((`, `${ }` or arithmetic constructs are denied
