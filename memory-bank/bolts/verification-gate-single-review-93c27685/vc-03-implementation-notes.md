---
stage: implement
bolt: verification-gate-single-review-93c27685
created: 2026-10-30T21:45:00Z
---

# Implementation Notes - verification-gate (single review round)

## Summary

`aidlc-gate` now runs one review round per bolt. A new snapshot carries `loop.rule_version: 2` and
`loop.max_fix_passes`, and `decide` for it returns `done` / `single-round` unless a conflict is open or a verifier role
failed. The removed per-round requests (`resume --fix`, `resume --extra-round`, `budget`) are refused with a message
that names the single review round and `aidlc-gate fix-pass`. CP-C may run one fix pass (`aidlc-gate fix-pass`) whose
green gate re-checks only the selected findings and returns to `reporting`. CP-A, CP-B, gate resumes and procedural
conflicts are accepted as recommendation records (`--recommendation`). A snapshot without `rule_version` (legacy)
keeps the old termination table, extra rounds and budget. The bolt type, templates, construction agent, worker brief,
`memory-bank/verification.yaml` and the en/ru docs describe the single round. All 31 tests of the 8 locked files
`src/gate/loop/single-review-*.test.ts` pass.

Listed findings: `requirements.md` lists no finding id for FR-11, so the settlement rule has nothing to settle for this
bolt.

## Files Changed

- [x] `integrations/specsmd/src/gate/tests/types.ts` - loop types: shared attempt limits, project loop with
  `max_fix_passes`, effective loop as a union of the single-round loop (`rule_version: 2`) and the legacy loop
  (`max_rounds`, `max_extra_rounds`); constant `SINGLE_ROUND_RULE_VERSION`
- [x] `integrations/specsmd/src/gate/tests/config.ts` - project loop validation (default `max_fix_passes` 1; named
  errors for `loop.max_rounds`, `loop.max_extra_rounds` and `loop.rule_version`, also as override shorthand); snapshot
  loop validation (legacy without `rule_version`, unchanged defaults; version 2 with `max_fix_passes`); new configs get
  `rule_version: 2` in `resolveEffectiveConfig`; `loadEffectiveConfig` refuses a top-level `review` key of `bolt.md`
  with a named error; an absent `commands.list` stays absent so a snapshot parses back to the same value; exported
  predicate `isSingleRound`
- [x] `integrations/specsmd/src/schema/verification-config.schema.json` - `loop.max_fix_passes` replaces the removed
  round limits
- [x] `integrations/specsmd/src/schema/loop-state.schema.json` - `extra_rounds_used` no longer required,
  `fix_passes_used` added, optional `reason` on approvals and history entries
- [x] `integrations/specsmd/src/schema/event-log.schema.json` - optional `reason` on the `decision` line
- [x] `integrations/specsmd/src/gate/loop/types.ts` - optional `extra_rounds_used` and `fix_passes_used` in the state,
  optional `reason` on approvals and history entries
- [x] `integrations/specsmd/src/gate/loop/state.ts` - `createState` writes the counter of the rule of the snapshot;
  validation of the counters per rule; `reason` keys; `limitsOf` returns the limits of either rule; helpers
  `fixPassesUsed` and `extraRoundsUsed`
- [x] `integrations/specsmd/src/gate/loop/decide.ts` - optional `singleRound` input; the single-round rule (conflict,
  verifier failure, else `done` / `single-round`); the legacy table is unchanged
- [x] `integrations/specsmd/src/gate/loop/commands-fix-pass.ts` (new) - `fix-pass` handler, selection rules
  (OPEN, load-bearing, `ac-not-met` or security `high`/`critical` with confidence >= 0.7), the re-check of the selected
  findings after the green gate
- [x] `integrations/specsmd/src/gate/loop/commands-gates.ts` - `red --findings` in a fix pass needs repro tests only for
  the selected findings and refuses repro tests of other findings; `green` in a fix pass re-checks the selection and
  returns to `reporting` in the same round; `lock` refuses `--recommendation`
- [x] `integrations/specsmd/src/gate/loop/context.ts` - `readRecommendation`, `approverOf`, `refuseLegacyRecommendation`,
  `singleRoundRefusal`, `recommendationReason`, `withHistoryReason`; `DecisionRequest.recommendation`; a recommendation
  is authorised at every level and recorded with rule `single-review.recommendation` and the reason on the decision line
