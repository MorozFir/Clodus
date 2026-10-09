---
intent: model-selection
created: 2026-10-09T12:30:22Z
completed: 2026-10-09T13:20:00Z
status: complete
---

# Inception Log: model-selection

## Overview

**Intent**: Assign tiers of LLM models and reasoning effort to AI-DLC stages through built-in defaults, project rules
and personal settings; assess bolt complexity and delegate stages to models of the resulting tier; record every
delegation for cost and quality measurement.
**Type**: brown-field
**Created**: 2026-10-09T12:30:22Z

## Artifacts Created

| Artifact | Status | File |
|----------|--------|------|
| Requirements | ✅ | requirements.md |
| System Context | ✅ | system-context.md |
| Technical Design | ✅ | design.md |
| Units | ✅ | units.md, units/{model-config,model-resolution,model-delegation,model-selection-docs}/unit-brief.md |
| Stories | ✅ 38 | units/*/stories/*.md |
| Bolt Plan | ✅ 9 | memory-bank/bolts/model-*/bolt.md |

## Summary

| Metric | Count |
|--------|-------|
| Functional Requirements | 14 |
| Non-Functional Requirements | 4 groups |
| Units | 4 |
| Stories | 38 (31 Must, 7 Should) |
| Bolts Planned | 9 |

## Checkpoints

| Checkpoint | Status | Date |
|------------|--------|------|
| CP1 Clarifying questions | ✅ answered | 2026-10-09T12:30:22Z |
| CP2 Requirements review | ✅ approved | 2026-10-09T12:52:00Z |
| CP3 Artifacts review | ✅ approved | 2026-10-09T13:20:00Z |
| CP4 Ready for construction | ✅ approved with a change (model discovery) | 2026-10-09T13:40:00Z |

## Decision Log

| Date | Decision | Rationale | Approved |
|------|----------|-----------|----------|
| 2026-10-09T12:30:22Z | Abstract tiers `fast < standard < deep` and abstract effort `low..max`, mapped per client profile | Support for several clients and providers (CP1 answer 1) | Yes (CP1) |
| 2026-10-09T12:30:22Z | Built-in stages have default tiers; project and personal layers may override; project constraints bound overrides | CP1 answers 2 and 3 | Yes (CP1) |
| 2026-10-09T12:30:22Z | Dedicated artifacts `memory-bank/model-selection.yaml` and git-ignored `memory-bank/model-selection.local.yaml` | CP1 answer 3: separate AI-DLC settings artifact | Yes (CP2) |
| 2026-10-09T12:30:22Z | Complexity assessed per bolt; stage dimension via the fixed catalogue; story only as rubric input; runtime per-task rejected | Granularity analysis in requirements.md | Yes (CP2) |
| 2026-10-09T12:30:22Z | Delegation via Orca workers when reachable, otherwise native subagents; interactive dialogue stays in the main session | CP1 answer 5; a session cannot switch its own model | Yes (CP2) |
| 2026-10-09T12:30:22Z | No automatic tier escalation; every delegation recorded in `model-runs.jsonl` | CP1 answer 6 | Yes (CP1) |
| 2026-10-09T12:52:00Z | Default `on_unavailable: nearest-higher` | No objection at CP2; quality first | Yes (CP2) |
| 2026-10-09T12:52:00Z | FR-2 compatibility stated at complexity `medium` | Complexity mapping of `verify.*` roles would otherwise change today's models | Yes (CP3) |
| 2026-10-09T12:52:00Z | 4 units, 8 bolts; code bolts `tdd-verified-construction-bolt`, wiring and docs `simple-construction-bolt` | CLAUDE.md §7; wiring changes patches, overlays and configuration only | Yes (CP3) |
| 2026-10-09T12:52:00Z | Bolt `models` blocks written by hand with the design 4 rubric | `aidlc-models complexity` is delivered by `model-resolution-cli` | Yes (CP3) |
| 2026-10-09T13:20:00Z | Q1: "model", "tier", "effort", "client profile" allowed in code and docs; no LLM/AI/agent/assistant wording | Feature cannot be described otherwise; CLAUDE.md §1 intent kept | Yes (CP3) |
| 2026-10-09T13:20:00Z | Q2: default stage table of design section 3 accepted | No objection | Yes (CP3) |
| 2026-10-09T13:20:00Z | Q3: Codex profile `gpt-6-astra`/`gpt-6.1-sol` (deep), `gpt-6.1-sol`/`gpt-6-sol` (standard), `gpt-6-luna` (fast); effort strings verified in `model-config-catalog` | Official Codex models page, 2026-10-09; gpt-5.x retired or retiring | Yes (CP3) |
| 2026-10-09T13:20:00Z | Q4: `updatedInput` on `Agent` verified on Claude Code 2.1.295 (requested `sonnet`, ran `claude-haiku-5-5`); subagent transcript carries model and usage | Empirical check with a temporary hook | Yes (CP3) |
| 2026-10-09T13:20:00Z | Q5: measurement on three completed bolts, all-`deep` vs defaults; procedure in docs bolt, execution in Operations | Real token cost | Yes (CP3) |
| 2026-10-09T13:40:00Z | Model ids are not hard-coded; they are discovered at AI-DLC initialization (`project-init` step, `model-setup` skill, personal discovery) and stored in project and personal settings; catalogue holds capability descriptors only | CP4 instruction of the product owner | Yes (CP4) |

## Scope Changes

| Date | Change | Reason | Impact |
|------|--------|--------|--------|
| 2026-10-09T13:40:00Z | Added FR-14 model discovery; FR-1, FR-2, FR-4 adjusted | CP4: discovery at initialization instead of hard-coded ids | +5 stories, +1 bolt (`model-resolution-discovery`); `model-delegation-aidlc-wiring` gains `init-model-discovery-step` |

## Ready for Construction

**Checklist**:
- [x] All requirements documented
- [x] System context defined
- [x] Units decomposed
- [x] Stories created for all units
- [x] Bolts planned
- [x] Human review complete

## Next Steps

1. Merge the inception work branch into `feature/model-selection`
2. Start construction with unit `model-config`, bolt `model-config-schema`
3. Execute: `/specsmd-construction-agent --unit="model-config" --bolt-id="model-config-schema"`

## Dependencies

```text
model-config-schema ─► model-config-catalog ─► model-resolution-core ─► model-resolution-cli ─┬─► model-delegation-executors ───┬─► model-delegation-aidlc-wiring ─► model-selection-docs-guide
                                                                                              ├─► model-delegation-run-records ─┤
                                                                                              └─► model-resolution-discovery ───┘
```
