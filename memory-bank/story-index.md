# Global Story Index

## Overview
- **Total stories**: 279
- **Generated**: 279
- **Last updated**: 2026-12-15T20:35:44Z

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
- [ ] **local-settings-pre-commit.md** (model-config, bolt `model-config-local-precommit`): pre-commit hook refuses commits that stage the personal settings file - Must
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

## git-workflow-87d7fac1

### git-workflow-87d7fac1 / git-cli

- [x] **cli-entrypoint-and-exit-codes.md** ✅ GENERATED (git-cli, bolt `git-cli-foundation-87d7fac1`): an `aidlc-git` binary with subcommand dispatch, `--json`, logging and a dedicated exit-code table - Must
- [x] **git-config-schema.md** ✅ GENERATED (git-cli, bolt `git-cli-foundation-87d7fac1`): `memory-bank/git.yaml` (`aidlc-git/v1`) loaded, validated and merged with defaults - Must
- [x] **generate-hashed-ids.md** ✅ GENERATED (git-cli, bolt `git-cli-foundation-87d7fac1`): `aidlc-git id new` to generate intent and bolt ids per R10 - Must
- [x] **check-id-uniqueness.md** ✅ GENERATED (git-cli, bolt `git-cli-foundation-87d7fac1`): `aidlc-git id check` to report whether an id is free, taken or not fully checked - Must
- [x] **build-and-validate-branch-names.md** ✅ GENERATED (git-cli, bolt `git-cli-foundation-87d7fac1`): one function that builds branch names from ids and one pattern that validates any name - Must
- [x] **validate-commit-messages.md** ✅ GENERATED (git-cli, bolt `git-cli-foundation-87d7fac1`): one validator of commit messages - Must
- [x] **worktree-provider-orca-git.md** ✅ GENERATED (git-cli, bolt `git-cli-worktrees-87d7fac1`): worktrees created through Orca with a git fallback and verified after creation - Must
- [x] **start-topic-branch.md** ✅ GENERATED (git-cli, bolt `git-cli-worktrees-87d7fac1`): `aidlc-git topic start` to create the topic branch, its worktree and the inception branch and worktree - Must
- [x] **start-stage-and-bolt-branches.md** ✅ GENERATED (git-cli, bolt `git-cli-worktrees-87d7fac1`): `aidlc-git bolt start <bolt-id>` and `stage start --stage inception|operations` - Must
- [x] **record-git-state.md** ✅ GENERATED (git-cli, bolt `git-cli-worktrees-87d7fac1`): `git:` blocks in `requirements.md` and `bolt.md` and git events in the logs - Must
- [x] **gate-init-base-commit.md** ✅ GENERATED (git-cli, bolt `git-cli-worktrees-87d7fac1`): `aidlc-gate init` to use `git.base_commit` of `bolt.md` - Must
- [x] **report-git-status.md** ✅ GENERATED (git-cli, bolt `git-cli-worktrees-87d7fac1`): `aidlc-git status [--intent <id>]` - Must
- [x] **render-message-templates.md** ✅ GENERATED (git-cli, bolt `git-cli-commits-87d7fac1`): templates for stage, completion, inception and integration commits and MR/PR bodies - Must
- [x] **commit-stage-artifacts.md** ✅ GENERATED (git-cli, bolt `git-cli-commits-87d7fac1`): `aidlc-git commit --intent <id> --stage <stage> [--bolt <id>] --summary <text>` - Must
- [x] **integrate-work-branch.md** ✅ GENERATED (git-cli, bolt `git-cli-commits-87d7fac1`): `aidlc-git integrate --intent <id> (--stage <stage> | --bolt <id>)` - Must
- [x] **status-worktree-sources.md** ✅ GENERATED (git-cli, bolt `git-cli-commits-87d7fac1`): `aidlc-git status` reads `git:` blocks from all worktrees and work-branch tips - Must
- [x] **deferred-findings-git-cli.md** ✅ GENERATED (git-cli, bolt `git-cli-hardening-87d7fac1`): findings deferred by the git-cli bolts fixed before intent finish - Must
- [x] **finish-intent-gate.md** ✅ GENERATED (git-cli, bolt `git-cli-delivery-87d7fac1`): `aidlc-git intent finish <intent-id>` to refuse an incomplete intent and prepare the MR/PR to `dev` - Must
- [x] **prepare-and-publish-pr.md** ✅ GENERATED (git-cli, bolt `git-cli-delivery-87d7fac1`): `aidlc-git pr prepare` and `aidlc-git publish --confirm` - Must
- [x] **release-and-hotfix-flow.md** ✅ GENERATED (git-cli, bolt `git-cli-delivery-87d7fac1`): `release start|finish` and `hotfix start|finish` - Should
- [x] **init-git-config.md** ✅ GENERATED (git-cli, bolt `git-cli-delivery-87d7fac1`): `aidlc-git config init` to write a validated `memory-bank/git.yaml` including the `commit:` rules - Must

### git-workflow-87d7fac1 / git-guards

- [x] **protected-branch-guard.md** ✅ GENERATED (git-guards, bolt `git-guards-bash-rules-87d7fac1`): the Bash guard to block writes to `main` and `dev` - Must
- [x] **branch-name-and-force-push-guard.md** ✅ GENERATED (git-guards, bolt `git-guards-bash-rules-87d7fac1`): the Bash guard to block non-conforming branch names and force pushes - Must
- [x] **commit-message-guard.md** ✅ GENERATED (git-guards, bolt `git-guards-bash-rules-87d7fac1`): the Bash guard to check inline commit messages - Must
- [x] **human-only-publish-guard.md** ✅ GENERATED (git-guards, bolt `git-guards-bash-rules-87d7fac1`): `aidlc-git publish`, raw `git push` and `gh pr create` to be human-only - Must
- [x] **commit-message-cleanup-modes.md** ✅ GENERATED (git-guards, bolt `git-guards-bash-rules-87d7fac1`): commit messages validated after the cleanup git applies in the calling context - Must
- [x] **repository-git-hooks.md** ✅ GENERATED (git-guards, bolt `git-guards-repo-hooks-87d7fac1`): tracked `commit-msg`, `pre-commit` and `pre-push` hooks - Must
- [x] **install-git-hooks.md** ✅ GENERATED (git-guards, bolt `git-guards-repo-hooks-87d7fac1`): `aidlc-git hooks install|uninstall|status` - Must

