# Global Story Index

## Overview
- **Total stories**: 114
- **Generated**: 114
- **Last updated**: 2026-10-09T13:40:00Z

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

## model-selection

### model-selection / model-config

- [x] **built-in-stage-catalogue.md** ✅ GENERATED (model-config, bolt `model-config-catalog`): a built-in catalogue `.specsmd/aidlc/model-catalog.yaml` of AI-DLC stage keys with default tier, complexity ma... - Must
- [x] **catalogue-coverage-check.md** ✅ GENERATED (model-config, bolt `model-config-catalog`): a test that every stage used by AI-DLC agent definitions, skills and bolt types is in the catalogue and every ... - Must
- [x] **client-profiles.md** ✅ GENERATED (model-config, bolt `model-config-schema`): client profiles that map each tier to ordered candidate models and abstract effort to client effort values - Must
- [x] **local-settings-commit-guard.md** ✅ GENERATED (model-config, bolt `model-config-schema`): the personal settings file to stay out of git - Must
- [x] **personal-settings-file.md** ✅ GENERATED (model-config, bolt `model-config-schema`): a git-ignored `memory-bank/model-selection.local.yaml` with my client, executor, available/unavailable models ... - Must
- [x] **project-rules-file.md** ✅ GENERATED (model-config, bolt `model-config-schema`): a committed `memory-bank/model-selection.yaml` (`aidlc-models/v1`) with client overrides, stage overrides, con... - Must
- [x] **tier-effort-scales.md** ✅ GENERATED (model-config, bolt `model-config-schema`): ordered tier, effort and complexity scales with comparison helpers - Must

### model-selection / model-resolution

