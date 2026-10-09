---
id: model-delegation-run-records
unit: model-delegation
intent: model-selection
type: tdd-verified-construction-bolt
status: planned
stories:
  - run-record-log
  - subagent-usage-capture
  - bolt-model-summary
  - cost-quality-report
created: 2026-10-09T12:52:00Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts: [model-resolution-cli]
enables_bolts: [model-delegation-aidlc-wiring]
requires_units: [model-resolution]
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 2
models:
  complexity:
    level: medium
    source: rubric
    score: 8
    risk: []
    rationale: "score 8 (2+2+2+2) -> medium"
    override_reason: null
  pin: null
work_branch: feature/model-selection--construction--model-delegation-run-records--model-selection
---

## Bolt: model-delegation-run-records

### Objective

Run records, usage capture from subagent transcripts, bolt summary and the cost/quality report.

### Stories Included

- [ ] **run-record-log**: an append-only `model-runs.jsonl` per bolt (and per intent for inception) written by `aidlc-models record` - Priority: Must
- [ ] **subagent-usage-capture**: token usage of a finished `aidlc-*` subagent captured by the subagent-stop hook - Priority: Should
- [ ] **bolt-model-summary**: a model usage summary table in `bolt.md` on completion - Priority: Should
- [ ] **cost-quality-report**: `aidlc-models report [--bolt|--intent] [--baseline <tier>]` - Priority: Should

### Expected Outputs

- `src/models/runs/**`, `src/models/report/**`
- `src/schema/model-run.schema.json`
- usage branch of `src/hook/subagent-stop.ts`

Owned paths: `design.md` section 1.

### Dependencies

#### Bolt Dependencies (within intent)

- **model-resolution-cli** (Required): Planned

#### Unit Dependencies (cross-unit)

- **model-resolution**: Planned

#### Enables (other bolts waiting on this)
- model-delegation-aidlc-wiring

### Complexity

Level `medium` (score 8 (2+2+2+2) -> medium). The `models` block follows `design.md` section 4; it is written by hand in this intent because `aidlc-models complexity` is delivered by `model-resolution-cli`.
