---
unit: verifier-agents
intent: verification-agents
created: 2026-10-05T14:14:59Z
last_updated: 2026-10-05T21:44:04Z
last_updated: 2026-10-05T21:47:14Z
last_updated: 2026-10-05T21:51:32Z
last_updated: 2026-10-06T03:23:54Z
last_updated: 2026-10-08T13:23:39Z
last_updated: 2026-10-08T13:26:21Z
last_updated: 2026-10-08T13:26:11Z
last_updated: 2026-10-08T15:33:48Z
last_updated: 2026-10-08T15:38:11Z
last_updated: 2026-10-08T17:47:30Z
---

# Construction Log: verifier-agents

## Original Plan

**From Inception**: 5 bolts planned
**Planned Date**: 2026-10-05

| Bolt ID | Stories | Type |
|---------|---------|------|
| verifier-agents-shared-contract | findings-format-skill, verifier-common-protocol, third-party-notices | simple-construction-bolt |
| verifier-agents-security | security-verifier-agent, security-checklist-skill | simple-construction-bolt |
| verifier-agents-functional-edge | functional-verifier-agent, edge-case-auditor-agent, edge-case-taxonomy-skill | simple-construction-bolt |
| verifier-agents-workers | test-author-agent, implementer-agent, finding-refuter-agent | simple-construction-bolt |
| verifier-agents-calibration | seeded-defect-corpus, verifier-calibration-run | simple-construction-bolt |

## Replanning History

| Date | Action | Change | Reason | Approved |
|------|--------|--------|--------|----------|
| 2026-10-08T15:33:48Z | append | new bolt verifier-agents-tuning (5 stories, requires verifier-agents-calibration and verification-gates-review-fixes) | calibration run 1 (report 2026-10-06) below thresholds: functional precision on clean controls 0.25, edge-case 0.50; human decided to tune now, keep thresholds and the default bolt type | Yes (coordinator) |

## Current Bolt Structure

| Bolt ID | Stories | Status | Changed |
|---------|---------|--------|---------|
| verifier-agents-shared-contract | findings-format-skill, verifier-common-protocol, third-party-notices | ✅ complete | - |
| verifier-agents-security | security-verifier-agent, security-checklist-skill | ✅ complete | - |
| verifier-agents-functional-edge | functional-verifier-agent, edge-case-auditor-agent, edge-case-taxonomy-skill | ✅ complete | - |
| verifier-agents-workers | test-author-agent, implementer-agent, finding-refuter-agent | ✅ complete | - |
| verifier-agents-calibration | seeded-defect-corpus, verifier-calibration-run | ✅ complete | - |
| verifier-agents-tuning | functional-severity-root-cause, refuter-coverage-severity, calibration-corpus-label-review, verifier-calibration-rerun, calibration-results-docs | ✅ complete | appended 2026-10-08 |

## Execution History

