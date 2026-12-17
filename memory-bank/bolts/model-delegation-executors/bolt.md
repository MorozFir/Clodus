---
id: model-delegation-executors
unit: model-delegation
intent: model-selection
type: tdd-verified-construction-bolt
status: complete
stories:
  - executor-selection
  - orca-worker-launch
  - subagent-model-guard-hook
  - delegation-e2e-scenarios
created: 2026-10-09T12:52:00.000Z
started: 2026-10-14T19:54:46.000Z
completed: "2026-10-14T22:07:38Z"
current_stage: null
stages_completed:
  - name: plan
    completed: 2026-10-14T20:02:00.000Z
    artifact: vc-01-plan.md
  - name: test
    completed: 2026-10-14T20:20:00.000Z
    artifact: vc-02-test-plan.md
  - name: implement
    completed: 2026-10-14T21:05:00.000Z
    artifact: vc-03-implementation-notes.md
  - name: verify
    completed: 2026-10-14T21:56:00.000Z
    artifact: review-findings.md
requires_bolts:
  - model-resolution-cli
enables_bolts:
  - model-delegation-aidlc-wiring
requires_units:
  - model-resolution
blocks: false
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 3
  testing_scope: 3
models:
  complexity:
    level: high
    source: rubric
    score: 11
    risk:
      - security
    rationale: score 11 (3+2+3+3), risk security -> high
    override_reason: null
  pin: null
work_branch: feature/model-selection--construction--model-delegation-executors--model-selection
verification:
  stub_files:
    - integrations/specsmd/src/models/delegate/types.ts
    - integrations/specsmd/src/models/delegate/executor.ts
    - integrations/specsmd/src/models/delegate/orca.ts
    - integrations/specsmd/src/models/delegate/delegate.ts
    - integrations/specsmd/src/models/delegate/command.ts
    - integrations/specsmd/src/models/cli/main.ts
    - integrations/specsmd/src/hook/agent-rules.ts
    - integrations/specsmd/src/hook/pre-tool-use.ts
    - integrations/specsmd/src/hook/types.ts
    - integrations/specsmd/src/hook/output.ts
    - integrations/specsmd/src/hook/hook-cli.ts
git:
  schema: aidlc-git-state/v2
  provider: null
  branch: null
  worktree: null
  base_commit: null
---

## Bolt: model-delegation-executors

### Objective

Executor selection, Orca launch arguments, hook enforcement of role models, end-to-end tests with a stub `orca`.

### Stories Included

- [ ] **executor-selection**: the executor of a delegated stage chosen as Orca worker, native subagent or session - Priority: Must
- [ ] **orca-worker-launch**: `aidlc-models delegate --stage --bolt --dry-run` returning the exact Orca argument array - Priority: Must
- [ ] **subagent-model-guard-hook**: the pre-tool-use hook to enforce the resolved model and effort of `aidlc-*` roles spawned with `Agent` - Priority: Must
- [ ] **delegation-e2e-scenarios**: end-to-end tests of delegation with a stub `orca` and a fixture repository - Priority: Must

### Expected Outputs

- `src/models/delegate/**`
- `src/hook/agent-rules.ts`, Agent branch of `src/hook/pre-tool-use.ts`
- `test/models-e2e/**`

Owned paths: `design.md` section 1.

### Dependencies

#### Bolt Dependencies (within intent)

- **model-resolution-cli** (Required): Planned

#### Unit Dependencies (cross-unit)

- **model-resolution**: Planned

#### Enables (other bolts waiting on this)
- model-delegation-aidlc-wiring

### Complexity

Level `high` (score 11 (3+2+3+3), risk security -> high). The `models` block follows `design.md` section 4; it is written by hand in this intent because `aidlc-models complexity` is delivered by `model-resolution-cli`.
