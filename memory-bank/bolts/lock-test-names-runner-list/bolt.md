---
id: lock-test-names-runner-list
unit: lock-test-names
intent: gate-test-scan-each
type: tdd-verified-construction-bolt
status: complete
stories:
  - runner-listed-lock-names
  - lock-names-source-fallback
  - additive-check-name-source
created: 2026-10-09T20:09:24.000Z
started: 2026-10-09T20:23:17.000Z
completed: "2026-10-11T11:54:32Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-09T20:27:38.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-09T20:40:11.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-10T14:08:00.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-10T21:00:00.000Z
    artifact: review-findings.md
  - name: report
    completed: 2026-10-11T11:54:32.000Z
    artifact: vc-04-verification-report.md
requires_bolts: []
enables_bolts:
  - lock-test-names-go-subtests
  - lock-test-names-unreported-signal
  - lock-test-names-docs
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2
work_branch: fix/gate-test-scan-each--construction--lock-test-names-runner-list--gate-test-scan-each
verification:
  profile: ts
  stub_files:
    - integrations/specsmd/src/gate/tests/list-tests.ts
    - integrations/specsmd/src/gate/tests/types.ts
    - integrations/specsmd/src/gate/tests/lock.ts
    - integrations/specsmd/src/gate/tests/test-scan.ts
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

## Bolt: lock-test-names-runner-list

### Objective

Runner list command for lock names, static fallback with `names_source` and `unresolved_titles`, additive check across sources (FR-1, FR-3, FR-5).

### Stories Included

- [ ] **runner-listed-lock-names** - Priority: Must
- [ ] **lock-names-source-fallback** - Priority: Must
- [ ] **additive-check-name-source** - Priority: Must

### Owned Paths

- `integrations/specsmd/src/gate/tests/test-scan.ts`
- `integrations/specsmd/src/gate/tests/lock.ts`
- `integrations/specsmd/src/gate/tests/config.ts`
- `integrations/specsmd/src/gate/loop/commands-gates.ts` (runLock)
- `integrations/specsmd/src/schema/test-lock.schema.json`
- `integrations/specsmd/src/schema/verification-config.schema.json`
- `memory-bank/verification.yaml` (commands.list of the ts profile)

### Dependencies

- Requires: none
- Enables: lock-test-names-go-subtests, lock-test-names-unreported-signal, lock-test-names-docs
- Intent constraint: the topic branch is rebased onto or merged after `fix/gate-checkpoint-reject` before construction
  (configurable command timeout, root `vitest.config.ts`).

### Construction Notes

- Declare `verification.stub_files` in this file before `aidlc-gate init`; the list is snapshotted at init.
- Test ids in `vc-02-test-plan.md` are repository-relative and join titles with ` > `; property tests start with a
  plain example so that the sentinel is not wrapped by fast-check.
