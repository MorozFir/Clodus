---
id: backend-decision-rules
unit: bolt-execution
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: bolt-execution-spike-44ef99e2
implemented: true
---

# Story: backend-decision-rules

## User Story

**As a** coordinator session that runs bolts and roles
**I want** a decision table that says when work runs as a subagent and when in an Orca worker, with its constraints
evidenced
**So that** the runner chooses the backend by fixed rules and the methodology documents the same rules

## Acceptance Criteria

- [ ] **Given** the evidence of `subagent-backend-capabilities` and `orca-backend-capabilities`, **When** the spike
  closes, **Then** `memory-bank/bolts/bolt-execution-spike-44ef99e2/decision-table.md` exists with one row per rule:
  rule id (kebab-case, e.g. `verification-role`, `refuter`, `research`, `review`, `short-bolt`, `long-bolt`,
  `visible-terminal`, `survive-compaction`, `non-claude-client`), condition, backend (`subagent`, `orca` or `session`),
  reason, and the evidence file(s) it rests on
- [ ] **Given** the table, **When** each condition is read, **Then** it is decidable from data the runner has without
  judgement: `bolt.md` fields (`type`, `complexity`, `stories`, `requires_bolts`), the work kind (bolt or role), the
  client of the assignment (`aidlc-models resolve`), the Orca probe result and `memory-bank/execution.yaml`; a
  condition that needs judgement (for example "long bolt") is given a measurable threshold (for example bolt type and
  `complexity.avg_complexity`)
- [ ] **Given** the table, **When** the rows are applied in order to any input, **Then** exactly one rule matches (rows
  are ordered and the last row is a catch-all), and the table lists the fallback when the matched backend is
  unavailable (Orca unreachable -> `subagent` unless the rule requires Orca, then refusal with exit 3)
- [ ] **Given** the answer of `evidence/subagent-nested.md`, **When** the table is read for a
  `tdd-verified-construction-bolt` on the `subagent` backend, **Then** it states who spawns the verification roles
  (`aidlc-test-author`, `aidlc-implementer`, the three verifiers, `aidlc-finding-refuter`): the bolt subagent itself
  when nested spawning is confirmed, otherwise the coordinator, with the hand-off points (stage boundaries) named;
  and the same for the `orca` backend
- [ ] **Given** the evidence of the resume and reply-wake experiments, **When** the table is read for an interactive
  bolt (checkpoints that need a human answer), **Then** it states how a question leaves each backend (Orca `ask`;
  subagent `needs-decision` result and resume, or split at checkpoints with a handoff file if resume is refuted)
- [ ] **Given** the table, **When** `spike-report.md` of the bolt is written, **Then** its "Recommendation" names the
  default backend preference for `memory-bank/execution.yaml` (`backend: auto`) and lists every constraint that forces
  a choice (for example "no nested subagents", "subagent ends with the coordinator session") with its evidence file
- [ ] **Given** the table, **When** the stories `backend-selection` and `bolt-runner-contract` are refined at the start
  of `bolt-execution-runner-44ef99e2`, **Then** their rule ids are the ids of the table (no rule in code without a row,
  no row without a rule in code), and any requirement of FR-2/FR-3 contradicted by the evidence is listed in
  `spike-report.md` "Suggested Next Steps" as a spec change for the human

## Technical Notes

- FR-3 baseline rules: subagents for bounded, non-interactive work returning to the coordinator (verification roles,
  refuters, research, review, short bolts); Orca for long bolts, an own visible terminal, work that must survive
  coordinator compaction, and non-Claude clients (`requirements.md` FR-3).
- Today roles always spawn as subagents unless `executor: orca` is set in `memory-bank/model-selection.local.yaml`
  (`.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md:182-185`).
- Clients and executor kinds: `.specsmd/aidlc/model-catalog.yaml:13-24` (`claude-code: [subagent, orca]`,
  `codex: [orca]`).
- The table is the input of the docs story `parallel-execution-guide` (unit `methodology-docs`), which publishes it in
  `docs/en` and `docs/ru`; this story does not write docs.
- Spike artifacts per `.specsmd/aidlc/templates/construction/bolt-types/spike-bolt.md` (`spike-exploration.md`,
  `spike-report.md`); the decision table and evidence files live in the bolt directory.

## Dependencies

### Requires
- subagent-backend-capabilities
- orca-backend-capabilities

### Enables
- backend-selection
- bolt-runner-contract
- stage-delegation-reconcile
- methodology-docs: parallel-execution-guide, coordinator-loop-skill

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Two rules match the same input | Order decides; the table states the order explicitly |
| A rule needs Orca for a non-Claude client and Orca is unreachable | Refusal (exit 3) with the rule id, no fallback to `subagent` |
| Nested subagents are confirmed only partially (no hooks) | Rule treats them as unavailable for verification roles; reason cites the evidence |
| A constraint has no evidence | The row is not written; the gap is listed in `spike-report.md` |
| `session` backend | Only by explicit choice; the table states it is never selected by a rule |

## Out of Scope

- Implementation of the selection (story `backend-selection`)
- Documentation pages in `docs/en` and `docs/ru` (unit `methodology-docs`)
- Question routing (unit `human-interface`)
