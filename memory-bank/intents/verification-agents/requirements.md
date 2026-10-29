---
intent: verification-agents
phase: inception
status: complete
created: 2026-10-05T13:50:00.000Z
updated: 2026-10-08T18:09:41.000Z
git:
  schema: aidlc-git-state/v2
  topic_branch: null
  target_branch: dev
  topic_worktree: null
---

# Requirements: verification-agents

## Intent Overview

Bring the AI-DLC methodology of specs.md into the repository as an updatable vendored base and extend its
construction phase with a test-first, agent-in-the-loop verification cycle: tests are written first, code is written
to pass them, independent verifier agents (security, functional, bug/unhandled-logic auditor) check the result, and
on findings the tests and code are extended and everything is re-verified, within bounded rounds and with human
checkpoints. The design follows current prompting and agent-organization practice and reuses license-compatible
verifier prompts. The base AI-DLC must remain compatible with upstream specs.md and updatable from it.

Original user requirements (translated, verbatim intent):

1. Copy into this repository from the official specs.md repository only the part responsible for the AI-DLC
   methodology.
2. Study in detail how the methodology works (done in `research/`; reflect it in documentation).
3. Implement an agent-in-loop mechanism in AI-DLC construction: tests first, then code, then verifier agents;
   verifiers: security verifier, functional verifier, auditor of potential bug spots and unhandled logic cases; on
   findings, tests and code are extended again and everything is re-verified.
4. Use the most advanced current prompting and agent-organization techniques and reuse/adapt the most effective
   existing agents where licenses allow.
5. Everything stays compatible with current AI-DLC specs.md; the base AI-DLC remains updatable from upstream.

Technical design: `design.md`. Research: `research/upstream-specsmd-aidlc.md`,
`research/prompting-and-agent-architecture.md`, `research/existing-verifier-agents.md`.

## Business Goals

| Goal | Success Metric | Priority |
|------|----------------|----------|
| Auditable, updatable AI-DLC base | `aidlc-sync verify` passes; an upgrade to a newer upstream tag completes with only patch-related conflicts | Must |
| Fewer defects reach review | Seeded-defect calibration: recall and precision per verifier role measured and reported | Must |
| Tests are an approved oracle that code cannot bend | Zero undetected modifications of locked tests in E2E tamper scenarios | Must |
| Bounded, predictable loop cost | Every verified bolt terminates in `done` or a human escalation within `max_rounds` | Must |
| Team understands the methodology | Bilingual docs (en/ru) for methodology, vendoring and the loop exist and are reviewed | Must |

---

## Functional Requirements

### FR-1: Vendored pristine AI-DLC upstream with provenance
- **Description**: The repository contains a byte-identical copy of upstream `src/flows/aidlc` at `v0.1.74` (commit
  `3a96c74`, tree `f668567`) under `vendor/specsmd/aidlc/`, plus `vendor/specsmd/UPSTREAM.yaml` with repository, tag,
  commit, tree id, npm checksum, per-file sha256 and mode, mapping, patch list and overlay list (design 3.2).
- **Acceptance Criteria**: git tree id of `vendor/specsmd/aidlc` equals the manifest `tree`; all 66 files listed with
  correct hashes; only the AI-DLC flow is vendored (no other upstream directories).
- **Priority**: Must
- **Related Stories**: import-pristine-upstream, write-provenance-manifest

### FR-2: Sync tool with verification, materialization and 3-way upgrade
- **Description**: `aidlc-sync` verifies pristine integrity and drift, materializes `.specsmd/aidlc/**` and
  `.claude/{commands,agents}/specsmd-*.md` from pristine + mapping + patches, and upgrades to a new upstream ref by
  per-patch rebase using `git merge-file`, with conflict state, `--continue` and `--abort` (design 3.5-3.8).
- **Acceptance Criteria**: commands and exit codes per design 3.6-3.7; upgrade over a synthetic upstream change
  produces the expected merged files or conflicts; interrupted runs leave the work tree unchanged.
