---
unit: human-interface
intent: parallelisation-44ef99e2
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-10-19T18:10:00.000Z
updated: 2026-10-19T18:10:00.000Z
---

# Unit Brief: human-interface

## Purpose

Make the coordinator terminal the only place where the developer is asked anything, let the developer choose how much
the coordinator decides alone, and keep human decisions out of reach of workers.

## Scope

### In Scope
- Autonomy levels `supervised`, `assisted`, `autonomous` chosen per intent at intent creation (`autonomy:` in
  `requirements.md` frontmatter); project file `memory-bank/autonomy.yaml` holds the recommended default; switch during
  an intent; rules per decision kind
- Decision record with `decided-by: human|coordinator`, level and rule; refusal of a coordinator decision outside the
  level
- Human-only guard for workers: hook refuses human-only `aidlc-gate` commands and `--approved-by` when
  `AIDLC_ROLE=worker` is set or the hook input carries `agentId`
- Question event (kind, bolt, stage, options, recommendation, asked_at) and coordinator event log
  (`memory-bank/intents/<intent>/events.jsonl`)
- `aidlc-run ask`, `inbox`, `answer` (stubs from `bolt-execution-runner` implemented here)
- Orca bridge: worker `ask` -> inbox; answer -> `reply` + wake of an idle worker
- Subagent protocol: `needs-decision` result -> inbox; answer -> resume of the subagent with its context
- Pending question after coordinator restart shown again; notification when a human answer is pending

### Out of Scope
- Runner and scheduler (`bolt-execution`), skill text (`methodology-docs`)

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-6 | Single human interface (question routing) | Must |
| FR-8 | Three autonomy levels | Must |
| FR-9 | Human-only decisions enforced for workers | Must |

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| AutonomyLevel | how much the coordinator decides alone | `supervised`, `assisted`, `autonomous` |
| DecisionKind | class of decision | checkpoint, disposition, procedural, push-mr, spec-wrong, abort, scope |
| DecisionRecord | one decision | kind, decided_by, level, rule, approver, time |
| QuestionEvent | question from a worker | id, kind, bolt, stage, options, recommendation, asked_at, shown_at, answered_at |
| EventLog | append-only coordinator log | `events.jsonl` per intent |

### Key Operations
| Operation | Description | Inputs | Outputs |
|-----------|-------------|--------|---------|
| `aidlc-run autonomy get/set` | read or change the level | `--intent`, level | effective level |
| `aidlc-run decide-allowed` | may the coordinator decide this kind | kind, intent | allow / ask-human + rule |
| `aidlc-run ask` | worker posts a question | event fields | question id |
| `aidlc-run inbox` | pending questions | intent | list, marks shown_at |
| `aidlc-run answer <id>` | answer and deliver | answer, decided_by | delivery result |

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 9 |
| Must Have | 8 |
| Should Have | 1 |

### Stories

| Story ID | Title | Priority | Status |
|----------|-------|----------|--------|
| autonomy-level-setting | Autonomy level setting and override | Must | Planned |
| decision-kind-rules | Decision kinds allowed per level | Must | Planned |
| decision-record | Decision record with decided-by and level | Must | Planned |
| worker-human-only-guard | Human-only decisions refused in workers | Must | Planned |
| question-event-log | Question events and coordinator event log | Must | Planned |
| coordinator-inbox | Coordinator inbox, answer and restart replay | Must | Planned |
| orca-question-bridge | Orca ask/reply bridge with wake | Must | Planned |
| subagent-needs-decision | Subagent needs-decision protocol | Must | Planned |
| pending-question-notification | Notification of a pending question | Should | Planned |

## Dependencies

### Depends On
| Unit | Reason |
|------|--------|
| bolt-execution | runner contract, `AIDLC_ROLE=worker`, `aidlc-run` command tree, spike results |

### Depended By
| Unit | Reason |
|------|--------|
| process-metrics | event log as the source of question metrics |
| methodology-docs | autonomy and routing rules in skills |

## Constraints

- Push and MR/PR remain human at every level.
- The five per-intent automation memory files are replaced by the setting (the files are reduced in
  `methodology-docs`).
- Hook decisions are deterministic and covered by tests for both backends.

## Success Criteria

- [ ] Question appears in the coordinator terminal within 60 s on both backends
- [ ] No question lost after restart; worker resumes without manual `terminal send`
- [ ] Human-only command denied in Orca worker and subagent, allowed in coordinator
- [ ] Every decision recorded with `decided-by` and level

## Bolt Suggestions

| Bolt | Type | Stories |
|------|------|---------|
| human-interface-autonomy-44ef99e2 | tdd-verified-construction-bolt | autonomy-level-setting, decision-kind-rules, decision-record, worker-human-only-guard |
| human-interface-questions-44ef99e2 | tdd-verified-construction-bolt | question-event-log, coordinator-inbox, orca-question-bridge, subagent-needs-decision, pending-question-notification |
