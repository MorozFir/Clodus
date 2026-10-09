---
intent: gate-test-scan-each
created: 2026-10-09T20:03:24Z
completed: 2026-10-09T20:13:03Z
status: complete
---

# Inception Log: gate-test-scan-each

## Overview

**Intent**: Recognise parametrised vitest calls in the test scanner of aidlc-gate so that locked test names match runner names
**Type**: defect-fix
**Created**: 2026-10-09T20:03:24Z

## Artifacts Created

| Artifact | Status | File |
|----------|--------|------|
| Requirements | ✅ | requirements.md |
| System Context | ✅ | system-context.md |
| Units | ✅ | units.md, units/lock-test-names/unit-brief.md |
| Stories | ✅ | units/lock-test-names/stories/*.md (6) |
| Bolt Plan | ✅ | memory-bank/bolts/lock-test-names-*/bolt.md (4) |

## Summary

| Metric | Count |
|--------|-------|
| Functional Requirements | 6 |
| Non-Functional Requirements | 3 |
| Units | 1 |
| Stories | 6 |
| Bolts Planned | 4 |

## Decision Log

| Date | Decision | Rationale | Approved |
|------|----------|-----------|----------|
| 2026-10-09T20:03:24Z | Scope limited to the scanner; command timeout and root vitest configuration come from fix/gate-checkpoint-reject | avoid duplicate work and merge conflicts | Egor Morozov |
| 2026-10-09T20:09:46Z | Lock names come from the runner list command (`vitest list --json`), static scan as fallback with recorded source (option B) | exact match with runner names; no test execution in lock | Egor Morozov |
| 2026-10-09T20:09:46Z | Scope includes template titles, Go dynamic `t.Run`, `unreported_tests` signal, docs en/ru | answers to Checkpoint 1 | Egor Morozov |
| 2026-10-09T20:09:46Z | Requirements approved (Checkpoint 2) | - | Egor Morozov |
| 2026-10-09T20:13:03Z | Artifacts approved (Checkpoint 3) | - | Egor Morozov |
