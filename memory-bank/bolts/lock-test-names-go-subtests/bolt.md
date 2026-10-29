---
id: lock-test-names-go-subtests
unit: lock-test-names
intent: gate-test-scan-each
type: tdd-verified-construction-bolt
status: complete
stories:
  - go-dynamic-subtest-names
created: 2026-10-09T20:09:24.000Z
started: 2026-10-11T12:59:48.000Z
completed: "2026-10-11T14:38:04Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-11T13:01:34.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-11T13:06:12.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-11T13:37:46.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-11T14:37:46.000Z
    artifact: review-findings.md
  - name: report
    completed: 2026-10-11T14:37:46.000Z
    artifact: vc-04-verification-report.md
requires_bolts:
  - lock-test-names-runner-list
enables_bolts:
  - lock-test-names-docs
requires_units: []
blocks: true
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 1
  testing_scope: 2
work_branch: fix/gate-test-scan-each--construction--lock-test-names-go-subtests--gate-test-scan-each
verification:
  profile: ts
  stub_files:
    - integrations/specsmd/src/gate/tests/go-subtests.ts
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

## Bolt: lock-test-names-go-subtests

### Objective

Runner names of table-driven Go subtests in the lock (FR-2).

### Stories Included

- [ ] **go-dynamic-subtest-names** - Priority: Must

### Owned Paths

- `integrations/specsmd/src/gate/tests/go-subtests.ts` (new)
- `integrations/specsmd/src/gate/tests/lock.ts` (go branch only)
- `integrations/specsmd/testdata/go-subtests/**`

### Dependencies

- Requires: lock-test-names-runner-list
- Enables: lock-test-names-docs
- Intent constraint: the topic branch is rebased onto or merged after `fix/gate-checkpoint-reject` before construction
  (configurable command timeout, root `vitest.config.ts`).

### Construction Notes

- Declare `verification.stub_files` in this file before `aidlc-gate init`; the list is snapshotted at init.
- Test ids in `vc-02-test-plan.md` are repository-relative and join titles with ` > `; property tests start with a
  plain example so that the sentinel is not wrapped by fast-check.
