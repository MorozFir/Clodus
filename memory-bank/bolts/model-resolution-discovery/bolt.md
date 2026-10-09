---
id: model-resolution-discovery
unit: model-resolution
intent: model-selection
type: tdd-verified-construction-bolt
status: planned
stories:
  - model-discovery-command
  - availability-probe
  - personal-availability-discovery
  - discovery-staleness-check
created: 2026-10-09T13:40:00Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts: [model-resolution-cli]
enables_bolts: [model-delegation-aidlc-wiring]
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 2
  max_dependencies: 3
  testing_scope: 2
models:
  complexity:
    level: high
    source: rubric
    score: 9
    risk: [security]
    rationale: "score 9 (2+2+3+2), risk security -> high"
    override_reason: null
  pin: null
work_branch: feature/model-selection--construction--model-resolution-discovery--model-selection
---

## Bolt: model-resolution-discovery

### Objective

Model discovery: `aidlc-models discover` from a client list command or a confirmed candidate file, optional availability probe, personal availability, staleness warnings.

### Stories Included

- [ ] **model-discovery-command**: `aidlc-models discover --client <id> [--candidates <file>] [--probe] [--personal]` - Priority: Must
- [ ] **availability-probe**: an optional probe of each candidate model with one minimal non-interactive call - Priority: Must
- [ ] **personal-availability-discovery**: `discover --personal --probe` writing available and unavailable models into the local file - Priority: Must
- [ ] **discovery-staleness-check**: `doctor` warnings about stale discovery and unknown models - Priority: Should

### Expected Outputs

- `src/models/discover/**`
- `src/models/cli/discover.ts`

Owned paths: `design.md` section 1.

### Dependencies

#### Bolt Dependencies (within intent)

- **model-resolution-cli** (Required): Planned

#### Unit Dependencies (cross-unit)

- None

#### Enables (other bolts waiting on this)
- model-delegation-aidlc-wiring

### Complexity

Level `high` (score 9 (2+2+3+2), risk security -> high): runs client commands built from configuration.
