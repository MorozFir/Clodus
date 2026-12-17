---
id: lock-test-names-unreported-signal
unit: lock-test-names
intent: gate-test-scan-each
type: tdd-verified-construction-bolt
status: complete
stories:
  - unreported-locked-tests-signal
created: 2026-10-09T20:09:24.000Z
started: 2026-10-11T13:00:41.000Z
completed: "2026-10-11T14:32:06Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-11T13:01:42.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-11T13:07:13.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-11T13:28:34.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-11T14:29:54.000Z
    artifact: review-findings.md
  - name: report
    completed: 2026-10-11T14:32:06.000Z
    artifact: vc-04-verification-report.md
requires_bolts:
  - lock-test-names-runner-list
enables_bolts:
  - lock-test-names-docs
requires_units: []
blocks: true
complexity:
  avg_complexity: 1
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 2
work_branch: fix/gate-test-scan-each--construction--lock-test-names-unreported-signal--gate-test-scan-each
verification:
  profile: ts
  stub_files:
    - integrations/specsmd/src/gate/tests/types.ts
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

## Bolt: lock-test-names-unreported-signal

### Objective

`unreported_tests` in the stability step of the green gate (FR-4).

### Stories Included

- [ ] **unreported-locked-tests-signal** - Priority: Must

### Owned Paths

- `integrations/specsmd/src/gate/tests/green.ts` (stability step)
- `integrations/specsmd/src/schema/gate-report.schema.json`

### Dependencies

- Requires: lock-test-names-runner-list
- Enables: lock-test-names-docs
- Intent constraint: the topic branch is rebased onto or merged after `fix/gate-checkpoint-reject` before construction
  (configurable command timeout, root `vitest.config.ts`).

### Construction Notes

- Declare `verification.stub_files` in this file before `aidlc-gate init`; the list is snapshotted at init.
- Test ids in `vc-02-test-plan.md` are repository-relative and join titles with ` > `; property tests start with a
  plain example so that the sentinel is not wrapped by fast-check.

### Carried Findings

Deferred from bolt lock-test-names-runner-list, verify round 1 (approved by Egor Morozov):

- `f-4a06f5de2467` (medium, security, `src/gate/tests/lock.ts` additiveViolations): when the previous epoch has
  `names_source: runner` and the list command of the new epoch fails or times out, every file falls back to scan and the
  name comparison is skipped, so a removed locked test passes with only a warning. Follow-up: fail closed or surface a
  runner->scan transition on a changed locked file.
- `f-e4234643ed2a` (low, edge-case, `src/gate/tests/lock.ts` additiveViolations): `vitest list` omits skipped tests, so a
  runner->runner comparison of a changed file reports a removal when skipIf/runIf conditions differ between epochs.
  Follow-up: skip-aware runner->runner name comparison (skipIf/runIf).

Deferred from bolt lock-test-names-runner-list, verify round 2 (approved by Egor Morozov):

- `f-295197454861` and `f-9fb43464e3be` (low, functional and edge-case, `src/gate/tests/test-scan.ts:195` jsTests): a
  `describe.each` / `suite.each` whose title is not a literal is counted in `unresolved_titles` but no suite node is
  pushed, so nested tests are recorded without the `.each` level. Follow-up: keep the suite level with the title
  expression as written, as for unresolved literal titles.
- `f-b2ff9320ab87` (low, functional, `src/gate/tests/list-tests.ts:73` withOutput): the output tail appended to a
  fallback reason spans several lines, so `runLock` prints continuation lines without the `warning:` prefix; the
  `warnings` array of the JSON result is complete. Follow-up: print each lock warning as one text line.
