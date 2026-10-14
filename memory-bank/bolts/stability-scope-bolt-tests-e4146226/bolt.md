---
id: stability-scope-bolt-tests-e4146226
unit: stability-scope
intent: gate-stability-scope-e4146226
type: tdd-verified-construction-bolt
status: planned
stories:
  - stability-bolt-tests
created: 2026-10-14T13:48:21Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts: []
enables_bolts: [stability-scope-docs-e4146226]
requires_units: []
blocks: true
complexity:
  avg_complexity: 1
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 2
work_branch: fix/gate-stability-scope--construction--stability-scope-bolt-tests--gate-stability-scope-e4146226
---

## Bolt: stability-scope-bolt-tests-e4146226

### Objective

Stability reruns limited to the planned and finding-linked tests of the bolt (FR-1).

### Stories Included

- [ ] **stability-bolt-tests** - Priority: Must

### Owned Paths

- `integrations/specsmd/src/gate/tests/green.ts`

### Construction Notes

- Declare `verification.stub_files` in this file before `aidlc-gate init`; the list is snapshotted at init.
- Test ids in `vc-02-test-plan.md` are repository-relative and join titles with ` > `.
