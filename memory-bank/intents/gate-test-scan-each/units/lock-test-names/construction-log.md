---
unit: lock-test-names
intent: gate-test-scan-each
created: 2026-10-09T20:23:17Z
last_updated: 2026-10-09T20:23:17Z
---

# Construction Log: lock-test-names

## Original Plan

**From Inception**: 4 bolts planned
**Planned Date**: 2026-10-09T20:09:24Z

| Bolt ID | Stories | Type |
|---------|---------|------|
| lock-test-names-runner-list | runner-listed-lock-names, lock-names-source-fallback, additive-check-name-source | tdd-verified-construction-bolt |
| lock-test-names-go-subtests | go-dynamic-subtest-names | tdd-verified-construction-bolt |
| lock-test-names-unreported-signal | unreported-locked-tests-signal | tdd-verified-construction-bolt |
| lock-test-names-docs | document-lock-test-names | simple-construction-bolt |

## Replanning History

| Date | Action | Change | Reason | Approved |
|------|--------|--------|--------|----------|

## Current Bolt Structure

| Bolt ID | Stories | Status | Changed |
|---------|---------|--------|---------|
| lock-test-names-runner-list | runner-listed-lock-names, lock-names-source-fallback, additive-check-name-source | ⏳ in-progress | - |
| lock-test-names-go-subtests | go-dynamic-subtest-names | [ ] planned | - |
| lock-test-names-unreported-signal | unreported-locked-tests-signal | [ ] planned | - |
| lock-test-names-docs | document-lock-test-names | [ ] planned | - |

## Execution History

| Date | Bolt | Event | Details |
|------|------|-------|---------|
| 2026-10-09T20:23:17Z | lock-test-names-runner-list | started | Stage 1: plan |
| 2026-10-09T20:27:38Z | lock-test-names-runner-list | stage-complete | plan → test (CP-A approved by Egor Morozov) |
| 2026-10-09T20:40:11Z | lock-test-names-runner-list | stage-complete | test → implement (red 41/41 accepted, lock epoch 1, CP-B approved by Egor Morozov) |
| 2026-10-11T12:59:48Z | lock-test-names-go-subtests | started | Stage 1: plan |

## Notes

- 2026-10-09: before `aidlc-gate init` the topic `fix/gate-test-scan-each` (merge e842bcc, root `vitest.config.ts`)
  was merged into the work branch; without it `npx vitest list` from the repository root exits 1 on
  `memory-bank/**/dry-run/fixtures`. Approved by the coordinator.
