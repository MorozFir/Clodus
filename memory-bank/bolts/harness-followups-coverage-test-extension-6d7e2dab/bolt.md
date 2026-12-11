---
id: harness-followups-coverage-test-extension-6d7e2dab
unit: harness-followups
intent: harness-guards-6d7e2dab
type: tdd-verified-construction-bolt
status: blocked
stories:
  - coverage-test-extension
created: 2026-11-10T18:07:18Z
started: null
completed: null
current_stage: null
stages_completed: []
requires_bolts:
  - harness-followups-hardening-6d7e2dab
  - harness-followups-boundary-fixes-6d7e2dab
  - approval-binding-digest-6d7e2dab
enables_bolts:
  - commit-scans-secrets-6d7e2dab
owned_paths:
  - integrations/specsmd/src/gate/loop/coverage-extension-inputs.ts
  - integrations/specsmd/src/gate/loop/gate-cli.test.ts
  - integrations/specsmd/src/hook/bash-rules-autonomy.test.ts
  - integrations/specsmd/src/gate/tests/test-run-limits.ts
  - integrations/specsmd/src/gate/tests/test-run-limits.test.ts
  - integrations/specsmd/src/run/scheduler/test-lock.ts
  - integrations/specsmd/src/run/scheduler/test-lock.test.ts
  - integrations/specsmd/src/gate/tests/go-subtests.ts
  - integrations/specsmd/src/gate/tests/list-tests.ts
  - integrations/specsmd/src/gate/tests/gate-report.ts
  - integrations/specsmd/src/gate/tests/run-tests.ts
  - integrations/specsmd/src/gate/tests/run-step.ts
  - integrations/specsmd/src/hook/types.ts
  - integrations/specsmd/src/autonomy/rules.ts
  - integrations/specsmd/src/shared/fs-atomic.test.ts
  - integrations/specsmd/src/shared/fs-atomic.ts
  - integrations/specsmd/src/gate/loop/phases.ts
  - integrations/specsmd/src/gate/loop/commands-coverage-extension*.ts
  - integrations/specsmd/src/gate/loop/coverage-extension*.ts
  - integrations/specsmd/src/gate/loop/commands-gates.ts
  - integrations/specsmd/src/gate/loop/gate-cli.ts
  - integrations/specsmd/src/gate/loop/types.ts
  - integrations/specsmd/src/gate/loop/state.ts
  - integrations/specsmd/src/gate/loop/advance.ts
  - integrations/specsmd/src/gate/loop/report.ts
  - integrations/specsmd/src/gate/loop/context.ts
  - integrations/specsmd/src/gate/tests/coverage-extension*.ts
  - integrations/specsmd/src/gate/tests/green.ts
  - integrations/specsmd/src/gate/tests/types.ts
  - integrations/specsmd/src/gate/tests/lock.ts
  - integrations/specsmd/src/schema/loop-state.schema.json
  - integrations/specsmd/src/schema/gate-report.schema.json
  - integrations/specsmd/src/schema/test-lock.schema.json
  - docs/en/verification/loop.md
  - docs/ru/verification/loop.md
  - .specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md
requires_units: []
blocks: false
complexity:
  avg_complexity: 3
  avg_uncertainty: 2
  max_dependencies: 2
  testing_scope: 3
models:
  complexity:
    level: high
    source: rubric
    score: 10
    risk:
      - public-interface
      - security
    rationale: score 10 (3+2+2+3), risk public-interface, security -> high
    override_reason: null
  pin: null
---

# Bolt: harness-followups-coverage-test-extension-6d7e2dab

## Objective

Implement a strictly additive, decision-recorded supplemental-test transition after a proven current coverage-only green failure. User approved a separate infrastructure bolt based on `memory-bank/proposals/coverage-test-extension.md`; this artifact records the plan at 2026-11-10T18:07:18Z, not a fabricated approval timestamp. Story `coverage-test-extension` contains the ten binding criteria.

## Explicit Legacy Admission Design