### git-workflow-87d7fac1 / git-skill-wiring

- [x] **replace-ordinal-examples.md** ✅ GENERATED (git-skill-wiring, bolt `git-skill-wiring-ordinal-cleanup-87d7fac1`): no ordinal id example in the materialized flow - Must
- [x] **reject-numeric-ids-in-scripts.md** ✅ GENERATED (git-skill-wiring, bolt `git-skill-wiring-ordinal-cleanup-87d7fac1`): `bolt-complete.cjs` and `artifact-validator.cjs` to reject numeric ids - Must
- [x] **hashed-id-rules-in-project-docs.md** ✅ GENERATED (git-skill-wiring, bolt `git-skill-wiring-ordinal-cleanup-87d7fac1`): `CLAUDE.md` section 4, `memory-bank.yaml` naming and the id instructions of skills to describe R10 - Must
- [x] **wire-inception-skills.md** ✅ GENERATED (git-skill-wiring, bolt `git-skill-wiring-skills-87d7fac1`): fixed `aidlc-git` calls in inception skills - Must
- [x] **wire-construction-skills.md** ✅ GENERATED (git-skill-wiring, bolt `git-skill-wiring-skills-87d7fac1`): fixed `aidlc-git` calls in construction skills and `bolt-complete.cjs` - Must
- [x] **wire-operations-and-master-skills.md** ✅ GENERATED (git-skill-wiring, bolt `git-skill-wiring-skills-87d7fac1`): fixed `aidlc-git` calls in operations and master skills - Must
- [x] **wire-project-init-commit-rules.md** ✅ GENERATED (git-skill-wiring, bolt `git-skill-wiring-skills-87d7fac1`): `master/project-init` to ask for the commit rules and call `aidlc-git config init` - Must

### git-workflow-87d7fac1 / git-workflow-docs

- [x] **git-workflow-guide.md** ✅ GENERATED (git-workflow-docs, bolt `git-workflow-docs-guides-87d7fac1`): a guide of the git lifecycle of an intent - Must
- [x] **git-cli-reference.md** ✅ GENERATED (git-workflow-docs, bolt `git-workflow-docs-guides-87d7fac1`): a reference of every `aidlc-git` command and `git.yaml` key - Must
- [x] **git-hooks-installation-guide.md** ✅ GENERATED (git-workflow-docs, bolt `git-workflow-docs-guides-87d7fac1`): a guide for the guard rules and repository hooks - Must
- [x] **readme-git-workflow.md** ✅ GENERATED (git-workflow-docs, bolt `git-workflow-docs-guides-87d7fac1`): README sections for the git workflow and id format - Must
- [x] **intent-finish-clean.md** ✅ GENERATED (git-workflow-docs, bolt `git-workflow-finish-fixes-87d7fac1`): `aidlc-git intent finish` passes for this intent - Must
## gate-checkpoint-reject-eaffd9bd

### gate-checkpoint-reject-eaffd9bd / checkpoint-reject

- [x] **reject-tests-checkpoint.md** ✅ GENERATED (checkpoint-reject, bolt `checkpoint-reject-gate-eaffd9bd`): `aidlc-gate checkpoint --name tests --reject` to reopen test authoring - Must
- [x] **reject-plan-and-report-checkpoints.md** ✅ GENERATED (checkpoint-reject, bolt `checkpoint-reject-gate-eaffd9bd`): `checkpoint --name plan|report --reject` to record a rejection without changing the phase - Must
- [x] **record-checkpoint-rejection.md** ✅ GENERATED (checkpoint-reject, bolt `checkpoint-reject-gate-eaffd9bd`): every rejection recorded in the loop state history and reflected by `status` and `next` - Must
- [x] **guard-checkpoint-reject.md** ✅ GENERATED (checkpoint-reject, bolt `checkpoint-reject-gate-eaffd9bd`): `checkpoint --reject` to be human-only - Must
- [x] **document-checkpoint-reject.md** ✅ GENERATED (checkpoint-reject, bolt `checkpoint-reject-docs-eaffd9bd`): the bolt type definition and the loop guides to describe the reject command - Must
- [x] **configurable-gate-command-timeout.md** ✅ GENERATED (checkpoint-reject, bolt `checkpoint-reject-command-timeout-eaffd9bd`): the command timeout of the red and green gates configurable - Must
- [x] **root-vitest-config.md** ✅ GENERATED (checkpoint-reject, bolt `checkpoint-reject-vitest-root-eaffd9bd`): gate test commands run from the root collect only the package tests - Must

## gate-upstream-relock

### gate-upstream-relock / upstream-relock

- [x] **upstream-lock-epoch.md** (upstream-relock, bolt `upstream-relock-lock-kind`): `lock --upstream` epoch, acceptance rules, guard, schema - Must
- [x] **document-upstream-relock.md** (upstream-relock, bolt `upstream-relock-docs`): procedure and rules in the verification guide - Must

## git-workflow-followups-ba4ddd98

### git-workflow-followups-ba4ddd98 / bash-guard-hardening

