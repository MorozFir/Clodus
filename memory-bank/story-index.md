# Global Story Index

## Overview
- **Total stories**: 83
- **Generated**: 83
- **Last updated**: 2026-10-09T12:42:17Z

Paths: `memory-bank/intents/<intent>/units/<unit>/stories/<story>.md`.

---

## Stories by Intent

## verification-agents

### verification-agents / node-toolchain

- [x] **shared-cli-primitives.md** ✅ GENERATED (node-toolchain, bolt `node-toolchain-scaffold`): shared modules for argument parsing, exit codes, logging, errors, subprocess execution, git, atomic writes,... - Must
- [x] **upstream-script-dependencies.md** ✅ GENERATED (node-toolchain, bolt `node-toolchain-scaffold`): `fs-extra` and `js-yaml` resolvable from `.specsmd/aidlc/scripts/` - Must
- [x] **workspace-scaffold.md** ✅ GENERATED (node-toolchain, bolt `node-toolchain-scaffold`): a strict TypeScript workspace package with build, typecheck, lint, format and test scripts - Must

### verification-agents / specsmd-vendoring

- [x] **agent-frontmatter-patch.md** ✅ GENERATED (specsmd-vendoring, bolt `specsmd-vendoring-patch-set`): `.claude/agents/specsmd-*.md` to carry the required `name` frontmatter - Must
- [x] **import-pristine-upstream.md** ✅ GENERATED (specsmd-vendoring, bolt `specsmd-vendoring-pristine-import`): only upstream `src/flows/aidlc` at `v0.1.74` copied byte-identically into `vendor/specsmd/aidlc/` - Must
- [x] **materialize-from-pristine.md** ✅ GENERATED (specsmd-vendoring, bolt `specsmd-vendoring-sync-cli`): `aidlc-sync materialize` to write all mapped targets from pristine + patches and the upstream-format `.spec... - Must
- [x] **record-and-rebase-patches.md** ✅ GENERATED (specsmd-vendoring, bolt `specsmd-vendoring-sync-cli`): `aidlc-sync patch record|list|drop` to capture local changes of upstream-named files as named, ordered patches - Must
- [x] **stale-paths-patch.md** ✅ GENERATED (specsmd-vendoring, bolt `specsmd-vendoring-patch-set`): command and agent files to reference paths that exist in the installed layout - Must
- [x] **symbolic-ids-patch.md** ✅ GENERATED (specsmd-vendoring, bolt `specsmd-vendoring-patch-set`): all materialized AI-DLC files to use symbolic ids (`{intent-slug}`, `{unit-slug}`, `{story-slug}`, `{unit-s... - Must
- [x] **sync-doctor-checks.md** ✅ GENERATED (specsmd-vendoring, bolt `specsmd-vendoring-sync-cli`): `aidlc-sync status` and `aidlc-sync doctor` - Must
- [x] **upgrade-with-three-way-merge.md** ✅ GENERATED (specsmd-vendoring, bolt `specsmd-vendoring-sync-cli`): `aidlc-sync upgrade --ref <tag>` to rebase every recorded patch onto the new upstream with `git merge-file`... - Must
- [x] **verify-pristine-and-drift.md** ✅ GENERATED (specsmd-vendoring, bolt `specsmd-vendoring-sync-cli`): `aidlc-sync verify` to prove pristine integrity, patch applicability, absence of drift and overlay collisions - Must
- [x] **write-provenance-manifest.md** ✅ GENERATED (specsmd-vendoring, bolt `specsmd-vendoring-pristine-import`): `vendor/specsmd/UPSTREAM.yaml` describing provenance, files, mapping, patches and overlay - Must

### verification-agents / verification-gates

- [x] **bash-command-guard-hook.md** ✅ GENERATED (verification-gates, bolt `verification-gates-hooks`): `aidlc-hook pre-tool-use` for `Bash` to block guarded writes, premature completion, human-only commands in... - Must
- [x] **complete-check-gate.md** ✅ GENERATED (verification-gates, bolt `verification-gates-loop-control`): `complete-check` to pass only when every completion condition holds - Must
- [x] **decide-termination.md** ✅ GENERATED (verification-gates, bolt `verification-gates-loop-control`): `decide` to return `done | fix | escalate` with reason codes in the fixed order of design 4.8 - Must
- [x] **findings-schema-validation.md** ✅ GENERATED (verification-gates, bolt `verification-gates-ledger`): every verifier report and refuter verdict validated against `aidlc-findings/v1` and `aidlc-verdict/v1` - Must
- [x] **fingerprint-and-dedup.md** ✅ GENERATED (verification-gates, bolt `verification-gates-ledger`): stable fingerprints, groups and deduplication of findings across roles and rounds - Must
- [x] **green-gate-changed-line-coverage.md** ✅ GENERATED (verification-gates, bolt `verification-gates-test-gates`): `green` to run tamper check, build, typecheck, lint, full tests, stability reruns, changed-line coverage an... - Must
- [x] **ledger-state-machine.md** ✅ GENERATED (verification-gates, bolt `verification-gates-ledger`): a forward-only findings ledger `verification/findings.json` with statuses `OPEN -> FIXED | REFUTED | ACCEPTED` - Must
- [x] **loop-state-and-phases.md** ✅ GENERATED (verification-gates, bolt `verification-gates-loop-control`): `aidlc-gate init|status|phase|checkpoint|expect|ingest|tally|render|report` wired in `src/bin/aidlc-gate.ts... - Must
- [x] **phase-write-guard-hook.md** ✅ GENERATED (verification-gates, bolt `verification-gates-hooks`): `aidlc-hook pre-tool-use` to deny file writes that the current phase or caller role does not allow - Must
- [x] **red-gate-failure-classification.md** ✅ GENERATED (verification-gates, bolt `verification-gates-test-gates`): `red` to run planned (or finding-linked) tests and prove each fails for an accepted reason - Must
- [x] **review-findings-render.md** ✅ GENERATED (verification-gates, bolt `verification-gates-ledger`): `review-findings.md` rendered deterministically from the ledger - Must
- [x] **session-resume-context-hook.md** ✅ GENERATED (verification-gates, bolt `verification-gates-hooks`): `aidlc-hook stop` and `aidlc-hook session-start` to prevent silent stops mid-loop and to inject the loop st... - Should
- [x] **spec-test-conflict-channel.md** ✅ GENERATED (verification-gates, bolt `verification-gates-loop-control`): `aidlc-gate conflict` to record a SPEC_TEST_CONFLICT and stop the loop for a human decision - Must
- [x] **test-lock-and-tamper-check.md** ✅ GENERATED (verification-gates, bolt `verification-gates-test-gates`): locked tests (`test-lock.json`) with additive-only epochs and tamper detection - Must
- [x] **triage-vote-tally.md** ✅ GENERATED (verification-gates, bolt `verification-gates-ledger`): a triage plan of which findings need refuter verdicts and a deterministic tally of those verdicts - Must
- [x] **verification-config-profiles.md** ✅ GENERATED (verification-gates, bolt `verification-gates-test-gates`): `memory-bank/verification.yaml` (`aidlc-verification/v1`) loaded, validated and merged with bolt overrides - Must
- [x] **verifier-output-stop-hook.md** ✅ GENERATED (verification-gates, bolt `verification-gates-hooks`): `aidlc-hook subagent-stop` to keep a verifier or refuter from finishing without a schema-valid output file - Must
- [x] **bash-redirect-write-operators.md** ✅ GENERATED (verification-gates, bolt `verification-gates-review-fixes`): `>&`, `N>&<file>` and `<>` with a file target to count as writes in the Bash guard - Must
- [x] **cd-tracking-unknown-cwd.md** ✅ GENERATED (verification-gates, bolt `verification-gates-review-fixes`): `cd` options skipped and an unknown directory failing closed for guarded paths - Must
- [x] **diff-prefix-and-empty-parse-gate.md** ✅ GENERATED (verification-gates, bolt `verification-gates-review-fixes`): changed lines independent of the diff prefix configuration, an unparsable diff as a gate problem - Must
- [x] **hook-root-anchoring.md** ✅ GENERATED (verification-gates, bolt `verification-gates-review-fixes`): hook root and launcher not movable by a nested repository - Must
- [x] **ingest-idempotent-retry.md** ✅ GENERATED (verification-gates, bolt `verification-gates-review-fixes`): `ingest` completing when the ledger already holds the round with identical reports - Should
- [x] **red-gate-plan-criteria-coverage.md** ✅ GENERATED (verification-gates, bolt `verification-gates-review-fixes`): `red` expecting the criteria of `vc-01-plan.md` - Must
- [x] **shell-wrapper-options-unwrap.md** ✅ GENERATED (verification-gates, bolt `verification-gates-review-fixes`): `bash <options> -c` unwrapped or opaque - Should
- [x] **sync-symlink-refusal.md** ✅ GENERATED (verification-gates, bolt `verification-gates-review-fixes`): `aidlc-sync` refusing writes through symlinks - Should
- [x] **test-command-profile-argv-match.md** ✅ GENERATED (verification-gates, bolt `verification-gates-review-fixes`): profile test commands allowed to read-only roles only with the exact argument list - Must
- [x] **test-support-locked-globs.md** ✅ GENERATED (verification-gates, bolt `verification-gates-review-fixes`): test helpers and runner config in `test_globs` - Should
- [x] **trusted-commands-documentation.md** ✅ GENERATED (verification-gates, bolt `verification-gates-review-fixes`): trust model of repository-supplied commands in both documentation languages - Should
- [x] **upgrade-source-dir-excludes-git.md** ✅ GENERATED (verification-gates, bolt `verification-gates-review-fixes`): `upgrade --source dir` excluding `.git` - Should
- [x] **upgrade-state-validation.md** ✅ GENERATED (verification-gates, bolt `verification-gates-review-fixes`): upgrade state validated on read and its paths contained - Must
- [x] **validate-bolt-before-lock.md** ✅ GENERATED (verification-gates, bolt `verification-gates-review-fixes`): `--bolt` validated before the lock is taken - Should

### verification-agents / verifier-agents

- [x] **edge-case-auditor-agent.md** ✅ GENERATED (verifier-agents, bolt `verifier-agents-functional-edge`): a read-only `aidlc-edge-case-auditor` that finds bugs and unhandled logic cases in changed code - Must
- [x] **edge-case-taxonomy-skill.md** ✅ GENERATED (verifier-agents, bolt `verifier-agents-functional-edge`): a skill `aidlc-edge-case-taxonomy` with boundary classes, silent-failure patterns, property templates and a... - Must
- [x] **finding-refuter-agent.md** ✅ GENERATED (verifier-agents, bolt `verifier-agents-workers`): an `aidlc-finding-refuter` role that judges one finding through one lens with cited evidence - Must
- [x] **findings-format-skill.md** ✅ GENERATED (verifier-agents, bolt `verifier-agents-shared-contract`): a skill `aidlc-findings-format` that explains `aidlc-findings/v1` and `aidlc-verdict/v1` with annotated exa... - Must
- [x] **functional-verifier-agent.md** ✅ GENERATED (verifier-agents, bolt `verifier-agents-functional-edge`): a read-only `aidlc-functional-verifier` that checks conformance to acceptance criteria and standards and th... - Must
- [x] **implementer-agent.md** ✅ GENERATED (verifier-agents, bolt `verifier-agents-workers`): an `aidlc-implementer` role that makes locked tests pass with a general solution and reports spec/test conf... - Must
- [x] **security-checklist-skill.md** ✅ GENERATED (verifier-agents, bolt `verifier-agents-security`): a skill `aidlc-security-checklist` with the checklist, exclusions, precedents and project categories - Must
- [x] **security-verifier-agent.md** ✅ GENERATED (verifier-agents, bolt `verifier-agents-security`): a read-only `aidlc-security-verifier` that finds exploitable security defects introduced by the bolt - Must
- [x] **seeded-defect-corpus.md** ✅ GENERATED (verifier-agents, bolt `verifier-agents-calibration`): a seeded-defect corpus with clean controls and expected findings - Should
- [x] **test-author-agent.md** ✅ GENERATED (verifier-agents, bolt `verifier-agents-workers`): an `aidlc-test-author` role that writes tests from criteria (stage 2) and failing repro tests from findings... - Must
- [x] **third-party-notices.md** ✅ GENERATED (verifier-agents, bolt `verifier-agents-shared-contract`): `.claude/THIRD_PARTY_NOTICES.md` listing every adapted prompt source with URL, pinned commit, license and m... - Must
- [x] **verifier-calibration-run.md** ✅ GENERATED (verifier-agents, bolt `verifier-agents-calibration`): a runbook and a first dated calibration report per role - Should
- [x] **verifier-common-protocol.md** ✅ GENERATED (verifier-agents, bolt `verifier-agents-shared-contract`): a skill `aidlc-verifier-protocol` holding the shared section structure, tone rules, evidence bar, scope rul... - Must
- [x] **functional-severity-root-cause.md** ✅ GENERATED (verifier-agents, bolt `verifier-agents-tuning`): severity of coverage findings and one finding per root cause in the functional verifier - Must
- [x] **refuter-coverage-severity.md** ✅ GENERATED (verifier-agents, bolt `verifier-agents-tuning`): severity adjustment of coverage findings and the backstop rule in the finding refuter - Must
- [x] **calibration-corpus-label-review.md** ✅ GENERATED (verifier-agents, bolt `verifier-agents-tuning`): accepted labels of calibration run 1 applied to the corpus, `debatable` label - Should
- [x] **verifier-calibration-rerun.md** ✅ GENERATED (verifier-agents, bolt `verifier-agents-tuning`): calibration run 2 and a dated report compared with run 1 - Should
- [x] **calibration-results-docs.md** ✅ GENERATED (verifier-agents, bolt `verifier-agents-tuning`): calibration results of both runs in the roles reference - Should

### verification-agents / verified-bolt-type

- [x] **bolt-type-selection-policy.md** ✅ GENERATED (verified-bolt-type, bolt `verified-bolt-type-definition`): a documented, data-only selection of `tdd-verified-construction-bolt` - Must
- [x] **bolt-type-stages-and-checkpoints.md** ✅ GENERATED (verified-bolt-type, bolt `verified-bolt-type-definition`): the overlay bolt type `tdd-verified-construction-bolt.md` describing five stages, the internal verify/fix l... - Must
- [x] **hooks-settings-wiring.md** ✅ GENERATED (verified-bolt-type, bolt `verified-bolt-type-wiring`): `.claude/settings.json` hooks for `PreToolUse`, `SubagentStop`, `Stop`, `SessionStart` calling `aidlc-hook` - Must
- [x] **loop-e2e-scenarios.md** ✅ GENERATED (verified-bolt-type, bolt `verified-bolt-type-wiring`): end-to-end scenario tests of the whole loop with scripted role outputs - Must
- [x] **project-verification-config.md** ✅ GENERATED (verified-bolt-type, bolt `verified-bolt-type-wiring`): `memory-bank/verification.yaml` with `go` and `ts` profiles, thresholds, loop limits and exclusions - Must
- [x] **stage-artifact-templates.md** ✅ GENERATED (verified-bolt-type, bolt `verified-bolt-type-definition`): templates `vc-01-plan`, `vc-02-test-plan`, `vc-03-implementation-notes`, `vc-04-verification-report` - Must

### verification-agents / verification-docs

- [x] **aidlc-methodology-guide.md** ✅ GENERATED (verification-docs, bolt `verification-docs-methodology`): a bilingual guide explaining how the AI-DLC methodology works in this repository - Must
- [x] **readme-bilingual-update.md** ✅ GENERATED (verification-docs, bolt `verification-docs-loop`): `README.md` and `README.ru.md` describing the project, the AI-DLC base and the verification loop with links... - Must
- [x] **vendoring-upgrade-guide.md** ✅ GENERATED (verification-docs, bolt `verification-docs-methodology`): a bilingual guide for the vendored base, patch set and `aidlc-sync` - Must
- [x] **verification-loop-guide.md** ✅ GENERATED (verification-docs, bolt `verification-docs-loop`): a bilingual guide to the test-first verified construction loop - Must
- [x] **verifier-roles-reference.md** ✅ GENERATED (verification-docs, bolt `verification-docs-loop`): a bilingual reference of verifier/worker roles, `aidlc-gate` commands, exit codes, hooks and `memory-bank/v... - Must
- [x] **design-construction-sync.md** ✅ GENERATED (verification-docs, bolt `verification-docs-design-sync`): `design.md` describing the implemented system, with follow-ups in section 10 - Must
- [x] **intent-status-closure.md** ✅ GENERATED (verification-docs, bolt `verification-docs-design-sync`): consistent status hierarchy and the review record in every bolt - Must
- [x] **inception-construction-closure.md** ✅ GENERATED (verification-docs, bolt `verification-docs-design-sync`): construction closure section in the inception log - Must

---

## gate-checkpoint-reject-eaffd9bd

### gate-checkpoint-reject-eaffd9bd / checkpoint-reject

- [x] **reject-tests-checkpoint.md** ✅ GENERATED (checkpoint-reject, bolt `checkpoint-reject-gate-eaffd9bd`): `aidlc-gate checkpoint --name tests --reject` to reopen test authoring - Must
- [x] **reject-plan-and-report-checkpoints.md** ✅ GENERATED (checkpoint-reject, bolt `checkpoint-reject-gate-eaffd9bd`): `checkpoint --name plan|report --reject` to record a rejection without changing the phase - Must
- [x] **record-checkpoint-rejection.md** ✅ GENERATED (checkpoint-reject, bolt `checkpoint-reject-gate-eaffd9bd`): every rejection recorded in the loop state history and reflected by `status` and `next` - Must
- [x] **guard-checkpoint-reject.md** ✅ GENERATED (checkpoint-reject, bolt `checkpoint-reject-gate-eaffd9bd`): `checkpoint --reject` to be human-only - Must
- [x] **document-checkpoint-reject.md** ✅ GENERATED (checkpoint-reject, bolt `checkpoint-reject-docs-eaffd9bd`): the bolt type definition and the loop guides to describe the reject command - Must
- [x] **configurable-gate-command-timeout.md** ✅ GENERATED (checkpoint-reject, bolt `checkpoint-reject-command-timeout-eaffd9bd`): the command timeout of the red and green gates configurable - Must
- [x] **root-vitest-config.md** ✅ GENERATED (checkpoint-reject, bolt `checkpoint-reject-vitest-root-eaffd9bd`): gate test commands run from the root collect only the package tests - Must

## Stories by Status

- **Planned**: 0
- **Generated**: 81
- **In Progress**: 0
- **Completed**: 76

## Stories by Priority

- **Must**: 70
- **Should**: 13

## gate-test-scan-each

### gate-test-scan-each / lock-test-names

- [ ] **runner-listed-lock-names.md** (lock-test-names, bolt `lock-test-names-runner-list`): the lock records the names the runner lists - Must
- [ ] **lock-names-source-fallback.md** (lock-test-names, bolt `lock-test-names-runner-list`): static fallback with `names_source` and `unresolved_titles` - Must
- [ ] **additive-check-name-source.md** (lock-test-names, bolt `lock-test-names-runner-list`): names compared only within the same source - Must
- [ ] **go-dynamic-subtest-names.md** (lock-test-names, bolt `lock-test-names-go-subtests`): table-driven Go subtests locked with runner names - Must
- [ ] **unreported-locked-tests-signal.md** (lock-test-names, bolt `lock-test-names-unreported-signal`): `unreported_tests` in the green report - Must
- [ ] **conditional-skip-lock-markers.md** (lock-test-names, bolt `lock-test-names-skip-markers`): conditional skips as skip markers, regex-aware suite bounds - Must
- [ ] **go-subtest-owner-ranges.md** (lock-test-names, bolt `lock-test-names-go-helpers`): Go helpers per package, owner ranges, runs without subtests - Must
- [ ] **document-lock-test-names.md** (lock-test-names, bolt `lock-test-names-docs`): verification guides and `verification.yaml` - Must
