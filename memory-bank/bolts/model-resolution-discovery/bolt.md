---
id: model-resolution-discovery
unit: model-resolution
intent: model-selection
type: tdd-verified-construction-bolt
status: complete
stories:
  - model-discovery-command
  - availability-probe
  - personal-availability-discovery
  - discovery-staleness-check
created: 2026-10-09T13:40:00.000Z
started: 2026-10-14T19:55:13.000Z
completed: "2026-10-14T22:20:41Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-14T19:56:45.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-14T20:08:38.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-14T20:44:46.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-14T22:20:37.000Z
    artifact: review-findings.md
requires_bolts:
  - model-resolution-cli
enables_bolts:
  - model-delegation-aidlc-wiring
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
    risk:
      - security
    rationale: score 9 (2+2+3+2), risk security -> high
    override_reason: null
  pin: null
work_branch: feature/model-selection--construction--model-resolution-discovery--model-selection
verification:
  stub_files:
    - integrations/specsmd/src/models/discover/types.ts
    - integrations/specsmd/src/models/discover/candidates.ts
    - integrations/specsmd/src/models/discover/probe.ts
    - integrations/specsmd/src/models/discover/write.ts
    - integrations/specsmd/src/models/discover/staleness.ts
    - integrations/specsmd/src/models/discover/discover.ts
    - integrations/specsmd/src/models/cli/discover.ts
    - integrations/specsmd/src/models/cli/main.ts
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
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
