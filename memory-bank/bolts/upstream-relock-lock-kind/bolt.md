---
id: upstream-relock-lock-kind
unit: upstream-relock
intent: gate-upstream-relock
type: tdd-verified-construction-bolt
status: planned
stories:
  - upstream-lock-epoch
created: 2026-10-11T19:43:09Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts: []
enables_bolts: [upstream-relock-docs]
requires_units: []
blocks: true
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 2
work_branch: fix/gate-upstream-relock--construction--upstream-relock-lock-kind--gate-upstream-relock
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