The live scanner's latest failure report has no historical production fingerprint. `green.ts` records `reviewed_tree` and `scope` only after every green step passes. Its `green-0-2.json` therefore has `reviewed_tree: null` and no `scope`. Its numbers prove a coverage failure, not identity of current production. Matching today's hashes or a prose claim cannot repair that historical proof.

The coordinator selected an explicit audited admission probe as the compatibility path. The proposed extension command retains the old report and independently runs the existing snapshotted checks through coverage against current inputs, requiring current coverage-only shortfall. It binds production bytes, HEAD/base commit/index, locked tests, effective config and command-input fingerprints before/after, retaining raw coverage and exact outcomes in a separate diagnostic receipt. Any input change during the probe, unrelated failure, missing raw coverage or already-sufficient coverage refuses with no phase transition. It never backfills a historical tree or rewrites an old gate report. Newer fully source-bound evidence can be reused only on exact current fingerprint match.

This probe is explicit authorized diagnostic work: not green, not a pass, and not a budget grant. It cannot advance verification, change eligibility or count toward green; it preserves both existing attempts and the one remaining ordinary attempt. Following admission and new-file lock, the ordinary green must run with unchanged semantics. AC-1, AC-2, AC-6 and AC-9 specify acceptance and refusal tests. Construction must define the exact fingerprint capture/transaction boundary before CP-A, including all inputs to the snapshot commands and concurrent mutation.

## Existing Scanner Snapshot Mapping

Read-only inspection used the worker at `/home/morozfir/orca/workspaces/Clodus/bolt-commit-scans-secrets-6d7e2dab`, not the stale topic copy of its status.

| Existing field | Observed value and required interpretation |
|---|---|
| `schema` | `aidlc-loop-state/v1`; maintain backward compatibility |
| `phase`, `round` | `implementing`, `0`; eligible phase only, no review has begun |
| `base_commit` | `402e06cb3d8f709ab4c76aa005c9866ae46b7db3`; preserve unchanged |
| `attempts.green-0` | `2`; `max_green_attempts` is `3`; exactly one ordinary green remains |
| `last_green` | `verification/gates/green-0-2.json`, attempt 2, round 0, exit 3, false, `2026-11-09T17:02:47.264Z`; resolve relative to worker root |
| `lock_epoch`, report `lock_epoch` | `5`, `5`; require intact actual current lock |
| `last_red_pass` | `verification/gates/red-0-1.json`, genuine successful red gate at `2026-11-09T15:34:18.555Z`; preserve reference and report |
| `checkpoints.tests` | Recommendation CP-B at `2026-11-09T15:38:12Z`; preserve original decision |
| Green steps | Tamper, build, typecheck, lint, test and stability pass; coverage fails; mutation skipped because preceding coverage failed |
| Coverage | Lines 677/787, ratio 0.8602 >= 0.8; branches 122/182, ratio 0.6703 < 0.75; no uncovered files |
| Failure lists | Failing, flaky and unreported lists empty; actual report must be revalidated, not copied from this table |
| Stability | Three runs, eighteen planned identities, no unreported results |
| `reviewed_tree`, `scope` | Null and absent: audited fresh probe required, never a pass condition |
| `config.loop` | `rule_version: 2`, one review, `max_fix_passes: 1`; no policy changes |
| Profile | Mixed TS/Go adapter commands, lcov coverage, existing production and test globs; preserve exact snapshot |

Optional new metadata may extend existing schemas, but no existing required field, config snapshot or rule version is changed. A legacy unbound report remains readable and must refuse the new command unless the explicit audited admission probe supplies trustworthy fresh evidence under the story contract. New failed green reports should capture sufficient immutable input identity without changing what the green gate selects, executes or counts. The plan stage must specify that identity and its capture window precisely, including concurrent changes.

## Narrow Implementation Scope

Use a new gate-loop helper/handler for eligibility, decision binding and transaction orchestration; route it through `gate-cli.ts` and normal status/next/report rendering. Limit existing-module edits to extension dispatch, optional typed state and schemas, conditional extension locking, transaction integration, and failed-green input provenance. Existing lock addition checks count names/assertions and alone do not prevent same-count assertion weakening; this feature instead requires all preexisting locked files to remain byte-identical and permits only new supplemental test files. Reuse existing phase permissions for extending-tests; do not broaden production/test write allowances. Add focused fixture/property tests in the new coverage-extension files. EN/RU guide updates belong to this bolt.

