---
unit: model-config
intent: model-selection
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-10-09T12:52:00.000Z
updated: 2026-10-09T13:40:00.000Z
---

# Unit Brief: model-config

## Purpose

Configuration of model selection: ordered tier/effort/complexity scales, client profiles, the built-in stage catalogue, committed project rules and git-ignored personal settings, with protection of the personal file.

## Scope

### In Scope
- Schemas `aidlc-models-catalog/v1`, `aidlc-models/v1`, `aidlc-models-local/v1` and their loaders
- `.specsmd/aidlc/model-catalog.yaml` (overlay) with stage defaults and `claude-code`/`codex` capability descriptors (no model ids)
- Catalogue coverage test against AI-DLC definitions
- `.gitignore` entry and guard rule for the personal file

### Out of Scope
- Resolution algorithm (model-resolution)
- Delegation and records (model-delegation)

---

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-1 | Tier and effort model | Must |
| FR-2 | Built-in stage catalogue | Must |
| FR-4 | Project rules artifact | Must |
| FR-5 | Personal settings artifact | Must |

---

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| Tier | ordered capability class | name, order |
| Effort | ordered reasoning level | name, order |
| ClientProfile | client models per tier | executor_kinds, orca_agent, tiers, effort, native_model_pattern |
| StageEntry | catalogue default | key, tier or by_complexity, effort, interactive |
| ProjectRules | committed rules | default_client, on_unavailable, clients, stages, constraints, prices |
| PersonalSettings | local settings | client, executor, available/unavailable models, clients, tiers, stages |

### Key Operations
| Operation | Description | Inputs | Outputs |
|-----------|-------------|--------|---------|
| load | read and validate a layer | path | typed layer or exit 5 |
| mergeProfiles | catalogue + overrides | profiles | effective profiles |
| checkCoverage | catalogue vs definitions | catalogue, definition files | missing/orphan keys |

---

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 7 |
| Must Have | 7 |
| Should Have | 0 |
| Could Have | 0 |

### Stories

| Story ID | Title | Priority | Status |
|----------|-------|----------|--------|
| tier-effort-scales | Tier effort scales | Must | Planned |
| client-profiles | Client profiles | Must | Planned |
| project-rules-file | Project rules file | Must | Planned |
| personal-settings-file | Personal settings file | Must | Planned |
| local-settings-commit-guard | Local settings commit guard | Must | Planned |
| built-in-stage-catalogue | Built in stage catalogue | Must | Planned |
| catalogue-coverage-check | Catalogue coverage check | Must | Planned |

---

## Technical Context

- Toolkit: existing TypeScript workspace `integrations/specsmd` (standards: `memory-bank/standards/`).
- File ownership per bolt: `design.md` section 1.

## Success Criteria

- All stories' acceptance criteria pass; `npm run check -w integrations/specsmd` and `aidlc-sync verify` green.

**Estimated Complexity**: M