- **Priority**: Must
- **Related Stories**: verify-pristine-and-drift, materialize-from-pristine, upgrade-with-three-way-merge,
  record-and-rebase-patches, sync-doctor-checks

### FR-3: Recorded upstream patch set
- **Description**: In-place changes to upstream-named files are limited to the named patches `symbolic-ids`,
  `stale-paths`, `agent-frontmatter`, each recorded as a patch file and manifest entry (design 3.4).
- **Acceptance Criteria**: no `{NNN}/{UUU}/{SSS}/{BBB}` ordinal naming remains in materialized files;
  `artifact-validator.cjs` accepts symbolic ids; command files reference existing paths; `.claude/agents/specsmd-*.md`
  have `name` frontmatter; `aidlc-sync verify` passes.
- **Priority**: Must
- **Related Stories**: symbolic-ids-patch, stale-paths-patch, agent-frontmatter-patch

### FR-4: Node toolchain and runnable upstream scripts
- **Description**: A TypeScript workspace package `integrations/specsmd` (strict, linted, tested) with shared CLI
  primitives, and a root `package.json` that makes `fs-extra` and `js-yaml` resolvable for
  `.specsmd/aidlc/scripts/*.cjs` (design 2).
- **Acceptance Criteria**: `npm ci && npm run check` succeeds on Node `>=20.19`; `node .specsmd/aidlc/scripts/bolt-complete.cjs`
  no longer fails with `Cannot find module`.
- **Priority**: Must
- **Related Stories**: workspace-scaffold, upstream-script-dependencies, shared-cli-primitives

### FR-5: Findings ledger with forward-only state machine
- **Description**: Verifier reports are validated, fingerprinted, deduplicated and merged into
  `verification/findings.json`; refuter verdicts are tallied in code; statuses `OPEN -> FIXED | REFUTED | ACCEPTED`
  are forward-only; `review-findings.md` is rendered deterministically (design 8).
- **Acceptance Criteria**: schemas and rules of design 8.1-8.5 enforced; property tests prove no transition out of a
  terminal status; golden render matches.
- **Priority**: Must
- **Related Stories**: findings-schema-validation, fingerprint-and-dedup, ledger-state-machine, triage-vote-tally,
  review-findings-render

### FR-6: Deterministic test gates
- **Description**: Red gate (tests fail for accepted reasons before implementation), test lock with additive-only
  epochs and tamper detection, green gate (build, typecheck, lint, tests, stability, changed-line coverage, optional
  mutation), driven by `memory-bank/verification.yaml` profiles (design 4.12-4.15).
- **Acceptance Criteria**: classification table 4.12 implemented for `go test -json` and vitest JSON; any change to a
  locked test file outside an extension/amendment yields exit 4; coverage computed on changed lines only.
- **Priority**: Must
- **Related Stories**: verification-config-profiles, red-gate-failure-classification, test-lock-and-tamper-check,
  green-gate-changed-line-coverage

### FR-7: Loop control and completion gate
- **Description**: Loop phases and transitions, termination decision (done/fix/escalate with reason codes), human
  disposition commands, SPEC_TEST_CONFLICT channel and `complete-check` before `bolt-complete.cjs` (design 4.3, 4.8,
  7).
- **Acceptance Criteria**: decision table 4.8 implemented in order; invalid phase transitions exit 2;
  `complete-check` fails when any completion condition is unmet.
- **Priority**: Must
- **Related Stories**: loop-state-and-phases, decide-termination, complete-check-gate, spec-test-conflict-channel

### FR-8: Hook enforcement entrypoints
- **Description**: `aidlc-hook` implements `pre-tool-use` (phase write guard, Bash guard, role restrictions,
  `bolt-complete.cjs` guard), `subagent-stop` (verifier output validation), `stop` (no silent stop mid-loop) and
  `session-start` (resume context) (design 6).
- **Acceptance Criteria**: every rule of design 6.3-6.5 covered by a hook contract test; inert without an active
  verified bolt; fail-closed policy for guarded writes on internal error.
- **Priority**: Must
- **Related Stories**: phase-write-guard-hook, bash-command-guard-hook, verifier-output-stop-hook,
  session-resume-context-hook

