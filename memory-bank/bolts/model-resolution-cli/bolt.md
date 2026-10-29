---
id: model-resolution-cli
unit: model-resolution
intent: model-selection
type: tdd-verified-construction-bolt
status: complete
stories:
  - resolve-command
  - doctor-command
  - complexity-command
  - legacy-executor-pin
created: 2026-10-09T12:52:00.000Z
started: 2026-10-14T18:37:32.000Z
completed: "2026-10-14T19:50:06Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-14T18:39:19.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-14T18:51:13.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-14T19:12:19.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-14T19:50:02.000Z
    artifact: review-findings.md
requires_bolts:
  - model-resolution-core
enables_bolts:
  - model-delegation-executors
  - model-delegation-run-records
  - model-resolution-discovery
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 2
  testing_scope: 2
models:
  complexity:
    level: high
    source: rubric
    score: 7
    risk:
      - public-interface
    rationale: score 7 (2+1+2+2), risk public-interface -> high
    override_reason: null
  pin: null
work_branch: feature/model-selection--construction--model-resolution-cli--model-selection
verification:
  profiles:
    ts:
      production_globs:
        - integrations/specsmd/src/**/*.ts
        - integrations/specsmd/bin/aidlc-models
        - integrations/specsmd/package.json
  stub_files:
    - integrations/specsmd/src/models/cli/main.ts
    - integrations/specsmd/src/models/resolve/pin.ts
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

## Bolt: model-resolution-cli

### Objective

CLI `aidlc-models` with `resolve`, `freeze`, `complexity`, `doctor` and the legacy pin rule.

### Stories Included

- [ ] **resolve-command**: `aidlc-models resolve --stage <key> [--bolt <id>] [--client <id>] --json` - Priority: Must
- [ ] **doctor-command**: `aidlc-models doctor [--client]` printing the effective table of every built-in stage and complexity level - Priority: Must
- [ ] **complexity-command**: `aidlc-models complexity --bolt <id> [--risk <flags>] [--set <level> --reason <text>]` writing the `models.complexity` block of `bolt.md` - Priority: Must
- [ ] **legacy-executor-pin**: the informal `executor: <model>` field read as a bolt pin and superseded by `models.pin` - Priority: Should

### Expected Outputs

- `src/bin/aidlc-models.ts`, `bin/aidlc-models`, `package.json` bin entry
- `src/models/cli/**`

Owned paths: `design.md` section 1.

### Dependencies

#### Bolt Dependencies (within intent)

- **model-resolution-core** (Required): Planned

#### Unit Dependencies (cross-unit)

- None

#### Enables (other bolts waiting on this)
- model-delegation-executors
- model-delegation-run-records
- model-resolution-discovery

### Complexity

Level `high` (score 7 (2+1+2+2), risk public-interface -> high). The `models` block follows `design.md` section 4; it is written by hand in this intent because `aidlc-models complexity` is delivered by `model-resolution-cli`.
