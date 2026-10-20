---
id: upstream-relock-lock-kind
unit: upstream-relock
intent: gate-upstream-relock
type: tdd-verified-construction-bolt
status: complete
stories:
  - upstream-lock-epoch
created: 2026-10-11T19:43:09.000Z
started: 2026-10-11T19:46:15.000Z
completed: "2026-10-11T23:52:18Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-11T19:55:00.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-11T20:05:00.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-11T21:22:00.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-11T23:55:00.000Z
    artifact: review-findings.md
  - name: report
    completed: 2026-10-11T23:52:18.000Z
    artifact: vc-04-verification-report.md
requires_bolts: []
enables_bolts:
  - upstream-relock-docs
requires_units: []
blocks: true
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 2
work_branch: fix/gate-upstream-relock--construction--upstream-relock-lock-kind--gate-upstream-relock
verification:
  profile: ts
  stub_files:
    - integrations/specsmd/src/gate/tests/lock.ts
    - integrations/specsmd/src/gate/tests/types.ts
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

## Bolt: upstream-relock-lock-kind

### Objective

`aidlc-gate lock --upstream` epoch, acceptance rules, guard rule and schema (FR-1..FR-3).

### Stories Included

- [ ] **upstream-lock-epoch** - Priority: Must

### Owned Paths

- `integrations/specsmd/src/gate/tests/lock.ts`
- `integrations/specsmd/src/gate/tests/types.ts`
- `integrations/specsmd/src/gate/loop/commands-gates.ts`
- `integrations/specsmd/src/gate/loop/gate-cli.ts`
- `integrations/specsmd/src/hook/bash-rules.ts`
- `integrations/specsmd/src/schema/test-lock.schema.json`

### Construction Notes

- Declare `verification.stub_files` in this file before `aidlc-gate init`; the list is snapshotted at init.
- Test ids in `vc-02-test-plan.md` are repository-relative and join titles with ` > `; property tests start with a
  plain example so that the sentinel is not wrapped by fast-check.