### FR-9: Verifier roles
- **Description**: Subagent definitions `aidlc-security-verifier`, `aidlc-functional-verifier`,
  `aidlc-edge-case-auditor` with shared protocol and findings-format skills and role checklists (design 5.1-5.5).
- **Acceptance Criteria**: each definition has `name`, `description`, `tools`, `model`, `maxTurns`, the section
  structure of 5.1, a do-not-report example, and produces `aidlc-findings/v1` output.
- **Priority**: Must
- **Related Stories**: findings-format-skill, verifier-common-protocol, security-verifier-agent,
  security-checklist-skill, functional-verifier-agent, edge-case-auditor-agent, edge-case-taxonomy-skill

### FR-10: Loop worker roles
- **Description**: Subagent definitions `aidlc-test-author`, `aidlc-implementer`, `aidlc-finding-refuter`
  (design 5.6-5.7).
- **Acceptance Criteria**: test author never writes implementation logic; implementer has the conflict channel and no
  verifier rubrics; refuter produces `aidlc-verdict/v1` with cited evidence.
- **Priority**: Must
- **Related Stories**: test-author-agent, implementer-agent, finding-refuter-agent

### FR-11: License-compliant reuse of existing verifier prompts
- **Description**: Adapted MIT/Apache-2.0 prompt text keeps notices and modification marks; sources are listed with
  pinned commits; proprietary sources are used as ideas only (design 5.8).
- **Acceptance Criteria**: `.claude/THIRD_PARTY_NOTICES.md` lists every adapted source; no text from NO-COPY sources.
- **Priority**: Must
- **Related Stories**: third-party-notices

### FR-12: Verifier calibration
- **Description**: Seeded-defect corpus with clean controls and a runbook that measures recall, precision and
  consistency per verifier role (design 5.9).
- **Acceptance Criteria**: at least 10 seeded fixtures and 3 clean controls with expected findings; one dated
  calibration report.
- **Priority**: Should
- **Related Stories**: seeded-defect-corpus, verifier-calibration-run

### FR-13: Verified bolt type definition and selection
- **Description**: Overlay bolt type `tdd-verified-construction-bolt` with five stages, stage templates, checkpoints
  and loop procedure; selection via `bolt.md` `type`, `unit-brief.md` `default_bolt_type` and a `CLAUDE.md` rule
  (design 4).
- **Acceptance Criteria**: `bolt-start` can execute the type without upstream edits; stage headings parse as
  `### Stage N: Name`; selection works without patching upstream skills.
- **Priority**: Must
- **Related Stories**: bolt-type-stages-and-checkpoints, stage-artifact-templates, bolt-type-selection-policy

### FR-14: Project wiring and end-to-end validation
- **Description**: `.claude/settings.json` hooks, `memory-bank/verification.yaml` with Go and TS profiles, and E2E
  scenario tests of the loop with scripted role outputs (design 6.1, 4.15, 9.3).
- **Acceptance Criteria**: all E2E scenarios of design 9.3 pass in `npm run check`.
- **Priority**: Must
- **Related Stories**: hooks-settings-wiring, project-verification-config, loop-e2e-scenarios

### FR-15: Bilingual documentation
- **Description**: `docs/en` and `docs/ru` (identical content) for the AI-DLC methodology as used here, vendoring and
  upgrade, the verification loop, roles and configuration; `README.md` and `README.ru.md` updated (CLAUDE.md §5-§6).
- **Acceptance Criteria**: mirrored files with the same names; content reviewed for parity; no agent/model wording in
  docs and README (CLAUDE.md §1).
- **Priority**: Must
- **Related Stories**: aidlc-methodology-guide, vendoring-upgrade-guide, verification-loop-guide,
  verifier-roles-reference, readme-bilingual-update

---

## Non-Functional Requirements