- [x] **guard-parsing-deferred-findings.md** ✅ GENERATED (bash-guard-hardening, bolt `bash-guard-hardening-parsing-ba4ddd98`): every deferred finding of the Bash guard and repository hooks closed or accepted with a test - Must
- [x] **hook-mode-umask.md** ✅ GENERATED (bash-guard-hardening, bolt `bash-guard-hardening-parsing-ba4ddd98`): the hook file mode test passes with any checkout umask - Must
- [x] **ambiguous-paren-fail-closed.md** ✅ GENERATED (bash-guard-hardening, bolt `bash-guard-hardening-ambiguous-parens-ba4ddd98`): git commands hidden in ambiguous `((` constructs are denied - Must
- [x] **arith-substitution-scan.md** ✅ GENERATED (bash-guard-hardening, bolt `bash-guard-hardening-arith-substitution-ba4ddd98`): arithmetic text is scanned the way bash reads it - Must

### git-workflow-followups-ba4ddd98 / gate-report-history

- [x] **gate-report-attempt-numbers.md** ✅ GENERATED (gate-report-history, bolt `gate-report-history-attempts-ba4ddd98`): gate report files never overwritten after resume - Must
- [x] **checkpoint-reject-followups.md** ✅ GENERATED (gate-report-history, bolt `gate-report-history-attempts-ba4ddd98`): the findings deferred by bolt checkpoint-reject-gate-eaffd9bd fixed - Must

### git-workflow-followups-ba4ddd98 / orca-live-check

- [x] **orca-provider-live-smoke.md** ✅ GENERATED (orca-live-check, bolt `orca-live-check-smoke-ba4ddd98`): the Orca provider checked against a live runtime - Must
- [x] **inception-commit-paths.md** ✅ GENERATED (orca-live-check, bolt `orca-live-check-smoke-ba4ddd98`): inception stage commit includes the planned bolts and the story index - Must
- [x] **bolt-complete-launcher.md** ✅ GENERATED (orca-live-check, bolt `orca-live-check-launcher-ba4ddd98`): `bolt-complete.cjs` finds `aidlc-git` of this repository without PATH setup - Must

## gate-stability-scope-e4146226

### gate-stability-scope-e4146226 / stability-scope

- [ ] **stability-bolt-tests.md** (stability-scope, bolt `stability-scope-bolt-tests-e4146226`): stability reruns the planned and finding-linked tests of the bolt - Must
- [ ] **document-stability-scope.md** (stability-scope, bolt `stability-scope-docs-e4146226`): stability set in the verification guide - Must

## Stories by Status

- **Planned**: 0
- **Generated**: 279

- **Generated**: 279
- **In Progress**: 0
- **Completed**: 144

## Stories by Priority

- **Must**: 240
- **Should**: 27
## researcher-agent

### researcher-agent / clodus-skeleton

- [ ] **relocate-specsmd-vendor-dir.md** ✅ GENERATED (clodus-skeleton, bolt `clodus-skeleton-vendor-relocation`): the pristine specs.md copy moved from `vendor/specsmd/` to `third_party/specsmd/` - Must
- [ ] **audit-log-and-state.md** ✅ GENERATED (clodus-skeleton, bolt `clodus-skeleton-foundation`): an append-only JSON-lines audit log and a migrated `.clodus/state.db` - Must
- [ ] **config-and-credentials.md** ✅ GENERATED (clodus-skeleton, bolt `clodus-skeleton-foundation`): typed configuration from `.clodus/config.yaml` and credentials resolved from env or OS keychain - Must
- [ ] **go-module-scaffold.md** ✅ GENERATED (clodus-skeleton, bolt `clodus-skeleton-foundation`): a Go module with the `clodus` binary, cobra root command, fx composition and enforced lint/test tooling - Must
- [ ] **mcp-stdio-server.md** ✅ GENERATED (clodus-skeleton, bolt `clodus-skeleton-foundation`): `clodus serve --mcp` to expose every registered tool over stdio with strict JSON Schemas - Must

### researcher-agent / search-benchmark

- [ ] **free-candidate-set.md** ✅ GENERATED (search-benchmark, bolt `search-benchmark-decision`): benchmark limited to free candidates, self-hosted services runnable locally - Must
- [ ] **benchmark-harness.md** ✅ GENERATED (search-benchmark, bolt `search-benchmark-harness`): a harness that runs each candidate tool on each applicable question and records raw results - Must
- [ ] **benchmark-question-set.md** ✅ GENERATED (search-benchmark, bolt `search-benchmark-harness`): a fixed set of research questions per source class with reference answers and sources - Must
- [ ] **benchmark-runs.md** ✅ GENERATED (search-benchmark, bolt `search-benchmark-decision`): the harness executed for all classes and candidates with results committed - Must
- [ ] **benchmark-scoring.md** ✅ GENERATED (search-benchmark, bolt `search-benchmark-harness`): each result scored on accuracy/completeness, citation correctness, freshness, cost and latency by a documen... - Must
- [ ] **tool-decision-report.md** ✅ GENERATED (search-benchmark, bolt `search-benchmark-decision`): a report with the decision matrix, selected primary and fallback tools and free baseline per class - Must

### researcher-agent / research-gateway