- [x] `integrations/specsmd/src/gate/loop/commands-lifecycle.ts` - `checkpoint` (approve and reject) by recommendation;
  `status` output for both rules
- [x] `integrations/specsmd/src/gate/loop/commands-control.ts` - `resume` by recommendation; refusal of
  `--extra-round`/`--fix` for version 2; `finding accept` and `abort` refuse `--recommendation`; legacy budget facts
- [x] `integrations/specsmd/src/gate/loop/commands-budget.ts` - refusal for version 2 and for `--recommendation`
- [x] `integrations/specsmd/src/gate/loop/commands-conflict.ts` - `conflict resolve` by recommendation
  (`test-wrong`, `implementation-wrong`); `spec-wrong` refuses it
- [x] `integrations/specsmd/src/gate/loop/gate-cli.ts` - `fix-pass` command; `--recommendation` option on every
  decision command; `--approved-by` checked by the handlers
- [x] `integrations/specsmd/src/gate/loop/phases.ts` - transition `implementing -> reporting` (green of the fix pass);
  `next` of `awaiting-human` without the extra-round option for version 2
- [x] `integrations/specsmd/src/gate/loop/report.ts` - report limits of both rules; `fix-pass` history entries are
  listed as decisions
- [x] `integrations/specsmd/src/gate/loop/worker-role.ts` - recommendation records are not refused under the worker
  role; optional option-value reader
- [x] `integrations/specsmd/src/autonomy/rules.ts` - `fix-pass` in `GATE_DECISION_COMMANDS` (kind `disposition`);
  recommendation constants; shared predicates `isRecommendationRecord` and `isRecommendationArgs`
- [x] `integrations/specsmd/src/autonomy/decisions.ts` - `recommendationFields`; optional `reason` of the decision line
- [x] `integrations/specsmd/src/autonomy/budget.ts` - budget facts of both rules
- [x] `integrations/specsmd/src/hook/types.ts` - `fix-pass` added to `HUMAN_ONLY_GATE_COMMANDS`
- [x] `integrations/specsmd/src/hook/bash-rules.ts` - a worker may run the recommendation records; `--recommendation`
  is a flag without value
- [x] `integrations/specsmd/src/run/brief.ts` - rule line on the single review round and recommendation records
- [x] `memory-bank/verification.yaml` - `loop.max_fix_passes: 1` replaces the round limits; comments updated
- [x] `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md` - section "Single review
  round", recommendation records for CP-A/CP-B, single-round termination table, fix pass in stage 5
- [x] `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt/vc-01-plan-template.md`,
  `vc-04-verification-report-template.md` - loop settings, fix pass option
- [x] `.specsmd/aidlc/agents/construction-agent.md` - item 9 of the coordinator loop describes the single review round
- [x] `third_party/specsmd/patches/coordinator-loop-skills.patch` - the same three lines in the hunk of
  `construction-agent.md` (line counts unchanged, hunk headers unchanged)
- [x] `docs/en/verification/loop.md`, `docs/ru/verification/loop.md` - stages, phases, termination, section 12
  (loop settings and rule version, fix pass, recommendation records, legacy snapshots), example, operational notes
- [x] `docs/en/verification/configuration.md`, `docs/ru/verification/configuration.md` - `max_fix_passes`,
  `rule_version`, named errors, command table (`fix-pass`, `--recommendation`, `budget`)
- [x] `docs/en/execution/human-interface.md`, `docs/ru/execution/human-interface.md` - section 4.3 "Single review round
  and recommendation records", decision record, worker refusal, example

## Decisions

- **Rule selected only by the snapshot**: `rule_version` is written by `resolveEffectiveConfig` and accepted only by
  `parseSnapshot`; the project config and the bolt override reject it. Legacy snapshots are validated by the old loop
  rules with the old defaults, so `parseSnapshot` returns them unchanged.
- **Loop type as a union with `never` members**: the single-round and legacy loops exclude each other's keys
  (`?: never`), so production code narrows with `isSingleRound` before using round limits.
- **One shared predicate for recommendation records**: the gate handler, the worker-role refusal and the hook use
  `isRecommendationRecord` of `autonomy/rules.ts`. The hook reads the command from the leading words, as the CLI of the
  gate resolves it; the run-time word checks of the hook still apply.