- [x] **model-discovery-command.md** ✅ GENERATED (model-resolution, bolt `model-resolution-discovery`): `aidlc-models discover --client <id> [--candidates <file>] [--probe] [--personal]` - Must
- [x] **availability-probe.md** ✅ GENERATED (model-resolution, bolt `model-resolution-discovery`): an optional probe of each candidate model with one minimal non-interactive call of the client - Must
- [x] **personal-availability-discovery.md** ✅ GENERATED (model-resolution, bolt `model-resolution-discovery`): `discover --personal --probe` to write my available and unavailable models into my local file - Must
- [x] **discovery-staleness-check.md** ✅ GENERATED (model-resolution, bolt `model-resolution-discovery`): `doctor` to warn about stale discovery and unknown models - Should
- [x] **bolt-assignment-freeze.md** ✅ GENERATED (model-resolution, bolt `model-resolution-core`): the assignment of every stage of a bolt frozen at bolt start - Must
- [x] **complexity-command.md** ✅ GENERATED (model-resolution, bolt `model-resolution-cli`): `aidlc-models complexity --bolt <id> [--risk <flags>] [--set <level> --reason <text>]` writing the `models.com... - Must
- [x] **complexity-rubric.md** ✅ GENERATED (model-resolution, bolt `model-resolution-core`): a deterministic rubric that turns the upstream complexity block and risk flags into `low|medium|high` - Must
- [x] **constraint-clamping.md** ✅ GENERATED (model-resolution, bolt `model-resolution-core`): project constraints applied after the merge so that personal settings cannot bypass them - Must
- [x] **doctor-command.md** ✅ GENERATED (model-resolution, bolt `model-resolution-cli`): `aidlc-models doctor [--client]` printing the effective table of every built-in stage and complexity level - Must
- [x] **layered-precedence-merge.md** ✅ GENERATED (model-resolution, bolt `model-resolution-core`): tier, effort and model merged from catalogue, project, bolt pin and personal layers with per-field provenance - Must
- [x] **legacy-executor-pin.md** ✅ GENERATED (model-resolution, bolt `model-resolution-cli`): the informal `executor: <model>` field read as a bolt pin and superseded by `models.pin` - Should
- [x] **resolve-command.md** ✅ GENERATED (model-resolution, bolt `model-resolution-cli`): `aidlc-models resolve --stage <key> [--bolt <id>] [--client <id>] --json` - Must
- [x] **unavailable-model-fallback.md** ✅ GENERATED (model-resolution, bolt `model-resolution-core`): a valid model from another tier, or an explicit refusal, when none of my tier's candidates is available - Must

### model-selection / model-delegation

- [x] **init-model-discovery-step.md** ✅ GENERATED (model-delegation, bolt `model-delegation-aidlc-wiring`): a model discovery step in `project-init`, a re-runnable `model-setup` skill and a personal discovery offer on ... - Must
- [x] **bolt-model-summary.md** ✅ GENERATED (model-delegation, bolt `model-delegation-run-records`): a model usage summary table in `bolt.md` on completion - Should
- [x] **bolt-plan-complexity-step.md** ✅ GENERATED (model-delegation, bolt `model-delegation-aidlc-wiring`): bolt planning to compute and show the complexity level of each bolt - Must
- [x] **construction-stage-delegation.md** ✅ GENERATED (model-delegation, bolt `model-delegation-aidlc-wiring`): construction to freeze the assignment at bolt start and run each stage on its resolved executor - Must
- [x] **cost-quality-report.md** ✅ GENERATED (model-delegation, bolt `model-delegation-run-records`): `aidlc-models report [--bolt|--intent] [--baseline <tier>]` - Should
- [x] **delegation-e2e-scenarios.md** ✅ GENERATED (model-delegation, bolt `model-delegation-executors`): end-to-end tests of delegation with a stub `orca` and a fixture repository - Must
- [x] **executor-selection.md** ✅ GENERATED (model-delegation, bolt `model-delegation-executors`): the executor of a delegated stage chosen as Orca worker, native subagent or session - Must
- [x] **orca-worker-launch.md** ✅ GENERATED (model-delegation, bolt `model-delegation-executors`): `aidlc-models delegate --stage --bolt --dry-run` returning the exact Orca argument array - Must
- [x] **project-model-rules-wiring.md** ✅ GENERATED (model-delegation, bolt `model-delegation-aidlc-wiring`): initial project rules for Clodus and the hook matcher wired - Must
- [x] **run-record-log.md** ✅ GENERATED (model-delegation, bolt `model-delegation-run-records`): an append-only `model-runs.jsonl` per bolt (and per intent for inception) written by `aidlc-models record` - Must
- [x] **session-model-recommendation.md** ✅ GENERATED (model-delegation, bolt `model-delegation-aidlc-wiring`): master, inception and operations agents to show the recommended model of the current interactive stage when it... - Should
- [x] **subagent-model-guard-hook.md** ✅ GENERATED (model-delegation, bolt `model-delegation-executors`): the pre-tool-use hook to enforce the resolved model and effort of `aidlc-*` roles spawned with `Agent` - Must
- [x] **subagent-usage-capture.md** ✅ GENERATED (model-delegation, bolt `model-delegation-run-records`): token usage of a finished `aidlc-*` subagent captured by the subagent-stop hook - Should
- [x] **verification-loop-role-models.md** ✅ GENERATED (model-delegation, bolt `model-delegation-aidlc-wiring`): the tdd-verified bolt type to spawn each role with its resolved model and effort and record each run - Must

### model-selection / model-selection-docs

- [x] **measurement-procedure.md** ✅ GENERATED (model-selection-docs, bolt `model-selection-docs-guide`): a documented procedure to measure cost and quality against the all-`deep` baseline on a reference bolt set - Should
- [x] **model-configuration-reference.md** ✅ GENERATED (model-selection-docs, bolt `model-selection-docs-guide`): a reference of every key of the three configuration files and the CLI - Must
- [x] **model-selection-guide.md** ✅ GENERATED (model-selection-docs, bolt `model-selection-docs-guide`): a bilingual guide to tiers, effort, layers, complexity and delegation - Must
- [x] **readme-model-selection.md** ✅ GENERATED (model-selection-docs, bolt `model-selection-docs-guide`): README.md and README.ru.md to mention model selection and link the guide - Must

---

## Stories by Status

- **Planned**: 0
- **Generated**: 114
- **In Progress**: 0
- **Completed**: 76

## Stories by Priority

- **Must**: 94
- **Should**: 20