- [ ] **fetch-charset-and-truncation.md** ✅ GENERATED (research-gateway, bolt `research-gateway-fetch-charset`): page text decoded with the correct charset and an honest truncation flag - Must
- [ ] **self-hosted-extraction-backends.md** ✅ GENERATED (research-gateway, bolt `research-gateway-self-hosted-backends`): page fetch via local readability, Crawl4AI or Firecrawl self-hosted - Must
- [ ] **provider-usage-report.md** ✅ GENERATED (research-gateway, bolt `research-gateway-rate-limits`): `clodus research usage --json` showing requests per provider - Should
- [ ] **free-api-rate-limits.md** ✅ GENERATED (research-gateway, bolt `research-gateway-rate-limits`): client-side throttling and optional daily quotas per free public API - Should
- [ ] **class-routing-and-fallback.md** ✅ GENERATED (research-gateway, bolt `research-gateway-routing`): calls routed to the first enabled provider of the class and fallen back on failure - Must
- [ ] **keyless-baseline-providers.md** ✅ GENERATED (research-gateway, bolt `research-gateway-keyless-providers`): the keyless providers selected by the decision report implemented - Must
- [ ] **local-only-and-audit.md** ✅ GENERATED (research-gateway, bolt `research-gateway-guard`): a mode that disables all external providers and an audit entry per external call - Must
- [ ] **outbound-code-fragment-guard.md** ✅ GENERATED (research-gateway, bolt `research-gateway-guard`): queries containing verbatim repository code rejected - Must
- [ ] **outbound-secret-guard.md** ✅ GENERATED (research-gateway, bolt `research-gateway-guard`): queries and URLs scanned for secrets before leaving the machine - Must
- [ ] **page-fetch-and-fetch-log.md** ✅ GENERATED (research-gateway, bolt `research-gateway-routing`): pages fetched as clean text and every fetch recorded per session - Must
- [ ] **provider-port-and-registry.md** ✅ GENERATED (research-gateway, bolt `research-gateway-routing`): a provider port with capabilities per source class and an fx registry - Must
- [ ] **research-tools-mcp-and-cli.md** ✅ GENERATED (research-gateway, bolt `research-gateway-routing`): MCP tools and CLI commands for web, docs, code and paper search and page fetch - Must

### researcher-agent / research-report

- [ ] **citation-verification.md** ✅ GENERATED (research-report, bolt `research-report-contract`): every external citation checked against the session fetch log and every internal citation against the file - Must
- [ ] **report-persistence.md** ✅ GENERATED (research-report, bolt `research-report-contract`): a verified report saved to `memory-bank/research/<slug>.md` on request - Must
- [ ] **report-schema-and-validation.md** ✅ GENERATED (research-report, bolt `research-report-contract`): a schema-defined report and a validator - Must

### researcher-agent / researcher-agent

- [ ] **aidlc-agent-delegation.md** ✅ GENERATED (researcher-agent, bolt `researcher-agent-integration`): instructions to delegate external research to the researcher - Must
- [ ] **canonical-agent-definition.md** ✅ GENERATED (researcher-agent, bolt `researcher-agent-definition`): one client-neutral definition of the researcher: role, method, tool policy and output contract - Must
- [ ] **client-form-rendering.md** ✅ GENERATED (researcher-agent, bolt `researcher-agent-definition`): `clodus agent render` to produce the Claude Code sub-agent and the Codex CLI form from the canonical defini... - Must
- [ ] **cross-client-e2e.md** ✅ GENERATED (researcher-agent, bolt `researcher-agent-integration`): the researcher run end-to-end in Claude Code and Codex CLI on benchmark questions - Must
- [ ] **internal-source-research.md** ✅ GENERATED (researcher-agent, bolt `researcher-agent-definition`): the researcher to search the repository and `memory-bank/` first and cite `path:line` - Must

### researcher-agent / research-installer

- [ ] **self-hosted-services-selection.md** ✅ GENERATED (research-installer, bolt `research-installer-setup`): choose and start SearXNG, Crawl4AI, Firecrawl self-hosted - Must
- [ ] **free-provider-selection.md** ✅ GENERATED (research-installer, bolt `research-installer-setup`): choose free public APIs and optional free keys - Must
- [ ] **client-registration.md** ✅ GENERATED (research-installer, bolt `research-installer-setup`): clodus and the researcher registered in Claude Code and Codex CLI - Must
- [ ] **install-script-bootstrap.md** ✅ GENERATED (research-installer, bolt `research-installer-setup`): `scripts/install.sh` that installs the `clodus` binary and starts `clodus setup` - Must
- [ ] **non-interactive-setup.md** ✅ GENERATED (research-installer, bolt `research-installer-setup`): setup driven by flags or an answers file, rerunnable, with `--check` - Must

### researcher-agent / researcher-docs

- [ ] **readme-researcher-section.md** ✅ GENERATED (researcher-docs, bolt `researcher-docs-guide`): a researcher section in `README.md` and `README.ru.md` - Must
- [ ] **researcher-docs-bilingual.md** ✅ GENERATED (researcher-docs, bolt `researcher-docs-guide`): documentation in `docs/en/research/` and `docs/ru/research/` - Must

## gate-round-budget-0d16ae8f

### gate-round-budget-0d16ae8f / round-budget

- [ ] **raise-loop-budget.md** ✅ GENERATED (round-budget, bolt `round-budget-gate-0d16ae8f`) - Must
- [ ] **fix-round-on-selected-findings.md** ✅ GENERATED (round-budget, bolt `round-budget-gate-0d16ae8f`) - Must
- [ ] **plan-stage-loop-budget.md** ✅ GENERATED (round-budget, bolt `round-budget-docs-0d16ae8f`) - Must
- [ ] **document-round-budget.md** ✅ GENERATED (round-budget, bolt `round-budget-docs-0d16ae8f`) - Must

## gate-test-scan-each

### gate-test-scan-each / lock-test-names

- [x] **runner-listed-lock-names.md** (lock-test-names, bolt `lock-test-names-runner-list`): the lock records the names the runner lists - Must
- [x] **lock-names-source-fallback.md** (lock-test-names, bolt `lock-test-names-runner-list`): static fallback with `names_source` and `unresolved_titles` - Must
- [x] **additive-check-name-source.md** (lock-test-names, bolt `lock-test-names-runner-list`): names compared only within the same source - Must
- [x] **go-dynamic-subtest-names.md** (lock-test-names, bolt `lock-test-names-go-subtests`): table-driven Go subtests locked with runner names - Must
- [x] **unreported-locked-tests-signal.md** (lock-test-names, bolt `lock-test-names-unreported-signal`): `unreported_tests` in the green report - Must
- [x] **conditional-skip-lock-markers.md** (lock-test-names, bolt `lock-test-names-skip-markers`): conditional skips as skip markers, regex-aware suite bounds - Must
- [x] **go-subtest-owner-ranges.md** (lock-test-names, bolt `lock-test-names-go-helpers`): Go helpers per package, owner ranges, runs without subtests - Must
- [x] **document-lock-test-names.md** (lock-test-names, bolt `lock-test-names-docs`): verification guides and `verification.yaml` - Must

