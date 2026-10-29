---
id: lock-test-names-go-helpers
unit: lock-test-names
intent: gate-test-scan-each
type: tdd-verified-construction-bolt
status: complete
stories:
  - go-subtest-owner-ranges
created: 2026-10-11T14:39:30.000Z
started: 2026-10-11T14:42:20.000Z
completed: "2026-10-11T18:38:55Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-11T14:43:40.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-11T14:55:47.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-11T16:17:06.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-11T18:38:54.000Z
    artifact: review-findings.md
  - name: report
    completed: 2026-10-11T18:38:54.000Z
    artifact: vc-04-verification-report.md
requires_bolts:
  - lock-test-names-go-subtests
enables_bolts:
  - lock-test-names-docs
requires_units: []
blocks: true
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 1
  testing_scope: 2
work_branch: fix/gate-test-scan-each--construction--lock-test-names-go-helpers--gate-test-scan-each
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

## Bolt: lock-test-names-go-helpers

### Objective

Fix the findings deferred by `lock-test-names-go-subtests` before the topic PR to `dev`: package-wide helper
detection, owner ranges of benchmark/fuzz/example functions, runs without subtests, runner-to-scan of Go files.

### Stories Included

- [ ] **go-subtest-owner-ranges** - Priority: Must

### Carried Findings

- f-40a106b8c693 (medium): table test whose `t.Run` lives in a helper of another file is silently unresolved
- f-d17a9d7b82e5 (medium): dynamic `b.Run` in a benchmark makes literal-only tests of the file dynamic
- f-de18b832064f (medium): dynamic test that fails before its `t.Run` loop is locked as runner with no cases
- f-df57836e4436 (low): a transient run failure flips a Go file to scan and skips the additive name check

### Owned Paths

- `integrations/specsmd/src/gate/tests/go-subtests.ts`
- `integrations/specsmd/src/gate/tests/lock.ts` (go branch only)
- `integrations/specsmd/testdata/go-subtests/**`

### Dependencies

- Requires: lock-test-names-go-subtests
- Enables: lock-test-names-docs

### Construction Notes

- Declare `verification.stub_files` in this file before `aidlc-gate init`; the list is snapshotted at init.
- Test ids in `vc-02-test-plan.md` are repository-relative and join titles with ` > `; property tests start with a
  plain example so that the sentinel is not wrapped by fast-check.
