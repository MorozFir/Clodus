---
intent: parallelisation-44ef99e2
created: 2026-10-19T17:50:45Z
completed: 2026-10-19T19:05:00Z
status: complete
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
| System Context | ✅ | system-context.md |
| Units | ✅ (5) | units.md, units/*/unit-brief.md |
| Stories | ✅ (42) | units/*/stories/*.md |
| Bolt Plan | ✅ (12) | memory-bank/bolts/*-44ef99e2/bolt.md |

## Summary

| Metric | Count |
|--------|-------|
| Functional Requirements | 16 |
| Non-Functional Requirements | 4 groups |
| Units | 5 |
| Stories | 42 (38 Must, 4 Should) |
| Bolts Planned | 12 |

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
| 2026-10-19T18:50:00Z | `bolt-execution-runner` requires `human-interface-autonomy` and `git-model-branches` | CLI wiring of autonomy commands; shared `git/worktree/orca-client.ts` | Yes (CP3) |
| 2026-10-19T17:50:45Z | Metrics derived from a measured baseline, targets fixed afterwards | Developer requirement ("look at the facts") | Yes (CP1) |

### Checkpoint 3 decisions (2026-10-19T19:05:00Z, approved by the developer)

| # | Decision |
|---|----------|
| A | Autonomy is chosen per intent at intent creation; `memory-bank/autonomy.yaml` holds the recommended default |
| B | This intent runs at `autonomy: autonomous` |
| 1 | Repository ships `memory-bank/autonomy.yaml` with `default_level: assisted`; missing file -> `supervised` |
| 2 | Raising a level is human-only (terminal `!`); the coordinator may lower it |
| 3 | `budget` / `--extra-round` at `autonomous`: coordinator decides, except open load-bearing findings with no round left -> human |
| 4 | Decisions recorded in the gate state and in `events.jsonl` |
| 5 | `events.jsonl` committed by the coordinator on the topic branch at `aidlc-run finish` and `intent finish` |
| 6 | `run-state.json` is git-ignored machine-local state |
| 7 | A session bolt is integrated when its `complete` commit carries `Bolt:`/`Intent:` trailers |
| 8 | Historical bolts recognised by the subject `integrate bolt <id>`; no extra field written |
| 9 | `intent start` on a protected branch runs `git switch -c <type>/<name>` in the coordinator terminal |
| 10 | `sync` refused only while a verify loop is active |
| 11 | `bolt-complete.cjs` stops integrating; the coordinator integrates via `aidlc-run finish` |
| 12 | Creating old long work branches denied; commit/push on existing ones still allowed |
| 13 | Stage key `construction.worker` for whole-bolt workers |
| 14 | Personal `executor` stays as a personal backend override (`personal-override` rule) |

## Units Breakdown

| Unit | Stories | Bolts | Priority |
|------|---------|-------|----------|
| process-metrics | 4 | 2 | Must |
| bolt-execution | 12 | 3 | Must |
| human-interface | 9 | 2 | Must |
| git-model | 11 | 3 | Must |
| methodology-docs | 6 | 2 | Must |

## Scope Changes

| Date | Change | Reason | Impact |
|------|--------|--------|--------|
| 2026-10-28T22:00:00Z | Bolt bolt-execution-wiring-44ef99e2 (story aidlc-run-wiring): seam wiring of runner, scheduler and questions after their integration | Seam plan of 2026-10-20 (parallel bolts) | +1 story, +1 bolt |
| 2026-10-20T18:00:00Z | FR-17 effort by complexity (medium default, configurable), whole-bolt worker sonnet/medium by default | Developer request | +2 stories, +1 bolt bolt-execution-effort-44ef99e2 |
| 2026-10-20T17:15:00Z | Split methodology-docs: new bolts methodology-docs-rules-44ef99e2 (inception-operations-git-skills, project-rules-update) and methodology-docs-git-guide-44ef99e2 (git-model-guide) start now | Developer: more parallelism; git-model parts already integrated | +2 bolts (14 total), skills/guide bolts depend on them |
| 2026-10-20T17:30:00Z | Stories fix-round-severity-policy and tool-level-enforcement added to methodology-docs-skills | Developer: apply measures 1 and 4 after the verifier statistics (edge-case role drives most fix rounds) | +2 stories, no new bolt |
| 2026-10-20T13:40:00Z | FR-15: no `aidlc-git migrate` command; one-off conversion script of the coordinator, legacy path still removed | Developer: single user of the repository | story git-block-migration reduced to the one-off conversion; bolt git-model-migration-44ef99e2 re-scoped |

## Ready for Construction

**Checklist**:
- [x] All requirements documented
- [x] System context defined
- [x] Units decomposed
- [x] Stories created for all units
- [x] Bolts planned
- [x] Human review complete (CP3)

## Next Steps

1. Construction through the coordinator with up to 5 concurrent workers, wave 1: `process-metrics-baseline-44ef99e2`,
   `bolt-execution-spike-44ef99e2`, `human-interface-autonomy-44ef99e2`, `git-model-branches-44ef99e2`.
