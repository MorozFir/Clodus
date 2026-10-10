# Global Story Index

## Overview
- **Total stories**: 114
- **Generated**: 114
- **Last updated**: 2026-10-10T13:00:00Z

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

## Stories by Status

- **Planned**: 0
- **Generated**: 76
- **In Progress**: 0
- **Completed**: 76

## Stories by Priority

- **Must**: 63
- **Should**: 13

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
