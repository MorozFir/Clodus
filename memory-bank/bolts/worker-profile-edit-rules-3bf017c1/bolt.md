---
id: worker-profile-edit-rules-3bf017c1
unit: worker-profile
intent: autonomous-publish-3bf017c1
type: simple-construction-bolt
status: complete
stories:
  - edit-only-path-rules
created: 2026-12-15T17:12:53.000Z
started: 2026-12-15T17:17:32.000Z
completed: "2026-12-15T17:50:05Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-12-15T17:19:00.000Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-12-15T17:35:27.000Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-12-15T17:49:54.000Z
    artifact: test-walkthrough.md
requires_bolts: []
enables_bolts: []
owned_paths:
  - integrations/specsmd/src/run/profile.ts
  - integrations/specsmd/src/run/profile.test.ts
requires_units: []
blocks: false
complexity:
  avg_complexity: 1
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 1
models:
  complexity:
    level: low
    source: rubric
    score: 4
    risk: []
    rationale: score 4 (1+1+1+1) -> low
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/worker-profile-edit-rules-3bf017c1
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-worker-profile-edit-rules-3bf017c1
  base_commit: 0dbd7a95ac0517f683f4ba3c86c6297ef8274f15
---

# Bolt: worker-profile-edit-rules-3bf017c1

## Objective

Emit only `Edit(...)` path rules in the worker permission profile (`WRITE_TOOLS` of `src/run/profile.ts`).

## Stories Included

- [ ] **edit-only-path-rules**

## Expected Outputs

- `WRITE_TOOLS` reduced to `Edit`; profile tests assert no `Write(` rule and unchanged `Edit(` coverage.
- Targeted tests: `profile.test.ts` and the hook worker-profile tests.

## Dependencies

- Requires bolts: none
- Enables bolts: none