### Performance
| Requirement | Metric | Target |
|-------------|--------|--------|
| Hook latency | p95 per `pre-tool-use` call (excluding `complete-check`) | < 300 ms |
| Gate overhead | `ingest`, `tally`, `decide`, `render` on 200 findings | < 2 s each |
| Sync verify | full `aidlc-sync verify` | < 5 s |

### Scalability
| Requirement | Metric | Target |
|-------------|--------|--------|
| Ledger size | findings per bolt | up to 1,000 without degradation beyond targets above |
| Parallel bolts | active verified bolts per worktree | correct (most restrictive) behavior with >1 |

### Security
| Requirement | Standard | Notes |
|-------------|----------|-------|
| Locked tests cannot be modified unnoticed | hash lock + hooks | tamper exit 4 in green and complete-check |
| Verifier roles are read-only | tool allowlists + hook | writes only to own output file |
| No command shell interpolation | `spawn` with argument arrays | config commands are arrays |
| Repository text treated as data | role protocol | prompt-injection reported, not followed |

### Reliability
| Requirement | Metric | Target |
|-------------|--------|--------|
| Atomic state writes | interrupted command | no partially written JSON/Markdown |
| Idempotency | repeated `verify`, `render`, `status`, `decide` | identical output |
| Determinism | gate and sync outputs | byte-identical for identical inputs |

### Compliance
| Requirement | Standard | Notes |
|-------------|----------|-------|
| Third-party prompt licenses | MIT, Apache-2.0 §4 | notices, modification marks |
| Repository rules | CLAUDE.md §1-§6 | no agent attribution, bilingual comments/docs, symbolic ids |

---

## Constraints

### Technical Constraints

**Project-wide standards**: loaded from `memory-bank/standards/` by the construction agent.

**Intent-specific constraints**:
- Upstream-named files may differ from upstream only by recorded patches (design 3.4).
- Scripts are TypeScript in `integrations/specsmd/`; runtime dependency `yaml` only; Node `>=20.19`; git `>=2.40`.
- No new Go module in this intent.
- Code and documentation contain no agent/LLM/assistant wording (CLAUDE.md §1); use "verifier role", "worker role".
- Parallel construction requires disjoint file ownership as listed in design section 1.

### Business Constraints
- Base AI-DLC must stay updatable from upstream specs.md without manual re-application of changes.

---

## Assumptions

| Assumption | Risk if Invalid | Mitigation |
|------------|-----------------|------------|
| Upstream AI-DLC v1 stays structurally stable (frozen since 2026-01-24) | larger merges on upgrade | per-patch rebase with conflicts surfaced |
| Claude Code hook inputs keep `cwd`, `agent_id`, `agent_type` | role rules cannot distinguish callers | contract tests; fallback to phase-only rules |
| Subagent frontmatter `hooks` with Stop -> SubagentStop conversion stays supported | output validation weaker | global `SubagentStop` hook in settings as primary path |
| Teams run Node `>=20.19` and npm | scripts unavailable | launcher message, fail-closed guard |

---

## Open Questions

| Question | Owner | Due Date | Resolution |
|----------|-------|----------|------------|
| Mutation testing advisory vs gate; allowed tools | human (tech lead) | before `verification-gates-test-gates` | Pending (default advisory) |
| Refuter model family | human | before `verifier-agents-workers` | Pending (default opus) |
| Loop limits (`max_rounds` 3, extra 1, fix attempts 2) | human | before `verification-gates-loop-control` | Pending |
| Hidden holdout tests | human | before `verifier-agents-functional-edge` | Pending (default off) |
| Stage 3 checkpoint auto vs human | human | before `verified-bolt-type-definition` | Pending (default auto) |
| Docs wording vs CLAUDE.md §1 | human | before `verification-docs-*` | Pending (default neutral wording) |
| Patch `bolt-type-discovery` | human | before `specsmd-vendoring-patch-set` | Pending (default no) |
| Default bolt type for all code units | human | before `verified-bolt-type-definition` | Pending |
| Calibration thresholds | human | before `verifier-agents-calibration` | Pending |
| Node baseline 20.19 + build vs Node 24 | human | before `node-toolchain-scaffold` | Pending (default 20.19 + build) |
