---
id: bolt-dag-plan
unit: bolt-execution
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: bolt-execution-scheduler-44ef99e2
implemented: true
---

# Story: bolt-dag-plan

## User Story

**As a** coordinator session running an intent
**I want** the bolt DAG of the intent, its waves and the set of bolts that can start now, computed by the tool
**So that** independent bolts start together and dependent bolts start only after their dependencies are integrated

## Acceptance Criteria

- [ ] **Given** an intent with bolts A and B without dependencies and bolt C with `requires_bolts: [A, B]`, **When**
  `aidlc-run plan --intent <intent> --json` runs, **Then** it exits 0 and `result` holds `bolts` (id, type, status,
  `requires`, `enables`, `integrated`), `edges`, and `waves: [["A","B"],["C"]]` (ids sorted inside a wave)
- [ ] **Given** the same intent with nothing started, **When** `aidlc-run next --intent <intent> --json` runs, **Then**
  `result.ready` is `["A","B"]` and `result.blocked` holds C with reason `requires:A` and `requires:B`; **given** A and B
  integrated into the topic branch, **Then** `result.ready` is `["C"]`
- [ ] **Given** `enables_bolts` of A names C but `requires_bolts` of C does not name A, **When** `plan` runs, **Then**
  the edge A -> C is part of the DAG and `result.notes` holds `enables-without-requires:A->C`
- [ ] **Given** a cycle (A requires B, B requires A), **When** `plan` or `next` runs, **Then** it exits 3 with the cycle
  path `A -> B -> A` and prints no waves
- [ ] **Given** a `requires_bolts` entry naming a bolt that has no `memory-bank/bolts/<id>/bolt.md`, **When** `plan`
  runs, **Then** it exits 3 naming the bolt and the missing id; an entry naming an existing bolt of another intent is
  not part of the waves and counts as satisfied only when that bolt is integrated (reason `requires:<id>` otherwise)
- [ ] **Given** bolts with status `complete`/integrated or `in-progress` (a run without `ended` in the loop state),
  **When** `next` runs, **Then** integrated bolts are never in `ready`, running bolts are listed in `result.running`,
  and a bolt with status `blocked` is in `blocked` with reason `status:blocked`
- [ ] **Given** the two commands, **When** their outputs are compared on the same inputs, **Then** they are
  deterministic (same JSON byte for byte on repeated runs) and `next` uses the same integration check as
  `aidlc-git bolt start`

## Technical Notes

- Bolt records: `memory-bank/bolts/<bolt-id>/bolt.md` frontmatter (`intent`, `requires_bolts`, `enables_bolts`,
  `status`, `owned_paths`); bolts of an intent are listed by the helper next to `readBoltRecord`
  (`integrations/specsmd/src/git/commands/commit-files.ts:124-170`).
- `requires_bolts` validation and the integration check today: `src/git/commands/start.ts:263-308`; after the git
  model change integration comes from git ancestry and the `Bolt:` trailer (story `integration-state-from-git`); the
  scheduler calls that function, it does not reimplement it.
- `ready` here is before limits and overlaps; `owned-paths-overlap` and `execution-limits` remove bolts from `ready`
  with their own reasons. Reason format `<kind>:<detail>`.
- Waves are a projection for reporting (longest-path layering); the loop starts bolts from `next`, not from waves.

## Dependencies

### Requires
- bolt-runner-contract (CLI and loop-state access)
- git-model: integration-state-from-git

### Enables
- owned-paths-overlap
- execution-limits
- loop-state-resume
- methodology-docs: coordinator-loop-skill
- process-metrics: execution-question-metrics (waves)

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Intent without bolts | `plan` exits 0 with empty `bolts` and `waves` |
| `requires_bolts` is not a list of strings | Exit 3, same message as `aidlc-git bolt start` |
| Self-dependency (A requires A) | Reported as a cycle `A -> A`, exit 3 |
| Duplicate entries in `requires_bolts` | De-duplicated, note `duplicate-requires:<id>` |
| Unknown intent id | Exit 3 "no bolts found for intent <id>" when the intent directory does not exist |

## Out of Scope

- Overlap of `owned_paths` (story `owned-paths-overlap`)
- Limits and memory threshold (story `execution-limits`)
- Starting bolts (story `bolt-runner-contract`)
