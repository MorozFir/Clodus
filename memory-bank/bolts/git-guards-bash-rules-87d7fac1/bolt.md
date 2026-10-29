---
id: git-guards-bash-rules-87d7fac1
unit: git-guards
intent: git-workflow-87d7fac1
type: tdd-verified-construction-bolt
status: complete
stories:
  - protected-branch-guard
  - branch-name-and-force-push-guard
  - commit-message-guard
  - human-only-publish-guard
  - commit-message-cleanup-modes
created: 2026-10-09T11:50:00.000Z
started: 2026-10-10T14:38:00.000Z
completed: "2026-10-10T19:07:05Z"
current_stage: null
work_branch: feature/git-workflow--construction--git-guards-bash-rules--git-workflow-87d7fac1
stages_completed:
  - name: plan
    completed: 2026-10-10T15:50:00.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-10T16:10:00.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-10T17:10:00.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-10T19:05:00Z
    artifact: review-findings.md
  - name: report
    completed: 2026-10-10T19:25:00Z
    artifact: vc-04-verification-report.md
requires_bolts:
  - git-cli-foundation-87d7fac1
enables_bolts:
  - git-guards-repo-hooks-87d7fac1
requires_units: []
blocks: true
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2
executor: opus
owned_paths:
  - integrations/specsmd/src/hook/git-rules.ts
  - integrations/specsmd/src/hook/git-rules.test.ts
  - integrations/specsmd/src/hook/bash-rules.ts
  - integrations/specsmd/src/hook/bash-rules.test.ts
  - integrations/specsmd/src/git/rules/commit-message.ts
  - integrations/specsmd/src/hook/pre-tool-use.ts
  - integrations/specsmd/src/hook/pre-tool-use.test.ts
  - integrations/specsmd/src/git/rules/commit-message-cleanup.test.ts
  - integrations/specsmd/src/git/rules/commit-message-findings.test.ts
verification:
  stub_files:
    - integrations/specsmd/src/hook/git-rules.ts
    - integrations/specsmd/src/git/rules/commit-message.ts
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

# Bolt: git-guards-bash-rules-87d7fac1

## Overview

Git rules of the `aidlc-hook pre-tool-use` Bash guard: protected branches, branch names, force push, commit messages, human-only publish.

## Objective

Deliver the stories below as specified in `memory-bank/intents/git-workflow-87d7fac1/requirements.md`; touch only the owned paths
listed in the frontmatter. Executor profile: `opus`. The `git:` block is written by `aidlc-git bolt start` once
that command exists; until then the work branch follows `CLAUDE.md` section 3 and FR-4.

## Stories Included

- **protected-branch-guard**: the Bash guard to block writes to `main` and `dev` (Must, FR-16)
- **branch-name-and-force-push-guard**: the Bash guard to block non-conforming branch names and force pushes (Must, FR-16)
- **commit-message-guard**: the Bash guard to check inline commit messages (Must, FR-16)
- **human-only-publish-guard**: `aidlc-git publish`, raw `git push` and `gh pr create` to be human-only (Must, FR-16)

- **commit-message-cleanup-modes**: commit messages validated after the cleanup git applies in the calling context (Must, FR-15, FR-16, FR-17, FR-21)

## Expected Outputs

- `integrations/specsmd/src/hook/git-rules.ts`
- `integrations/specsmd/src/hook/git-rules.test.ts`
- `integrations/specsmd/src/hook/bash-rules.ts`
- `integrations/specsmd/src/hook/bash-rules.test.ts`

## Dependencies

### Bolt Dependencies (within intent)

- **git-cli-foundation-87d7fac1** (Required): Planned

### Unit Dependencies (cross-unit)

- None

### Enables

- git-guards-repo-hooks-87d7fac1
