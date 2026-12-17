---
unit: model-delegation
intent: model-selection
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-10-09T12:52:00.000Z
updated: 2026-10-09T13:40:00.000Z
---

# Unit Brief: model-delegation

## Purpose

Running delegated stages on their resolved model through Orca workers, native subagents or the session; enforcing role models; recording runs and reporting cost and quality; wiring AI-DLC skills, bolt types and project rules.

## Scope

### In Scope
- Executor selection and Orca launch arguments
- Hook enforcement for `Agent` spawns of `aidlc-*` roles
- Run records, usage capture, bolt summary, report
- Patch `model-selection` and tdd-verified overlay update
- Model discovery step in `project-init`, overlay skill `model-setup`, personal discovery offer
- Initial `memory-bank/model-selection.yaml` (from discovery) and hook matcher

### Out of Scope
- Worker supervision and retries (Orca)
- Automatic tier escalation

Bolt `model-delegation-aidlc-wiring` changes only patches, overlays, settings and configuration (no source code) and overrides the bolt type to `simple-construction-bolt`.

---

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-8 | Delegation through subagents and Orca workers | Must |
| FR-9 | Run records | Must |
| FR-10 | Cost and quality report | Should |

---

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| ExecutorDecision | how a stage runs | executor, argv or spawn params, recommendation |
| RunRecord | one delegation | ts, stage, bolt, client, executor, tier, model, effort, complexity, provenance, notes, outcome, usage, cost_usd |
| Report | aggregate | cost per stage/tier/model, quality signals, baseline delta |

### Key Operations
| Operation | Description | Inputs | Outputs |
|-----------|-------------|--------|---------|
| delegate | assignment -> executor decision | stage, bolt | decision |
| record | append run | outcome, usage | jsonl line |
| report | aggregate | records, prices, ledger | report |
| hook | enforce role model | Agent tool input | allow/updatedInput/deny |

---

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 14 |
| Must Have | 10 |
| Should Have | 4 |
| Could Have | 0 |

### Stories

| Story ID | Title | Priority | Status |
|----------|-------|----------|--------|
| executor-selection | Executor selection | Must | Planned |
| orca-worker-launch | Orca worker launch | Must | Planned |
| subagent-model-guard-hook | Subagent model guard hook | Must | Planned |
| delegation-e2e-scenarios | Delegation e2e scenarios | Must | Planned |
| run-record-log | Run record log | Must | Planned |
| subagent-usage-capture | Subagent usage capture | Should | Planned |
| bolt-model-summary | Bolt model summary | Should | Planned |
| cost-quality-report | Cost quality report | Should | Planned |
| bolt-plan-complexity-step | Bolt plan complexity step | Must | Planned |
| construction-stage-delegation | Construction stage delegation | Must | Planned |
| verification-loop-role-models | Verification loop role models | Must | Planned |
| session-model-recommendation | Session model recommendation | Should | Planned |
| init-model-discovery-step | Init model discovery step | Must | Planned |
| project-model-rules-wiring | Project model rules wiring | Must | Planned |

---

## Technical Context

- Toolkit: existing TypeScript workspace `integrations/specsmd` (standards: `memory-bank/standards/`).
- File ownership per bolt: `design.md` section 1.

## Success Criteria

- All stories' acceptance criteria pass; `npm run check -w integrations/specsmd` and `aidlc-sync verify` green.

**Estimated Complexity**: L