- **Refusal order**: `--recommendation` with `--approved-by`/`--decided-by`/`--declared-kind`, and on a command that
  never accepts it, is refused before any read; the legacy check and the single-round refusals need the snapshot and
  run under the lock before any write. `--approved-by` is no longer `required` in the CLI specification so these named
  refusals come first; every handler still requires it when no recommendation record is made.
- **Fix-pass re-check without `markFixed`**: `markFixed` of the ledger library requires a later round than the last
  report of the finding, which a fix pass never has. The loop module marks the selected OPEN findings FIXED (by `gate`,
  round of the review) when all their repro tests are locked tests of the passing green gate; other findings are not
  touched. The ledger library is unchanged.
- **`fix-pass` in the single human-only list**: added to `HUMAN_ONLY_GATE_COMMANDS` and `GATE_DECISION_COMMANDS`, so the
  hook, the worker refusal, the decision-kind classification and the worker permission profile treat it alike.
- **`commands.list` stays absent**: the parser no longer fills `list: null` when the key is absent; the type already
  declares it optional. Without this a legacy snapshot does not parse back to the same value.

## Deviations

- `markFixed` is not used for the fix-pass re-check (see Decisions).
- The worker permission profile (`src/run/profile.ts`) still denies `aidlc-gate checkpoint`, `resume` and
  `conflict resolve` for Orca and subagent workers, because a permission prefix rule cannot except `--recommendation`
  and `profile.test.ts` (locked) requires these deny rules. A worker launched with the profile therefore cannot run a
  recommendation record itself; the coordinator runs it. The gate and the hook accept it from a worker.
- `UPSTREAM.yaml` is not updated: `result_sha256` of `.specsmd/aidlc/agents/construction-agent.md` in the entry
  `coordinator-loop-skills` (old value `8388a4b4...`) must be recomputed (`sha256sum`), and the hash tools and
  `aidlc-sync` are outside the permission profile of this bolt. Until then `aidlc-sync verify` reports drift (exit 4),
  and `test/vendored-git-wiring-inception.test.ts` fails.
- **Accepted gap (`src/run/profile.ts`)**: the gap described above (a worker launched with the permission profile
  cannot run a recommendation record itself) is accepted for this bolt; the coordinator runs the record.
- **Deferred (verifier-failure re-run path)**: a single review round has no re-run after a verifier failure; the round
  can be repeated only with `abort` and `init --reinit`. A re-run path is deferred to a follow-up.
- The three multi-round e2e scenarios (`fix-converges`, `no-progress`, `oscillation`) run on a legacy snapshot built by
  the scenario after `toImplementing()`; `schema.test.ts` and `verification-config.test.ts` use `loop.max_fix_passes`.
- Formatting was checked by hand against the prettier defaults; `npm run format:check` is outside the permission
  profile.

## Review Fix (extra round, finding f-a15a3b20bf81)

- `src/hook/bash-rules.ts`: `workerGateProblem` takes `roleRun` (`caller.agentId` set) and denies every recommendation
  record of a role run; the worker session (no `agentId`) still records them. Repro tests:
  `src/gate/loop/single-review-role-run.test.ts` (3 tests, lock epoch 19).
- Dispositions recorded by the coordinator at CP-C: accepted f-7877117b8848 (`profile.ts` gap), f-713dde5df55b,
  f-80f04556763f, f-b84064dda66a; deferred f-40853a28b15a, f-d531d55fa649, f-4132b6f98a94, f-d63029c3b76b,
  f-ff5773da0c73, f-d60e5ea7ff5b, f-6b0ee3060968.

## Conflicts Raised

None.

## Green Gate

- Last green report: none yet (the gate is run by the orchestrator)
- Attempts in this round: 0

## Dependencies Added

None.

## Developer Notes

- A verifier failure in the single review round escalates with `verifier-failure`; `resume` returns to `deciding` and
  `decide` escalates again, so the round cannot be repeated without `abort` and `init --reinit`. This is documented in
  the operational notes of the loop guide; a re-run path is not part of the plan.
- Bolts whose `bolt.md` still has a top-level `review` key fail `init` and `aidlc-run start` with the named error until
  the key is deleted; already initialised bolts (including this one) are not affected because the gate reads only the
  snapshot after `init`.
