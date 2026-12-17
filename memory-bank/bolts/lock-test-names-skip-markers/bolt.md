---
id: lock-test-names-skip-markers
unit: lock-test-names
intent: gate-test-scan-each
type: tdd-verified-construction-bolt
status: complete
stories:
  - conditional-skip-lock-markers
created: 2026-10-11T14:33:55.000Z
started: 2026-10-11T14:36:00.000Z
completed: "2026-10-11T18:48:50Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-11T14:37:16.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-11T14:43:28.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-11T16:10:17.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-11T18:48:45.000Z
    artifact: review-findings.md
  - name: report
    completed: 2026-10-11T18:48:50.000Z
    artifact: vc-04-verification-report.md
requires_bolts:
  - lock-test-names-unreported-signal
enables_bolts:
  - lock-test-names-docs
requires_units: []
blocks: true
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 2
work_branch: fix/gate-test-scan-each--construction--lock-test-names-skip-markers--gate-test-scan-each
verification:
  profile: ts
  stub_files: []
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

## Bolt: lock-test-names-skip-markers

### Objective

Fix the findings deferred by `lock-test-names-unreported-signal` before the topic PR to `dev`: conditional skips as
skip markers, regex-aware suite bounds in the static scanner, message-by-message warning comparison.

### Stories Included

- [ ] **conditional-skip-lock-markers** - Priority: Must

### Carried Findings

- f-5126f70f5e5e (medium): converting a locked test to `skipIf(true)` disables it without a lock violation
- f-b4925ff79b7f (medium): suite body bounded by paren count truncates on a `)` in a regex literal
- f-119f64afa7d6 (low): regex literal with `)` cuts the describe body and drops its ancestor
- f-68d382be2b5a (low): changed file whose only tests are conditionally skipped is refused as runner-to-scan
- f-a47582b08ad0 (low): text warning lines compared with the JSON warnings by count only

### Owned Paths

- `integrations/specsmd/src/gate/tests/lock.ts` (`additiveViolations`, `createLock`; not the go branch)
- `integrations/specsmd/src/gate/tests/test-scan.ts`
- `integrations/specsmd/src/gate/tests/config.ts` (skip patterns; the planned path `src/gate/config.ts` does not exist)
- `integrations/specsmd/src/gate/loop/lock-command-warnings.test.ts`

### Dependencies

- Requires: lock-test-names-unreported-signal
- Enables: lock-test-names-docs

### Construction Notes

- Declare `verification.stub_files` in this file before `aidlc-gate init`; the list is snapshotted at init.
- Test ids in `vc-02-test-plan.md` are repository-relative and join titles with ` > `; property tests start with a
  plain example so that the sentinel is not wrapped by fast-check.