## parallelisation-44ef99e2

### parallelisation-44ef99e2 / process-metrics
- [x] **baseline-report.md** ✅ GENERATED (process-metrics, bolt `process-metrics-baseline-44ef99e2`): `aidlc-metrics report` to produce a baseline report of the last completed intents, stored in this intent - Must
- [x] **comparison-report.md** ✅ GENERATED (process-metrics, bolt `process-metrics-report-44ef99e2`): a final report that compares the metrics of this intent with the baseline and with the NFR "Process" - Must
- [x] **execution-question-metrics.md** ✅ GENERATED (process-metrics, bolt `process-metrics-baseline-44ef99e2`): `aidlc-metrics` to compute execution metrics (concurrent bolts, wave wall time against the sum of bolt - Must
- [x] **git-process-metrics.md** ✅ GENERATED (process-metrics, bolt `process-metrics-baseline-44ef99e2`): `aidlc-metrics intent <id>` and `aidlc-metrics range <from>..<to>` to compute the git metrics of an intent - Must

### parallelisation-44ef99e2 / bolt-execution
- [x] **backend-decision-rules.md** ✅ GENERATED (bolt-execution, bolt `bolt-execution-spike-44ef99e2`): a decision table that says when work runs as a subagent and when in an Orca worker, with its constraints - Must
- [x] **backend-selection.md** ✅ GENERATED (bolt-execution, bolt `bolt-execution-runner-44ef99e2`): the runner to choose the backend of each bolt by a fixed order of settings and rules and to say which rule - Must
- [x] **bolt-dag-plan.md** ✅ GENERATED (bolt-execution, bolt `bolt-execution-scheduler-44ef99e2`): the bolt DAG of the intent, its waves and the set of bolts that can start now, computed by the tool - Must
- [x] **bolt-runner-contract.md** ✅ GENERATED (bolt-execution, bolt `bolt-execution-runner-44ef99e2`): one command that prepares a bolt run on the selected backend and prints exactly what I must execute - Must
- [x] **execution-limits.md** ✅ GENERATED (bolt-execution, bolt `bolt-execution-scheduler-44ef99e2`): concurrency and resource limits read from one project settings file and applied by the scheduler - Should
- [x] **loop-state-resume.md** ✅ GENERATED (bolt-execution, bolt `bolt-execution-scheduler-44ef99e2`): the coordinator loop state recorded on disk, resumable, and cleaned up when the loop ends - Must
- [x] **orca-backend-capabilities.md** ✅ GENERATED (bolt-execution, bolt `bolt-execution-spike-44ef99e2`): the capabilities of Orca workers and Orca orchestration verified by experiment or by documentation - Must
- [x] **orca-binary-resolution.md** ✅ GENERATED (bolt-execution, bolt `bolt-execution-runner-44ef99e2`): every Orca call of the toolkit to use the Orca binary resolved by the orchestration rule - Must
- [x] **owned-paths-overlap.md** ✅ GENERATED (bolt-execution, bolt `bolt-execution-scheduler-44ef99e2`): bolts whose `owned_paths` overlap never to run at the same time - Must
- [x] **stage-delegation-reconcile.md** ✅ GENERATED (bolt-execution, bolt `bolt-execution-runner-44ef99e2`): stage-level delegation (`aidlc-models delegate`) and the bolt runner (`aidlc-run start`) to follow one - Should
- [x] **subagent-backend-capabilities.md** ✅ GENERATED (bolt-execution, bolt `bolt-execution-spike-44ef99e2`): the capabilities of Claude Code background subagents verified by experiment or by documentation - Must
- [x] **worker-permission-profile.md** ✅ GENERATED (bolt-execution, bolt `bolt-execution-runner-44ef99e2`): each worker launched with a permission profile that covers its bolt, and every action outside it turned - Must

### parallelisation-44ef99e2 / human-interface
- [x] **autonomy-level-setting.md** ✅ GENERATED (human-interface, bolt `human-interface-autonomy-44ef99e2`): to set an autonomy level once per project, override it per intent and switch it during an intent - Must
- [x] **coordinator-inbox.md** ✅ GENERATED (human-interface, bolt `human-interface-questions-44ef99e2`): every pending question shown there, answered there, delivered to the asking worker, and shown again after a - Must
- [x] **decision-kind-rules.md** ✅ GENERATED (human-interface, bolt `human-interface-autonomy-44ef99e2`): one deterministic rule table that maps a decision kind and the effective autonomy level to "coordinator" or - Must
- [x] **decision-record.md** ✅ GENERATED (human-interface, bolt `human-interface-autonomy-44ef99e2`): every human-decision command to record whether the human or the coordinator decided, under which level and - Must
- [x] **orca-question-bridge.md** ✅ GENERATED (human-interface, bolt `human-interface-questions-44ef99e2`): a worker question to reach the coordinator inbox through Orca `ask`, and my answer to reach the worker - Must
- [x] **pending-question-notification.md** ✅ GENERATED (human-interface, bolt `human-interface-questions-44ef99e2`): a desktop or push notification when a question waits for my answer - Should
- [x] **question-event-log.md** ✅ GENERATED (human-interface, bolt `human-interface-questions-44ef99e2`): each question to be a structured event in one append-only log per intent, with ask, show and answer times - Must
- [x] **subagent-needs-decision.md** ✅ GENERATED (human-interface, bolt `human-interface-questions-44ef99e2`): a subagent that needs a decision to end with a structured `needs-decision` result that lands in the - Must
- [x] **worker-human-only-guard.md** ✅ GENERATED (human-interface, bolt `human-interface-autonomy-44ef99e2`): the hook to refuse human-only decisions in any worker, whether or not the hook input carries `agentId` - Must

### parallelisation-44ef99e2 / git-model
- [x] **configurable-target-branch.md** ✅ GENERATED (git-model, bolt `git-model-branches-44ef99e2`): the branch that my topic branch goes to to be a project setting with a per-intent override - Must
- [x] **git-block-migration.md** ✅ GENERATED (git-model, bolt `git-model-migration-44ef99e2`): one idempotent command with a dry run that converts every `git:` block to the new schema and gives blocks - Must
- [x] **integration-conflict-on-topic.md** ✅ GENERATED (git-model, bolt `git-model-integration-44ef99e2`): the conflict resolved on the topic branch after the bolt is complete, finished by one command that writes the - Must
- [x] **integration-state-from-git.md** ✅ GENERATED (git-model, bolt `git-model-integration-44ef99e2`): the integrated state of a bolt to be derived from the topic history (trailer `Bolt: <bolt-id>` on a - Must
- [x] **intent-start-on-current-branch.md** ✅ GENERATED (git-model, bolt `git-model-branches-44ef99e2`): `aidlc-git intent start` to adopt the branch checked out in that terminal as the topic branch, and to create - Must
- [x] **legacy-path-removal.md** ✅ GENERATED (git-model, bolt `git-model-migration-44ef99e2`): the code paths for intents and bolts without a `git:` block, and for old-schema blocks, removed after the - Must
- [x] **remove-stage-branches.md** ✅ GENERATED (git-model, bolt `git-model-branches-44ef99e2`): inception and operations artifacts committed directly on the topic branch - Must
- [x] **session-bolt-on-topic.md** ✅ GENERATED (git-model, bolt `git-model-branches-44ef99e2`): the bolt to run directly on the topic branch when `bolt_branches` is `when-isolated` - Must
- [x] **short-bolt-branches.md** ✅ GENERATED (git-model, bolt `git-model-branches-44ef99e2`): an isolated bolt to get a branch `bolt/<bolt-id>` and its own worktree, and the guards to accept that name - Must
- [x] **single-merge-integration.md** ✅ GENERATED (git-model, bolt `git-model-integration-44ef99e2`): `aidlc-git integrate` to add exactly one `--no-ff` merge commit that names the bolt in a trailer - Must
- [x] **upstream-sync-policy.md** ✅ GENERATED (git-model, bolt `git-model-integration-44ef99e2`): `aidlc-git sync --intent <intent-id>` to merge the target into the topic branch only when no bolt of the - Must

### parallelisation-44ef99e2 / methodology-docs
- [x] **coordinator-loop-skill.md** ✅ GENERATED (methodology-docs, bolt `methodology-docs-skills-44ef99e2`): the construction agent, the `bolt-start` skill and the tdd-verified bolt type to drive the coordinator loop - Must
- [x] **git-model-guide.md** ✅ GENERATED (methodology-docs, bolt `methodology-docs-guide-44ef99e2`): the git pages (en, ru) to describe the topic branch of the coordinator terminal, the target branch, - Must
- [x] **inception-operations-git-skills.md** ✅ GENERATED (methodology-docs, bolt `methodology-docs-skills-44ef99e2`): the inception, operations and master skills to commit on the topic branch and start the intent with - Must
- [x] **memory-practice-pointers.md** ✅ GENERATED (methodology-docs, bolt `methodology-docs-guide-44ef99e2`): those files reduced to pointers to the documentation and the settings that now carry the practice - Should
- [x] **parallel-execution-guide.md** ✅ GENERATED (methodology-docs, bolt `methodology-docs-guide-44ef99e2`): bilingual pages on parallel execution, the human interface, their settings and the process metrics - Must
- [x] **project-rules-update.md** ✅ GENERATED (methodology-docs, bolt `methodology-docs-skills-44ef99e2`): CLAUDE.md sections 3-4 and `memory-bank/git.yaml` to describe the topic branch of the coordinator terminal, - Must

### harness-guards-6d7e2dab / tool-guards
- [ ] **mcp-policy-file.md** ✅ GENERATED (tool-guards, bolt `tool-guards-mcp-policy-6d7e2dab`): a reviewed list of read-only MCP tools
- [ ] **mcp-write-denied.md** ✅ GENERATED (tool-guards, bolt `tool-guards-mcp-policy-6d7e2dab`): an unlisted MCP tool refused in every mode
- [ ] **mcp-guard-fails-closed.md** ✅ GENERATED (tool-guards, bolt `tool-guards-mcp-policy-6d7e2dab`): any failure of the rule to end in a deny
- [ ] **mcp-one-shot-grant.md** ✅ GENERATED (tool-guards, bolt `tool-guards-mcp-grant-6d7e2dab`): to allow one denied call from my terminal
- [ ] **check-config-protected.md** ✅ GENERATED (tool-guards, bolt `tool-guards-config-protection-6d7e2dab`): role runs unable to weaken linters

### harness-guards-6d7e2dab / integration-suite
- [ ] **suite-configuration.md** ✅ GENERATED (integration-suite, bolt `integration-suite-run-6d7e2dab`): the suite configured as argument arrays
- [ ] **suite-after-integrate.md** ✅ GENERATED (integration-suite, bolt `integration-suite-run-6d7e2dab`): the suite run on each merge
- [ ] **suite-before-finish.md** ✅ GENERATED (integration-suite, bolt `integration-suite-run-6d7e2dab`): `intent finish` refused without a green tip
- [ ] **suite-skip-human-only.md** ✅ GENERATED (integration-suite, bolt `integration-suite-run-6d7e2dab`): a recorded way to skip the suite

### harness-guards-6d7e2dab / commit-scans
- [ ] **shared-secret-rules.md** ✅ GENERATED (commit-scans, bolt `commit-scans-secrets-6d7e2dab`): one source of secret rules
- [ ] **staged-secret-refused.md** ✅ GENERATED (commit-scans, bolt `commit-scans-secrets-6d7e2dab`): a secret refused before the commit exists
- [ ] **gitleaks-optional.md** ✅ GENERATED (commit-scans, bolt `commit-scans-secrets-6d7e2dab`): `gitleaks` used when installed
- [ ] **invisible-unicode-refused.md** ✅ GENERATED (commit-scans, bolt `commit-scans-content-6d7e2dab`): hidden characters refused in agent files
- [ ] **personal-path-refused.md** ✅ GENERATED (commit-scans, bolt `commit-scans-content-6d7e2dab`): personal paths refused in public files

### harness-guards-6d7e2dab / cost-visibility
- [ ] **bolt-cost-warning.md** ✅ GENERATED (cost-visibility, bolt `cost-visibility-reporting-6d7e2dab`): a warning when a bolt crosses its threshold
- [ ] **cache-metrics-report.md** ✅ GENERATED (cost-visibility, bolt `cost-visibility-reporting-6d7e2dab`): cache hit rate in the report

### harness-guards-6d7e2dab / approval-binding
- [ ] **checkpoint-digest.md** ✅ GENERATED (approval-binding, bolt `approval-binding-digest-6d7e2dab`): an approval tied to what I reviewed
- [ ] **question-artifact-digest.md** ✅ GENERATED (approval-binding, bolt `approval-binding-digest-6d7e2dab`): a stale answer refused

### harness-guards-6d7e2dab / supply-chain
- [ ] **third-party-notices-scope.md** ✅ GENERATED (supply-chain, bolt `supply-chain-notices-6d7e2dab`): ECC recorded before any text is adapted
- [ ] **stale-statements.md** ✅ GENERATED (supply-chain, bolt `supply-chain-notices-6d7e2dab`): documents that match the repository
- [ ] **dependency-audit-target.md** ✅ GENERATED (supply-chain, bolt `supply-chain-audit-6d7e2dab`): one command that audits dependencies
- [ ] **mcp-dependency-review-skill.md** ✅ GENERATED (supply-chain, bolt `supply-chain-audit-6d7e2dab`): a static review of MCP and image references
- [ ] **compose-digest-pin.md** ✅ GENERATED (supply-chain, bolt `supply-chain-audit-6d7e2dab`): the SearXNG image pinned by digest

### harness-guards-6d7e2dab / guards-docs
- [ ] **guards-documentation.md** ✅ GENERATED (guards-docs, bolt `guards-docs-sync-6d7e2dab`): every change documented in both languages

### harness-guards-6d7e2dab / worker-launch
- [ ] **worker-launch-waits-ready.md** ✅ GENERATED (worker-launch, bolt `worker-launch-fixes-6d7e2dab`): the task sent only to a ready agent
- [ ] **worker-reads-orca-messages.md** ✅ GENERATED (worker-launch, bolt `worker-launch-fixes-6d7e2dab`): `orca orchestration` allowed in the form Orca prints
- [ ] **worker-worktree-dependencies.md** ✅ GENERATED (worker-launch, bolt `worker-launch-fixes-6d7e2dab`): dependencies installed in my worktree
- [ ] **worker-profile-basics.md** ✅ GENERATED (worker-launch, bolt `worker-launch-fixes-6d7e2dab`): the plain commands the bolt type needs
- [ ] **completion-rule-absolute-path.md** ✅ GENERATED (worker-launch, bolt `worker-launch-hardening-6d7e2dab`): the completion script allowed only by an absolute path
- [ ] **readiness-timeout-reported.md** ✅ GENERATED (worker-launch, bolt `worker-launch-hardening-6d7e2dab`): a readiness timeout reported by real code
- [ ] **resume-detects-partial-install.md** ✅ GENERATED (worker-launch, bolt `worker-launch-hardening-6d7e2dab`): an interrupted install detected on resume
- [ ] **green-gate-clean-environment.md** ✅ GENERATED (worker-launch, bolt `worker-launch-hardening-6d7e2dab`): the green gate unaffected by my environment
- [ ] **launcher-tests-umask.md** ✅ GENERATED (worker-launch, bolt `worker-launch-hardening-6d7e2dab`): launcher tests independent of the umask
- [ ] **suite-error-rolls-back.md** ✅ GENERATED (integration-suite, bolt `integration-suite-hardening-6d7e2dab`): an error in the suite step handled like a failed suite
- [ ] **finish-refuses-dirty-pass.md** ✅ GENERATED (integration-suite, bolt `integration-suite-hardening-6d7e2dab`): no pass recorded from a dirty worktree
- [ ] **continue-uses-topic-suite.md** ✅ GENERATED (integration-suite, bolt `integration-suite-hardening-6d7e2dab`): `--continue` using the suite of the topic branch
- [ ] **fix-pass-accepts-high.md** ✅ GENERATED (integration-suite, bolt `integration-suite-hardening-6d7e2dab`): any confirmed high or critical finding eligible for the fix pass
- [ ] **model-runs-merge-without-conflict.md** ✅ GENERATED (integration-suite, bolt `integration-suite-hardening-6d7e2dab`): run records merged without a conflict
- [ ] **discover-reserved-ids.md** ✅ GENERATED (integration-suite, bolt `integration-suite-discover-stability-6d7e2dab`): model discovery behaves the same for every candidate id

### harness-guards-6d7e2dab / harness-followups

- [ ] **coverage-test-extension.md** DESCOPED 2026-12-15 (harness-followups, bolt `harness-followups-coverage-test-extension-6d7e2dab`): supported additive supplemental tests after a proven current coverage-only green failure - Must - Draft, created 2026-11-10T18:07:18Z. Path: `memory-bank/intents/harness-guards-6d7e2dab/units/harness-followups/stories/coverage-test-extension.md`.

## autonomous-publish-3bf017c1

### autonomous-publish-3bf017c1 / publish-merge

- [ ] **pr-merge-command.md** (bolt `publish-merge-command-3bf017c1`) - Must - Draft, created 2026-12-15T16:58:31Z. Path: `memory-bank/intents/autonomous-publish-3bf017c1/units/publish-merge/stories/pr-merge-command.md`.
- [ ] **pr-merge-ci-gate.md** (bolt `publish-merge-command-3bf017c1`) - Must - Draft, created 2026-12-15T16:58:31Z. Path: `memory-bank/intents/autonomous-publish-3bf017c1/units/publish-merge/stories/pr-merge-ci-gate.md`.
- [ ] **publish-merge-failure-report.md** (bolt `publish-merge-command-3bf017c1`) - Must - Draft, created 2026-12-15T16:58:31Z. Path: `memory-bank/intents/autonomous-publish-3bf017c1/units/publish-merge/stories/publish-merge-failure-report.md`.
- [ ] **worker-role-refusal.md** (bolt `publish-merge-command-3bf017c1`) - Must - Draft, created 2026-12-15T16:58:31Z. Path: `memory-bank/intents/autonomous-publish-3bf017c1/units/publish-merge/stories/worker-role-refusal.md`.

### autonomous-publish-3bf017c1 / autonomous-guard

- [ ] **autonomous-publish-allowed.md** (bolt `autonomous-guard-rules-3bf017c1`) - Must - Draft, created 2026-12-15T16:58:31Z. Path: `memory-bank/intents/autonomous-publish-3bf017c1/units/autonomous-guard/stories/autonomous-publish-allowed.md`.
- [ ] **autonomous-target-limit.md** (bolt `autonomous-guard-rules-3bf017c1`) - Must - Draft, created 2026-12-15T16:58:31Z. Path: `memory-bank/intents/autonomous-publish-3bf017c1/units/autonomous-guard/stories/autonomous-target-limit.md`.
- [ ] **push-mr-decision-parity.md** (bolt `autonomous-guard-rules-3bf017c1`) - Must - Draft, created 2026-12-15T16:58:31Z. Path: `memory-bank/intents/autonomous-publish-3bf017c1/units/autonomous-guard/stories/push-mr-decision-parity.md`.
- [ ] **expanded-push-mr-words-denied.md** (bolt `autonomous-guard-hardening-3bf017c1`) - Must - Draft, created 2026-12-15T20:35:44Z. Path: `memory-bank/intents/autonomous-publish-3bf017c1/units/autonomous-guard/stories/expanded-push-mr-words-denied.md`.
- [ ] **autonomy-level-write-guard.md** (bolt `autonomous-guard-hardening-3bf017c1`) - Must - Draft, created 2026-12-15T20:35:44Z. Path: `memory-bank/intents/autonomous-publish-3bf017c1/units/autonomous-guard/stories/autonomy-level-write-guard.md`.

### autonomous-publish-3bf017c1 / delivery-docs

- [ ] **construction-autonomous-delivery.md** (bolt `delivery-docs-guide-3bf017c1`) - Should - Draft, created 2026-12-15T16:58:31Z. Path: `memory-bank/intents/autonomous-publish-3bf017c1/units/delivery-docs/stories/construction-autonomous-delivery.md`.
- [ ] **autonomous-publish-docs.md** (bolt `delivery-docs-guide-3bf017c1`) - Must - Draft, created 2026-12-15T16:58:31Z. Path: `memory-bank/intents/autonomous-publish-3bf017c1/units/delivery-docs/stories/autonomous-publish-docs.md`.

### autonomous-publish-3bf017c1 / worker-profile

- [ ] **edit-only-path-rules.md** (bolt `worker-profile-edit-rules-3bf017c1`) - Should - Draft, created 2026-12-15T17:12:53Z. Path: `memory-bank/intents/autonomous-publish-3bf017c1/units/worker-profile/stories/edit-only-path-rules.md`.

### autonomous-publish-3bf017c1 / verifier-selection

- [ ] **init-refuses-unselected-roles.md** (bolt `verifier-selection-gate-3bf017c1`) - Must - Draft, created 2026-12-16T09:00:00Z. Path: `memory-bank/intents/autonomous-publish-3bf017c1/units/verifier-selection/stories/init-refuses-unselected-roles.md`.
- [ ] **selection-recorded-in-state.md** (bolt `verifier-selection-gate-3bf017c1`) - Must - Draft, created 2026-12-16T09:00:00Z. Path: `memory-bank/intents/autonomous-publish-3bf017c1/units/verifier-selection/stories/selection-recorded-in-state.md`.

### autonomous-publish-3bf017c1 / instructions-docs

- [ ] **bolt-plan-asks-verifiers.md** (bolt `instructions-docs-guide-3bf017c1`) - Must - Draft, created 2026-12-16T09:00:00Z. Path: `memory-bank/intents/autonomous-publish-3bf017c1/units/instructions-docs/stories/bolt-plan-asks-verifiers.md`.
- [ ] **verifier-selection-docs.md** (bolt `instructions-docs-guide-3bf017c1`) - Must - Draft, created 2026-12-16T09:00:00Z. Path: `memory-bank/intents/autonomous-publish-3bf017c1/units/instructions-docs/stories/verifier-selection-docs.md`.
- [ ] **hardening-rules-docs.md** (bolt `instructions-docs-guide-3bf017c1`) - Must - Draft, created 2026-12-16T09:00:00Z. Path: `memory-bank/intents/autonomous-publish-3bf017c1/units/instructions-docs/stories/hardening-rules-docs.md`.