The listed exact source files are the prospective surface, not a requirement to edit every one. No `src/**` ownership is granted. Additional source paths need a concrete demonstrated dependency and a plan update before edits. Ordinary green selection, red semantics, conflict resolution and fix-pass logic remain unchanged.

## Stages and Evidence

- [ ] Plan: define the fresh admission probe, proposed command/flags and transactional protocol, copy all ten criteria verbatim, specify scope/stubs before init, record CP-A through the supported command.
- [ ] Test: separate test author creates honest failing feature tests and boundary fixtures, maps criteria and invariants, obtains normal genuine red and lock/CP-B for this infrastructure bolt.
- [ ] Implement: minimal production edits satisfy locked tests; no edits to the stalled scanner or its evidence.
- [ ] Verify: normal green and one review round with Sol 6.1 roles; record findings and any allowed dispositions using existing commands.
- [ ] Report: documentation in both languages, evidence/compatibility report, human CP-C and complete-check before integration.

Keep project verification thresholds and default single-review/fix-pass limits. Do not write fabricated effort history or frozen assignments; supported `aidlc-models complexity` assesses this planned bolt, and coordinator resolution/freeze selects actual execution roles. Astra is planning only; verification uses Sol 6.1 as directed.

## Coordinator Handoff and Scanner Continuation

The coordinator owns scheduler updates and dependency reciprocity. This planning task does not edit completed prerequisite bolts, scanner bolt metadata or run state. Prerequisites above are already complete; the scanner is an enabled consumer, never a prerequisite. Add reciprocal enables/requires and the replanning construction-log entry through coordinator-owned artifact changes before scheduling.

The approved resource strategy is one executing task: finish the scanner's failed execution attempt through the supported scheduler while preserving its implementing loop, epoch 5 and worktree; start this infrastructure bolt normally in isolation with all construction roles sequential; integrate it after its own completion. Later resume the scanner's ended failed run in the same worktree. No heavy command or worker launch is part of this plan preparation.

After integration, invoke `node <upgraded-coordinator-root>/integrations/specsmd/dist/bin/aidlc-gate.js <implemented-command-and-flags>` with cwd set to the existing scanner worktree. The absolute dist entrypoint is necessary because a launcher resolves tools from cwd. This is an invocation shape for a future command, not an assertion it already exists. Verify command compatibility in fixtures first; do not merge toolkit changes into the scanner bolt, hand-edit verification JSON, abort/re-init, or manufacture red evidence.

Once compatibility is proven and the command accepts the real evidence, a separate sequential role adds only bounded specification-derived supplemental files for invalid catalog, malformed exclusion, sanitized execution failure and multi-match predicates. Preserve original generators/oracles and real gitleaks evidence. Supported lock returns implementing; the existing remaining green attempt runs unchanged under the memory guard, two workers, disk TMPDIR, 1800000 ms command timeout and shared test-run lock. All heavy diagnostics, including admission probes and fixture commands, obey these resource controls. Human CP-C remains required. Scanner tests and source changes are outside this infrastructure bolt's owned paths.

## Diagnostic runner interfaces

The reviewed probe requires the actual expanded child argv, allocated output roots and retained diagnostic receipts, plus explicit per-invocation child environment overrides for private Go/npm caches. Exact additional implementation paths are gate/tests/run-step.ts and gate/tests/run-tests.ts. These are additive diagnostic interfaces: ordinary calls must retain their execution, cleanup, environment filtering, shared-slot markers, worker bounds, reporting and timeout semantics. Do not mutate process.env or publish private environment values; slot/role filtering cannot be bypassed by a caller override. Retention is explicit, bounded, run-owned and disabled by default. Existing public feature tests and final review must verify the measured child invocation and evidence rather than a reconstructed or guessed command.

