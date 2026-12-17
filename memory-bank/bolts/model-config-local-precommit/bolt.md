---
id: model-config-local-precommit
unit: model-config
intent: model-selection
type: tdd-verified-construction-bolt
status: complete
stories:
  - local-settings-pre-commit
created: 2026-10-14T15:48:16.000Z
started: 2026-10-14T15:59:31.000Z
completed: "2026-10-14T16:24:05Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-14T16:00:30.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-14T16:05:44.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-14T16:18:01.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-14T16:23:58.000Z
    artifact: review-findings.md
  - name: report
    completed: "2026-10-14T16:24:05Z"
    artifact: vc-04-verification-report.md
requires_bolts:
  - model-config-schema
enables_bolts: []
requires_units: []
blocks: false
complexity:
  avg_complexity: 1
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 2
verification:
  stub_files:
    - integrations/specsmd/src/hook/git-hook.ts
work_branch: feature/model-selection--construction--model-config-local-precommit--model-selection
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

## Bolt: model-config-local-precommit

### Objective

The repository pre-commit hook refuses a commit that stages `memory-bank/model-selection.local.yaml`, closing the
staging routes the shell-command guard does not cover.

### Stories Included

- [ ] **local-settings-pre-commit** - Priority: Must

### Carried Findings

Deferred by bolt `model-config-schema` at CP-C round 2: f-3cb2a09037e3, f-ad1dd5d60a8e, f-dd00e061f1bb (medium) and
f-0778f80f1430, f-13e5fab74b0b, f-156679aa5d20, f-2919eecf0eae, f-2c2b0079345f, f-2d336731466d, f-6e315760392c,
f-728c214b778e, f-744ce9d39d3b, f-89c4cb05a11b, f-c4579f885c21, f-cf51e1086421, f-e07d6e26af79 (low).

### Owned Paths

- `integrations/specsmd/src/hook/git-hook.ts` (pre-commit rule only)

### Construction Notes

- Declare `verification.stub_files` in this file before `aidlc-gate init`; the list is snapshotted at init.
- Test ids in `vc-02-test-plan.md` are repository-relative and join titles with ` > `.
