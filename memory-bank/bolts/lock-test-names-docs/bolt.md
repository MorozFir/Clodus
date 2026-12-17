---
id: lock-test-names-docs
unit: lock-test-names
intent: gate-test-scan-each
type: simple-construction-bolt
status: complete
stories:
  - document-lock-test-names
created: 2026-10-09T20:09:24.000Z
started: 2026-10-11T18:51:38.000Z
completed: "2026-10-11T18:59:01Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-11T18:53:44.000Z
    artifact: implementation-plan.md
    approved_by: Egor Morozov
  - name: implement
    completed: 2026-10-11T18:58:09.000Z
    artifact: implementation-walkthrough.md
    approved_by: Egor Morozov
  - name: test
    completed: 2026-10-11T18:59:01.000Z
    artifact: test-walkthrough.md
    approved_by: Egor Morozov
requires_bolts:
  - lock-test-names-runner-list
  - lock-test-names-go-subtests
  - lock-test-names-unreported-signal
  - lock-test-names-skip-markers
  - lock-test-names-go-helpers
enables_bolts: []
requires_units: []
blocks: true
complexity:
  avg_complexity: 1
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 1
work_branch: fix/gate-test-scan-each--construction--lock-test-names-docs--gate-test-scan-each
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

## Bolt: lock-test-names-docs

### Objective

Verification guides en/ru and `verification.yaml` comments (FR-6).

### Stories Included

- [ ] **document-lock-test-names** - Priority: Must

### Owned Paths

- `docs/en/verification/configuration.md`
- `docs/ru/verification/configuration.md`
- `docs/en/verification/loop.md`
- `docs/ru/verification/loop.md`
- `memory-bank/verification.yaml` (comments, go profile list)

### Dependencies

- Requires: lock-test-names-runner-list, lock-test-names-go-subtests, lock-test-names-unreported-signal
- Enables: none
- Intent constraint: the topic branch is rebased onto or merged after `fix/gate-checkpoint-reject` before construction
  (configurable command timeout, root `vitest.config.ts`).
