---
intent: gate-stability-scope-e4146226
phase: inception
status: complete
created: 2026-10-14T13:48:21Z
updated: 2026-10-14T13:48:21Z
git:
  topic_branch: fix/gate-stability-scope
  base_branch: dev
  topic_worktree: /home/morozfir/orca/workspaces/Clodus/fix-gate-stability-scope
  inception_branch: fix/gate-stability-scope--inception--gate-stability-scope-e4146226
  inception_worktree: /home/morozfir/orca/workspaces/Clodus/fix-gate-stability-scope-inception-gate-stability-scope-e4146226
  operations_branch: null
  operations_worktree: null
  provider: git
  inception_provider: git
  inception_integrated_commit: c040a488e881702ec60a4969ae717191c00df90a
---

# Requirements: gate-stability-scope-e4146226

## Intent Overview

The stability step of the green gate reruns every locked test in a file whose content differs from `base_commit`
(`changedLockedTests` in `integrations/specsmd/src/gate/tests/green.ts`) and passes all their names in one
`-t <regex>` argument. After a bolt branch takes in its base branch, that set holds the tests of the whole merge: in
bolt `model-config-schema` 1655 tests (2754 locked names, about 330 KB of regex). One argument is limited to 128 KB on
Linux, the rerun produces no report, and every test is classed flaky (green-0-4).

## Business Goals

| Goal | Success Metric | Priority |
|------|----------------|----------|
| The stability step checks the tests the bolt is responsible for | the rerun set is the planned and finding-linked tests of the bolt; green of `model-config-schema` passes the step | Must |

## Functional Requirements

### FR-1: Stability set of the bolt
- **Description**: The stability step reruns the planned tests (criteria and property tests) and the finding-linked
  tests (`extensions`) of the traceability block in `vc-02-test-plan.md`, limited to ids present in the lock. Tests that
  only changed through a merge are not rerun.
- **Acceptance Criteria**:
  - With planned and extension tests in the plan, the rerun selection holds exactly those ids that are locked; other
    locked tests of changed files are not selected.
  - A planned id absent from the lock is not selected and is not reported as flaky or unreported.
  - No traceability block or no locked bolt test: the step is `n/a` with reason `no bolt tests`.
  - Flaky and `unreported_tests` classification of the selected ids is unchanged.
- **Priority**: Must

### FR-2: Documentation
- **Description**: `docs/{en,ru}/verification/loop.md` describe the stability set.
- **Priority**: Must

## Non-Functional Requirements

- Other green steps and existing reports are unchanged.