| Date | Bolt | Event | Details |
|------|------|-------|---------|
| 2026-10-05T14:14:59Z | verifier-agents-shared-contract | started | Stage 1: plan |
| 2026-10-05T14:19:34Z | verifier-agents-shared-contract | stage-complete | plan → implement (acceptance checks written and run red: 24/24 fail on missing files) |
| 2026-10-05T16:46:25Z | verifier-agents-shared-contract | stage-complete | implement → test (three deliverables authored; acceptance checks 24/24 pass) |
| 2026-10-05T16:47:10Z | verifier-agents-shared-contract | stage-complete | test (24/24 checks pass; sensitivity run 4/4 injected defects caught; test-walkthrough.md) |
| 2026-10-05T16:47:15Z | verifier-agents-shared-contract | completed | bolt-complete.cjs: bolt complete; stories findings-format-skill, verifier-common-protocol, third-party-notices draft → complete |
| 2026-10-05T16:50:31Z | verifier-agents-security | started | Stage 1: plan |
| 2026-10-05T16:53:37Z | verifier-agents-security | stage-complete | plan → implement (acceptance checks written and run red: 23/23 fail on missing files) |
| 2026-10-05T16:59:28Z | verifier-agents-security | stage-complete | implement → test (role definition and checklist skill authored; acceptance checks 18/23 pass, 5 dry-run checks pending) |
| 2026-10-05T21:44:04Z | verifier-agents-security | stage-complete | test (23/23 checks pass; dry runs sqli and docs-only; sensitivity run 5/5 injected defects caught; npm run check pass; test-walkthrough.md) |
| 2026-10-05T21:44:04Z | verifier-agents-security | completed | bolt-complete.cjs: bolt complete; stories security-verifier-agent, security-checklist-skill draft → complete |
| 2026-10-05T16:51:04Z | verifier-agents-workers | started | Stage 1: plan |
| 2026-10-05T16:56:53Z | verifier-agents-workers | stage-complete | plan → implement (acceptance checks and three dry-run fixtures written; red run 30/31 fail on missing role files and dry-run outputs, ownership check passes) |
| 2026-10-05T17:00:07Z | verifier-agents-workers | stage-complete | implement → test (three role definitions authored; static checks 28/28 pass, 3 dry-run checks pending) |
| 2026-10-05T21:47:11Z | verifier-agents-workers | stage-complete | test (31/31 checks pass; dry runs: refuter defenses -> refute/sanitizer-present, refuter execution -> unverified, test author 2 findings -> 3 failing linked tests; refuter output rules fixed after 2 failed dry runs; sensitivity 6/6 defects caught; npm run check exit 0; test-walkthrough.md) |
| 2026-10-05T21:47:14Z | verifier-agents-workers | completed | bolt-complete.cjs: bolt complete; stories test-author-agent, implementer-agent, finding-refuter-agent draft → complete |
| 2026-10-05T16:50:13Z | verifier-agents-functional-edge | started | Stage 1: plan |
| 2026-10-05T16:56:35Z | verifier-agents-functional-edge | stage-complete | plan → implement (acceptance checks and dry-run fixtures written; checks run red: 37/37 fail on missing files) |
| 2026-10-05T21:43:01Z | verifier-agents-functional-edge | stage-complete | implement → test (two role definitions and the taxonomy skill authored; static checks 26/26 pass, dry-run checks pending) |
| 2026-10-05T21:51:18Z | verifier-agents-functional-edge | stage-complete | test (37/37 checks pass; dry runs of both roles on fixtures, two attempts each; EC-2 dry-run check refined with coordinator approval; sensitivity run 7/7 injected defects caught; npm run check exit 0; test-walkthrough.md) |
| 2026-10-05T21:51:32Z | verifier-agents-functional-edge | completed | bolt-complete.cjs: bolt complete; stories functional-verifier-agent, edge-case-auditor-agent, edge-case-taxonomy-skill draft → complete |
| 2026-10-06T03:12:19Z | verifier-agents-calibration | started | Stage 1: plan |
| 2026-10-06T03:23:54Z | verifier-agents-calibration | non-owned edit | coordinator-approved gate fix (option A): `integrations/specsmd/src/gate/ledger/validate.ts`, `integrations/specsmd/src/schema/findings.schema.json`, `integrations/specsmd/src/gate/ledger/validate.test.ts` accept `attack: null` (test-first: 1 new test red, then green; npm run check exit 0) |
| 2026-10-06T03:23:54Z | verifier-agents-calibration | stage-complete | plan → implement (acceptance checks and library unit tests written and run red: 21/24 fail on missing libraries, corpus, runbook, report and planned notices rows) |
| 2026-10-08T13:23:39Z | verifier-agents-calibration | stage-complete | implement → test (corpus 16 fixtures, harness, runbook, notices register; calibration run 1: 48 verifier + 121 refuter runs, 0 failed, report 2026-10-06; pass^3 not run by human decision; 50/50 unit tests, acceptance checks 20/20) |
| 2026-10-08T13:26:11Z | verifier-agents-calibration | stage-complete | test (acceptance checks 20/20, unit tests 50/50, npm run check exit 0, check-corpus 0 issues, validate-outputs 12/12, sensitivity 6/6; notices skill-level rows kept as partial for the functional-edge check; test-walkthrough.md) |
| 2026-10-08T13:26:21Z | verifier-agents-calibration | completed | bolt-complete.cjs: bolt complete; stories seeded-defect-corpus, verifier-calibration-run draft → complete; unit stories-defined → complete |
| 2026-10-08T15:36:00Z | verifier-agents-tuning | started | Stage 1: plan |
| 2026-10-08T15:38:11Z | verifier-agents-tuning | stage-complete | plan → implement (acceptance checks `checks/tuning.test.mjs` written and run red: 19/23 fail on missing rubric and reporting rules, corpus tests, labels, run 2 report and docs; 3 new unit tests of the `debatable` label fail; coordinator approved the change of `verification-docs-loop/checks/docs.test.mjs`) |
| 2026-10-08T16:31:07Z | verifier-agents-tuning | paused | implement: role files changed (`.claude/agents/aidlc-functional-verifier.md`, `.claude/agents/aidlc-finding-refuter.md`, `.claude/skills/aidlc-findings-format/SKILL.md`), corpus label review applied, docs check changed (coordinator-approved); calibration run 2026-10-08 stopped by a session limit after the verifier stage (48 verifier runs ok, no refuter runs); resume with `calibrate.mjs run --date 2026-10-08 --resume` after the reset |
| 2026-10-08T16:52:10Z | verifier-agents-tuning | non-owned edit | coordinator-approved: `docs/en/verification/configuration.md`, `docs/ru/verification/configuration.md` link section 3.6 through the explicit anchor `trust-model-of-commands` in both languages (the `verification-docs-loop` check "configuration: same inline code and links per section" failed on the topic branch); paths added to owned_paths; calibration run 2026-10-08 resumed after the limit reset with `--resume --parallel 2` |
| 2026-10-08T17:47:28Z | verifier-agents-tuning | stage-complete | implement → test (role files `.claude/agents/aidlc-functional-verifier.md`, `.claude/agents/aidlc-finding-refuter.md`, `.claude/skills/aidlc-findings-format/SKILL.md` tuned; corpus label review applied; calibration run 2026-10-08 after resume: 48 verifier + 102 refuter runs, 1 failed (functional schema-invalid); functional clean precision 0.25 → 1.00, refuter agreement 0.71 → 0.94, edge-case clean precision 0.50, security recall 0.83 (location mismatch); pass^3 not run (budget); report 2026-10-08; roles reference section 7 in both languages) |
| 2026-10-08T17:47:30Z | verifier-agents-tuning | stage-complete | test (tuning checks 23/23, tools unit tests 54/54, functional-edge 37/37, shared-contract 24/24, security 23/23, workers 30/31 and calibration 19/20 with only the branch-local ownership checks failing, verification-docs-loop 88/88, check-corpus 0 issues, validate-outputs 12 ok, npm run check exit 0; test-walkthrough.md) |
| 2026-10-08T17:47:30Z | verifier-agents-tuning | completed | bolt-complete.cjs: bolt complete; stories functional-severity-root-cause, refuter-coverage-severity, calibration-corpus-label-review, verifier-calibration-rerun, calibration-results-docs draft → complete; its change of the intent status in `requirements.md` (units-defined → complete) reverted, because other bolts of the intent run in parallel and the file is not owned |

