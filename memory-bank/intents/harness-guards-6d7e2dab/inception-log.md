---
intent: harness-guards-6d7e2dab
created: 2026-11-06T15:24:57Z
completed: 2026-11-06T16:31:22Z
status: complete
---

# Inception Log: harness-guards-6d7e2dab

## Overview

**Intent**: Close gaps of the agent harness before the rest of the ECC adoption program.
**Type**: brown-field
**Created**: 2026-11-06T15:24:57Z

## Program

The developer accepted the whole adoption list on 2026-11-06. All intents of the program run on the topic branch
`feature/ecc-adoption` (developer decision: a separate branch, nothing on `dev`). Order follows dependencies:

1. `harness-guards` (this intent): gate MCP write tools, test suite after integration, secret scan in git hooks,
   spending limit per bolt, approval bound to a content hash, third-party notices, stale documentation, image digest
   pin in `deploy/compose.yaml`.
2. Verifier registry: replace the hardcoded roles (`gate/ledger/types.ts`, `gate/loop/types.ts`, `validate.ts`,
   `triage.ts`, findings schema, model catalogue, hook types) with data; a skill that creates additional verifier
   agents for the methodology; choice of active verifiers before an intent starts; execution on Claude, Codex or both;
   new defect classes; calibration holdout.
3. MR review: whole-branch review before publish, structured debate between agents, automatic review through Orca
   automations, modes Claude only, Codex only and both, GitHub and GitLab, own and foreign MRs. Foreign code is read
   through `git diff` and `git show` only; no agent runs on the MR branch and its tests are not executed.
4. Researcher: more skills and tools, mandatory use in the specification stages.
5. Specification quality: `brownfield-retrospective`, `inherit-legacy-style`, acceptance criteria rubric at
   Checkpoint 3, plan review, ADR trigger, Jira path.
6. Memory: Memory Vault replaces mem0; `memory-bank/standards/data-stack.md`, `tech-stack.md` and
   `system-architecture.md` are rewritten.
7. Knowledge and documentation: agent wiki, `spec-miner`, document registry, retrieval gates for RAG.

## Decisions

| Date | Decision | Source |
|------|----------|--------|
| 2026-11-06 | Memory Vault replaces mem0 | Developer |
| 2026-11-06 | MR review supports GitHub and GitLab | Developer |
| 2026-11-06 | MR review covers own and foreign MRs | Developer |
| 2026-11-06 | Autonomy level of this intent: `assisted` | Developer |
| 2026-11-06 | One topic branch for the program: `feature/ecc-adoption` | Developer |
| 2026-11-06 | MCP: deny by default, read-only allow-list | Developer, Checkpoint 1 |
| 2026-11-06 | Project suite after each integrate and before the MR | Developer, Checkpoint 1 |
| 2026-11-06 | Cost limit warns only, nothing stops | Developer, Checkpoint 1 |
| 2026-11-06 | Secret scan: own rules always, `gitleaks` when installed | Developer, Checkpoint 1 |
| 2026-11-06 | Human confirmation of an MCP write is deny plus a one-shot grant, not hook `ask` | Researcher report, Checkpoint 1 |

## Open points

Codex CLI was not on `PATH` on 2026-11-06; the Codex modes of intents 2 and 3 need it installed and logged in.

## Summary

- **Functional Requirements**: 16
- **Non-Functional Requirements**: 4 groups
- **Units**: 7
- **Stories**: 24
- **Bolts Planned**: 11

Checkpoint 2 and Checkpoint 3 approved by the developer on 2026-11-06.

## Ready for Construction

**Checklist**:
- [x] All requirements documented
- [x] System context defined
- [x] Units decomposed
- [x] Stories created for all units
- [x] Bolts planned
- [x] Human review complete

## Next Steps

Integrate `integration-suite-run-6d7e2dab` first in wave 1: the suite applies to the bolts integrated after it.

## Replan

2026-11-06T17:06:29Z: developer accepted bolt `worker-launch-fixes-6d7e2dab` (FR-17, unit `worker-launch`, 4 stories) after the first worker failed to start. The unstarted bolts of wave 1 now require it.

2026-11-06T18:39:51Z: developer decided at CP-C of `worker-launch-fixes-6d7e2dab` to fix the four deferred mediums before any later bolt; bolt `worker-launch-hardening-6d7e2dab` added (FR-18, 5 stories) and required by every later bolt.

2026-11-06T18:57:22Z: at CP-C of `integration-suite-run-6d7e2dab` the fix pass refused a confirmed high finding by category. Developer approved a blocking follow-up: bolt `integration-suite-hardening-6d7e2dab` (FR-19, 5 stories).

2026-11-06T20:18:18Z: developer decided: no abort of `worker-launch-hardening-6d7e2dab` (it continues without new stub files), and the random failure of `discover.test.ts` must be fixed. Bolt `integration-suite-discover-stability-6d7e2dab` added (FR-20), required by every later bolt.
