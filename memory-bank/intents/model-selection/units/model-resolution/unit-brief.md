---
unit: model-resolution
intent: model-selection
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-10-09T12:52:00.000Z
updated: 2026-10-09T13:40:00.000Z
---

# Unit Brief: model-resolution

## Purpose

Model discovery at AI-DLC initialization, and deterministic resolution of the model, tier and effort of a stage from the configuration layers and the bolt complexity, with the `aidlc-models` CLI.

## Scope

### In Scope
- Complexity rubric and `complexity` command
- Precedence merge with provenance, constraints, availability fallback
- Frozen bolt assignment
- Legacy `executor` pin
- Commands `resolve`, `freeze`, `complexity`, `doctor`, `discover` (list command, candidate file, probe, personal availability, staleness)

### Out of Scope
- Starting executors and records (model-delegation)

---

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-3 | Bolt complexity assessment | Must |
| FR-6 | Deterministic resolution | Must |
| FR-7 | Unavailable models | Must |
| FR-11 | Validation and diagnostics | Must |
| FR-12 | Legacy executor field migration | Should |
| FR-14 | Model discovery at AI-DLC initialization | Must |

---

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| ComplexityAssessment | bolt level | level, source, score, risk, rationale, override_reason |
| Pin | bolt override | tier or model, effort, stages |
| Assignment | resolution result | client, model, effort, tier, complexity, provenance, notes |
| FrozenAssignment | per-bolt snapshot | bolt, created, stages -> Assignment |

### Key Operations
| Operation | Description | Inputs | Outputs |
|-----------|-------------|--------|---------|
| rubric | scores -> level | complexity block, risk | level |
| resolve | layers -> assignment | stage, bolt, client | Assignment or exit 3/5 |
| freeze | bolt snapshot | bolt | assignment.json |
| doctor | diagnostics | layers, client | table, exit code |

---

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 13 |
| Must Have | 11 |
| Should Have | 2 |
| Could Have | 0 |

### Stories

| Story ID | Title | Priority | Status |
|----------|-------|----------|--------|
| complexity-rubric | Complexity rubric | Must | Planned |
| layered-precedence-merge | Layered precedence merge | Must | Planned |
| constraint-clamping | Constraint clamping | Must | Planned |
| unavailable-model-fallback | Unavailable model fallback | Must | Planned |
| bolt-assignment-freeze | Bolt assignment freeze | Must | Planned |
| resolve-command | Resolve command | Must | Planned |
| doctor-command | Doctor command | Must | Planned |
| complexity-command | Complexity command | Must | Planned |
| legacy-executor-pin | Legacy executor pin | Should | Planned |
| model-discovery-command | Model discovery command | Must | Planned |
| availability-probe | Availability probe | Must | Planned |
| personal-availability-discovery | Personal availability discovery | Must | Planned |
| discovery-staleness-check | Discovery staleness check | Should | Planned |

---

## Technical Context

- Toolkit: existing TypeScript workspace `integrations/specsmd` (standards: `memory-bank/standards/`).
- File ownership per bolt: `design.md` section 1.

## Success Criteria

- All stories' acceptance criteria pass; `npm run check -w integrations/specsmd` and `aidlc-sync verify` green.

**Estimated Complexity**: M