For pending supplemental locks, `gate/tests/list-tests.ts` and `gate/tests/go-subtests.ts` forward the optional diagnostic context to the existing listing and selected-test runners. The lock verifies actual child argv, environment provenance and retained outputs before accepting discovery results. Missing or rejected diagnostic evidence cannot authorize the supplemental lock. Ordinary discovery, including its parsing, fallback and timeout behavior, is unchanged.

Test-run slot acquisition follows the shared cooperative mutex protocol. The scheduler forwards a recovery notification only for a proven-dead versioned owner that the current acquisition actually replaced. Gate logging and results use that notification, not the read-only candidate scan. The three affected takeover fixtures obtain versioned owner records through real child acquisition and exit; existing legacy/unknown refusal, live-owner protection, and ordinary slot limits remain in force.

## Optional failed-green binding validation

The exact gate/tests/gate-report.ts validator is included to validate the optional versioned input_binding metadata specified by the existing provenance design. All v1 required fields and absent-field semantics remain unchanged. Explicit malformed/partial binding must refuse, never silently downgrade to an unbound legacy report. A validated reference/digest is not by itself a current input proof: receipt identity, scoped fingerprint and current evidence validation remain mandatory. No report outcome, attempt or coverage threshold changes.

## Command registry test alignment

The three independent fixture matrices may be registered as 22 sequential parameterized cases (9 input mutations, 10 additive-test refusals, 3 rollback positions) in the existing CLI test file. This supersedes the coordinator-only freeze of those three aggregate names/counts: all scenario bodies, assertions, order, seeds and numeric per-case watchdogs remain. Summed local watchdog allowance changes from 600 to 4920 seconds; the unchanged 1800000 ms full-command limit still governs execution. Product selection, configuration, gate attempts, thresholds and review budgets remain unchanged. Use the supported file-scoped conflict amendment; prior red/CP-B/reports remain historical. Remove the slower co-measurement implementation with the reviewed reversible three-file patch while retaining independently fresh measurements and the bounded four-lane pool.

The public contract fixture uses independent private copies of the complete dependency and package trees plus the Node executable, with verified internal symlink rebasing and fresh stable measurements at each new review. System ELF runtime files remain explicit separately bound external inputs. Approved contracts remain frozen during probe/reuse/lock; intentional drift tests mutate the bound private inputs. No cache/output exclusions, changed admission rules, timeout increases or retrospective evidence changes are permitted by fixture isolation.

The two existing exact command-list tests cover the public CLI registry and the human-only hook registry. Update their independent expected lists to include `coverage-extension`, preserving the result schema, classification and worker-denial checks.

## Reviewed input-contract interface

The coverage-extension command requires paired --input-contract <regular JSON> and --input-contract-sha256 <canonical SHA-256> for fresh probes and evidence reuse. Contract schema aidlc-coverage-input-contract/v1 binds the reviewed profile/config, argv and placeholders, resolved executable/interpreter/package/adapter/config/plugin content identities and imported consumer graph, external roots and content manifests, permitted output behavior, environment selectors and explicit behavioral assumptions. Human scope approval binds exactly that digest in the canonical decision; a matching immutable gate-owned copy is retained at verification/coverage-contracts/<digest>.json. Filename, basename, syntax or an audited:true flag grants no authority. Unknown, unlisted, unresolved or changed consumers/config/plugins/roots refuse. A receipt records identity verification of the reviewed assumptions, not automatic proof of all possible JavaScript reads or an OS sandbox.

Environment contract authors specify names/selectors and permitted assumptions: absent variables, safe fixed public values, canonical path/root constraints and explicitly reviewed private inheritance. Unknown or contradictory selectors refuse; private inheritance cannot authorize an unbound configuration/executable/path input. The gate privately commits the complete actual effective environment using its existing HMAC key for baseline/reuse comparisons. Neither the artifact author nor public reports receive that key or secret values. A changed complete environment requires fresh reviewed admission rather than silently refreshing the commitment. The expected contract digest is retained from human presentation; it is not recomputed as approval of whatever mutable file exists at execution.
