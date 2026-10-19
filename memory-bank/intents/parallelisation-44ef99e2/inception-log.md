---
intent: parallelisation-44ef99e2
created: 2026-10-19T17:50:45Z
completed: null
status: in-progress
---

# Inception Log: parallelisation-44ef99e2

## Overview

**Intent**: Parallel bolt execution with and without Orca, single human interface with three autonomy levels,
simplified git model (host branch, short bolt branches, no stage branches, no record commits).
**Type**: brown-field (enhancement + refactoring)
**Created**: 2026-10-19T17:50:45Z

## Artifacts Created

| Artifact | Status | File |
|----------|--------|------|
| Requirements | ✅ approved (CP2) | requirements.md |
| System Context | pending | system-context.md |
| Units | pending | units/{unit-name}/unit-brief.md |
| Stories | pending | units/{unit-name}/stories/*.md |
| Bolt Plan | pending | memory-bank/bolts/*/bolt.md |

## Summary

| Metric | Count |
|--------|-------|
| Functional Requirements | 16 |
| Non-Functional Requirements | 4 groups |
| Units | - |
| Stories | - |
| Bolts Planned | - |

## Decision Log

| Date | Decision | Rationale | Approved |
|------|----------|-----------|----------|
| 2026-10-19T17:50:45Z | Non-Orca parallel backend targets Claude Code only | Codex has no `aidlc-*` role forms | Yes (CP1) |
| 2026-10-19T17:50:45Z | Three autonomy levels replace per-intent automation memory files | Selectable by the human | Yes (CP1) |
| 2026-10-19T17:50:45Z | Migrate existing `git:` blocks, remove legacy path | Developer choice | Yes (CP1) |
| 2026-10-19T17:50:45Z | CLAUDE.md sections 3-4, `git.yaml`, `aidlc-git`, guard in scope | Developer choice | Yes (CP1) |
| 2026-10-19T17:50:45Z | Inception on host branch `feature/parallelisation`, no inception branch | `topic start` refuses the human-created topic; dogfoods the new model | Yes (CP1) |
| 2026-10-19T17:50:45Z | Bolt branches integrate into the human's branch; target branch configurable | Developer requirement | Yes (CP1) |
| 2026-10-19T18:05:00Z | Default `max_parallel_bolts: 5` | Developer change at CP2 | Yes (CP2) |
| 2026-10-19T18:05:00Z | `bolt_branches: when-isolated` default; docs keep the term "topic branch" | Recommendations accepted | Yes (CP2) |
| 2026-10-19T17:50:45Z | Metrics derived from a measured baseline, targets fixed afterwards | Developer requirement ("look at the facts") | Yes (CP1) |

## Scope Changes

| Date | Change | Reason | Impact |
|------|--------|--------|--------|

## Ready for Construction

**Checklist**:
- [x] All requirements documented
- [ ] System context defined
- [ ] Units decomposed
- [ ] Stories created for all units
- [ ] Bolts planned
- [ ] Human review complete
