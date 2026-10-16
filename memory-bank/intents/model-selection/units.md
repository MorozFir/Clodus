---
intent: model-selection
phase: inception
status: units-decomposed
updated: 2026-10-09T13:40:00Z
---

# model-selection - Unit Decomposition

## Units Overview

This intent decomposes into 4 units. File ownership per bolt is fixed in `design.md` section 1.

### Unit 1: model-config

**Description**: Schemas and loaders of the tier/effort scales, client profiles, built-in stage catalogue, project
rules and personal settings; protection of the personal file.

**Assigned Requirements**: FR-1, FR-2, FR-4, FR-5

**Stories**: tier-effort-scales, client-profiles, project-rules-file, personal-settings-file,
local-settings-commit-guard, built-in-stage-catalogue, catalogue-coverage-check

**Deliverables**: `integrations/specsmd/src/models/config/**`, `src/models/catalog/**`, schemas
`models-*.schema.json`, `.specsmd/aidlc/model-catalog.yaml` (overlay), `.gitignore` entry, guard rule.

**Dependencies**: Depends on: none (existing `integrations/specsmd` toolchain). Depended by: model-resolution.

**Estimated Complexity**: M

### Unit 2: model-resolution

**Description**: Model discovery at AI-DLC initialization, complexity rubric, layered resolution with constraints and availability fallback, frozen bolt
assignment, legacy `executor` pin, and the `aidlc-models` CLI (`resolve`, `freeze`, `complexity`, `doctor`).

**Assigned Requirements**: FR-3, FR-6, FR-7, FR-11, FR-12, FR-14

**Stories**: complexity-rubric, layered-precedence-merge, constraint-clamping, unavailable-model-fallback,
bolt-assignment-freeze, resolve-command, doctor-command, complexity-command, legacy-executor-pin,
model-discovery-command, availability-probe, personal-availability-discovery, discovery-staleness-check

**Deliverables**: `src/models/resolve/**`, `src/models/complexity/**`, `src/models/cli/**`, `src/bin/aidlc-models.ts`,
`bin/aidlc-models`.

**Dependencies**: Depends on: model-config. Depended by: model-delegation.

**Estimated Complexity**: M

### Unit 3: model-delegation

**Description**: Executor selection (Orca worker, native subagent, session), launch arguments, hook enforcement of
role models, run records with usage, cost/quality report, and the wiring of AI-DLC skills, bolt types and project
rules.

**Assigned Requirements**: FR-8, FR-9, FR-10

**Stories**: executor-selection, orca-worker-launch, subagent-model-guard-hook, delegation-e2e-scenarios,
run-record-log, subagent-usage-capture, bolt-model-summary, cost-quality-report, bolt-plan-complexity-step,
construction-stage-delegation, verification-loop-role-models, session-model-recommendation,
init-model-discovery-step, project-model-rules-wiring

**Deliverables**: `src/models/delegate/**`, `src/models/runs/**`, `src/models/report/**`, hook branches, patch
`model-selection`, tdd-verified overlay update, `.claude/settings.json`, `memory-bank/model-selection.yaml`.

**Dependencies**: Depends on: model-resolution. Depended by: model-selection-docs.

**Estimated Complexity**: L

### Unit 4: model-selection-docs

**Description**: Bilingual guide and configuration reference, README update, and the cost/quality measurement
procedure.

**Assigned Requirements**: FR-13

**Stories**: model-selection-guide, model-configuration-reference, readme-model-selection, measurement-procedure

**Deliverables**: `docs/{en,ru}/model-selection/**`, `README.md`, `README.ru.md`.

**Dependencies**: Depends on: model-delegation. Depended by: none.

**Estimated Complexity**: S

## Requirement-to-Unit Mapping

- **FR-1** Tier and effort model -> `model-config`
- **FR-2** Built-in stage catalogue -> `model-config`
- **FR-3** Bolt complexity assessment -> `model-resolution` (planning step wiring: story `bolt-plan-complexity-step` in `model-delegation`)
- **FR-4** Project rules artifact -> `model-config`
- **FR-5** Personal settings artifact -> `model-config`
- **FR-6** Deterministic resolution -> `model-resolution`
- **FR-7** Unavailable models -> `model-resolution`
- **FR-8** Delegation through subagents and Orca workers -> `model-delegation`
- **FR-9** Run records -> `model-delegation`
- **FR-10** Cost and quality report -> `model-delegation`
- **FR-11** Validation and diagnostics -> `model-resolution`
- **FR-12** Legacy `executor` field migration -> `model-resolution`
- **FR-13** Documentation -> `model-selection-docs`
- **FR-14** Model discovery at AI-DLC initialization -> `model-resolution` (init skill wiring: story `init-model-discovery-step` in `model-delegation`)

## Unit Dependency Graph

```text
model-config ──► model-resolution ──► model-delegation ──► model-selection-docs
```
