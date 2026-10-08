---
intent: verification-agents
phase: inception
status: units-decomposed
updated: 2026-10-08T18:04:21Z
---

# verification-agents - Unit Decomposition

## Units Overview

This intent decomposes into 6 units. File ownership per unit and bolt is fixed in `design.md` section 1 so that
bolts without a dependency path between them can run in parallel worktrees.

### Unit 1: node-toolchain

**Description**: TypeScript workspace package `integrations/specsmd`, root `package.json` (workspaces, upstream
script dependencies), shared CLI primitives, POSIX launchers.

**Assigned Requirements**: FR-4

**Stories**:

- workspace-scaffold
- upstream-script-dependencies
- shared-cli-primitives

**Deliverables**: `package.json`, `package-lock.json`, `.gitignore` entries, `integrations/specsmd/{package.json,
tsconfig.json,eslint.config.js,vitest.config.ts,.prettierrc.json}`, `integrations/specsmd/bin/*`,
`integrations/specsmd/src/shared/**`

**Dependencies**: Depends on: none. Depended by: specsmd-vendoring, verification-gates.

**Estimated Complexity**: S

### Unit 2: specsmd-vendoring

**Description**: Pristine upstream copy with provenance manifest, `aidlc-sync` CLI, recorded patch set and
materialized AI-DLC files.

**Assigned Requirements**: FR-1, FR-2, FR-3

**Stories**:

- import-pristine-upstream
- write-provenance-manifest
- verify-pristine-and-drift
- materialize-from-pristine
- upgrade-with-three-way-merge
- record-and-rebase-patches
- sync-doctor-checks
- symbolic-ids-patch
- stale-paths-patch
- agent-frontmatter-patch

**Deliverables**: `vendor/specsmd/**`, `integrations/specsmd/src/vendor/**`, `src/bin/aidlc-sync.ts`,
materialized `.specsmd/aidlc/**`, `.specsmd/manifest.yaml`, `.claude/{commands,agents}/specsmd-*.md`

**Dependencies**: Depends on: node-toolchain. Depended by: verification-docs.

**Estimated Complexity**: L

### Unit 3: verification-gates

**Description**: `aidlc-gate` CLI (ledger, test gates, loop control) and `aidlc-hook` entrypoints.

**Assigned Requirements**: FR-5, FR-6, FR-7, FR-8

**Stories**:

- findings-schema-validation
- fingerprint-and-dedup
- ledger-state-machine
- triage-vote-tally
- review-findings-render
- verification-config-profiles
- red-gate-failure-classification
- test-lock-and-tamper-check
- green-gate-changed-line-coverage
- loop-state-and-phases
- decide-termination
- complete-check-gate
- spec-test-conflict-channel
- phase-write-guard-hook
- bash-command-guard-hook
- verifier-output-stop-hook
- session-resume-context-hook

**Deliverables**: `integrations/specsmd/src/gate/**`, `src/hook/**`, `src/schema/**`, `src/bin/aidlc-{gate,hook}.ts`

**Dependencies**: Depends on: node-toolchain. Depended by: verified-bolt-type (wiring), verifier-agents
(calibration).

**Estimated Complexity**: XL

### Unit 4: verifier-agents

**Description**: Subagent definitions for verifier and worker roles, shared skills, license notices, calibration
corpus.

**Assigned Requirements**: FR-9, FR-10, FR-11, FR-12

**Stories**:

- findings-format-skill
- verifier-common-protocol
- third-party-notices
- security-verifier-agent
- security-checklist-skill
- functional-verifier-agent
- edge-case-auditor-agent
- edge-case-taxonomy-skill
- test-author-agent
- implementer-agent
- finding-refuter-agent
- seeded-defect-corpus
- verifier-calibration-run

**Deliverables**: `.claude/agents/aidlc-*.md`, `.claude/skills/aidlc-*/**`, `.claude/THIRD_PARTY_NOTICES.md`,
`memory-bank/verification-calibration/**`

**Dependencies**: Depends on: none for definitions (contract is `design.md`); calibration depends on
verification-gates. Depended by: verification-docs.

**Estimated Complexity**: L

### Unit 5: verified-bolt-type

**Description**: Overlay bolt type `tdd-verified-construction-bolt`, stage templates, selection policy, hook wiring,
project verification config, E2E scenarios.

**Assigned Requirements**: FR-13, FR-14

**Stories**:

- bolt-type-stages-and-checkpoints
- stage-artifact-templates
- bolt-type-selection-policy
- hooks-settings-wiring
- project-verification-config
- loop-e2e-scenarios

**Deliverables**: `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt{.md,/}`,
`CLAUDE.md` rule, `.claude/settings.json`, `memory-bank/verification.yaml`, `integrations/specsmd/test/e2e/**`

**Dependencies**: Depends on: verification-gates (wiring and E2E). Depended by: verification-docs.

**Estimated Complexity**: M

### Unit 6: verification-docs

**Description**: Bilingual documentation (en/ru) of the methodology, vendoring/upgrade, the verification loop, roles
and configuration; README files.

**Assigned Requirements**: FR-15

**Stories**:

- aidlc-methodology-guide
- vendoring-upgrade-guide
- verification-loop-guide
- verifier-roles-reference
- readme-bilingual-update