## Execution Summary

| Metric | Value |
|--------|-------|
| Original bolts planned | 5 |
| Current bolt count | 6 |
| Bolts completed | 6 |
| Bolts in progress | 0 |
| Bolts remaining | 0 |
| Replanning events | 1 |

## Notes

- verifier-agents-functional-edge: human stage checkpoints delegated to the coordinator; one check change (edge-case
  EC-2 dry-run check) approved by the coordinator and recorded in test-walkthrough.md.
- verifier-agents-shared-contract: human stage checkpoints delegated to the coordinator (plan approved before
  dispatch); stages recorded here and in `bolt.md` without stopping.
- verifier-agents-security: human stage checkpoints delegated to the coordinator (plan approved before dispatch);
  stages recorded here and in `bolt.md` without stopping. Story AC-4 dry run executed through
  `memory-bank/bolts/verifier-agents-security/dry-run/run.sh`.
- verifier-agents-workers: same delegation of stage checkpoints to the coordinator; dry runs of the roles recorded
  under `memory-bank/bolts/verifier-agents-workers/dry-run/`.
- verifier-agents-calibration: human stage checkpoints delegated to the coordinator. Gate validation of role outputs
  (coordinator note 3) found `attack: null` rejected by the gate although the findings format requires it for non-security
  roles; both functional-edge dry-run outputs and the functional and edge-case examples failed. Fixed in the gate with
  coordinator approval (non-owned paths listed above). Reported to the coordinator, not fixed here: the green gate computes
  `reviewed_tree` from in-scope files only, so `git diff <base_commit> <reviewed_tree>` lists out-of-scope files as
  deleted; the calibration harness restricts the diff to the changed code files.
- verifier-agents-tuning: human stage checkpoints delegated to the coordinator. Human decisions (through the
  coordinator): thresholds and default bolt type kept, tuning now, proposed labels of report 2026-10-06 accepted. Role
  checks extended first and observed red. Calibration run 2026-10-08 stopped once on a session limit and was redone
  with `--resume`; pass^3 not run. Coordinator-approved non-owned paths: `memory-bank/bolts/verification-docs-loop/checks/docs.test.mjs`,
  `docs/{en,ru}/verification/configuration.md`.
