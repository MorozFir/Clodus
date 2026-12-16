---
id: verifier-selection-gate-3bf017c1
unit: verifier-selection
intent: autonomous-publish-3bf017c1
type: simple-construction-bolt
status: complete
stories:
  - init-refuses-unselected-roles
  - selection-recorded-in-state
created: 2026-12-16T09:00:00.000Z
started: 2026-12-16T09:42:42.000Z
completed: "2026-12-16T09:58:34Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-12-16T09:45:00.000Z
    artifact: implementation-plan.md
  - name: implement
    completed: 2026-12-16T09:57:00.000Z
    artifact: implementation-walkthrough.md
  - name: test
    completed: 2026-12-16T09:58:00.000Z
    artifact: test-walkthrough.md
requires_bolts:
  - publish-merge-command-3bf017c1
enables_bolts: []
owned_paths:
  - integrations/specsmd/src/**
  - integrations/specsmd/test/**
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 2
models:
  complexity:
    level: high
    source: rubric
    score: 7
    risk:
      - security
    rationale: score 7 (2+1+2+2), risk security -> medium+1
    override_reason: null
  pin: null
git:
  schema: aidlc-git-state/v2
  provider: orca
  branch: bolt/verifier-selection-gate-3bf017c1
  worktree: /home/morozfir/orca/workspaces/Clodus/bolt-verifier-selection-gate-3bf017c1
  base_commit: 892ab786521aad2c1909594c1e1b7d6007d93491
---

# Bolt: verifier-selection-gate-3bf017c1

## Objective

`aidlc-gate init` refuses a tdd-verified bolt without a verifier selection made and named by the developer
(`verification.roles`, `verification.roles_selected_by` in `bolt.md`); no fallback to `default_roles`; the selector is
recorded in `verification/state.json` and printed by `aidlc-gate status`.

## Stories Included

- [ ] **init-refuses-unselected-roles**
- [ ] **selection-recorded-in-state**

## Expected Outputs

- `selectRoles` / `resolveEffectiveConfig` without the `default_roles` fallback; `roles_selected_by` validation with
  reserved values; loop-state schema and `status` output extended; `aidlc-run start` accepts the key.
- Test fixtures that run `aidlc-gate init` carry explicit roles and selector.
- Targeted tests of `src/gate/**` and the changed fixtures; full suite at the intent boundary.

## Dependencies

- Requires bolts: publish-merge-command-3bf017c1 (owned paths overlap on `integrations/specsmd/src/git/**` test fixtures)
- Enables bolts: none