**Deliverables**: `docs/en/aidlc/*`, `docs/ru/aidlc/*`, `docs/en/verification/*`, `docs/ru/verification/*`,
`README.md`, `README.ru.md`

**Dependencies**: Depends on: specsmd-vendoring, verified-bolt-type, verifier-agents. Depended by: none.

**Estimated Complexity**: M

## Requirement-to-Unit Mapping

- **FR-1, FR-2, FR-3** → `specsmd-vendoring`
- **FR-4** → `node-toolchain`
- **FR-5, FR-6, FR-7, FR-8** → `verification-gates`
- **FR-9, FR-10, FR-11, FR-12** → `verifier-agents`
- **FR-13, FR-14** → `verified-bolt-type`
- **FR-15** → `verification-docs`

## Unit Dependency Graph

```text
node-toolchain ──► specsmd-vendoring ─────────────────────────────┐
      │                                                           ▼
      └──────────► verification-gates ──► verified-bolt-type ──► verification-docs
                          │                                       ▲
                          └──► verifier-agents (calibration) ─────┘
```

## Bolt Dependency Graph (acyclic) and Executor Profiles

| Bolt | Executor | Requires |
|------|----------|----------|
| node-toolchain-scaffold | sonnet | — |
| specsmd-vendoring-pristine-import | sonnet | — |
| verifier-agents-shared-contract | opus | — |
| verified-bolt-type-definition | opus | — |
| specsmd-vendoring-sync-cli | sonnet | node-toolchain-scaffold |
| verification-gates-ledger | sonnet | node-toolchain-scaffold |
| verification-gates-test-gates | sonnet | node-toolchain-scaffold |
| verifier-agents-security | opus | verifier-agents-shared-contract |
| verifier-agents-functional-edge | opus | verifier-agents-shared-contract |
| verifier-agents-workers | opus | verifier-agents-shared-contract |
| specsmd-vendoring-patch-set | opus | specsmd-vendoring-pristine-import, specsmd-vendoring-sync-cli |
| verification-gates-loop-control | sonnet | verification-gates-ledger, verification-gates-test-gates |
| verification-gates-hooks | sonnet | verification-gates-loop-control |
| verifier-agents-calibration | opus | verifier-agents-security, verifier-agents-functional-edge, verifier-agents-workers, verification-gates-loop-control |
| verification-docs-methodology | opus | specsmd-vendoring-patch-set |
| verified-bolt-type-wiring | sonnet | verification-gates-hooks, verified-bolt-type-definition |
| verification-docs-loop | opus | verified-bolt-type-wiring, verifier-agents-security, verifier-agents-functional-edge, verifier-agents-workers |
| verification-gates-review-fixes | sonnet | verified-bolt-type-wiring, verification-docs-loop |
| verifier-agents-tuning | opus | verifier-agents-calibration, verification-gates-review-fixes |
| verification-docs-design-sync | opus | verifier-agents-tuning, verification-gates-review-fixes |

## Execution Order

Parallel waves (bolts in one wave have disjoint file ownership and no dependency path):

1. Wave 1: node-toolchain-scaffold, specsmd-vendoring-pristine-import, verifier-agents-shared-contract,
   verified-bolt-type-definition
2. Wave 2: specsmd-vendoring-sync-cli, verification-gates-ledger, verification-gates-test-gates,
   verifier-agents-security, verifier-agents-functional-edge, verifier-agents-workers
3. Wave 3: specsmd-vendoring-patch-set, verification-gates-loop-control
4. Wave 4: verification-gates-hooks, verifier-agents-calibration, verification-docs-methodology
5. Wave 5: verified-bolt-type-wiring
6. Wave 6: verification-docs-loop

Critical path: node-toolchain-scaffold → verification-gates-ledger/test-gates → loop-control → hooks →
verified-bolt-type-wiring → verification-docs-loop.

## Changed in construction

The last three rows of the bolt table were appended by `bolt-replan` during construction (construction logs of the
units). They add 22 stories; the intent has 20 bolts and 76 stories (63 Must, 13 Should).

| Bolt | Unit | Stories | Reason |
|------|------|---------|--------|
| verification-gates-review-fixes | verification-gates | bash-redirect-write-operators, hook-root-anchoring, test-command-profile-argv-match, cd-tracking-unknown-cwd, shell-wrapper-options-unwrap, diff-prefix-and-empty-parse-gate, red-gate-plan-criteria-coverage, upgrade-state-validation, sync-symlink-refusal, ingest-idempotent-retry, test-support-locked-globs, validate-bolt-before-lock, upgrade-source-dir-excludes-git, trusted-commands-documentation | confirmed findings of the final review of the intent, round 1 |
| verifier-agents-tuning | verifier-agents | functional-severity-root-cause, refuter-coverage-severity, calibration-corpus-label-review, verifier-calibration-rerun, calibration-results-docs | calibration run 1 below the precision threshold for the functional and edge-case roles |
| verification-docs-design-sync | verification-docs | design-construction-sync, intent-status-closure, inception-construction-closure | intent closure: design aligned with the implementation, status hierarchy, inception log |

Execution after wave 6: verification-gates-review-fixes, then verifier-agents-tuning, then verification-docs-design-sync.
