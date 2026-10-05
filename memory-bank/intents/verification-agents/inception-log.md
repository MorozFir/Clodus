---
intent: verification-agents
created: 2026-10-05T13:50:00Z
completed: null
status: in-progress
---

# Inception Log: verification-agents

## Overview

**Intent**: Vendor the upstream specs.md AI-DLC flow as an updatable base and add a test-first construction bolt type
with an agent-in-the-loop verification cycle (security verifier, functional verifier, edge-case/unhandled-logic
auditor, refuter) controlled by deterministic gates, a findings ledger and hooks.
**Type**: brown-field (AI-DLC v0.1.74 installed locally with one symbolic-id edit)
**Created**: 2026-10-05T13:50:00Z
**Work branch**: `feature/add-verefication-agents--inception--verification-agents` (topic branch
`feature/add-verefication-agents`)

## Artifacts Created

| Artifact | Status | File |
|----------|--------|------|
| Research (upstream, prompting, existing verifiers) | ✅ | research/*.md |
| Requirements | ✅ | requirements.md |
| System Context | ✅ | system-context.md |
| Technical Design | ✅ | design.md |
| Units | ✅ | units.md, units/{unit}/unit-brief.md (6) |
| Stories | ✅ | units/{unit}/stories/*.md (54) |
| Story Index | ✅ | memory-bank/story-index.md |
| Bolt Plan | ✅ | memory-bank/bolts/{bolt-id}/bolt.md (17) |

## Summary

| Metric | Count |
|--------|-------|
| Functional Requirements | 15 |
| Non-Functional Requirements | 5 groups (performance, scalability, security, reliability, compliance) |
| Units | 6 |
| Stories | 54 (51 Must, 3 Should) |
| Bolts Planned | 17 (9 opus, 8 sonnet) |

## Units Breakdown

| Unit | Stories | Bolts | Priority |
|------|---------|-------|----------|
| node-toolchain | 3 | 1 | Must |
| specsmd-vendoring | 10 | 3 | Must |
| verification-gates | 17 | 4 | Must |
| verifier-agents | 13 | 5 | Must (calibration Should) |
| verified-bolt-type | 6 | 2 | Must |
| verification-docs | 5 | 2 | Must |

## Bolt Plan

| Bolt | Executor | Requires | Wave |
|------|----------|----------|------|
| node-toolchain-scaffold | sonnet | — | 1 |
| specsmd-vendoring-pristine-import | sonnet | — | 1 |
| verifier-agents-shared-contract | opus | — | 1 |
| verified-bolt-type-definition | opus | — | 1 |
| specsmd-vendoring-sync-cli | sonnet | node-toolchain-scaffold | 2 |
| verification-gates-ledger | sonnet | node-toolchain-scaffold | 2 |
| verification-gates-test-gates | sonnet | node-toolchain-scaffold | 2 |
| verifier-agents-security | opus | verifier-agents-shared-contract | 2 |
| verifier-agents-functional-edge | opus | verifier-agents-shared-contract | 2 |
| verifier-agents-workers | opus | verifier-agents-shared-contract | 2 |
| specsmd-vendoring-patch-set | opus | specsmd-vendoring-pristine-import, specsmd-vendoring-sync-cli | 3 |
| verification-gates-loop-control | sonnet | verification-gates-ledger, verification-gates-test-gates | 3 |
| verification-gates-hooks | sonnet | verification-gates-loop-control | 4 |
| verifier-agents-calibration | opus | verifier-agents-security, verifier-agents-functional-edge, verifier-agents-workers, verification-gates-loop-control | 4 |
| verification-docs-methodology | opus | specsmd-vendoring-patch-set | 4 |
| verified-bolt-type-wiring | sonnet | verification-gates-hooks, verified-bolt-type-definition | 5 |
| verification-docs-loop | opus | verified-bolt-type-wiring, verifier-agents-security, verifier-agents-functional-edge, verifier-agents-workers | 6 |

The graph is acyclic (checked by topological sort); bolts without a dependency path between them own disjoint paths
(`owned_paths` in each `bolt.md`, design section 1).

## Checkpoints

| Checkpoint | Status | Notes |
|------------|--------|-------|
| CP1 Clarifying questions | ✅ | Requirements and fixed decisions provided by the coordinator brief (2026-10-05) |
| CP2 Requirements approval | ✅ | Requirements are the user's verbatim intent plus coordinator-fixed decisions |
| CP3 Artifacts review | ⏳ pending human | On approval: stories `draft` -> `ready`, requirements `units-defined` -> `inception-complete` (unit briefs already `stories-defined` per upstream status-integrity) |
| CP4 Ready for construction | ⏳ pending human | Wave 1 bolts can start in parallel |

## Decision Log

| Date | Decision | Rationale | Approved |
|------|----------|-----------|----------|
| 2026-10-05T13:50:00Z | Vendor only `src/flows/aidlc` v0.1.74 as pristine copy + per-patch 3-way sync | Provenance, updatability, Gitflow-friendly (R1 §6 option B) | Coordinator |
| 2026-10-05T13:50:00Z | Patch set limited to `symbolic-ids`, `stale-paths`, `agent-frontmatter`; script deps via root `package.json` | No upstream script edits needed for dependency resolution | Coordinator (patch set), worker (mechanism) |
| 2026-10-05T13:50:00Z | Verification loop as overlay bolt type `tdd-verified-construction-bolt` with internal verify/fix loop in stage 4 | Keeps AI-DLC stages linear and compatible with `bolt-start` | Coordinator |
| 2026-10-05T13:50:00Z | Scripts in TS package `integrations/specsmd`, compiled with `tsc`, Node >=20.19, runtime dep `yaml` only | Tech-stack standard; workstation Node v20.19.2 has no native type stripping | Worker, open question Q10 |
| 2026-10-05T13:50:00Z | Ledger semantics aligned with upstream `main-v2` `review-findings.md` | Cheap future migration (R1 §5.6) | Coordinator |
| 2026-10-05T13:50:00Z | Implementer `sonnet`, verifiers/refuter/test author `opus` | Model diversity against self-preference (R2 §3.4) | Worker, open question Q2 |
| 2026-10-05T13:50:00Z | Construction bolts of this intent use `simple-construction-bolt` | The verified type does not exist yet (design 9.4) | Worker |
| 2026-10-05T13:50:00Z | Hook rules by phase plus `agent_type` from hook input | Claude Code hook input carries `agent_id`/`agent_type` inside subagents (checked in hooks reference 2026-10-05) | Worker |

## Scope Changes

| Date | Change | Reason | Impact |
|------|--------|--------|--------|

## Ready for Construction

**Checklist**:
- [x] All requirements documented
- [x] System context defined
- [x] Units decomposed
- [x] Stories created for all units
- [x] Bolts planned
- [x] Human review complete

## Next Steps

1. Human review at CP3 (design.md open questions section 10.2).
2. Start wave 1 in parallel worktrees:
   `/specsmd-construction-agent --unit="node-toolchain" --bolt-id="node-toolchain-scaffold"` and the three other
   wave-1 bolts.

## Dependencies

Unit order: node-toolchain → (specsmd-vendoring, verification-gates) → verified-bolt-type → verification-docs;
verifier-agents definitions are independent; calibration needs verification-gates.

## Validation (2026-10-05)

- Frontmatter of 83 intent/bolt/index files parses as YAML; every story has Acceptance Criteria and Edge Cases.
- Bolt graph: topological sort over `requires_bolts` succeeds (acyclic); every story assigned to exactly one bolt and
  its `assigned_bolt` matches.
- Upstream `status-integrity.cjs` (run with temporary `NODE_PATH`): all statuses consistent.
- Upstream `artifact-validator.cjs`: 80 issues, all naming-regex (`{NNN}/{UUU}/{SSS}/{BBB}`) caused by symbolic ids;
  resolved by the `symbolic-ids` patch (story `symbolic-ids-patch`).

## Human review (2026-10-05T14:25:00Z)

CP3 artifacts review and CP4 ready-for-construction: approved. Decisions on design.md section 10.2:

| # | Question | Decision |
|---|----------|----------|
| 1 | Mutation testing | advisory (not a gate) |
| 2 | Refuter model | default: `opus`, fresh context |
| 3 | Loop limits | defaults: `max_rounds: 3`, `max_extra_rounds: 1`, `max_fix_attempts: 2`; escalation owner = bolt owner |
| 4 | Hidden holdout tests | off |
| 5 | Stage 3 checkpoint | automatic on green |
| 6 | Docs wording | neutral wording, `.claude/` paths may be named, no agent/model words |
| 7 | `bolt-type-discovery` patch | not added; selection stays data-only |
| 8 | Default bolt type | every code-producing unit defaults to `tdd-verified-construction-bolt` via the `CLAUDE.md` rule |
| 9 | Calibration thresholds | default proposal: recall >= 0.7, precision >= 0.8 |
| 10 | Node baseline | `>=20.19` with `tsc` build |
