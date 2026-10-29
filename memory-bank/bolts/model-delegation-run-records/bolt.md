---
id: model-delegation-run-records
unit: model-delegation
intent: model-selection
type: tdd-verified-construction-bolt
status: complete
stories:
  - run-record-log
  - subagent-usage-capture
  - bolt-model-summary
  - cost-quality-report
created: 2026-10-09T12:52:00.000Z
started: 2026-10-14T20:05:00.000Z
completed: "2026-10-15T22:48:07Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-14T20:13:00.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-14T20:50:00.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-15T20:40:00.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-15T22:46:00.000Z
    artifact: review-findings.md
  - name: report
    completed: 2026-10-15T22:48:07.000Z
    artifact: vc-04-verification-report.md
requires_bolts:
  - model-resolution-cli
enables_bolts:
  - model-delegation-aidlc-wiring
requires_units:
  - model-resolution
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
    rationale: score 8 (2+2+2+2) -> medium
    override_reason: null
  pin: null
work_branch: feature/model-selection--construction--model-delegation-run-records--model-selection
verification:
  profiles:
    ts:
      production_globs:
        - integrations/specsmd/src/**/*.ts
        - integrations/specsmd/src/schema/model-run.schema.json
  stub_files:
    - integrations/specsmd/src/models/runs/types.ts
    - integrations/specsmd/src/models/runs/log.ts
    - integrations/specsmd/src/models/runs/transcript.ts
    - integrations/specsmd/src/models/runs/capture.ts
    - integrations/specsmd/src/models/runs/summary.ts
    - integrations/specsmd/src/models/runs/commands.ts
    - integrations/specsmd/src/models/report/report.ts
    - integrations/specsmd/src/schema/model-run.schema.json
    - integrations/specsmd/src/models/cli/main.ts
    - integrations/specsmd/src/hook/types.ts
    - integrations/specsmd/src/hook/input.ts
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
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
