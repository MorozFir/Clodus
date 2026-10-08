---
intent: verification-agents
created: 2026-10-05T13:50:00Z
completed: 2026-10-08T18:09:41Z
status: complete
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
| CP3 Artifacts review | ✅ | Approved in the human review of 2026-10-05T14:25:00Z (section "Human review"). On approval: stories `draft` -> `ready`, requirements `units-defined` -> `inception-complete` (unit briefs already `stories-defined` per upstream status-integrity) |
| CP4 Ready for construction | ✅ | Approved in the human review of 2026-10-05T14:25:00Z (section "Human review"). Wave 1 bolts can start in parallel |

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

## Construction closure (2026-10-08)

Construction of the intent is complete; the intent status in `requirements.md` is `complete`.

**Scope**: 17 bolts planned at inception, 20 bolts executed (3 appended by `bolt-replan`:
`verification-gates-review-fixes`, `verifier-agents-tuning`, `verification-docs-design-sync`); 76 stories (54 at
inception, 22 appended; 63 Must, 13 Should), all `complete`; 6 units `complete`. All bolts used
`simple-construction-bolt` (design 9.4).

**Final review of the intent, round 1** (topic branch tree `f66b9ed`, base `dev` `8c7218a`): the verifier and refuter
roles ran with a `sonnet` override instead of the defined `opus` (the `opus` run stopped on API session and weekly
limits; override approved by the coordinator). 25 candidates after deduplication, 20 triaged (28 verdicts), 12 confirmed
(final severity 5 high, 3 medium, 4 low), 8 refuted, 5 low findings not triaged. Fixes: F1 (`attack: null` rejected by
the gate) in `verifier-agents-calibration`; F2-F12 (Bash guard redirects, hook root, profile test commands, `cd`
tracking, diff prefixes, red gate plan criteria, upgrade state, symbolic links, idempotent `ingest`, locked test
support files, shell wrapper options) in `verification-gates-review-fixes`, each with a failing-first test. Decisions
on the review notes: N1 fixed with F1; N2 calibration bolt completed and merged; N3 deferred (follow-up); N4 trust model
documented (design 4.15, configuration reference 3.6); N5 `--source dir` fixed, other questions open; N6 not addressed
(per-bolt reviews are the design scope). This review is the "Code reviewed" record of every bolt.

**Calibration** (thresholds: recall >= 0.7 on seeded defects, precision >= 0.8 on clean controls; 16 fixtures; run 1
before tuning, run 2 after the tuning of the functional verifier and the refuter and the label review of run 1):

| Role | Recall run 1 | Precision run 1 | Recall run 2 | Precision run 2 | Meets thresholds (run 1 / run 2) |
|------|--------------|-----------------|--------------|-----------------|----------------------------------|
| security | 1.00 | 1.00 | 0.83 | 1.00 | yes / yes |
| functional | 1.00 | 0.25 | 1.00 | 1.00 | no / yes |
| edge-case | 0.80 | 0.50 | 1.00 | 0.50 | no / no |

Refuter agreement with labels: 0.71 (run 1), 0.94 (run 2). pass^3 not measured. Reports:
`memory-bank/verification-calibration/reports/2026-10-06-calibration.md` and `2026-10-08-calibration.md`. Human
decision (2026-10-08, through the coordinator): thresholds kept; `tdd-verified-construction-bolt` stays the default
bolt type for code-producing units although the edge-case auditor misses the precision threshold.

**Follow-ups** (details in `design.md` section 10.3): N3 integrity hash of `state.json` and `findings.json` checked by
`complete-check`; pass^3 runs on the calibration subset; human decision on the proposed labels of the report
2026-10-08; growth of the security seeded set; role model and `maxTurns` for intent-wide reviews; open questions of the
final review (assertion value changes under the lock, re-reported `ACCEPTED` fingerprints, `convergence-low`
suppression, untriaged low findings).

**Documentation**: `design.md` aligned with the implementation ("Changed in construction" notes); bilingual
documentation in `docs/{en,ru}/aidlc/` and `docs/{en,ru}/verification/`, `README.md`, `README.ru.md`.
